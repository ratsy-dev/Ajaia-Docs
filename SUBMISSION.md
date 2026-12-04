# Submission: Ajaia Full Stack Product Engineer

**Candidate:** Raghvendra Nayak
**Live app:** [https://ajaia-docs-nz5l.onrender.com](https://ajaia-docs-nz5l.onrender.com) (free tier: first load may take ~30–50 s)

**Walkthrough video:** [https://drive.google.com/file/d/1DcIXeval_u_XosUxb7j4aeZ6qlSoNftm/view?usp=sharing]

**Login:** `alice@ajaia.test`, `bob@ajaia.test`, `carol@ajaia.test`; password `password123` (one-click buttons on the login page)

## What's included

| Item                       | Location                                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------------- |
| Source code                | `client/` (React + TipTap), `server/` (Express + Postgres)                                |
| Setup and run instructions | `README.md`                                                                               |
| Architecture note          | `ARCHITECTURE.md`                                                                         |
| AI workflow note           | `AI_WORKFLOW.md`                                                                          |
| Automated tests            | `server/test/api.test.js` (13 API integration tests), `e2e/smoke.py` (browser smoke test) |
| Deployment config          | `render.yaml` (Render + Neon Postgres, both free)                                         |
| Walkthrough video link     | `VIDEO_URL.txt`                                                                           |
| Screenshots                | `docs/screenshots/`                                                                       |
| This file                  | `SUBMISSION.md`                                                                           |

## What's working end to end

- Create, rename, edit, autosave, reopen and delete documents
- Rich text: H1–H3, bold, italic, underline, strikethrough, bulleted and numbered lists, quotes, undo/redo
- Upload `.txt`, `.md` or `.docx` as a new document, or insert it into the open document
- Sharing with owner, editor and viewer roles; owned and shared docs separated in the UI; role changes and revoke
- Postgres persistence; formatting is preserved across refresh
- Server-side validation, HTML sanitization, and save-conflict detection with user resolution
- Stretch: role-based permissions (editor vs viewer) beyond basic access

## What's incomplete or intentionally out of scope

- No real-time co-editing or presence (conflicts are detected and resolved instead)
- No sign-up flow (seeded users only); you can only share with existing users
- No PDF import, image embeds, comments or version history

## Next with another 2–4 hours

1. Version history with restore
2. Presence indicator ("Bob is viewing") via SSE
3. Export to Markdown/PDF
4. Run the browser smoke test in CI; code-split the editor bundle
