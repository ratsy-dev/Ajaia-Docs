import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../lib/auth.js';
import { badRequest, forbidden, notFound, conflict } from '../lib/errors.js';
import { sanitizeDocumentHtml } from '../lib/sanitize.js';
import { convertUpload, MAX_UPLOAD_BYTES } from '../lib/importFile.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TITLE = 200;
const MAX_CONTENT_BYTES = 1024 * 1024; // 1 MB of HTML per document

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
});

function cleanTitle(raw) {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string') throw badRequest('Title must be a string.');
  const t = raw.trim();
  if (!t) throw badRequest('Title cannot be empty.');
  if (t.length > MAX_TITLE) throw badRequest(`Title must be at most ${MAX_TITLE} characters.`);
  return t;
}

function cleanContent(raw) {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string') throw badRequest('Content must be an HTML string.');
  if (Buffer.byteLength(raw) > MAX_CONTENT_BYTES) throw badRequest('Document is too large (max 1 MB).');
  return sanitizeDocumentHtml(raw);
}

/** Resolve the caller's role on a document: 'owner' | 'editor' | 'viewer'. Throws 404 if none. */
async function loadWithAccess(pool, docId, userId) {
  if (!UUID_RE.test(docId)) throw notFound();
  const { rows } = await pool.query(
    `SELECT d.*, u.name AS owner_name, u.email AS owner_email,
            CASE WHEN d.owner_id = $2 THEN 'owner' ELSE s.role END AS role
       FROM documents d
       JOIN users u ON u.id = d.owner_id
  LEFT JOIN document_shares s ON s.document_id = d.id AND s.user_id = $2
      WHERE d.id = $1`,
    [docId, userId],
  );
  const doc = rows[0];
  if (!doc || !doc.role) throw notFound();
  return doc;
}

const toDto = (d) => ({
  id: d.id,
  title: d.title,
  content: d.content,
  version: d.version,
  role: d.role,
  owner: { id: d.owner_id, name: d.owner_name, email: d.owner_email },
  createdAt: d.created_at,
  updatedAt: d.updated_at,
});

