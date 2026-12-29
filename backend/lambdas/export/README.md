# export

`GET /admin/export?format=csv|json&status=approved|pending|rejected|all&since=YYYY-MM-DD` · admin only (API key)

Full dataset for the university's strategic planning on AI in teaching. Unlike the public listing, this includes contributor names, emails and school, so it sits behind the admin API key.

- Reads objects with bounded concurrency (25 at a time).
- CSV follows RFC 4180 quoting, and any cell starting with `= + - @` is prefixed with `'` to block spreadsheet formula injection when the file is opened in Excel or Google Sheets.

**IAM:** `s3:GetObject` on `submissions/*`; ListBucket limited to `submissions/`.

```bash
curl -H 'x-api-key: local-dev-key' 'localhost:3000/admin/export?status=all' -o export.csv
```
