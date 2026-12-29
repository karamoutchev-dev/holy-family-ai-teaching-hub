# list

`GET /entries?type=tool|note|all&tag=<category>&school=<code>&q=<text>` · public

Feeds every category page in Canvas. Reads a single object, `index/public.json`, which the review function rebuilds whenever an entry is approved or removed. Page loads stay at one S3 GET no matter how many entries exist.

- The public index never contains email addresses; `toPublic()` in `shared/entries.mjs` decides what is exposed.
- `Cache-Control: public, max-age=60`, so a new approval shows up within a minute.

**IAM:** `s3:GetObject` on `index/public.json` only.

```bash
curl 'localhost:3000/entries?type=tool&tag=agentic-ai'
```
