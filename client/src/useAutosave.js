import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/**
 * Debounced, serialized autosave with optimistic concurrency.
 * - Edits are merged into one pending patch and flushed after `delay` ms of inactivity.
 * - Only one save is in flight at a time; edits made during a save are sent right after.
 * - The server rejects stale versions with 409; we surface that instead of overwriting.
 */
export function useAutosave(docId, initialVersion, { delay = 800 } = {}) {
  const version = useRef(initialVersion);
  const pending = useRef({});
  const saving = useRef(false);
  const timer = useRef(null);
  const [status, setStatus] = useState({ state: 'saved', at: null });
  const [conflict, setConflict] = useState(null);
  const conflictRef = useRef(null); // sync copy readable inside callbacks

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (saving.current) return; // the in-flight save loop will pick up new edits
    saving.current = true;
    try {
      // Loop so edits made while a request was in flight are sent right after it.
      while (Object.keys(pending.current).length && !conflictRef.current) {
        const patch = pending.current;
        pending.current = {};
        setStatus({ state: 'saving' });
        try {
          const { document } = await api.updateDoc(docId, { ...patch, version: version.current });
          version.current = document.version;
          if (!Object.keys(pending.current).length) {
            setStatus({ state: 'saved', at: new Date(document.updatedAt) });
          }
        } catch (err) {
          // Keep the unsaved edits so a retry includes them.
          pending.current = { ...patch, ...pending.current };
          if (err.status === 409) {
            conflictRef.current = err.details?.document ?? null;
            setConflict(conflictRef.current);
            setStatus({ state: 'conflict', message: err.message });
          } else {
            setStatus({ state: 'error', message: err.message });
          }
          break;
        }
      }
    } finally {
      saving.current = false;
    }
  }, [docId]);

  const queue = useCallback((patch) => {
    pending.current = { ...pending.current, ...patch };
    setStatus((s) => (s.state === 'conflict' ? s : { state: 'unsaved' }));
    if (conflictRef.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
  }, [flush, delay]);

  /** Resolve a conflict. 'mine' re-sends local edits on top of the latest version; 'theirs' discards them. */
  const resolveConflict = useCallback((choice) => {
    const latest = conflictRef.current;
    if (!latest) return null;
    version.current = latest.version;
    conflictRef.current = null;
    setConflict(null);
    if (choice === 'theirs') {
      pending.current = {};
      setStatus({ state: 'saved', at: new Date(latest.updatedAt) });
      return latest;
    }
    flush();
    return null;
  }, [flush]);

  // Save outstanding edits when leaving the page or closing the tab.
  useEffect(() => {
    const warn = (e) => {
      if (Object.keys(pending.current).length || saving.current) {
        flush();
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      flush();
    };
  }, [flush]);

  return { status, queue, flush, conflict, resolveConflict };
}
