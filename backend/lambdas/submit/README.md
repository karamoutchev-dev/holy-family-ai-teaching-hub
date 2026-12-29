# submit

`POST /submissions` · public

Receives the Add a Tool and Add a User Note forms from the iframe.

1. Rejects malformed JSON (400) and silently drops honeypot hits.
2. Validates fields against the same questions the original forms asked (see `shared/validation.mjs`). Errors come back per field as 422 so the form can highlight them.
3. Writes `submissions/pending/<uuid>.json` to S3 with `If-None-Match: *`, so an ID can never overwrite an existing entry.
4. Sends a `submission.created` webhook to n8n containing only `{ id, type, bucket, key }`, signed with HMAC-SHA256. n8n fetches the object from S3 itself.
5. Returns `201 { id, status: "pending" }`. A failed webhook is logged and never fails the submission.

**IAM:** `s3:PutObject` on `submissions/pending/*` only.

```bash
curl -X POST localhost:3000/submissions -H 'content-type: application/json' -d '{
  "type":"tool","email":"you@example.edu","name":"Dr. Example","school":"sas",
  "toolName":"ChatGPT","description":"Drafts quiz questions.","url":"https://chatgpt.com"}'
```
