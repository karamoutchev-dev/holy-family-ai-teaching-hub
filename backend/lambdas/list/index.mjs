// GET /entries?type=tool|note|all&tag=<category>&school=<code>&q=<text>
// Serves approved entries to the Canvas iframes from the pre-built public index.
import { INDEX_KEY } from '../../shared/entries.mjs';
import { json, query } from '../../shared/http.mjs';
import { storageFromEnv } from '../../shared/storage.mjs';

export function filterEntries(entries, { type = 'all', tag, school, q } = {}) {
  const needle = q?.trim().toLowerCase();
  return entries.filter((e) =>
    (type === 'all' || e.type === type) &&
    (!tag || e.tags.includes(tag)) &&
    (!school || e.school === school) &&
    (!needle || [e.title, e.description, e.keywords, e.contributor].some((f) => f?.toLowerCase().includes(needle))));
}

export function createHandler(deps = {}) {
  return async function handler(event) {
    const storage = deps.storage ?? storageFromEnv();
    const params = query(event);
    if (params.type && !['tool', 'note', 'all'].includes(params.type)) {
      return json(400, { error: 'type must be tool, note or all' });
    }
    const index = await storage.getJson(INDEX_KEY);
    const entries = filterEntries(index?.data.entries ?? [], params);
    // Short public cache: new approvals show up within a minute, repeat page loads are cheap.
    return json(200, { count: entries.length, entries }, { 'cache-control': 'public, max-age=60' });
  };
}

export const handler = createHandler();
