# Architecture note

## Shape of the system

```
Browser (React + TipTap)  ──JSON / multipart──▶  Express API  ──SQL──▶  PostgreSQL
        ▲                                             │
        └──────── static build served by Express ◀────┘   (one deployable service)
```

Production runs a single Node process that serves both `/api/*` and the built SPA. That means one deploy, no CORS, and one URL for reviewers.

## Data model

| Table | Purpose |
|-------|---------|
| `users` | Seeded demo accounts with bcrypt password hashes |
| `documents` | `owner_id`, `title`, `content` (sanitized HTML), `version`, timestamps, `updated_by` |
| `document_shares` | `(document_id, user_id)` primary key + `role` ∈ {viewer, editor} |

Ownership lives on the document row; any other access is a row in `document_shares`. One query resolves the caller's role (`owner | editor | viewer | none`), and every route goes through it (`loadWithAccess`), so authorization has a single choke point.

## Key decisions and why

1. **Postgres over MongoDB.** Sharing is relational (users ↔ documents with a role), so a join table with a composite key and `ON DELETE CASCADE` expresses it directly and keeps it consistent. It also let me run the integration tests against a real database rather than mocks.
2. **HTML as the stored format.** TipTap produces it natively, it preserves every formatting feature in scope, and file imports (.md/.docx → HTML) land in the same format. The tradeoff: it's less structured than ProseMirror JSON for future features like comments or diffing. A sanitize-html allowlist on the server means stored content can't carry scripts.
3. **Autosave + optimistic concurrency instead of real-time collaboration.** Real-time co-editing (CRDT/Yjs + websockets) is the biggest scope risk in a 4–6 hour box. Instead, edits are debounced (800 ms), serialized (one request in flight), and versioned. A stale save gets **409**, and the user chooses "Load their version" or "Keep mine". That's safe multi-user editing without the infrastructure.
4. **Lightweight auth.** JWT with seeded users and a one-click demo login. Real sign-up, password reset and OAuth are out of scope; the auth layer is isolated in `lib/auth.js`, so it can be swapped out.
5. **Upload converts to documents instead of storing blobs.** Turning files into editable docs is the more product-relevant behavior for an editor, and it avoids object storage (S3) on a free deploy. Two entry points: a new doc from a file, or insert into the open draft.
6. **404, not 403, for no access.** Users without access can't tell whether a document ID exists. Users with access who try a disallowed action (a viewer saving, an editor sharing) get 403 with a clear message.

## What I deliberately did not build

- Real-time co-editing, cursors and presence (see decision 3)
- Comments, suggestion mode, version history
- Sign-up, password reset, email invites to non-users (you can only share with existing users)
- Storing attachments as files, and PDF import
- Images, tables, fonts and colors in the editor

## Next 2–4 hours

1. Version history: a `document_versions` table written on each save (or every N saves), with a restore UI.
2. Presence indicator ("Bob is viewing") via SSE or polling, as a step toward real-time.
3. Export to Markdown/PDF.
4. Run the Playwright smoke test (`e2e/smoke.py`) in CI on every push, and code-split the editor bundle (about 680 KB).
