import { useState } from 'react';
import { useAuth } from '../auth.jsx';

const DEMO_USERS = [
  { email: 'alice@ajaia.test', name: 'Alice', note: 'owns the welcome doc' },
  { email: 'bob@ajaia.test', name: 'Bob', note: 'editor on it' },
  { email: 'carol@ajaia.test', name: 'Carol', note: 'viewer on it' },
];

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('alice@ajaia.test');
  const [password, setPassword] = useState('password123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="card login" onSubmit={submit}>
        <h1><span className="logo">A</span> Ajaia Docs</h1>
        <p className="muted">Sign in with a demo account to try sharing between users.</p>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>

        <div className="demo-users">
          <div className="small muted">Demo accounts (password <code>password123</code>):</div>
          {DEMO_USERS.map((u) => (
            <button
              type="button"
              key={u.email}
              className={`chip ${email === u.email ? 'active' : ''}`}
              onClick={() => { setEmail(u.email); setPassword('password123'); }}
            >
              <strong>{u.name}</strong> <span className="muted">· {u.note}</span>
            </button>
          ))}
        </div>
      </form>
    </div>
  );
}
