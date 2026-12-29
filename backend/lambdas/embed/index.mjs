// GET /embed/{page}   page = list | submit | admin
// Serves the small HTML apps that Canvas pages load in iframes. Serving them from the same
// API Gateway origin as the JSON endpoints means no CORS configuration is needed, and the
// frame-ancestors header lets only the university's Canvas domain embed them.
import { readFile } from 'node:fs/promises';
import { json, text } from '../../shared/http.mjs';
import { NOTE_TAGS, SCHOOLS, TOOL_TAGS } from '../../shared/taxonomy.mjs';

const PAGES = new Set(['list', 'submit', 'admin']);
const cache = new Map();
// One source of truth for categories and schools: injected into every view at serve time.
const TAXONOMY = JSON.stringify({ schools: SCHOOLS, toolTags: TOOL_TAGS, noteTags: NOTE_TAGS }).replace(/</g, '\\u003c');

async function view(page) {
  if (!cache.has(page)) {
    const html = await readFile(new URL(`./views/${page}.html`, import.meta.url), 'utf8');
    cache.set(page, html.replace('/*__TAXONOMY__*/{}', TAXONOMY));
  }
  return cache.get(page);
}

export async function handler(event) {
  const page = event.pathParameters?.page;
  if (!PAGES.has(page)) return json(404, { error: 'Not found' });
  const ancestors = process.env.FRAME_ANCESTORS ?? "'self' https://*.instructure.com";
  return text(200, await view(page), 'text/html; charset=utf-8', {
    'content-security-policy': `frame-ancestors ${ancestors}; default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'`,
    'cache-control': page === 'admin' ? 'no-store' : 'public, max-age=300',
  });
}
