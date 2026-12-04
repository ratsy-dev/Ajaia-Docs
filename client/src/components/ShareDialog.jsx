import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function ShareDialog({ docId, owner, initialShares, onClose, onChange }) {
  const [users, setUsers] = useState([]);
  const [shares, setShares] = useState(initialShares || []);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('editor');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.users().then((d) => setUsers(d.users)).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const candidates = users.filter((u) => !shares.some((s) => s.id === u.id));

  async function run(fn) {
    setBusy(true);
    setError('');
    try {
      const res = await fn();
      setShares(res.shares);
      onChange?.(res.shares);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e) {
    e.preventDefault();
    if (!email) return;
    if (await run(() => api.shareDoc(docId, email, role))) setEmail('');
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="share-title" onMouseDown={(e) => e.stopPropagation()}>
        <h2 id="share-title">Share document</h2>

        <form className="share-form" onSubmit={add}>
          <select value={email} onChange={(e) => setEmail(e.target.value)} aria-label="User to share with" required>
            <option value="">Choose a person…</option>
            {candidates.map((u) => (
              <option key={u.id} value={u.email}>{u.name} ({u.email})</option>
            ))}
          </select>
          <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Access level">
            <option value="editor">Can edit</option>
            <option value="viewer">Can view</option>
          </select>
          <button className="btn primary" disabled={busy || !email}>Share</button>
        </form>
        {error && <div className="error" role="alert">{error}</div>}

        <h3>People with access</h3>
        <ul className="share-list">
          <li>
            <span className="avatar">{owner.name[0]}</span>
            <span className="grow">{owner.name}<div className="small muted">{owner.email}</div></span>
            <span className="badge owner">Owner</span>
          </li>
          {shares.map((s) => (
            <li key={s.id}>
              <span className="avatar">{s.name[0]}</span>
              <span className="grow">{s.name}<div className="small muted">{s.email}</div></span>
              <select
                value={s.role}
                disabled={busy}
                onChange={(e) => run(() => api.shareDoc(docId, s.email, e.target.value))}
                aria-label={`Access for ${s.name}`}
              >
                <option value="editor">Can edit</option>
                <option value="viewer">Can view</option>
              </select>
              <button className="btn ghost small danger" disabled={busy} onClick={() => run(() => api.unshareDoc(docId, s.id))}>
                Remove
              </button>
            </li>
          ))}
        </ul>

        <div className="modal-actions">
          <button className="btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