async function listShares(pool, docId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.name, s.role
       FROM document_shares s JOIN users u ON u.id = s.user_id
      WHERE s.document_id = $1 ORDER BY u.name`,
    [docId],
  );
  return rows;
}

export function documentsRouter(pool) {
  const r = Router();
  r.use(requireAuth);

  // List: documents I own, and documents shared with me (kept separate for the UI).
  r.get('/', async (req, res) => {
    const owned = await pool.query(
      `SELECT d.id, d.title, d.updated_at,
              (SELECT count(*)::int FROM document_shares s WHERE s.document_id = d.id) AS share_count
         FROM documents d WHERE d.owner_id = $1 ORDER BY d.updated_at DESC`,
      [req.user.id],
    );
    const shared = await pool.query(
      `SELECT d.id, d.title, d.updated_at, s.role, u.name AS owner_name
         FROM document_shares s
         JOIN documents d ON d.id = s.document_id
         JOIN users u ON u.id = d.owner_id
        WHERE s.user_id = $1 ORDER BY d.updated_at DESC`,
      [req.user.id],
    );
    res.json({ owned: owned.rows, shared: shared.rows });
  });

  r.post('/', async (req, res) => {
    const title = cleanTitle(req.body?.title) ?? 'Untitled document';
    const content = cleanContent(req.body?.content) ?? '';
    const { rows } = await pool.query(
      `INSERT INTO documents (owner_id, title, content, updated_by) VALUES ($1, $2, $3, $1) RETURNING id`,
      [req.user.id, title, content],
    );
    const doc = await loadWithAccess(pool, rows[0].id, req.user.id);
    res.status(201).json({ document: toDto(doc) });
  });

  // Upload a .txt / .md / .docx file and turn it into a new document.
  r.post('/import', upload.single('file'), async (req, res) => {
    const { title, html } = await convertUpload(req.file);
    const { rows } = await pool.query(
      `INSERT INTO documents (owner_id, title, content, updated_by) VALUES ($1, $2, $3, $1) RETURNING id`,
      [req.user.id, title, html],
    );
    const doc = await loadWithAccess(pool, rows[0].id, req.user.id);
    res.status(201).json({ document: toDto(doc) });
  });

  // Convert a file to HTML without creating a doc (used to insert into an open draft).
  r.post('/convert', upload.single('file'), async (req, res) => {
    const { title, html } = await convertUpload(req.file);
    res.json({ title, html });
  });

  r.get('/:id', async (req, res) => {
    const doc = await loadWithAccess(pool, req.params.id, req.user.id);
    const body = { document: toDto(doc) };
    if (doc.role === 'owner') body.shares = await listShares(pool, doc.id);
    res.json(body);
  });

  // Save title and/or content. Requires the client's last-seen version to avoid
  // silently overwriting someone else's changes (optimistic concurrency).
  r.patch('/:id', async (req, res) => {
    const doc = await loadWithAccess(pool, req.params.id, req.user.id);
    if (doc.role === 'viewer') throw forbidden('You have view-only access to this document.');

    const title = cleanTitle(req.body?.title);
    const content = cleanContent(req.body?.content);
    if (title === undefined && content === undefined) throw badRequest('Nothing to update.');
    const version = Number(req.body?.version);
    if (!Number.isInteger(version)) throw badRequest('A numeric "version" is required.');

    const { rows } = await pool.query(
      `UPDATE documents
          SET title = COALESCE($3, title),
              content = COALESCE($4, content),
              version = version + 1,
              updated_at = now(),
              updated_by = $5
        WHERE id = $1 AND version = $2
        RETURNING id`,
      [doc.id, version, title ?? null, content ?? null, req.user.id],
    );
    if (rows.length === 0) {
      const latest = await loadWithAccess(pool, doc.id, req.user.id);
      throw conflict('This document was changed by someone else. Reload to get the latest version.', {
        document: toDto(latest),
      });
    }
    const updated = await loadWithAccess(pool, doc.id, req.user.id);
    res.json({ document: toDto(updated) });
  });

  r.delete('/:id', async (req, res) => {
    const doc = await loadWithAccess(pool, req.params.id, req.user.id);
    if (doc.role !== 'owner') throw forbidden('Only the owner can delete this document.');
    await pool.query('DELETE FROM documents WHERE id = $1', [doc.id]);
    res.status(204).end();
  });

  // ---- Sharing (owner only) ----
  r.get('/:id/shares', async (req, res) => {
    const doc = await loadWithAccess(pool, req.params.id, req.user.id);
    if (doc.role !== 'owner') throw forbidden('Only the owner can manage sharing.');
    res.json({ shares: await listShares(pool, doc.id) });
  });

  // Grant or change access: { email, role: 'viewer' | 'editor' }
  r.put('/:id/shares', async (req, res) => {
    const doc = await loadWithAccess(pool, req.params.id, req.user.id);
    if (doc.role !== 'owner') throw forbidden('Only the owner can manage sharing.');

    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const role = req.body?.role ?? 'editor';
    if (!email) throw badRequest('Email is required.');
    if (!['viewer', 'editor'].includes(role)) throw badRequest('Role must be "viewer" or "editor".');

    const { rows } = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (!rows[0]) throw badRequest(`No user with email ${email}.`);
    if (rows[0].id === doc.owner_id) throw badRequest('You already own this document.');

    await pool.query(
      `INSERT INTO document_shares (document_id, user_id, role) VALUES ($1, $2, $3)
       ON CONFLICT (document_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
      [doc.id, rows[0].id, role],
    );
    res.json({ shares: await listShares(pool, doc.id) });
  });

  r.delete('/:id/shares/:userId', async (req, res) => {
    const doc = await loadWithAccess(pool, req.params.id, req.user.id);
    if (doc.role !== 'owner') throw forbidden('Only the owner can manage sharing.');
    await pool.query('DELETE FROM document_shares WHERE document_id = $1 AND user_id = $2', [
      doc.id,
      Number(req.params.userId) || 0,
    ]);
    res.json({ shares: await listShares(pool, doc.id) });
  });

  return r;
}
