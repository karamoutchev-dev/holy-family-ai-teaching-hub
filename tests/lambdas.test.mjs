import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INDEX_KEY, keyFor, updateIndex } from '../backend/shared/entries.mjs';
import { createHandler as createExport, csvCell } from '../backend/lambdas/export/index.mjs';
import { createHandler as createList } from '../backend/lambdas/list/index.mjs';
import { createHandler as createReview } from '../backend/lambdas/review/index.mjs';
import { createHandler as createSubmit } from '../backend/lambdas/submit/index.mjs';
import { handler as embed } from '../backend/lambdas/embed/index.mjs';
import { fakeNotify, get, post, tempStorage, validNote, validTool } from './helpers.mjs';

const fixedNow = () => new Date('2026-09-01T12:00:00Z');
let n = 0;
const nextId = () => `id-${++n}`;

async function setup(t) {
  const storage = await tempStorage(t);
  const hook = fakeNotify();
  const deps = { storage, notify: hook.notify, now: fixedNow, newId: nextId };
  return {
    storage, hook,
    submit: createSubmit(deps), list: createList(deps), review: createReview(deps), exp: createExport(deps),
  };
}

test('submit stores a pending entry in S3 layout and fires the n8n webhook with a pointer', async (t) => {
  const { storage, hook, submit } = await setup(t);
  const res = await submit(post(validTool));
  assert.equal(res.statusCode, 201);
  const { id } = JSON.parse(res.body);
  const saved = await storage.getJson(keyFor('pending', id));
  assert.equal(saved.data.toolName, 'ChatGPT');
  assert.equal(saved.data.status, 'pending');
  assert.equal(hook.calls[0].event, 'submission.created');
  assert.equal(hook.calls[0].data.key, `submissions/pending/${id}.json`);
  assert.equal(hook.calls[0].data.email, undefined, 'webhook must not carry personal data');
});

test('submit returns field errors as 422', async (t) => {
  const { submit } = await setup(t);
  const res = await submit(post({ type: 'tool', name: 'x' }));
  assert.equal(res.statusCode, 422);
  assert.ok(JSON.parse(res.body).fields.email);
});

test('submit rejects malformed JSON', async (t) => {
  const { submit } = await setup(t);
  assert.equal((await submit({ httpMethod: 'POST', body: '{nope' })).statusCode, 400);
});

test('honeypot submissions are accepted silently but never stored', async (t) => {
  const { storage, hook, submit } = await setup(t);
  const res = await submit(post({ ...validTool, website: 'spam.example' }));
  assert.equal(res.statusCode, 201);
  assert.deepEqual(await storage.list('submissions/'), []);
  assert.equal(hook.calls.length, 0);
});

test('a webhook failure does not fail the submission', async (t) => {
  const storage = await tempStorage(t);
  const submit = createSubmit({ storage, notify: async () => ({ sent: false, error: 'timeout' }), newId: nextId });
  const res = await submit(post(validTool));
  assert.equal(res.statusCode, 201);
  assert.equal(JSON.parse(res.body).webhookDelivered, false);
});

test('pending entries are not public; approval publishes them without emails', async (t) => {
  const { submit, list, review } = await setup(t);
  const { id } = JSON.parse((await submit(post(validNote))).body);
  assert.equal(JSON.parse((await list(get())).body).count, 0);

  const bad = await review(post({ tags: [] }, { pathParameters: { id, action: 'approve' } }));
  assert.equal(bad.statusCode, 422);

  const ok = await review(post({ tags: ['debate', 'during-class'] }, { pathParameters: { id, action: 'approve' } }));
  assert.equal(ok.statusCode, 200);

  const body = JSON.parse((await list(get({ type: 'note', tag: 'debate' }))).body);
  assert.equal(body.count, 1);
  assert.equal(body.entries[0].contributor, 'Prof. Sam Placeholder');
  assert.ok(!JSON.stringify(body).includes('@'), 'public listing must not contain email addresses');
});

