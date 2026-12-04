// Integration tests: real Express app + real Postgres (TEST_DATABASE_URL).
// They cover the riskiest logic in the product: access control, sharing roles,
// persistence of formatting, upload conversion, and concurrent-save protection.
import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { createPool, migrate, seed, SEED_PASSWORD } from '../src/db.js';
import { createApp } from '../src/app.js';

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('Set TEST_DATABASE_URL to run tests (this database will be wiped).');

let pool, app;
const tokens = {};

async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: SEED_PASSWORD });
  expect(res.status).toBe(200);
  return res.body.token;
}
const as = (who) => ({ Authorization: `Bearer ${tokens[who]}` });

beforeAll(async () => {
  pool = createPool(url);
  await pool.query('DROP TABLE IF EXISTS document_shares, documents, users CASCADE');
  await migrate(pool);
  await seed(pool);
  app = createApp(pool);
  tokens.alice = await login('alice@ajaia.test');
  tokens.bob = await login('bob@ajaia.test');
  tokens.carol = await login('carol@ajaia.test');
});

afterAll(async () => pool?.end());

describe('auth', () => {
  it('rejects bad credentials and unauthenticated requests', async () => {
    const bad = await request(app).post('/api/auth/login').send({ email: 'alice@ajaia.test', password: 'nope' });
    expect(bad.status).toBe(401);
    const anon = await request(app).get('/api/documents');
    expect(anon.status).toBe(401);
  });
});

