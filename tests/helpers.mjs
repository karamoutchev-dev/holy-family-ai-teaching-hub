import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localStorage } from '../backend/shared/storage.mjs';

process.env.INSTITUTION_EMAIL_DOMAIN = 'example.edu'; // fictional fixtures use example.edu

export async function tempStorage(t) {
  const dir = await mkdtemp(join(tmpdir(), 'hub-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return localStorage({ dir });
}

export function fakeNotify() {
  const calls = [];
  const notify = async (event, data) => { calls.push({ event, data }); return { sent: true }; };
  return { notify, calls };
}

export const post = (body, extra = {}) => ({ httpMethod: 'POST', body: JSON.stringify(body), ...extra });
export const get = (query = null, extra = {}) => ({ httpMethod: 'GET', queryStringParameters: query, ...extra });

export const validTool = {
  type: 'tool', email: 'jane.example@example.edu', name: 'Dr. Jane Example', school: 'sas',
  toolName: 'ChatGPT', description: 'Drafts quiz questions.', url: 'https://chatgpt.com',
};
export const validNote = {
  type: 'note', email: 'sam@example.edu', name: 'Prof. Sam Placeholder', hfuEmail: 'sam.placeholder@example.edu', school: 'sbt',
  shortDescription: 'Used AI to run a debate.', keywords: 'debate',
};
