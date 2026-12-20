import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { Prisma, RunStatus, RiskLevel } from "@prisma/client";

const runListItemSchema = z.object({
	id: z.string(),
	repository: z.string(),
	pullNumber: z.number(),
	commitSha: z.string().nullable(),
	status: z.nativeEnum(RunStatus),
	riskLevel: z.nativeEnum(RiskLevel).nullable(),
	summary: z.string().nullable(),
	errorMessage: z.string().nullable(),
	durationMs: z.number(),
	totalTokens: z.number(),
	stepsCount: z.number(),
	createdAt: z.string(),
});

const listRunsQuerySchema = z.object({
	limit: z.coerce.number().int().min(1).max(20).default(20),
	offset: z.coerce.number().int().min(0).default(0),
	status: z.nativeEnum(RunStatus).optional(),
	riskLevel: z.nativeEnum(RiskLevel).optional(),
	repo: z.string().trim().min(1).max(120).optional(),
});

const runParamsSchema = z.object({
	runId: z.string().uuid(),
});

const traceStepSchema = z.object({
	id: z.string(),
	nodeName: z.string(),
	stepOrder: z.number(),
	latencyMs: z.number(),
	tokensUsed: z.number(),
	inputData: z.unknown(),
	outputData: z.unknown(),
	createdAt: z.string(),
});

export async function runsRoutes(fastify: FastifyInstance) {
	const app = fastify.withTypeProvider<ZodTypeProvider>();

	// GET /api/runs
	app.get(
		"/",
		{
			schema: {
				querystring: listRunsQuerySchema,
				response: {
					200: z.object({
						items: z.array(runListItemSchema),
						pagination: z.object({
							total: z.number(),
							limit: z.number(),
							offset: z.number(),
							hasMore: z.boolean(),
						}),
					}),
				},
			},
		},
		async (request) => {
			const { limit, offset, status, riskLevel, repo } = request.query;

			const where: Prisma.AgentRunWhereInput = {
				...(status ? { status } : {}),
				...(riskLevel ? { riskLevel } : {}),
				...(repo
					? {
						repository: {
							fullName: {
								contains: repo,
								mode: "insensitive",
							},
						},
					}
					: {}),
			};

			const [total, runs] = await Promise.all([
				app.prisma.agentRun.count({ where }),
				app.prisma.agentRun.findMany({
					where,
					orderBy: { createdAt: "desc" },
					take: limit,
					skip: offset,
					include: {
						repository: {
							select: { fullName: true },
						},
					},
				}),
			]);

			const runIds = runs.map((run) => run.id);
			const stepStats =
				runIds.length > 0
					? await app.prisma.traceStep.groupBy({
						by: ["runId"],
						where: { runId: { in: runIds } },
						_sum: {
							tokensUsed: true,
							latencyMs: true,
						},
						_count: {
							_all: true,
						},
					})
					: [];

			const statsByRunId = new Map(stepStats.map((stat) => [stat.runId, stat]));

			const items = runs.map((run) => {
				const stat = statsByRunId.get(run.id);

				return {
					id: run.id,
					repository: run.repository.fullName,
					pullNumber: run.targetNumber,
					commitSha: run.commitSha,
					status: run.status,
					riskLevel: run.riskLevel,
					summary: run.summary,
					errorMessage: run.errorMessage,
					durationMs: run.durationMs ?? stat?._sum.latencyMs ?? 0,
					totalTokens: stat?._sum.tokensUsed ?? 0,
					stepsCount: stat?._count._all ?? 0,
					createdAt: run.createdAt.toISOString(),
				};
			});

			return {
				items,
				pagination: {
					total,
					limit,
					offset,
					hasMore: offset + items.length < total,
				},
			};
		},
	);

	// GET /api/runs/:runId
	app.get(
		"/:runId",
		{
			schema: {
				params: runParamsSchema,
				response: {
					200: z.object({
						id: z.string(),
						repository: z.string(),
						pullNumber: z.number(),
						commitSha: z.string().nullable(),
						status: z.nativeEnum(RunStatus),
						riskLevel: z.nativeEnum(RiskLevel).nullable(),
						summary: z.string().nullable(),
						errorMessage: z.string().nullable(),
						durationMs: z.number(),
						totalTokens: z.number(),
						createdAt: z.string(),
						traceSteps: z.array(traceStepSchema),
					}),
					404: z.object({
						error: z.string(),
					}),
				},
			},
		},
		async (request, reply) => {
			const { runId } = request.params;

			const run = await app.prisma.agentRun.findUnique({
				where: { id: runId },
				include: {
					repository: {
						select: { fullName: true },
					},
				},
			});

			if (!run) {
				return reply.code(404).send({ error: "Agent run not found" });
			}

			const steps = await app.prisma.traceStep.findMany({
				where: { runId: run.id },
				orderBy: { stepOrder: "asc" },
			});

			const totalTokens = steps.reduce((sum, step) => sum + step.tokensUsed, 0);
			const totalStepsLatencyMs = steps.reduce(
				(sum, step) => sum + step.latencyMs,
				0,
			);

			return {
				id: run.id,
				repository: run.repository.fullName,
				pullNumber: run.targetNumber,
				commitSha: run.commitSha,
				status: run.status,
				riskLevel: run.riskLevel,
				summary: run.summary,
				errorMessage: run.errorMessage,
				durationMs: run.durationMs ?? totalStepsLatencyMs,
				totalTokens,
				createdAt: run.createdAt.toISOString(),
				traceSteps: steps.map((step) => ({
					id: step.id,
					nodeName: step.nodeName,
					stepOrder: step.stepOrder,
					latencyMs: step.latencyMs,
					tokensUsed: step.tokensUsed,
					inputData: step.inputData,
					outputData: step.outputData,
					createdAt: step.createdAt.toISOString(),
				})),
			};
		},
	);
}