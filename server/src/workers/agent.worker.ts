import { Worker, Job } from "bullmq";
import { FastifyInstance } from "fastify";
import { Redis } from "ioredis";
import { AGENT_QUEUE_NAME, AgentJobPayload } from "../plugins/queue.js";
import {
  getPullRequestFiles,
  postPullRequestReview,
} from "../services/github.service.js";
import { embedText } from "../services/embedding.service.js";
import {
  searchSimilarCode,
  type CodeSearchHit,
} from "../services/qdrant.service.js";

function buildSearchQuery(
  files: Array<{ filename: string; patch?: string }>,
  maxChars = 1800,
): string {
  const parts = files.map((f) => {
    const patchPreview = (f.patch ?? "").slice(0, 200).trim();
    return patchPreview ? `File: ${f.filename}\n${patchPreview}` : `File: ${f.filename}`;
  });
  return parts.join("\n\n").slice(0, maxChars);
}

export function startAgentWorker(app: FastifyInstance) {
  const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

  const workerConnection = new Redis(redisUrl, {
    maxRetriesPerRequest: null,
  });

  const worker = new Worker<AgentJobPayload>(
    AGENT_QUEUE_NAME,
    async (job: Job<AgentJobPayload>) => {
      const { runId } = job.data;
      const startedAt = Date.now();

      app.log.info({ jobId: job.id, runId }, "Worker picked up agent run");

      const run = await app.prisma.agentRun.update({
        where: { id: runId },
        data: { status: "RUNNING" },
        include: { repository: true },
      });

      // --- Крок 1: diff_parser ---
      const diffStart = Date.now();
      const files = await getPullRequestFiles({
        installationId: run.repository.installationId,
        owner: run.repository.owner,
        repo: run.repository.name,
        pullNumber: run.targetNumber,
      });

      await app.prisma.traceStep.create({
        data: {
          runId: run.id,
          nodeName: "diff_parser",
          stepOrder: 1,
          inputData: {
            repo: run.repository.fullName,
            pullNumber: run.targetNumber,
            commitSha: run.commitSha,
          },
          outputData: {
            changedFilesCount: files.length,
            files: files.map((f) => ({
              filename: f.filename,
              status: f.status,
              additions: f.additions,
              deletions: f.deletions,
              patch: f.patch ?? null,
            })),
          },
          tokensUsed: 0,
          latencyMs: Date.now() - diffStart,
        },
      });

      // --- Крок 2: rag_retriever ---
      const ragStart = Date.now();
      const queryText = buildSearchQuery(files);
      let relatedChunks: CodeSearchHit[] = [];
      let ragError: string | null = null;

      if (queryText.trim().length > 0) {
        try {
          const queryVector = await embedText(queryText);
          relatedChunks = await searchSimilarCode({
            repoFullName: run.repository.fullName,
            queryVector,
            limit: 5,
            scoreThreshold: 0.5,
          });
        } catch (err) {
          ragError = err instanceof Error ? err.message : String(err);
          app.log.warn(
            { jobId: job.id, runId, err: ragError },
            "RAG retrieval failed, continuing without repo context",
          );
        }
      }

      await app.prisma.traceStep.create({
        data: {
          runId: run.id,
          nodeName: "rag_retriever",
          stepOrder: 2,
          inputData: {
            repoFullName: run.repository.fullName,
            queryPreview: queryText.slice(0, 500),
          },
          outputData: {
            chunksFound: relatedChunks.length,
            error: ragError,
            matches: relatedChunks.map((c) => ({
              filePath: c.filePath,
              score: Number(c.score.toFixed(4)),
            })),
          },
          tokensUsed: Math.ceil(queryText.length / 3),
          latencyMs: Date.now() - ragStart,
        },
      });

      // Формуємо список контексту для коментаря (потім піде в промпт LLM)
      const contextSection =
        relatedChunks.length > 0
          ? `\n\n**Релевантний контекст із Qdrant (${relatedChunks.length}):**\n` +
            relatedChunks
              .map((c) => `- \`${c.filePath}\` (score: \`${c.score.toFixed(4)}\`)`)
              .join("\n")
          : ragError
            ? `\n\n*RAG-контекст тимчасово недоступний: ${ragError}*`
            : `\n\n*Релевантний контекст у Qdrant не знайдено (перевір індексацію репо).*`;

      await postPullRequestReview({
        installationId: run.repository.installationId,
        owner: run.repository.owner,
        repo: run.repository.name,
        pullNumber: run.targetNumber,
        commitId: run.commitSha ?? undefined,
        event: "COMMENT",
        body: `🤖 **RepoGuard AI** перевірив PR #${run.targetNumber}.\nЗнайдено змінених файлів: **${files.length}**.${contextSection}`,
      });

      await app.prisma.agentRun.update({
        where: { id: runId },
        data: {
          status: "COMPLETED",
          riskLevel: "LOW",
          summary: `Fetched ${files.length} changed file(s) and ${relatedChunks.length} RAG chunk(s) from PR #${run.targetNumber}.`,
          durationMs: Date.now() - startedAt,
        },
      });

      app.log.info(
        { jobId: job.id, runId, ragChunks: relatedChunks.length },
        "Agent run completed",
      );
    },
    {
      connection: workerConnection,
      concurrency: 2,
    },
  );

  worker.on("failed", async (job, err) => {
    app.log.error({ jobId: job?.id, err: err.message }, "Agent job failed");

    if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      await app.prisma.agentRun.update({
        where: { id: job.data.runId },
        data: {
          status: "FAILED",
          errorMessage: err.message,
        },
      });
    }
  });

  app.addHook("onClose", async () => {
    await worker.close();
    await workerConnection.quit();
    app.log.info("Agent worker and its Redis connection closed");
  });

  app.log.info("Agent worker started and listening for jobs");
  return worker;
}