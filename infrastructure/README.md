# Infrastructure

`template.yaml` is an AWS SAM template for the whole backend: one S3 bucket, one REST API, five Lambda functions, per-function IAM, log groups and an IAM user for n8n's read access.

> **Not deployed from this repo.** The production system is confidential under the client contract; this template describes the rebuilt architecture and is checked with `cfn-lint`. Deploying it to your own AWS account works as described below.

## What it creates

| Resource | Notes |
|---|---|
| `SubmissionsBucket` | Private, encrypted, versioned, TLS-only bucket policy, old versions expire after 90 days |
| `HubApi` | REST API with stage throttling; admin routes require an API key (usage plan created automatically) |
| `EmbedFunction` | `GET /embed/{page}` serves the iframe apps with `frame-ancestors` limited to `CanvasOrigin` |
| `SubmitFunction` | `POST /submissions`, write-only access to `submissions/pending/*` |
| `ListFunction` | `GET /entries`, read-only access to `index/public.json` |
| `ReviewFunction` | Admin approve and reject (API key) |
| `ExportFunction` | Admin CSV/JSON export (API key) |
| `N8nReaderUser` | `s3:GetObject` on `submissions/*` only, for n8n to fetch new submissions |

All functions: Node.js 22, arm64, X-Ray tracing, 30-day log retention.

## Deploy to your own account (optional)

Prerequisites: AWS CLI with credentials, [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html).

```bash
# 1. (optional) shared secret for signing n8n webhooks
aws secretsmanager create-secret --name ai-teaching-hub/webhook-secret \
  --secret-string "$(openssl rand -hex 32)"

# 2. build and deploy
sam build  -t infrastructure/template.yaml
sam deploy --guided \
  --parameter-overrides CanvasOrigin=https://yourschool.instructure.com \
                        N8nWebhookUrl=https://your-n8n/webhook/ai-teaching-hub

# 3. admin API key value (id is in the stack outputs)
aws apigateway get-api-key --api-key <AdminApiKeyId> --include-value --query value --output text

# 4. paste-ready Canvas pages pointing at the deployed API
npm run build:canvas -- --course https://yourschool.instructure.com/courses/<id> --api <ApiBaseUrl>
```

Then, in Canvas: create each page, open the HTML editor (`</>`), and paste the matching file from `dist/canvas/`. Upload `frontend/assets/hfu-logo.png` to the course Files and replace the placeholder file id.

## Validate the template

```bash
pip install cfn-lint
cfn-lint infrastructure/template.yaml
```
