// Outbound webhook to n8n. The payload is a pointer (bucket + key), not the submission
// itself: n8n fetches the object from S3 with its own read-only credentials, which keeps
// contributor emails out of webhook logs.
import { createHmac } from 'node:crypto';

export function sign(body, secret) {
  return 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
}

/**
 * Fire-and-report: a failed webhook never fails the user's submission.
 * @returns {Promise<{ sent: boolean, status?: number, error?: string }>}
 */
export async function notify(event, data, {
  url = process.env.N8N_WEBHOOK_URL,
  secret = process.env.WEBHOOK_SECRET,
  fetchImpl = globalThis.fetch,
  timeoutMs = 3000,
  log = console,
} = {}) {
  const body = JSON.stringify({ event, sentAt: new Date().toISOString(), ...data });
  if (!url) {
    log.info?.(`[webhook] N8N_WEBHOOK_URL not set, skipping ${event}`, body);
    return { sent: false };
  }
  const headers = { 'content-type': 'application/json' };
  if (secret) headers['x-hub-signature-256'] = sign(body, secret);
  try {
    const res = await fetchImpl(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) log.warn?.(`[webhook] ${event} -> HTTP ${res.status}`);
    return { sent: res.ok, status: res.status };
  } catch (err) {
    log.warn?.(`[webhook] ${event} failed: ${err.message}`);
    return { sent: false, error: err.message };
  }
}
