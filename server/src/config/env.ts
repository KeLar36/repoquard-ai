import { z } from "zod";

const envSchema = z.object({
	PORT: z.coerce.number().int().positive().default(5050),
	NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
	DATABASE_URL: z.string().url(),
	REDIS_URL: z.string().url(),
	QDRANT_URL: z.string().url(),
	GITHUB_APP_ID: z.string().min(1),
	GITHUB_WEBHOOK_SECRET: z.string().min(1),
	GITHUB_PRIVATE_KEY_PATH: z.string().min(1),
	GEMINI_API_KEY: z.string().min(1),
	GEMINI_REVIEW_MODEL: z.string().min(1).default("gemini-2.5-flash"),
});

export const env = envSchema.parse(process.env);