import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, SUPPORTED_UPLOADS, UPLOAD_HINT } from '../api.js';

const fmt = (d) => new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function DocList() {
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () =>
    api.listDocs().then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function createDoc() {
    setBusy(true);
    try {
      const { document } = await api.createDoc();
      navigate(`/d/${document.id}`);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  async function onUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const { document } = await api.importFile(file);
      navigate(`/d/${document.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function remove(doc) {
    if (!confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;
    try {
      await api.deleteDoc(doc.id);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <main className="list-page">
      <section className="actions">
        <button className="new-doc" onClick={createDoc} disabled={busy}>
          <span className="plus">+</span>
          <span>Blank document</span>
        </button>
        <button className="new-doc" onClick={() => fileRef.current?.click()} disabled={busy}>
          <span className="plus">⇪</span>
          <span>Upload file</span>
          <span className="small muted">{UPLOAD_HINT}</span>
        </button>
        <input ref={fileRef} type="file" accept={SUPPORTED_UPLOADS} hidden onChange={onUpload} data-testid="upload-input" />
      </section>

      {error && <div className="error" role="alert">{error}</div>}
      {!data && !error && <p className="muted">Loading documents…</p>}

      {data && (
        <>
          <DocSection
            title="My documents"
            empty="You don't own any documents yet. Create one or upload a file."
            docs={data.owned}
            render={(d) => (
              <>
                <span className="badge owner">Owner</span>
                {d.share_count > 0 && <span className="small muted">Shared with {d.share_count}</span>}
                <button className="btn ghost small danger" onClick={(e) => { e.preventDefault(); remove(d); }}>
                  Delete
                </button>
              </>
            )}
          />
          <DocSection
            title="Shared with me"
            empty="Nothing has been shared with you yet."
            docs={data.shared}
            render={(d) => (
              <>
                <span className={`badge ${d.role}`}>{d.role === 'editor' ? 'Can edit' : 'View only'}</span>
                <span className="small muted">from {d.owner_name}</span>
              </>
            )}
          />
        </>
      )}
    </main>
  );
}

function DocSection({ title, docs, empty, render }) {
  return (
    <section className="doc-section">
      <h2>{title}</h2>
      {docs.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className="doc-list">
          {docs.map((d) => (
            <li key={d.id}>
              <Link to={`/d/${d.id}`} className="doc-row">
                <span className="doc-icon">▤</span>
                <span className="doc-title">{d.title}</span>
                <span className="doc-meta">{render(d)}</span>
                <span className="small muted doc-date">{fmt(d.updated_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
