# AI workflow note

> Draft. Edit the bracketed parts so it reflects your own review before submitting.

## Tools used
- **Claude (Anthropic)** as a pair programmer: scoping, scaffolding the Express API and React/TipTap client, writing the integration tests, and drafting the docs.
- [Add any others you used, e.g. Copilot or Cursor in your editor.]

## Where AI materially sped things up
- **Boilerplate and wiring:** Express routes, the error-handling middleware, the fetch wrapper, and Vite dev-proxy config.
- **Library APIs I'd otherwise look up:** TipTap 3 (`useEditorState` for toolbar state, StarterKit options), mammoth for .docx, and multer limits.
- **Test scaffolding:** the Supertest suite, including generating a real .docx in the test with the `docx` package instead of committing a binary fixture.
- **Docs:** first drafts of the README and architecture note.

## What I changed or rejected
- **Database choice:** the first plan was MongoDB (my usual stack). I switched to PostgreSQL because sharing is a relational users↔documents-with-role model, and it let the tests run against a real database instead of mocks.
- **Duplicate editor extension:** the initial setup installed `@tiptap/extension-underline` separately. TipTap 3's StarterKit already bundles Underline and Link, so the extra package was removed to avoid a duplicate-extension conflict.
- **Autosave logic:** the first version re-called the save function recursively after each request. The linter flagged it, and it was rewritten as a single loop that drains pending edits, keeps one request in flight, and stops on a conflict.
- **Title saving:** the first version compared the new title against the title the page loaded with, so renaming back to the original name wouldn't save. It now tracks the last saved title.
- **Stale-state pattern:** the doc page reset state inside an effect on navigation, which causes an extra render. It was replaced with state keyed by document ID.
- **Concurrency:** I rejected the "last write wins" default and added versioned saves with a 409 conflict and user choice, because two users editing a shared doc is the core scenario of this product.
- [Add anything you personally pushed back on while reviewing.]

## How I verified correctness, UX and reliability
- **13 API integration tests** against real Postgres, covering the risky paths: access control (404 for no access, 403 for wrong role), sharing and revoking, formatting round-trip, XSS stripping, 409 conflicts, and every upload type plus bad files.
- **Headless-browser run (`e2e/smoke.py`)** of the full flow as three different users, asserting the formatting survives a reload, the viewer's editor is non-editable, and errors show in the UI.
- **Visual review** of the screenshots in `docs/screenshots/` for layout and clarity.
- **Lint** (oxlint) and a production build on every change.
- [Add your own manual testing on the deployed URL.]
