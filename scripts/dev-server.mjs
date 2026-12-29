// Local stand-in for API Gateway + Lambda + S3. Zero dependencies.
// Routes requests to the real Lambda handlers with API Gateway-shaped events, stores data in
// a local folder instead of S3, and serves the Canvas pages so the whole Hub can be clicked through.
//
//   npm start      -> http://localhost:3000
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

// Minimal .env loader (no dotenv dependency). Real environment variables win.
if (existsSync(join(root, '.env'))) {
  for (const line of readFileSync(join(root, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || m[1] in process.env) continue;
    // "quoted value" -> unquoted; unquoted value -> drop trailing "  # comment"
    process.env[m[1]] = /^(['"]).*\1$/.test(m[2]) ? m[2].slice(1, -1) : m[2].replace(/\s+#.*$/, '');
  }
}
process.env.STORAGE_DRIVER ??= 'local';
process.env.DATA_DIR ??= join(root, '.local-data');
process.env.INSTITUTION_EMAIL_DOMAIN ??= 'example.edu';   // sample data uses example.edu
process.env.FRAME_ANCESTORS ??= "'self'";
const ADMIN_KEY = process.env.ADMIN_API_KEY || 'local-dev-key';
const PORT = Number(process.env.PORT || 3000);

const { seed } = await import('./seed-local.mjs');
if (!existsSync(join(process.env.DATA_DIR, 'index', 'public.json'))) {
  const r = await seed(process.env.DATA_DIR);
  console.log(`First run: seeded ${r.total} fictional sample submissions.`);
}

const lambdas = {
  submit: (await import('../backend/lambdas/submit/index.mjs')).handler,
  list: (await import('../backend/lambdas/list/index.mjs')).handler,
  review: (await import('../backend/lambdas/review/index.mjs')).handler,
  export: (await import('../backend/lambdas/export/index.mjs')).handler,
  embed: (await import('../backend/lambdas/embed/index.mjs')).handler,
};

// Mirrors the API defined in infrastructure/template.yaml.
const routes = [
  { method: 'GET', re: /^\/embed\/(?<page>[a-z]+)$/, fn: 'embed' },
  { method: 'POST', re: /^\/submissions$/, fn: 'submit' },
  { method: 'GET', re: /^\/entries$/, fn: 'list' },
  { method: 'GET', re: /^\/admin\/submissions$/, fn: 'review', admin: true },
  { method: 'POST', re: /^\/admin\/submissions\/(?<id>[^/]+)\/(?<action>approve|reject)$/, fn: 'review', admin: true },
  { method: 'GET', re: /^\/admin\/export$/, fn: 'export', admin: true },
];

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return chunks.length ? Buffer.concat(chunks).toString('utf8') : null;
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname === '/') { res.writeHead(302, { location: '/pages/home.html' }); return res.end(); }

    const route = routes.find((r) => r.method === req.method && r.re.test(url.pathname));
    if (route) {
      // API Gateway API-key check for admin routes.
      if (route.admin && req.headers['x-api-key'] !== ADMIN_KEY) {
        res.writeHead(403, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ message: 'Forbidden' }));
      }
      const event = {
        httpMethod: req.method, path: url.pathname, headers: req.headers,
        pathParameters: url.pathname.match(route.re).groups ?? null,
        queryStringParameters: url.searchParams.size ? Object.fromEntries(url.searchParams) : null,
        body: await readBody(req), isBase64Encoded: false,
      };
      const out = await lambdas[route.fn](event);
      res.writeHead(out.statusCode, out.headers);
      res.end(out.body);
      console.log(`${req.method} ${url.pathname}${url.search} -> ${out.statusCode}  [${route.fn} lambda]`);
      return;
    }

    // Static Canvas pages and assets.
    const m = url.pathname.match(/^\/(pages|assets)\/(.+)$/);
    if (req.method === 'GET' && m) {
      const file = normalize(join(root, 'frontend', m[1], decodeURIComponent(m[2])));
      if (!file.startsWith(join(root, 'frontend'))) throw Object.assign(new Error('bad path'), { code: 'ENOENT' });
      const data = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
      return res.end(data);
    }
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found');
  } catch (err) {
    if (err.code === 'ENOENT') { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
    console.error(err);
    res.writeHead(500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'Internal error' }));
  }
}).listen(PORT, () => {
  console.log(`\nAI Teaching Hub (local) running at http://localhost:${PORT}`);
  console.log(`  Canvas pages:  http://localhost:${PORT}/pages/home.html`);
  console.log(`  Admin review:  http://localhost:${PORT}/embed/admin   (API key: ${ADMIN_KEY})`);
  console.log(`  Webhooks:      ${process.env.N8N_WEBHOOK_URL ? 'sent to ' + process.env.N8N_WEBHOOK_URL : 'logged to this console (N8N_WEBHOOK_URL not set)'}\n`);
});
