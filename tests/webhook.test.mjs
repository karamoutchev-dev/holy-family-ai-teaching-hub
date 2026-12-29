import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { notify, sign } from '../backend/shared/webhook.mjs';

const quiet = { info() {}, warn() {} };

test('signs the exact body with HMAC-SHA256 so n8n can verify it', async () => {
  let seen;
  const fetchImpl = async (url, opts) => { seen = opts; return { ok: true, status: 200 }; };
  const r = await notify('submission.created', { id: 'a' }, { url: 'https://n8n.example/webhook/x', secret: 's3cret', fetchImpl, log: quiet });
  assert.equal(r.sent, true);
  const expected = 'sha256=' + createHmac('sha256', 's3cret').update(seen.body).digest('hex');
  assert.equal(seen.headers['x-hub-signature-256'], expected);
  assert.equal(sign(seen.body, 's3cret'), expected);
  assert.equal(JSON.parse(seen.body).event, 'submission.created');
});

test('skips cleanly when no webhook URL is configured', async () => {
  assert.deepEqual(await notify('x', {}, { url: '', log: quiet }), { sent: false });
});

test('network errors are reported, not thrown', async () => {
  const fetchImpl = async () => { throw new Error('ECONNREFUSED'); };
  const r = await notify('x', {}, { url: 'https://n8n.example', fetchImpl, log: quiet });
  assert.equal(r.sent, false);
  assert.match(r.error, /ECONNREFUSED/);
});