describe('documents', () => {
  it('creates, renames, saves rich text and reopens it with formatting intact', async () => {
    const created = await request(app).post('/api/documents').set(as('alice')).send({});
    expect(created.status).toBe(201);
    const { id, version } = created.body.document;
    expect(created.body.document.title).toBe('Untitled document');

    const html = '<h1>Plan</h1><p><strong>bold</strong> <em>it</em> <u>u</u></p><ul><li><p>one</p></li></ul>';
    const saved = await request(app)
      .patch(`/api/documents/${id}`)
      .set(as('alice'))
      .send({ title: 'Q1 Plan', content: html, version });
    expect(saved.status).toBe(200);
    expect(saved.body.document.version).toBe(version + 1);

    const reopened = await request(app).get(`/api/documents/${id}`).set(as('alice'));
    expect(reopened.body.document.title).toBe('Q1 Plan');
    expect(reopened.body.document.content).toBe(html);
  });

  it('strips dangerous HTML before saving', async () => {
    const res = await request(app)
      .post('/api/documents')
      .set(as('alice'))
      .send({ title: 'XSS', content: '<p onclick="x()">hi</p><script>alert(1)</script><img src=x onerror=alert(1)>' });
    expect(res.body.document.content).toBe('<p>hi</p>');
  });

  it('validates input', async () => {
    const res = await request(app).post('/api/documents').set(as('alice')).send({ title: '   ' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/title/i);
  });

  it('returns 409 instead of silently overwriting a newer version', async () => {
    const { body } = await request(app).post('/api/documents').set(as('alice')).send({ title: 'Race' });
    const { id, version } = body.document;
    await request(app).patch(`/api/documents/${id}`).set(as('alice')).send({ content: '<p>A</p>', version });
    const stale = await request(app).patch(`/api/documents/${id}`).set(as('alice')).send({ content: '<p>B</p>', version });
    expect(stale.status).toBe(409);
    expect(stale.body.details.document.content).toBe('<p>A</p>');
  });
});

describe('sharing and access control', () => {
  let docId;

  beforeAll(async () => {
    const { body } = await request(app).post('/api/documents').set(as('alice')).send({ title: 'Secret roadmap' });
    docId = body.document.id;
  });

  it('hides a document from users it is not shared with', async () => {
    const res = await request(app).get(`/api/documents/${docId}`).set(as('bob'));
    expect(res.status).toBe(404);
  });

  it('lets the owner grant editor and viewer access, shown as "shared" for the grantee', async () => {
    let res = await request(app).put(`/api/documents/${docId}/shares`).set(as('alice')).send({ email: 'bob@ajaia.test', role: 'editor' });
    expect(res.status).toBe(200);
    res = await request(app).put(`/api/documents/${docId}/shares`).set(as('alice')).send({ email: 'carol@ajaia.test', role: 'viewer' });
    expect(res.body.shares.map((s) => s.email).sort()).toEqual(['bob@ajaia.test', 'carol@ajaia.test']);

    const bobList = await request(app).get('/api/documents').set(as('bob'));
    expect(bobList.body.owned.find((d) => d.id === docId)).toBeUndefined();
    expect(bobList.body.shared.find((d) => d.id === docId)).toMatchObject({ role: 'editor', owner_name: 'Alice Owner' });
  });

  it('allows editors to edit but not viewers', async () => {
    const doc = (await request(app).get(`/api/documents/${docId}`).set(as('bob'))).body.document;
    expect(doc.role).toBe('editor');
    const edit = await request(app).patch(`/api/documents/${docId}`).set(as('bob')).send({ content: '<p>Bob was here</p>', version: doc.version });
    expect(edit.status).toBe(200);

    const carolDoc = (await request(app).get(`/api/documents/${docId}`).set(as('carol'))).body.document;
    expect(carolDoc.role).toBe('viewer');
    expect(carolDoc.content).toBe('<p>Bob was here</p>');
    const carolEdit = await request(app).patch(`/api/documents/${docId}`).set(as('carol')).send({ content: '<p>no</p>', version: carolDoc.version });
    expect(carolEdit.status).toBe(403);
  });

  it('only the owner can manage sharing or delete', async () => {
    const share = await request(app).put(`/api/documents/${docId}/shares`).set(as('bob')).send({ email: 'carol@ajaia.test', role: 'editor' });
    expect(share.status).toBe(403);
    const del = await request(app).delete(`/api/documents/${docId}`).set(as('bob'));
    expect(del.status).toBe(403);
  });

  it('revoking access removes the document for that user', async () => {
    const bob = (await request(app).get('/api/auth/users').set(as('alice'))).body.users.find((u) => u.email === 'bob@ajaia.test');
    await request(app).delete(`/api/documents/${docId}/shares/${bob.id}`).set(as('alice'));
    const res = await request(app).get(`/api/documents/${docId}`).set(as('bob'));
    expect(res.status).toBe(404);
  });
});

describe('file upload', () => {
  it('turns a Markdown file into a new formatted document', async () => {
    const md = '# Meeting notes\n\n- **Ship** the editor\n- Write tests\n';
    const res = await request(app)
      .post('/api/documents/import')
      .set(as('alice'))
      .attach('file', Buffer.from(md), 'notes.md');
    expect(res.status).toBe(201);
    expect(res.body.document.title).toBe('notes');
    expect(res.body.document.content).toContain('<h1>Meeting notes</h1>');
    expect(res.body.document.content).toContain('<strong>Ship</strong>');
  });

  it('turns a .docx file into a new document', async () => {
    const docx = new Document({
      sections: [{ children: [
        new Paragraph({ text: 'Quarterly Review', heading: HeadingLevel.HEADING_1 }),
        new Paragraph({ children: [new TextRun({ text: 'Revenue grew', bold: true })] }),
      ] }],
    });
    const buffer = await Packer.toBuffer(docx);
    const res = await request(app).post('/api/documents/import').set(as('alice')).attach('file', buffer, 'review.docx');
    expect(res.status).toBe(201);
    expect(res.body.document.content).toContain('<h1>Quarterly Review</h1>');
    expect(res.body.document.content).toContain('<strong>Revenue grew</strong>');
  });

  it('escapes plain text and rejects unsupported or empty files', async () => {
    const txt = await request(app).post('/api/documents/convert').set(as('alice'))
      .attach('file', Buffer.from('line <1>\nline 2\n\npara 2'), 'a.txt');
    expect(txt.body.html).toBe('<p>line &lt;1&gt;<br />line 2</p><p>para 2</p>');

    const pdf = await request(app).post('/api/documents/import').set(as('alice')).attach('file', Buffer.from('%PDF'), 'a.pdf');
    expect(pdf.status).toBe(400);
    expect(pdf.body.error).toMatch(/Unsupported file type/);

    const empty = await request(app).post('/api/documents/import').set(as('alice')).attach('file', Buffer.alloc(0), 'a.txt');
    expect(empty.status).toBe(400);
  });
});
