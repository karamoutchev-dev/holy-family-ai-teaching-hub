import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateSubmission, validateTags } from '../backend/shared/validation.mjs';
import { validNote, validTool } from './helpers.mjs';

test('accepts a complete tool submission and normalises email case', () => {
  const r = validateSubmission({ ...validTool, email: 'Jane.Example@Example.edu' });
  assert.equal(r.ok, true);
  assert.equal(r.value.email, 'jane.example@example.edu');
});

const opts = { institutionDomain: 'example.edu' };

test('accepts a note without the optional long description', () => {
  assert.equal(validateSubmission(validNote, opts).ok, true);
});

test('rejects unknown type', () => {
  assert.deepEqual(validateSubmission({ type: 'essay' }).ok, false);
});

test('reports every missing required field', () => {
  const r = validateSubmission({ type: 'tool' });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.errors).sort(), ['description', 'email', 'name', 'school', 'toolName', 'url']);
});

test('HFU email must use the institution domain', () => {
  const r = validateSubmission({ ...validNote, hfuEmail: 'sam@gmail.com' });
  assert.match(r.errors.hfuEmail, /@holyfamily\.edu/, 'defaults to the university domain');
  assert.equal(validateSubmission(validNote, opts).ok, true);
});

test('only http(s) links are accepted', () => {
  assert.equal(validateSubmission({ ...validTool, url: 'javascript:alert(1)' }).ok, false);
  assert.equal(validateSubmission({ ...validTool, url: 'not a url' }).ok, false);
});

test('school must be one of the four HFU schools', () => {
  assert.equal(validateSubmission({ ...validTool, school: 'law' }).ok, false);
});

test('enforces maximum lengths', () => {
  assert.equal(validateSubmission({ ...validTool, toolName: 'x'.repeat(121) }).ok, false);
});

test('tags must come from the right taxonomy', () => {
  assert.equal(validateTags('tool', ['agentic-ai', 'search']).ok, true);
  assert.equal(validateTags('tool', ['before-class']).ok, false); // note-only tag
  assert.equal(validateTags('note', []).ok, false);
  assert.deepEqual(validateTags('note', ['lab', 'lab']).value, ['lab']);
});
