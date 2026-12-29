// GET /admin/export?format=csv|json&status=approved|pending|rejected|all&since=YYYY-MM-DD
// Full dataset for strategic planning, including contributor emails (admin only, API key).
import { STATUSES } from '../../shared/entries.mjs';
import { json, query, text } from '../../shared/http.mjs';
import { storageFromEnv } from '../../shared/storage.mjs';
import { SCHOOLS } from '../../shared/taxonomy.mjs';

export const COLUMNS = [
  'id', 'type', 'status', 'submittedAt', 'approvedAt', 'name', 'email', 'hfuEmail', 'school', 'schoolName',
  'title', 'description', 'url', 'keywords', 'tags',
];

export function toRow(e) {
  return {
    id: e.id, type: e.type, status: e.status, submittedAt: e.submittedAt, approvedAt: e.approvedAt ?? '',
    name: e.name, email: e.email, hfuEmail: e.hfuEmail ?? '', school: e.school, schoolName: SCHOOLS[e.school] ?? '',
    title: e.type === 'tool' ? e.toolName : e.shortDescription,
    description: e.type === 'tool' ? e.description : (e.longDescription ?? ''),
    url: e.url ?? '', keywords: e.keywords ?? '', tags: (e.tags ?? []).join('; '),
  };
}

// RFC 4180 quoting, plus a guard against spreadsheet formula injection
// (a cell starting with = + - @ would otherwise execute in Excel / Sheets).
export function csvCell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows) {
  return [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => csvCell(r[c])).join(','))].join('\r\n') + '\r\n';
}

export function createHandler(deps = {}) {
  return async function handler(event) {
    const storage = deps.storage ?? storageFromEnv();
    const { format = 'csv', status = 'approved', since } = query(event);
    if (!['csv', 'json'].includes(format)) return json(400, { error: 'format must be csv or json' });
    const statuses = status === 'all' ? STATUSES : [status];
    if (!statuses.every((s) => STATUSES.includes(s))) return json(400, { error: 'invalid status' });
    if (since && Number.isNaN(Date.parse(since))) return json(400, { error: 'since must be a date (YYYY-MM-DD)' });

    const keys = (await Promise.all(statuses.map((s) => storage.list(`submissions/${s}/`)))).flat();
    const entries = [];
    for (let i = 0; i < keys.length; i += 25) { // bounded concurrency
      const batch = await Promise.all(keys.slice(i, i + 25).map((k) => storage.getJson(k)));
      entries.push(...batch.filter(Boolean).map((r) => r.data));
    }
    const rows = entries
      .filter((e) => !since || e.submittedAt >= new Date(since).toISOString())
      .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
      .map(toRow);

    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'json') return json(200, { count: rows.length, rows });
    return text(200, toCsv(rows), 'text/csv; charset=utf-8', {
      'content-disposition': `attachment; filename="ai-teaching-hub-export-${stamp}.csv"`,
      'cache-control': 'no-store',
    });
  };
}

export const handler = createHandler();
