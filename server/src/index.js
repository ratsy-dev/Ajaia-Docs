import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPool, migrate, seed } from './db.js';
import { createApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 4000;

const pool = createPool();
await migrate(pool);
await seed(pool);

const app = createApp(pool, { clientDist: path.resolve(__dirname, '../../client/dist') });
app.listen(port, () => console.log(`Ajaia Docs API listening on http://localhost:${port}`));
