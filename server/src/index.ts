import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import {
  serializerCompiler,
  validatorCompiler,
  ZodTypeProvider,
} from "fastify-type-provider-zod";
import { z } from "zod";
import prismaPlugin from "./plugins/prisma.js";

const app = Fastify({
  logger: true,
}).withTypeProvider<ZodTypeProvider>();

app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);

await app.register(cors, { origin: true });
await app.register(prismaPlugin);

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
        }),
      },
    },
  },
  async () => {
    await app.prisma.$queryRaw`SELECT 1`;

    return {
      status: "ok" as const,
      service: "repoguard-ai-agent",
      database: "connected" as const,
      timestamp: new Date().toISOString(),
    };
  },
);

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
