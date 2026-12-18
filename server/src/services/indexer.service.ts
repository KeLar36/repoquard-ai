import { getRepositoryFiles } from "./github.service.js";
import { embedText } from "./embedding.service.js";
import {
  ensureCodeCollection,
  upsertCodeChunks,
  type CodeChunkInput,
} from "./qdrant.service.js";

const SLEEP = (ms: number) => new Promise((r) => setTimeout(r, ms));

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3);
}

function parseRetryDelayMs(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/"retryDelay":"(\d+)s"/) ?? msg.match(/retry in ([\d.]+)s/i);
  if (match) {
    return Math.ceil(Number(match[1]) * 1000) + 2000;
  }
  return 60_000;
}

async function embedWithRetry(text: string, maxRetries = 4): Promise<number[]> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await embedText(text);
    } catch (err: any) {
      const status = err?.status ?? err?.code;
      if (status === 429 && attempt < maxRetries) {
        const waitMs = parseRetryDelayMs(err);
        console.warn(
          `[429] Rate limit hit. Waiting ${(waitMs / 1000).toFixed(0)}s before retry ${attempt}/${maxRetries}...`,
        );
        await SLEEP(waitMs);
        continue;
      }
      throw err;
    }
  }
  throw new Error("embedWithRetry: exhausted retries");
}

function chunkFileContent(
  filePath: string,
  content: string,
  chunkLines = 80,
  overlapLines = 15,
): string[] {
  const lines = content.split("\n");
  const chunks: string[] = [];

  if (lines.length <= chunkLines) {
    return [`// File: ${filePath}\n${content}`];
  }

  const step = chunkLines - overlapLines;
  for (let start = 0; start < lines.length; start += step) {
    const slice = lines
      .slice(start, start + chunkLines)
      .join("\n")
      .trim();
    if (slice.length > 0) {
      chunks.push(
        `// File: ${filePath} (lines ${start + 1}-${Math.min(start + chunkLines, lines.length)})\n${slice}`,
      );
    }
    if (start + chunkLines >= lines.length) break;
  }

  return chunks;
}

export async function indexRepository(params: {
  installationId: number;
  owner: string;
  repo: string;
  ref?: string;
}): Promise<{ filesCount: number; chunksCount: number }> {
  const repoFullName = `${params.owner}/${params.repo}`;

  await ensureCodeCollection();

  const files = await getRepositoryFiles(params);
  const allChunks: CodeChunkInput[] = [];

  const TOKENS_PER_MIN_BUDGET = 24_000;
  let windowStart = Date.now();
  let tokensInWindow = 0;

  for (let f = 0; f < files.length; f++) {
    const file = files[f];
    const textChunks = chunkFileContent(file.path, file.content);

    for (const chunkText of textChunks) {
      const estTokens = estimateTokens(chunkText);

      const elapsed = Date.now() - windowStart;
      if (elapsed >= 60_000) {
        windowStart = Date.now();
        tokensInWindow = 0;
      } else if (tokensInWindow + estTokens > TOKENS_PER_MIN_BUDGET) {
        const waitMs = 60_000 - elapsed + 1000;
        console.log(
          `[throttle] ~${tokensInWindow} tokens in current window, sleeping ${(waitMs / 1000).toFixed(0)}s...`,
        );
        await SLEEP(waitMs);
        windowStart = Date.now();
        tokensInWindow = 0;
      }

      const embedding = await embedWithRetry(chunkText);
      tokensInWindow += estTokens;

      allChunks.push({
        repoFullName,
        filePath: file.path,
        content: chunkText,
        embedding,
      });

      await SLEEP(250);
    }

    console.log(`[index] ${f + 1}/${files.length}: ${file.path} (${textChunks.length} chunks)`);
  }

  await upsertCodeChunks(allChunks);

  return {
    filesCount: files.length,
    chunksCount: allChunks.length,
  };
}