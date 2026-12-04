import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL is not set');
  // Hosted Postgres (Neon, Supabase, Render) requires TLS; local does not.
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  return new pg.Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 5,
  });
}

export async function migrate(pool) {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
}

// Demo accounts so reviewers can test sharing without a sign-up flow.
export const SEED_USERS = [
  { email: 'alice@ajaia.test', name: 'Alice Owner' },
  { email: 'bob@ajaia.test', name: 'Bob Editor' },
  { email: 'carol@ajaia.test', name: 'Carol Viewer' },
];
export const SEED_PASSWORD = 'password123';

export async function seed(pool) {
  const hash = await bcrypt.hash(SEED_PASSWORD, 10);
  for (const u of SEED_USERS) {
    await pool.query(
      `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING`,
      [u.email, u.name, hash],
    );
  }

  // One welcome doc owned by Alice and shared with Bob (editor) and Carol (viewer),
  // so the shared-docs view is populated on first login.
  const { rows } = await pool.query(`SELECT id, email FROM users WHERE email = ANY($1)`, [
    SEED_USERS.map((u) => u.email),
  ]);
  const byEmail = Object.fromEntries(rows.map((r) => [r.email, r.id]));
  const existing = await pool.query(
    `SELECT 1 FROM documents WHERE owner_id = $1 AND title = 'Welcome to Ajaia Docs'`,
    [byEmail['alice@ajaia.test']],
  );
  if (existing.rowCount === 0) {
    const doc = await pool.query(
      `INSERT INTO documents (owner_id, title, content, updated_by) VALUES ($1, $2, $3, $1) RETURNING id`,
      [
        byEmail['alice@ajaia.test'],
        'Welcome to Ajaia Docs',
        '<h1>Welcome to Ajaia Docs</h1><p>This document is owned by <strong>Alice</strong>, shared with <em>Bob</em> as an <u>editor</u> and with Carol as a viewer.</p><h2>Try it</h2><ul><li><p>Log in as Bob and edit this doc</p></li><li><p>Log in as Carol and notice it is read-only</p></li></ul><ol><li><p>Create a doc</p></li><li><p>Upload a .txt, .md or .docx file</p></li><li><p>Share it with another user</p></li></ol>',
      ],
    );
    await pool.query(
      `INSERT INTO document_shares (document_id, user_id, role) VALUES ($1, $2, 'editor'), ($1, $3, 'viewer')`,
      [doc.rows[0].id, byEmail['bob@ajaia.test'], byEmail['carol@ajaia.test']],
    );
  }
}
