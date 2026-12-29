# Workflow: submission intake + admin notification

**Trigger:** the `submission.created` webhook, sent by the `submit` Lambda every time a faculty member clicks Submit on Add a Tool or Add a User Note.

**Goal:** get every submission into the reporting database, and tell an administrator there's something to review.

```mermaid
flowchart LR
  A["Webhook<br/>POST /ai-teaching-hub"] --> B{"Signature valid?"}
  B -- no --> X["Respond 401, stop"]
  B -- yes --> C["Respond 200 immediately"]
  C --> D["AWS S3: Get object<br/>bucket + key from payload"]
  D --> E["Normalise fields<br/>(tool vs. note)"]
  E --> F[("Insert into<br/>reporting database")]
  F --> G["Notify admin<br/>title · type · school · contributor<br/>+ link to review"]
```

## Steps

1. **Webhook trigger** receives `{ event, id, type, bucket, key }`.
2. **Verify signature.** Recompute HMAC-SHA256 of the raw body with the shared secret and compare it with `x-hub-signature-256`. Reject on mismatch.
3. **Respond right away** so the Lambda isn't kept waiting. The rest runs asynchronously.
4. **Fetch the submission from S3** using the bucket and key. The S3 credential in n8n belongs to a read-only IAM user.
5. **Normalise.** Map tool fields (`toolName`, `description`, `url`) and note fields (`shortDescription`, `longDescription`, `keywords`) to common columns.
6. **Aggregate into the database.** One row per submission, keyed by `id`. Later `submission.approved` / `submission.rejected` webhooks update the same row's status and categories, so the database always matches S3.
7. **Notify the admin** with what was submitted and a link to the review screen, deep-linked to the entry: `/embed/admin?id=<id>`.

The aggregated database is what fed the university's reporting on how faculty use AI in teaching.

> Reconstructed from the project owner's description of the production workflow. Node names and the order of the normalisation steps are illustrative.
