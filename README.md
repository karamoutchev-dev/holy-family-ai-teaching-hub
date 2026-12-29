# Holy Family University · AI Teaching Hub

**A Canvas LMS course that works like a website, backed by a serverless AWS API, where professors share how they actually use AI in teaching. 200+ faculty and staff, thousands of entries, and the data now informs the university's AI strategy.**

![AWS Lambda](https://img.shields.io/badge/AWS_Lambda-FF9900?logo=awslambda&logoColor=white)
![Amazon S3](https://img.shields.io/badge/Amazon_S3-569A31?logo=amazons3&logoColor=white)
![API Gateway](https://img.shields.io/badge/API_Gateway-FF4F8B?logo=amazonapigateway&logoColor=white)
![AWS SAM](https://img.shields.io/badge/AWS_SAM-232F3E?logo=amazonwebservices&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js_22-339933?logo=nodedotjs&logoColor=white)
![Canvas LMS](https://img.shields.io/badge/Canvas_LMS-E72429?logo=canvas&logoColor=white)
![n8n](https://img.shields.io/badge/n8n-EA4B71?logo=n8n&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI-412991?logo=openai&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-000000?logo=anthropic&logoColor=white)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
[![test](https://github.com/karamoutchev-dev/holy-family-ai-teaching-hub/actions/workflows/test.yml/badge.svg)](https://github.com/karamoutchev-dev/holy-family-ai-teaching-hub/actions/workflows/test.yml)

<p align="center">
  <img src="docs/screenshots/canvas-home.png" alt="AI Teaching Hub home page inside Canvas" width="640">
</p>

<p align="center">
  <img src="docs/screenshots/demo.gif" alt="Demo: browse the Research category, submit a tool, approve it as admin, and it appears live" width="720">
  <br><sub>Browse a category → submit a tool → an admin approves it → it's live. Recorded on the local build with fictional data.</sub>
</p>

> **About this repository.** The production system is confidential under the client contract, so this is a **clean-room rebuild** for portfolio purposes. The Canvas pages are the real ones, exported from the Hub's Canvas test course. The backend, infrastructure and automation docs were rewritten from scratch to the same architecture, and it all runs locally on fictional sample data. Client name and branding are used with permission as a case study.

---

## The problem

Universities can't ban AI, so the faculty have to get on board first. But professors were each figuring out AI on their own, and **nobody was collecting data on how professors actually use AI**: in class, in course prep, in lectures, and in grading and assignments.

## What it does

- **Brings AI know-how to where faculty already work.** The Hub is a Canvas course, so there's no new login and no new site. Custom HTML makes native Canvas pages feel like a website, with a shared nav bar, hero banner and card layout.
- **Catalogs AI tools** used by faculty, by technology (Generative AI & LLMs, Agentic AI, Computer Vision…) and by application (Content Generation, Research, Data Analysis…).
- **Collects first-hand "user notes"** on how AI was used *before, during and after* class, browsable by class type, purpose, school and teaching sequence.
- **Short submission forms** embedded in Canvas, credited to the contributor and reviewed by an administrator before going live.
- **Turns submissions into institutional data.** Webhooks feed n8n, which aggregates every entry, alerts the admin, and sends a weekly AI-written newsletter (MCP + OpenAI). An admin export feeds strategic planning.

<p align="center">
  <img src="docs/screenshots/canvas-ai-tools.png" alt="AI Tools index" width="420">
  <img src="docs/screenshots/canvas-ai-user-notes.png" alt="AI User Notes index" width="300">
</p>

## Architecture

```mermaid
flowchart LR
  subgraph Canvas["Canvas LMS"]
    P["43 custom HTML pages"]
  end
  subgraph AWS["AWS · serverless"]
    G["API Gateway"]
    E["embed λ"]
    S["submit λ"]
    L["list λ"]
    R["review λ 🔑"]
    X["export λ 🔑"]
    B[("Amazon S3")]
  end
  subgraph N8N["n8n"]
    W["Webhook"] --> DB[("Database")]
    DB --> A["Admin alert"]
    DB --> M["Weekly newsletter<br/>MCP → OpenAI"]
  end
  P -- iframe --> G
  G --> E & S & L & R & X
  S & L & R & X --> B
  S -- "signed webhook" --> W
  R -- "signed webhook" --> W
  W -- "fetch object" --> B
```

1. Canvas pages load small apps from the API in **iframes**: category listings and the two submission forms.
2. **`submit`** validates the form, writes the entry to **S3** as `pending`, and fires an HMAC-signed **webhook** to n8n carrying only the S3 key.
3. **n8n** fetches the object, aggregates it into a database, and **notifies the admin**, who approves it and assigns categories through **`review`**.
4. Approval rebuilds a public index in S3. **`list`** serves it to every category page in one read, with no emails exposed.
5. Weekly, n8n uses an **MCP** tool and an **OpenAI** node to summarise the new resources into a **newsletter**. **`export`** gives admins the full dataset as CSV.

More detail: [docs/architecture.md](docs/architecture.md) · [automation/](automation/) · [infrastructure/](infrastructure/) · [Faculty Guide (PDF)](docs/faculty-guide.pdf), the walkthrough delivered to faculty

## Key decisions

| Decision | Why |
|---|---|
| **Replaced EcoMap with my own AWS backend** | EcoMap was charging Holy Family **$5,000 a year** for the backend. The serverless rebuild does the same job (storage, listing, submissions) for pay-per-request pricing, with full control over the data and the UX. In code, the swap is visible: the 35 EcoMap iframes and 2 Google Forms in the Canvas export now point at `/embed/*`. |
| **Iframe embedding inside native Canvas pages** | Canvas strips `<script>` and `<style>`, so pages are inline-styled HTML and anything interactive runs in an iframe served by the API. Faculty stay inside Canvas with no separate login, and a `frame-ancestors` CSP lets only the university's Canvas embed the apps. |
| **Serverless (Lambda + S3)** | An audience of a few hundred faculty and staff doesn't justify an always-on server. With pay-per-request pricing there are no idle servers and nothing to patch, and S3 versioning makes every entry recoverable. |
| **Pointer webhooks to n8n** | The webhook carries `{bucket, key}`, not the submission. n8n reads S3 with a read-only IAM user, so contributor emails never land in webhook logs. |
| **Admin review before publishing** | Every entry is credited and reviewed. The public API never returns emails; only the API-key-protected export does. |

## The biggest challenge: a $5,000-a-year license

Nothing major broke during the build. The real problem was cost. Holy Family was paying EcoMap **$5,000 a year** for the backend behind the Hub's listings.

So I built a custom backend on AWS instead: S3 for storage, Lambda functions behind API Gateway for submitting, listing and exporting entries, and webhooks into n8n for the automations. The university no longer had to pay EcoMap's license. You can see the swap in this repo: every EcoMap iframe in the original Canvas export now points at the rebuilt `/embed/*` apps.

## Results

- **200+** professors, faculty and staff using the Hub
- **Thousands of entries** over about half a year
- The collected data now **feeds the university's strategic planning on AI in teaching**

## Run it locally

Requires Node.js 20+. No AWS account, no `npm install`.

```bash
git clone https://github.com/karamoutchev-dev/holy-family-ai-teaching-hub.git
cd holy-family-ai-teaching-hub
npm start
```

| Open | To |
|---|---|
| http://localhost:3000 | Click through all 43 Canvas pages with live embeds |
| http://localhost:3000/pages/add-a-tool.html | Submit a tool (any `@example.edu` email works locally) |
| http://localhost:3000/embed/admin | Approve it (API key: `local-dev-key`), then find it on its category page |

The dev server runs the real Lambda handlers behind an API Gateway-shaped router, uses a local folder instead of S3 (seeded from [`sample-data/`](sample-data/), all fictional), and prints webhook payloads to the console instead of calling n8n. Category listings are cached for 60 seconds, so if a newly approved entry doesn't show up on a page you just viewed, reload after a minute.

```bash
npm test       # 25 tests, Node's built-in runner, no dependencies
npm run seed   # reset local data
```

## Repository layout

```
frontend/          43 Canvas pages (from the Canvas export) + assets
backend/
  lambdas/         submit · list · review · export · embed (each with a README)
  shared/          validation, S3/local storage, webhook signing, taxonomy
infrastructure/    AWS SAM template (S3, API Gateway, Lambda, IAM) + deploy steps
automation/        how the n8n workflows worked (intake/admin alert, weekly MCP + OpenAI newsletter)
docs/              architecture, screenshots, Faculty Guide
sample-data/       fictional submissions for local dev
scripts/           local dev server, seeding, Canvas paste-ready build
tests/             unit + integration tests
```

## Credits

- **Dr. Don Goeltz**, Holy Family University: project partner. The Hub was his idea; he brought me in to bring it to life and led the project on the university side.
- **Me:** scoped and built it alone as systems engineer and full-stack developer, July–September 2026 (five-figure contract): Canvas front end, AWS backend, APIs, webhooks, n8n automations and MCP integration.

Holy Family University's name, logo and Canvas page designs appear with permission as a case study and remain the property of their respective owners.
