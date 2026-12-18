import { getRepositoryFiles } from "./github.service.js";
import { embedText } from "./embedding.service.js";
import {
  ensureCodeCollection,
  upsertCodeChunks,
  type CodeChunkInput,
} from "./qdrant.service.js";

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

  for (const file of files) {
    const textChunks = chunkFileContent(file.path, file.content);

    for (const chunkText of textChunks) {
      const embedding = await embedText(chunkText);
      allChunks.push({
        repoFullName,
        filePath: file.path,
        content: chunkText,
        embedding,
      });
    }
  }

  await upsertCodeChunks(allChunks);

  return {
    filesCount: files.length,
    chunksCount: allChunks.length,
  };
}
