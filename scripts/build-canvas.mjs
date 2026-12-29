// Produce paste-ready Canvas page bodies from frontend/pages.
// Canvas's Rich Content Editor keeps only the page body with inline styles, and links between
// pages need full course URLs, so this rewrites relative links and iframe sources to absolute ones.
//
//   npm run build:canvas -- --course https://<school>.instructure.com/courses/<id> \
//                           --api https://<api-id>.execute-api.<region>.amazonaws.com/prod
// Output: dist/canvas/<page>.html (one file per page; paste into the RCE's HTML editor).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { course: { type: 'string' }, api: { type: 'string' } } });
if (!values.course || !values.api) {
  console.error('Usage: npm run build:canvas -- --course <canvas course URL> --api <API base URL>');
  process.exit(1);
}
const course = values.course.replace(/\/$/, '');
const api = values.api.replace(/\/$/, '');
const pagesDir = new URL('../frontend/pages/', import.meta.url);
const outDir = new URL('../dist/canvas/', import.meta.url);
const { pages } = JSON.parse(await readFile(new URL('manifest.json', pagesDir), 'utf8'));
const slugByFile = Object.fromEntries(pages.map((p) => [p.file, p.canvasSlug]));

await mkdir(outDir, { recursive: true });
for (const p of pages) {
  const html = await readFile(new URL(p.file, pagesDir), 'utf8');
  let body = html.match(/<main class="canvas-page">\n?([\s\S]*?)\n?<\/main>/)[1];
  body = body.replace(/href="([a-z0-9-]+\.html)"/g, (_, f) => `href="${course}/pages/${slugByFile[f] ?? f.replace('.html', '')}"`);
  body = body.replace(/src="(\/embed\/[^"]+)"/g, (_, path) => `src="${api}${path}"`);
  body = body.replace(/src="\.\.\/assets\/([^"]+)"/g, (_, f) => `src="${course}/files/REPLACE_WITH_UPLOADED_FILE_ID/preview" data-local-asset="${f}"`);
  await writeFile(new URL(p.file, outDir), body + '\n');
}
console.log(`Wrote ${pages.length} Canvas page bodies to dist/canvas/`);
console.log('Upload frontend/assets/* to the course Files area and replace REPLACE_WITH_UPLOADED_FILE_ID with each file id.');