test('list filters by type, tag, school and free text', async (t) => {
  const { submit, list, review } = await setup(t);
  for (const [body, tags] of [[validTool, ['search']], [{ ...validTool, toolName: 'Copilot', school: 'sbt' }, ['coding']], [validNote, ['lab']]]) {
    const { id } = JSON.parse((await submit(post(body))).body);
    await review(post({ tags }, { pathParameters: { id, action: 'approve' } }));
  }
  const count = async (q) => JSON.parse((await list(get(q))).body).count;
  assert.equal(await count({ type: 'all' }), 3);
  assert.equal(await count({ type: 'tool' }), 2);
  assert.equal(await count({ type: 'tool', tag: 'coding' }), 1);
  assert.equal(await count({ school: 'sbt' }), 2);
  assert.equal(await count({ q: 'copilot' }), 1);
  assert.equal((await list(get({ type: 'bogus' }))).statusCode, 400);
});

test('rejecting an approved entry removes it from the public index', async (t) => {
  const { submit, list, review, storage } = await setup(t);
  const { id } = JSON.parse((await submit(post(validTool))).body);
  await review(post({ tags: ['search'] }, { pathParameters: { id, action: 'approve' } }));
  await review(post({ reason: 'duplicate' }, { pathParameters: { id, action: 'reject' } }));
  assert.equal(JSON.parse((await list(get())).body).count, 0);
  assert.equal((await storage.getJson(keyFor('rejected', id))).data.rejectReason, 'duplicate');
  assert.equal(await storage.getJson(keyFor('approved', id)), null);
});

test('admin listing returns submissions by status', async (t) => {
  const { submit, review } = await setup(t);
  await submit(post(validTool));
  await submit(post(validNote));
  const res = JSON.parse((await review(get({ status: 'pending' }))).body);
  assert.equal(res.count, 2);
  assert.equal((await review(get({ status: 'deleted' }))).statusCode, 400);
});

test('concurrent index updates do not lose writes (ETag preconditions)', async (t) => {
  const storage = await tempStorage(t);
  await Promise.all(Array.from({ length: 8 }, (_, i) =>
    updateIndex(storage, (entries) => [...entries, { id: `e${i}` }], { retries: 20 })));
  const idx = await storage.getJson(INDEX_KEY);
  assert.equal(idx.data.entries.length, 8);
});

test('export produces CSV with emails, proper quoting and formula-injection guard', async (t) => {
  const { submit, review, exp } = await setup(t);
  const { id } = JSON.parse((await submit(post({ ...validTool, description: 'Says "hi", then\n=SUM(A1)' }))).body);
  await review(post({ tags: ['search'] }, { pathParameters: { id, action: 'approve' } }));
  const res = await exp(get({ format: 'csv' }));
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['content-type'], /text\/csv/);
  assert.ok(res.body.startsWith('id,type,status'));
  assert.ok(res.body.includes('jane.example@example.edu'));
  assert.ok(res.body.includes('"Says ""hi"", then\n=SUM(A1)"'));
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal((await exp(get({ format: 'xml' }))).statusCode, 400);
});

test('export can filter by date and status', async (t) => {
  const { submit, exp } = await setup(t);
  await submit(post(validTool));
  const all = JSON.parse((await exp(get({ format: 'json', status: 'all' }))).body);
  assert.equal(all.count, 1);
  const later = JSON.parse((await exp(get({ format: 'json', status: 'all', since: '2027-01-01' }))).body);
  assert.equal(later.count, 0);
});

test('embed serves known views with a frame-ancestors policy and injected taxonomy', async () => {
  const res = await embed({ pathParameters: { page: 'list' } });
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['content-security-policy'], /frame-ancestors/);
  assert.ok(res.body.includes('"agentic-ai":"Agentic AI"'));
  assert.ok(!res.body.includes('__TAXONOMY__'));
  assert.equal((await embed({ pathParameters: { page: '../secret' } })).statusCode, 404);
});
