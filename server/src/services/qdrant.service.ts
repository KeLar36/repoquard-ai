import { randomUUID } from "node:crypto";
import { QdrantClient } from "@qdrant/js-client-rest";
import { EMBEDDING_DIMENSIONS } from "./embedding.service.js";

export const CODE_COLLECTION = "repoguard_code_chunks";

export const qdrant = new QdrantClient({
  url: process.env.QDRANT_URL ?? "http://localhost:6335",
});

export async function ensureCodeCollection(): Promise<void> {
  const { exists } = await qdrant.collectionExists(CODE_COLLECTION);

  if (!exists) {
    await qdrant.createCollection(CODE_COLLECTION, {
      vectors: {
        size: EMBEDDING_DIMENSIONS,
        distance: "Cosine",
      },
    });
  }

  const collection = await qdrant.getCollection(CODE_COLLECTION);
  if (!collection.payload_schema?.repoFullName) {
    await qdrant.createPayloadIndex(CODE_COLLECTION, {
      field_name: "repoFullName",
      field_schema: "keyword",
      wait: true,
    });
  }
}

export interface CodeChunkInput {
  repoFullName: string;
  filePath: string;
  content: string;
  embedding: number[];
}

export async function upsertCodeChunks(
  chunks: CodeChunkInput[],
): Promise<void> {
  if (chunks.length === 0) return;

  await qdrant.upsert(CODE_COLLECTION, {
    wait: true,
    points: chunks.map((chunk) => ({
      id: randomUUID(),
      vector: chunk.embedding,
      payload: {
        repoFullName: chunk.repoFullName,
        filePath: chunk.filePath,
        content: chunk.content,
      },
    })),
  });
}

export async function queryRepoCode(params: {
  repoFullName: string;
  queryEmbedding: number[];
  limit?: number;
}) {
  return qdrant.query(CODE_COLLECTION, {
    query: params.queryEmbedding,
    filter: {
      must: [
        {
          key: "repoFullName",
          match: { value: params.repoFullName },
        },
      ],
    },
    with_payload: true,
    limit: params.limit ?? 6,
  });
}
