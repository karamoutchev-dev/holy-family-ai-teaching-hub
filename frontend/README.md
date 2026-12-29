# Frontend: Canvas pages

The 43 pages that make up the AI Teaching Hub course in Canvas, exported from the Hub's Canvas **test** course as an IMS Common Cartridge (`.imscc`). Only the Hub's own pages are included; the export's leftover Canvas course-template pages (Zoom, Turnitin, library and so on) are not.

```
pages/        43 pages + manifest.json (title, Canvas slug, published state, which embed each page loads)
assets/       hfu-logo.png (metadata stripped) and canvas-shim.css (local preview only)
```

## Making Canvas behave like a website

Canvas pages accept HTML but strip `<style>`, `<script>` and most attributes, so every page is built from:

- **Inline styles only.** Gradients, rounded cards, a sticky-looking nav bar and a hero banner, all written as `style="…"`.
- **Tables for layout.** The Rich Content Editor preserves them reliably, unlike flexbox or grid in a `<style>` block.
- **A shared nav bar** at the top of every page, with the current page highlighted, so faculty move around the course like a site instead of through the Modules list.
- **Iframes for everything dynamic.** Category pages embed `/embed/list?...` and the two forms embed `/embed/submit?...`, both served by the backend.

## Page map

| Group | Pages | Embed |
|---|---|---|
| Core | Home, Start Here / AI Background, Getting Started, Proper Use of AI | none |
| AI Tools | AI Tools index + 12 category pages (By Technology, By Application) | `/embed/list?type=tool&tag=…` |
| AI User Notes | AI User Notes index + 18 category pages (Class Type, Purpose, Sequence) + 4 school pages | `/embed/list?type=note&tag=…` / `&school=…` |
| Contribute | Add a Tool, Add a User Note | `/embed/submit?type=tool\|note` |
| Database | All Tools / User Notes Database (unpublished in Canvas) | `/embed/list?type=all` |

## What changed from the export

- Canvas `$WIKI_REFERENCE$` links became relative links (`ai-tools.html`); `data-api-*` attributes were removed.
- The EcoMap iframes (35) and Google Forms iframes (2) now point at the rebuilt embeds. That swap is the EcoMap-to-AWS migration.
- The one image now comes from `assets/` instead of the course Files area.
- Each page is wrapped in a minimal HTML document so it can be previewed locally. The original page body is everything inside `<main class="canvas-page">`.

Run `npm start` to click through them locally, or `npm run build:canvas` to produce paste-ready Canvas versions (see `infrastructure/README.md`).
