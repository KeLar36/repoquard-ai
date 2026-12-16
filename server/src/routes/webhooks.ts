import "fastify-raw-body";
import crypto from "node:crypto";
import { FastifyInstance, FastifyRequest } from "fastify";

function verifyGitHubSignature(request: FastifyRequest): boolean {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  const signatureHeader = request.headers["x-hub-signature-256"];

  if (!secret || typeof signatureHeader !== "string" || !request.rawBody) {
    return false;
  }

  const expectedSignature =
    "sha256=" +
    crypto.createHmac("sha256", secret).update(request.rawBody).digest("hex");

  const sigBuffer = Buffer.from(signatureHeader);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (sigBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
}

export async function webhookRoutes(app: FastifyInstance) {
  app.post(
    "/github",
    {
      config: {
        rawBody: true,
      },
    },
    async (request, reply) => {
      if (!verifyGitHubSignature(request)) {
        request.log.warn("Invalid or missing GitHub webhook signature");
        return reply.status(401).send({ error: "Invalid signature" });
      }

      const event = request.headers["x-github-event"] as string | undefined;
      const deliveryId = request.headers["x-github-delivery"] as
        | string
        | undefined;
      const payload = request.body as Record<string, any>;

      if (event === "ping") {
        return reply.status(200).send({ message: "pong" });
      }

      const isSupportedPrEvent =
        event === "pull_request" &&
        (payload.action === "opened" || payload.action === "synchronize");

      if (!isSupportedPrEvent) {
        return reply.status(200).send({
          ignored: true,
          reason: `Event '${event}' with action '${payload?.action}' is not handled`,
        });
      }

      const repoData = payload.repository;
      const installationId = payload.installation?.id ?? 0;

      const repo = await app.prisma.repository.upsert({
        where: { githubRepoId: repoData.id },
        update: {
          owner: repoData.owner.login,
          name: repoData.name,
          fullName: repoData.full_name,
          installationId,
        },
        create: {
          githubRepoId: repoData.id,
          owner: repoData.owner.login,
          name: repoData.name,
          fullName: repoData.full_name,
          installationId,
        },
      });

      const pr = payload.pull_request;

      const existingRun = await app.prisma.agentRun.findUnique({
        where: { deliveryId },
      });

      if (existingRun) {
        return reply.code(200).send({
          duplicate: true,
          runId: existingRun.id,
        });
      }
      const run = await app.prisma.agentRun.create({
        data: {
          repositoryId: repo.id,
          triggerType: "PR_REVIEW",
          targetNumber: pr.number,
          targetTitle: pr.title,
          commitSha: pr.head.sha,
          deliveryId,
          status: "QUEUED",
        },
      });

      await app.agentQueue.add("process-run", { runId: run.id });

      request.log.info(
        { runId: run.id, pr: pr.number },
        "Queued PR review from webhook",
      );
      return reply.status(202).send({ queued: true, runId: run.id });
    },
  );
}
