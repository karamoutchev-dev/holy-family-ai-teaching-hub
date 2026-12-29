// Field rules mirror the two submission forms described in the Hub's Faculty Guide.
import { SCHOOLS, TYPES, tagsFor } from './taxonomy.mjs';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FIELDS = {
  tool: {
    email: { label: 'Email', required: true, max: 254, kind: 'email' },
    name: { label: 'Your Name', required: true, max: 120 },
    school: { label: 'School', required: true, kind: 'school' },
    toolName: { label: 'Name of Tool', required: true, max: 120 },
    description: { label: 'Short description', required: true, max: 2000 },
    url: { label: 'Link to tool', required: true, max: 500, kind: 'url' },
  },
  note: {
    email: { label: 'Email', required: true, max: 254, kind: 'email' },
    name: { label: 'Name', required: true, max: 120 },
    hfuEmail: { label: 'HFU Email', required: true, max: 254, kind: 'institutionEmail' },
    school: { label: 'School', required: true, kind: 'school' },
    shortDescription: { label: 'Short description', required: true, max: 600 },
    longDescription: { label: 'Longer description', required: false, max: 10000 },
    keywords: { label: 'Search terms or keywords', required: true, max: 300 },
  },
};

export function fieldsFor(type) {
  return FIELDS[type];
}

/**
 * Validate and normalise a raw submission.
 * @returns {{ ok: true, value: object } | { ok: false, errors: Record<string,string> }}
 */
export function validateSubmission(raw, { institutionDomain = 'holyfamily.edu' } = {}) {
  if (!raw || typeof raw !== 'object') return { ok: false, errors: { _: 'Body must be a JSON object' } };
  const type = raw.type;
  if (!TYPES.includes(type)) return { ok: false, errors: { type: 'type must be "tool" or "note"' } };

  const errors = {};
  const value = { type };
  for (const [key, rule] of Object.entries(FIELDS[type])) {
    const v = typeof raw[key] === 'string' ? raw[key].trim() : '';
    if (!v) {
      if (rule.required) errors[key] = `${rule.label} is required`;
      continue;
    }
    if (rule.max && v.length > rule.max) { errors[key] = `${rule.label} must be ${rule.max} characters or fewer`; continue; }
    if (rule.kind === 'email' && !EMAIL.test(v)) { errors[key] = `${rule.label} must be a valid email`; continue; }
    if (rule.kind === 'institutionEmail') {
      if (!EMAIL.test(v) || !v.toLowerCase().endsWith('@' + institutionDomain)) {
        errors[key] = `${rule.label} must be an @${institutionDomain} address`; continue;
      }
    }
    if (rule.kind === 'school' && !(v in SCHOOLS)) { errors[key] = `${rule.label} must be one of ${Object.keys(SCHOOLS).join(', ')}`; continue; }
    if (rule.kind === 'url') {
      let u;
      try { u = new URL(v); } catch { errors[key] = `${rule.label} must be a valid URL`; continue; }
      if (!['http:', 'https:'].includes(u.protocol)) { errors[key] = `${rule.label} must start with http(s)://`; continue; }
    }
    value[key] = rule.kind === 'email' || rule.kind === 'institutionEmail' ? v.toLowerCase() : v;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/** Validate tags an admin assigns on approval. */
export function validateTags(type, tags) {
  if (!Array.isArray(tags) || tags.length === 0) return { ok: false, error: 'Pick at least one category' };
  const allowed = tagsFor(type);
  const bad = tags.filter((t) => !(t in allowed));
  if (bad.length) return { ok: false, error: `Unknown categories: ${bad.join(', ')}` };
  return { ok: true, value: [...new Set(tags)] };
}
