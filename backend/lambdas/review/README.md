# review

Admin only. API Gateway requires an `x-api-key` header on these routes.

| Route | What it does |
|---|---|
| `GET /admin/submissions?status=pending` | List submissions in a status folder |
| `POST /admin/submissions/{id}/approve` `{ "tags": [...] }` | Assign categories, move to `submissions/approved/`, add to the public index |
| `POST /admin/submissions/{id}/reject` `{ "reason": "..." }` | Move to `submissions/rejected/`, remove from the index if it was live |

Categories are assigned here, by an administrator, as they were in the original Hub; the submission forms don't ask for them.

The index update is a read-modify-write protected by an S3 conditional write (`If-Match: <etag>`) with retries, so two admins approving at the same moment can't drop each other's change.

Each action also sends a `submission.approved` / `submission.rejected` webhook so n8n's reporting database stays in sync.

**IAM:** Get/Put/Delete on `submissions/*` and `index/*`; ListBucket limited to the `submissions/` prefix.
