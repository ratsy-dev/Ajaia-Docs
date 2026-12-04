import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { api, SUPPORTED_UPLOADS, UPLOAD_HINT } from '../api.js';
import { useAutosave } from '../useAutosave.js';
import Toolbar from '../components/Toolbar.jsx';
import ShareDialog from '../components/ShareDialog.jsx';

export default function EditorPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api.getDoc(id)
      .then((d) => !cancelled && setData({ id, ...d }))
      .catch((e) => !cancelled && setData({ id, error: e }));
    return () => { cancelled = true; };
  }, [id]);

  const current = data?.id === id ? data : null;
  const error = current?.error;

  if (error) {
    return (
      <main className="center">
        <div className="card">
          <h2>{error.status === 404 ? 'Document not found' : 'Could not open document'}</h2>
          <p className="muted">
            {error.status === 404 ? "It may have been deleted, or it hasn't been shared with you." : error.message}
          </p>
          <Link className="btn" to="/">Back to documents</Link>
        </div>
      </main>
    );
  }
  if (!current) return <div className="center muted">Opening document…</div>;
  // key: remount the editor (and its autosave state) when switching documents
  return <DocumentEditor key={current.document.id} initial={current.document} initialShares={current.shares} />;
}

function DocumentEditor({ initial, initialShares }) {
  const canEdit = initial.role !== 'viewer';
  const isOwner = initial.role === 'owner';
  const [title, setTitle] = useState(initial.title);
  const [shares, setShares] = useState(initialShares || []);
  const [shareOpen, setShareOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const fileRef = useRef(null);
  const savedTitle = useRef(initial.title);
  const { status, queue, flush, conflict, resolveConflict } = useAutosave(initial.id, initial.version);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false } }),
      Placeholder.configure({ placeholder: canEdit ? 'Start typing…' : '' }),
    ],
    content: initial.content,
    editable: canEdit,
    onUpdate: ({ editor: e }) => queue({ content: e.getHTML() }),
  });

  // Ctrl/Cmd+S saves immediately instead of opening the browser's save dialog.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        flush();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flush]);

  useEffect(() => {
    document.title = `${title || 'Untitled'} – Ajaia Docs`;
    return () => { document.title = 'Ajaia Docs'; };
  }, [title]);

  function commitTitle() {
    const t = title.trim();
    if (!t) {
      setTitle(initial.title);
      setNotice('Title cannot be empty.');
      return;
    }
    if (t !== title) setTitle(t);
    if (t !== savedTitle.current) {
      savedTitle.current = t;
      queue({ title: t });
      flush();
    }
  }

  const onInsertFile = useCallback(() => fileRef.current?.click(), []);
  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editor) return;
    setNotice('');
    try {
      const { html } = await api.convertFile(file);
      editor.chain().focus().insertContent(html).run();
      setNotice(`Inserted content from ${file.name}.`);
    } catch (err) {
      setNotice(err.message);
    }
  }

  function takeTheirs() {
    const latest = resolveConflict('theirs');
    if (latest) {
      editor.commands.setContent(latest.content, { emitUpdate: false });
      setTitle(latest.title);
      savedTitle.current = latest.title;
    }
  }

  return (
    <main className="editor-page">
      <div className="doc-header">
        <Link to="/" className="btn ghost" title="Back to documents">←</Link>
        <div className="title-block">
          <input
            className="title-input"
            value={title}
            maxLength={200}
            disabled={!canEdit}
            aria-label="Document title"
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <div className="doc-sub small muted">
            {isOwner ? 'You own this document' : `Owned by ${initial.owner.name}`}
            {' · '}
            <SaveStatus status={status} canEdit={canEdit} onRetry={flush} />
          </div>
        </div>
        <div className="doc-header-right">
          {!isOwner && (
            <span className={`badge ${initial.role}`}>{initial.role === 'editor' ? 'Can edit' : 'View only'}</span>
          )}
          {isOwner && (
            <button className="btn primary" onClick={() => setShareOpen(true)}>
              Share{shares.length > 0 ? ` (${shares.length})` : ''}
            </button>
          )}
        </div>
      </div>

      {editor && <Toolbar editor={editor} disabled={!canEdit} onInsertFile={onInsertFile} />}
      <input ref={fileRef} type="file" accept={SUPPORTED_UPLOADS} hidden onChange={onFile} />

      {!canEdit && (
        <div className="banner">You have view-only access. Ask {initial.owner.name} for edit access.</div>
      )}
      {conflict && (
        <div className="banner warn" role="alert">
          Someone else saved a newer version of this document.
          <button className="btn small" onClick={takeTheirs}>Load their version</button>
          <button className="btn small" onClick={() => resolveConflict('mine')}>Keep mine (overwrite)</button>
        </div>
      )}
      {notice && (
        <div className="banner" role="status">
          {notice} <span className="small muted">{UPLOAD_HINT}</span>
          <button className="btn ghost small" onClick={() => setNotice('')}>Dismiss</button>
        </div>
      )}

      <div className="page-scroller">
        <article className="page">
          <EditorContent editor={editor} />
        </article>
      </div>

      {shareOpen && (
        <ShareDialog
          docId={initial.id}
          owner={initial.owner}
          initialShares={shares}
          onChange={setShares}
          onClose={() => setShareOpen(false)}
        />
      )}
    </main>
  );
}

function SaveStatus({ status, canEdit, onRetry }) {
  if (!canEdit) return <span>Read only</span>;
  switch (status.state) {
    case 'saving': return <span>Saving…</span>;
    case 'unsaved': return <span>Unsaved changes</span>;
    case 'error': return (
      <span className="text-danger">
        Not saved: {status.message}{' '}
        <button className="link-btn" onClick={onRetry}>Retry</button>
      </span>
    );
    case 'conflict': return <span className="text-danger">Save conflict</span>;
    default:
      return <span>{status.at ? `Saved at ${status.at.toLocaleTimeString()}` : 'All changes saved'}</span>;
  }
}
