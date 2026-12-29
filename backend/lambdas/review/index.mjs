// Admin review (API key required at API Gateway)
//   GET  /admin/submissions?status=pending|approved|rejected
//   POST /admin/submissions/{id}/approve   body: { "tags": ["agentic-ai", ...] }
//   POST /admin/submissions/{id}/reject    body: { "reason": "optional" }
// Approving moves the object to submissions/approved/ and adds it to the public index.
import { STATUSES, findEntry, keyFor, removePublic, updateIndex, upsertPublic } from '../../shared/entries.mjs';
import { json, log, parseJsonBody, query } from '../../shared/http.mjs';
import { storageFromEnv } from '../../shared/storage.mjs';
import { validateTags } from '../../shared/validation.mjs';
import { notify as sendWebhook } from '../../shared/webhook.mjs';

async function move(storage, entry, from, to) {
  await storage.putJson(keyFor(to, entry.id), entry);
  if (from !== to) await storage.delete(keyFor(from, entry.id));
}

export function createHandler(deps = {}) {
  return async function handler(event) {
    const storage = deps.storage ?? storageFromEnv();
    const notify = deps.notify ?? sendWebhook;
    const now = deps.now ?? (() => new Date());

    if (event.httpMethod === 'GET') {
      const status = query(event).status ?? 'pending';
      if (!STATUSES.includes(status)) return json(400, { error: `status must be one of ${STATUSES.join(', ')}` });
      const keys = await storage.list(`submissions/${status}/`);
      const items = (await Promise.all(keys.map((k) => storage.getJson(k)))).filter(Boolean).map((r) => r.data);
      items.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
      return json(200, { status, count: items.length, items });
    }

    const id = event.pathParameters?.id;
    const action = event.pathParameters?.action;
    if (!id || !['approve', 'reject'].includes(action)) return json(404, { error: 'Not found' });

    const found = await findEntry(storage, id);
    if (!found) return json(404, { error: 'Submission not found' });
    const body = parseJsonBody(event) ?? {};
    const { status: from, entry } = found;
    const reviewedAt = now().toISOString();

    if (action === 'approve') {
      const tags = validateTags(entry.type, body.tags);
      if (!tags.ok) return json(422, { error: tags.error });
      const updated = { ...entry, status: 'approved', tags: tags.value, approvedAt: entry.approvedAt ?? reviewedAt, reviewedAt };
      await move(storage, updated, from, 'approved');
      await updateIndex(storage, (entries) => upsertPublic(entries, updated));
      log('info', 'submission approved', { id, from });
      await notify('submission.approved', { id, type: entry.type, key: keyFor('approved', id), tags: tags.value });
      return json(200, { id, status: 'approved', tags: tags.value });
    }

    const updated = { ...entry, status: 'rejected', reviewedAt, rejectReason: body.reason?.slice(0, 500) };
    await move(storage, updated, from, 'rejected');
    if (from === 'approved') await updateIndex(storage, (entries) => removePublic(entries, id));
    log('info', 'submission rejected', { id, from });
    await notify('submission.rejected', { id, type: entry.type, key: keyFor('rejected', id) });
    return json(200, { id, status: 'rejected' });
  };
}

export const handler = createHandler();
