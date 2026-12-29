// S3 layout
//   submissions/pending/<id>.json    new submissions waiting for admin review
//   submissions/approved/<id>.json   live entries
//   submissions/rejected/<id>.json   kept for the record, never shown
//   index/public.json                pre-built list of approved entries, without emails
//
// The Canvas pages only ever read index/public.json, so a page load is a single S3 GET
// no matter how many entries exist, and contributor emails never leave the admin side.
import { PreconditionFailed } from './storage.mjs';

export const STATUSES = ['pending', 'approved', 'rejected'];
export const INDEX_KEY = 'index/public.json';
export const keyFor = (status, id) => `submissions/${status}/${id}.json`;

/** What the public listing is allowed to see. Emails are deliberately left out. */
export function toPublic(entry) {
  const base = {
    id: entry.id, type: entry.type, school: entry.school, tags: entry.tags ?? [],
    contributor: entry.name, approvedAt: entry.approvedAt,
  };
  return entry.type === 'tool'
    ? { ...base, title: entry.toolName, description: entry.description, url: entry.url }
    : { ...base, title: entry.shortDescription, description: entry.longDescription ?? '', keywords: entry.keywords };
}

/**
 * Read-modify-write the public index with an ETag precondition, retrying on conflict,
 * so two admins approving at the same moment can't overwrite each other's change.
 */
export async function updateIndex(storage, mutate, { retries = 5 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const current = await storage.getJson(INDEX_KEY);
    const entries = current?.data.entries ?? [];
    const next = { updatedAt: new Date().toISOString(), entries: mutate([...entries]) };
    try {
      await storage.putJson(INDEX_KEY, next, current ? { ifMatch: current.etag } : { ifNoneMatch: '*' });
      return next;
    } catch (err) {
      if (!(err instanceof PreconditionFailed) || attempt === retries) throw err;
    }
  }
}

export function upsertPublic(entries, entry) {
  const pub = toPublic(entry);
  const i = entries.findIndex((e) => e.id === entry.id);
  if (i >= 0) entries[i] = pub; else entries.push(pub);
  return entries.sort((a, b) => (b.approvedAt ?? '').localeCompare(a.approvedAt ?? ''));
}

export const removePublic = (entries, id) => entries.filter((e) => e.id !== id);

/** Find an entry in any status folder. */
export async function findEntry(storage, id) {
  for (const status of STATUSES) {
    const hit = await storage.getJson(keyFor(status, id));
    if (hit) return { status, entry: hit.data };
  }
  return null;
}
