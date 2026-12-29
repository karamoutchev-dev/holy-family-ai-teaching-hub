// POST /submissions
// Validates a tool or user-note submission, stores it in S3 as pending, then tells n8n.
import { randomUUID } from 'node:crypto';
import { keyFor } from '../../shared/entries.mjs';
import { json, log, parseJsonBody } from '../../shared/http.mjs';
import { storageFromEnv } from '../../shared/storage.mjs';
import { validateSubmission } from '../../shared/validation.mjs';
import { notify as sendWebhook } from '../../shared/webhook.mjs';

export function createHandler(deps = {}) {
  return async function handler(event) {
    const storage = deps.storage ?? storageFromEnv();
    const notify = deps.notify ?? sendWebhook;
    const now = deps.now ?? (() => new Date());
    const newId = deps.newId ?? randomUUID;

    const body = parseJsonBody(event);
    if (body === undefined) return json(400, { error: 'Body must be valid JSON' });

    // Honeypot: real users never see or fill this field; bots that fill every input do.
    if (body?.website) {
      log('info', 'honeypot triggered');
      return json(201, { id: null, status: 'pending' });
    }

    const result = validateSubmission(body, { institutionDomain: process.env.INSTITUTION_EMAIL_DOMAIN });
    if (!result.ok) return json(422, { error: 'Validation failed', fields: result.errors });

    const id = newId();
    const submittedAt = now().toISOString();
    const entry = { id, status: 'pending', submittedAt, ...result.value };
    const key = keyFor('pending', id);

    await storage.putJson(key, entry, { ifNoneMatch: '*' });
    log('info', 'submission stored', { id, type: entry.type, key });

    // n8n pulls the object from S3, writes it to the reporting database and alerts the admin.
    const hook = await notify('submission.created', {
      id, type: entry.type, bucket: process.env.SUBMISSIONS_BUCKET ?? 'local', key, submittedAt,
    });

    return json(201, { id, status: 'pending', webhookDelivered: hook.sent });
  };
}

export const handler = createHandler();
