import fp from "fastify-plugin";
import { FastifyInstance } from "fastify";
import { Queue } from "bullmq";
import { Redis } from "ioredis";

export const AGENT_QUEUE_NAME = "agent-runs";

export interface AgentJobPayload {
  runId: string;
}

declare module "fastify" {
  interface FastifyInstance {
    redis: Redis;
    agentQueue: Queue<AgentJobPayload>;
  }
}

async function queuePlugin(app: FastifyInstance) {
  const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

  const redis = new Redis(redisUrl, {
    maxRetriesPerRequest: null,
  });

  await redis.ping();
  app.log.info("Redis connected");

  const agentQueue = new Queue<AgentJobPayload>(AGENT_QUEUE_NAME, {
    connection: redis,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 3000,
      },
      removeOnComplete: 100,
      removeOnFail: 200,
    },
  });

  app.decorate("redis", redis);
  app.decorate("agentQueue", agentQueue);

  app.addHook("onClose", async (instance) => {
    await instance.agentQueue.close();
    await instance.redis.quit();
    instance.log.info("BullMQ queue and Redis connection closed");
  });
}

export default fp(queuePlugin, {
  name: "queue-plugin",
  dependencies: ["prisma-plugin"],
});
