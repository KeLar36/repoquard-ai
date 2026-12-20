# RepoGuard AI

Autonomous GitHub Pull Request review agent with RAG codebase context, background job processing, step-by-step execution tracing, and a React observability dashboard.

![RepoGuard AI Dashboard](./docs/dashboard.png)

## Architecture

```text
GitHub PR Webhook
       │
       ▼
Fastify API (Zod validation + rawBody HMAC check)
       │
       ▼
Redis / BullMQ Queue ──► Agent Worker (3-Step Pipeline)
                           1. diff_parser   — parse & filter changed files
                           2. rag_retriever — Qdrant semantic search (deduplicated by filePath)
                           3. llm_reviewer  — Gemini structured JSON review + prompt-injection guard
       │
       ├──► GitHub PR Comment
       └──► PostgreSQL (AgentRun + TraceStep) ──► React Admin Dashboard
```

## Key Features

- **Webhook-driven PR reviews** via Fastify, `fastify-raw-body` HMAC verification, and BullMQ background workers with `deliveryId` idempotency.
- **RAG context retrieval** using Qdrant with cosine similarity thresholding and `filePath` deduplication.
- **End-to-end observability** via `AgentRun` and `TraceStep` stored in PostgreSQL with composite indexes, server-side `groupBy` token aggregation, and adaptive pagination (20 / 10 / 5 items).
- **Trace Inspector UI** built with React, Tailwind CSS, and TanStack Query featuring per-step latency waterfalls, formatted views (`diff_parser`, `rag_retriever`, `llm_reviewer`), and raw JSON inspection.
- **Type-safe API & config** validated end-to-end with Zod schemas (`fastify-type-provider-zod`) and fail-fast environment validation (`server/src/config/env.ts`).

## Tech Stack

- **Backend:** Node.js, Fastify, TypeScript, Zod, Prisma, BullMQ
- **AI / RAG:** Google Gemini (review & embeddings), Qdrant
- **Databases & Queues:** PostgreSQL, Redis, Qdrant
- **Frontend:** React, Vite, Tailwind CSS, TanStack Query, Axios, Lucide Icons

## Local Setup

1. Clone the repository and copy the environment template:
   ```bash
   cp server/.env.example server/.env
   ```
   Fill in your GitHub App credentials and `GEMINI_API_KEY`.

2. Start infrastructure services (PostgreSQL, Redis, Qdrant):
   ```bash
   docker compose up -d
   ```

3. Run database migrations and start the backend:
   ```bash
   cd server
   npm install
   npx prisma migrate dev
   npm run dev
   ```

4. Start the admin dashboard:
   ```bash
   cd ../client
   npm install
   npm run dev
   ```

## Demo Repository

Tested against [`KeLar36/documind-ai`](https://github.com/KeLar36/documind-ai).

## Roadmap

- [ ] Automatic Qdrant re-indexing on `push` to `main`
- [ ] Inline PR review comments on specific diff lines
- [ ] Automated GitHub Issue Triage (`issues.opened`)
- [ ] Migration of the linear 3-step pipeline to LangGraph with conditional routing