import { Worker, Job } from "bullmq";
import { FastifyInstance } from "fastify";
import { Redis } from "ioredis";
import { AGENT_QUEUE_NAME, AgentJobPayload } from "../plugins/queue.js";
import {
  getPullRequestFiles,
  postPullRequestReview,
} from "../services/github.service.js";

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

      await postPullRequestReview({
        installationId: run.repository.installationId,
        owner: run.repository.owner,
        repo: run.repository.name,
        pullNumber: run.targetNumber,
        commitId: run.commitSha ?? undefined,
        event: "COMMENT",
        body: `🤖 **RepoGuard AI** перевірив PR #${run.targetNumber}.\nЗнайдено змінених файлів: **${files.length}**.\n*(Тестовий коментар перед підключенням LangGraph + Qdrant)*`,
      });

      await app.prisma.agentRun.update({
        where: { id: runId },
        data: {
          status: "COMPLETED",
          riskLevel: "LOW",
          summary: `Fetched ${files.length} changed file(s) from PR #${run.targetNumber}.`,
          durationMs: Date.now() - startedAt,
        },
      });

      app.log.info({ jobId: job.id, runId }, "Agent run completed");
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
