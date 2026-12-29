# embed

`GET /embed/{page}` · public · `page` = `list` | `submit` | `admin`

Serves the three small HTML apps that the Canvas pages load in iframes (they replaced the EcoMap embeds and the Google Forms):

| View | Used by |
|---|---|
| `views/list.html` | The 35 category, school and sequence pages, e.g. `/embed/list?type=tool&tag=agentic-ai` |
| `views/submit.html` | Add a Tool / Add a User Note, `/embed/submit?type=tool\|note` |
| `views/admin.html` | Review queue for administrators (calls the API-key routes) |

Why a Lambda instead of a static bucket:

- **Same origin as the API.** The views call `../entries` and `../submissions` on the same API Gateway host, so there is no CORS to configure.
- **`Content-Security-Policy: frame-ancestors`** is set from the `CanvasOrigin` parameter, so only the university's Canvas can embed the pages.
- **One source of truth for categories.** `shared/taxonomy.mjs` is injected into each view at serve time.

All user content is rendered with `textContent`, never `innerHTML`, and links are limited to `http(s)`.

**IAM:** none beyond basic logging.
