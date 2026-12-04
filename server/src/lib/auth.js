import jwt from 'jsonwebtoken';
import { unauthorized } from './errors.js';

const secret = () => process.env.JWT_SECRET || 'dev-only-secret-change-me';

export function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name }, secret(), { expiresIn: '7d' });
}

export function requireAuth(req, _res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(unauthorized());
  try {
    const payload = jwt.verify(token, secret());
    req.user = { id: payload.sub, email: payload.email, name: payload.name };
    next();
  } catch {
    next(unauthorized('Session expired. Please log in again.'));
  }
}
