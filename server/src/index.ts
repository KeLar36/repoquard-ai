import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import {
  serializerCompiler,
  validatorCompiler,
  ZodTypeProvider,
} from "fastify-type-provider-zod";
import { z } from "zod";
import { startAgentWorker } from "./workers/agent.worker.js";
import prismaPlugin from "./plugins/prisma.js";
import queuePlugin from "./plugins/queue.js";

const app = Fastify({
  logger: true,
}).withTypeProvider<ZodTypeProvider>();

app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);

await app.register(cors, { origin: true });
await app.register(prismaPlugin);
await app.register(queuePlugin);
startAgentWorker(app);
app.get(
  "/api/health",
  {
    schema: {
      response: {
        200: z.object({
          status: z.literal("ok"),
          service: z.string(),
          database: z.literal("connected"),
          timestamp: z.string(),
          redis: z.literal("connected"),
        }),
      },
    },
  },
  async () => {
    await app.prisma.$queryRaw`SELECT 1`;
    await app.redis.ping();

    return {
      status: "ok" as const,
      service: "repoguard-ai-agent",
      database: "connected" as const,
      timestamp: new Date().toISOString(),
      redis: "connected" as const,
    };
  },
);

app.post("/api/runs/test", async () => {
  const repo = await app.prisma.repository.upsert({
    where: { githubRepoId: 999999 },
    update: {},
    create: {
      githubRepoId: 999999,
      owner: "KeLar36",
      name: "repoguard-ai-sandbox",
      fullName: "KeLar36/repoguard-ai-sandbox",
      installationId: 123456,
    },
  });

  const run = await app.prisma.agentRun.create({
    data: {
      repositoryId: repo.id,
      triggerType: "PR_REVIEW",
      targetNumber: 1,
      targetTitle: "Test PR pipeline",
      status: "QUEUED",
    },
  });

  await app.agentQueue.add("process-run", { runId: run.id });

  return {
    message: "Test run queued",
    runId: run.id,
  };
});

const shutdown = async (signal: string) => {
  app.log.info(`Received ${signal}. Starting graceful shutdown...`);
  try {
    await app.close();
    process.exit(0);
  } catch (err) {
    app.log.error(err, "Error during graceful shutdown");
    process.exit(1);
  }
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

const port = Number(process.env.PORT) || 5050;

try {
  await app.listen({ port, host: "0.0.0.0" });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
