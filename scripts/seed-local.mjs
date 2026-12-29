// Load sample-data/submissions.json into the local storage folder and rebuild the public index.
// Usage: npm run seed            (DATA_DIR defaults to .local-data)
import { readFile, rm } from 'node:fs/promises';
import { INDEX_KEY, keyFor, toPublic } from '../backend/shared/entries.mjs';
import { localStorage } from '../backend/shared/storage.mjs';

export async function seed(dir = process.env.DATA_DIR ?? '.local-data') {
  const file = new URL('../sample-data/submissions.json', import.meta.url);
  const { submissions } = JSON.parse(await readFile(file, 'utf8'));
  await rm(dir, { recursive: true, force: true });
  const storage = localStorage({ dir });
  for (const s of submissions) await storage.putJson(keyFor(s.status, s.id), s);
  const entries = submissions.filter((s) => s.status === 'approved').map(toPublic)
    .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt));
  await storage.putJson(INDEX_KEY, { updatedAt: new Date().toISOString(), entries });
  return { total: submissions.length, approved: entries.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await seed();
  console.log(`Seeded ${r.total} sample submissions (${r.approved} approved) into ${process.env.DATA_DIR ?? '.local-data'}/`);
}
