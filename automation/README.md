# Automation (n8n)

The Hub's automations ran in **n8n**. The workflows themselves are part of the confidential production system, so this folder **describes** how they worked instead of shipping them. Nothing here is importable, and no credentials or endpoints are included.

| Workflow | Trigger | What it does |
|---|---|---|
| [Submission intake + admin notification](admin-notification.md) | Webhook from the `submit` Lambda | Fetches the new submission from S3, stores it in the reporting database, and notifies the admin with a link to review it |
| [Weekly newsletter](weekly-newsletter.md) | Weekly schedule | Pulls the week's new resources through MCP, summarises them with an OpenAI node, and emails the newsletter |

## How AWS hands off to n8n

```mermaid
flowchart LR
  S["submit λ"] -- "POST signed webhook<br/>{event, id, type, bucket, key}" --> W["n8n Webhook"]
  R["review λ"] -- "submission.approved / rejected" --> W
  W -- "GetObject (read-only IAM user)" --> B[("S3")]
  W --> DB[("Reporting database")]
```

- **Pointer, not payload.** The webhook body contains the S3 bucket and key, never the submission itself. n8n fetches the object with a dedicated IAM user that can only `GetObject` under `submissions/` (`N8nReaderUser` in the SAM template).
- **Signed.** Each request carries `x-hub-signature-256: sha256=<HMAC of the raw body>` using a secret shared through AWS Secrets Manager. The n8n workflow recomputes it and drops anything that doesn't match.
- **Non-blocking.** If n8n is down, the submission is still saved; the Lambda logs the failed delivery. Because S3 is the source of truth, nothing is lost.

## Webhook payloads

```jsonc
// submission.created (from submit λ)
{ "event": "submission.created", "sentAt": "2026-09-02T14:05:01.120Z",
  "id": "8b373f33-…", "type": "tool", "bucket": "<bucket>", "key": "submissions/pending/8b373f33-….json",
  "submittedAt": "2026-09-02T14:05:00.000Z" }

// submission.approved (from review λ)
{ "event": "submission.approved", "sentAt": "…", "id": "8b373f33-…", "type": "tool",
  "key": "submissions/approved/8b373f33-….json", "tags": ["agentic-ai", "research"] }
```
