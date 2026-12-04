import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { signToken, requireAuth } from '../lib/auth.js';
import { badRequest, unauthorized } from '../lib/errors.js';

export function authRouter(pool) {
  const r = Router();

  r.post('/login', async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!email || !password) throw badRequest('Email and password are required.');

    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      throw unauthorized('Invalid email or password.');
    }
    const publicUser = { id: user.id, email: user.email, name: user.name };
    res.json({ token: signToken(publicUser), user: publicUser });
  });

  r.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

  // Directory of users, used by the share dialog.
  r.get('/users', requireAuth, async (req, res) => {
    const { rows } = await pool.query(
      'SELECT id, email, name FROM users WHERE id <> $1 ORDER BY name',
      [req.user.id],
    );
    res.json({ users: rows });
  });

  return r;
}
