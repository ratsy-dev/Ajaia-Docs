# Ajaia Docs

A lightweight collaborative document editor: create and format documents, import files, and share them with other users as editors or viewers.

**Live app:** [https://ajaia-docs-nz5l.onrender.com](https://ajaia-docs-nz5l.onrender.com) (free tier: first load may take ~30–50 s) ·

**Walkthrough video:** [https://drive.google.com/file/d/1DcIXeval_u_XosUxb7j4aeZ6qlSoNftm/view?usp=sharing]

## Demo accounts

All passwords are `password123`. The login screen has one-click buttons for each account.

| User  | Email              | Seeded access to "Welcome to Ajaia Docs" |
| ----- | ------------------ | ---------------------------------------- |
| Alice | `alice@ajaia.test` | Owner                                    |
| Bob   | `bob@ajaia.test`   | Editor                                   |
| Carol | `carol@ajaia.test` | Viewer (read-only)                       |

**Quick review path (about 3 minutes):**

1. Log in as **Alice**. Create a blank document, rename it, and use the headings, bold, italic, underline and lists. Watch the "Saved at …" indicator, then refresh to see that everything persisted.
2. Click **Share**, add Bob as _Can edit_ and Carol as _Can view_.
3. Log out and log in as **Carol**. The doc shows under **Shared with me** with a _View only_ badge, and the editor is read-only.
4. Log in as **Bob**. He can edit the same doc; the change shows up for Alice after a refresh.
5. On the home page, **Upload file** with a `.txt`, `.md` or `.docx`. It becomes a new editable document.

## Features

| Area           | What works                                                                                                                                                                                                                                                |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documents      | Create, rename (inline title), edit, delete (owner only), reopen. Autosaves 0.8 s after you stop typing; Ctrl/Cmd+S saves immediately.                                                                                                                    |
| Rich text      | Headings H1–H3, bold, italic, underline, strikethrough, bulleted and numbered lists, block quotes, undo/redo, keyboard shortcuts.                                                                                                                         |
| File upload    | **Supported: `.txt`, `.md`, `.docx` (max 5 MB).** Two flows: _Upload file_ on the home page creates a new document; _Insert file_ in the editor toolbar inserts the content at the cursor of the open doc. Other types are rejected with a clear message. |
| Sharing        | Every doc has one owner. The owner can share by user with **Can edit** or **Can view**, change roles, or revoke access. The home page separates **My documents** from **Shared with me**, and role badges are shown throughout.                           |
| Access control | Enforced on the server for every request. Users with no access get 404, so document IDs don't leak. Viewers can't save; only owners can share or delete.                                                                                                  |
| Persistence    | PostgreSQL. Content is stored as sanitized HTML, so formatting round-trips exactly.                                                                                                                                                                       |
| Safety         | Server-side HTML allowlist (no scripts or event handlers), input validation, size limits, and optimistic concurrency: a stale save returns 409, and the UI offers "Load their version" or "Keep mine" instead of silently overwriting.                    |

## Tech stack

- **Frontend:** React 19 + Vite, TipTap 3 (ProseMirror) editor, React Router
- **Backend:** Node 22, Express 5, `pg`, JWT auth (bcrypt-hashed seeded users), multer, mammoth (.docx), marked (.md), sanitize-html
- **Database:** PostgreSQL (Neon free tier in production)
- **Tests:** Vitest + Supertest against a real Postgres database

## Run locally

Prerequisites: Node 20+ and PostgreSQL 14+ running locally (or a free Neon database).

```bash
# 1. Create databases (one for the app, one for tests; tests wipe theirs)
createdb ajaia_docs
createdb ajaia_docs_test

# 2. Configure the server
cp server/.env.example server/.env
#   then edit DATABASE_URL / TEST_DATABASE_URL to match your Postgres user

# 3. Install dependencies
npm run install:all

# 4. Start the API (port 4000) and the web app (port 5173) in two terminals
npm run dev:server
npm run dev:client
```

Open http://localhost:5173. The schema and the demo users are created automatically when the server starts.

**Production-style run (single process):** `npm run build && npm start`, then open http://localhost:4000. Express serves the built React app.

## Tests

```bash
npm test        # needs TEST_DATABASE_URL in server/.env
```

There are 13 integration tests in `server/test/api.test.js` covering auth, create/rename/save/reopen with formatting preserved, XSS sanitization, validation, 409 conflict handling, sharing roles (owner/editor/viewer, revoke, owner-only actions, no-access returns 404), and file import for `.md`, `.docx`, `.txt` and invalid files.

**Browser smoke test:** `e2e/smoke.py` (Playwright) drives the full flow in headless Chrome: login, formatting, reload persistence, sharing, upload, viewer read-only, and editor edit. Instructions are at the top of the file.

## Deploy (free: Render + Neon)

1. Create a free Postgres database at [neon.tech](https://neon.tech) and copy its connection string.
2. Push this repo to GitHub. In Render, choose **New → Blueprint** and select the repo (it uses `render.yaml`).
3. When prompted, set `DATABASE_URL` to the Neon string. `JWT_SECRET` is generated for you.
4. The first deploy creates the tables and seeds the demo users.

Note: Render's free tier sleeps after about 15 minutes idle, so the first request can take about 30–50 s.

## Project structure

```
client/                 React app
  src/pages/            Login, DocList (owned vs shared), EditorPage
  src/components/       Toolbar, ShareDialog
  src/useAutosave.js    debounced, serialized saves with conflict handling
  src/api.js            fetch wrapper + error handling
server/
  src/schema.sql        tables: users, documents, document_shares
  src/db.js             pool, migrations, seed data
  src/routes/           auth.js, documents.js (CRUD, sharing, upload)
  src/lib/              auth (JWT), sanitize, importFile, errors
  test/api.test.js      integration tests
e2e/smoke.py            headless-browser test of the main flows
docs/screenshots/       screenshots of the main flows
```

See `ARCHITECTURE.md` for design decisions and `AI_WORKFLOW.md` for how AI tools were used.
