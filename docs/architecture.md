# Architecture

> This repository is a clean-room rebuild. The production system is confidential under the client contract; this document describes the same architecture as rebuilt here.

## Request flow

```mermaid
flowchart LR
  subgraph Canvas["Canvas LMS (holyfamily.instructure.com)"]
    P["43 custom HTML pages<br/>inline-styled, website-like nav"]
  end

  subgraph AWS["AWS (serverless)"]
    APIGW["API Gateway<br/>REST API + usage plan"]
    E["embed λ<br/>/embed/list · submit · admin"]
    S["submit λ<br/>POST /submissions"]
    L["list λ<br/>GET /entries"]
    R["review λ<br/>/admin/submissions/*"]
    X["export λ<br/>/admin/export"]
    B[("S3 bucket<br/>submissions/pending|approved|rejected<br/>index/public.json")]
  end

  subgraph N8N["n8n"]
    W["Webhook trigger"]
    DB[("Reporting database")]
    A["Admin notification"]
    NL["Weekly newsletter<br/>MCP + OpenAI node"]
  end

  P -- "iframe" --> APIGW
  APIGW --> E & S & L
  APIGW -- "x-api-key" --> R & X
  S -- "PutObject pending/" --> B
  L -- "GetObject index" --> B
  R -- "move + rebuild index" --> B
  X -- "List + Get" --> B
  S -- "signed webhook {bucket,key}" --> W
  R -- "approved / rejected webhook" --> W
  W -- "GetObject" --> B
  W --> DB --> A
  DB --> NL
```

## Submission lifecycle

```mermaid
sequenceDiagram
  autonumber
  actor F as Faculty member
  participant C as Canvas page (iframe)
  participant API as API Gateway + Lambda
  participant S3 as S3
  participant N as n8n
  actor Ad as Admin

  F->>C: Fills Add a Tool / Add a User Note
  C->>API: POST /submissions
  API->>S3: put submissions/pending/<id>.json
  API-->>N: webhook submission.created {bucket, key} (HMAC signed)
  API-->>C: 201 pending → "will be reviewed" message
  N->>S3: get object
  N->>N: store in reporting database
  N-->>Ad: notification with link to /embed/admin?id=<id>
  Ad->>API: POST /admin/submissions/<id>/approve {tags}
  API->>S3: move to approved/, rebuild index/public.json (If-Match)
  API-->>N: webhook submission.approved
  C->>API: GET /entries?type=tool&tag=...
  API->>S3: get index/public.json
  API-->>C: approved entries (no emails)
```

## Design notes

| Decision | Why |
|---|---|
| **Custom HTML inside native Canvas pages** | Faculty already work in Canvas, so there's no separate login and no new site to remember. Canvas strips `<style>` and `<script>`, so every page uses inline styles only. |
| **Iframes for anything dynamic** | Canvas pages can't run JavaScript. An iframe to an app served by the backend is the supported way to add interactivity. |
| **Embeds served by Lambda on the API's origin** | Same origin as the JSON endpoints means no CORS. A `frame-ancestors` CSP header limits embedding to the Canvas domain. |
| **S3 instead of a database for the source of truth** | Submissions are small JSON documents that are written once and rarely changed. S3 is durable and versioned, and costs nothing at rest at this scale. |
| **Pre-built public index** | Category pages read one object (`index/public.json`) instead of listing and fetching every entry. |
| **Optimistic concurrency on the index** | S3 conditional writes (`If-Match` ETag) with retries prevent lost updates when two admins approve at once. |
| **Webhook carries a pointer, not the data** | n8n fetches the object with its own read-only IAM user, so names and emails never appear in webhook logs. Payloads are HMAC-SHA256 signed. |
| **Admin routes behind API Gateway API keys + usage plan** | Simple, no user pool needed for a small admin team; throttled separately from public routes. |
| **Least-privilege IAM per function** | Each Lambda can touch only the S3 prefixes it needs (e.g. submit can only `PutObject` into `submissions/pending/`). |
| **Serverless** | A few hundred users doesn't justify an always-on server. Pay-per-request means no idle servers and nothing to patch. |

## S3 layout

```
submissions/
  pending/<uuid>.json     new, waiting for review
  approved/<uuid>.json    live in the Hub
  rejected/<uuid>.json    kept for the record
index/
  public.json             approved entries without emails (what Canvas reads)
```

## Data exposure

| Field | Public listing (`/entries`) | Admin review / export |
|---|---|---|
| Name (credit) | ✅ | ✅ |
| School, categories, content | ✅ | ✅ |
| Email / HFU email | ❌ | ✅ |
