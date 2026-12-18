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


export interface CodeSearchHit {
  score: number;
  repoFullName: string;
  filePath: string;
  content: string;
}

export async function searchSimilarCode(params: {
  repoFullName: string;
  queryVector: number[];
  limit?: number;
  scoreThreshold?: number;
}): Promise<CodeSearchHit[]> {
  const qdrantUrl = process.env.QDRANT_URL ?? "http://localhost:6335";
  const collectionName = "repoguard_code_chunks";

  const res = await fetch(
    `${qdrantUrl}/collections/${collectionName}/points/search`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vector: params.queryVector,
        limit: params.limit ?? 5,
        score_threshold: params.scoreThreshold ?? 0.5,
        with_payload: true,
        filter: {
          must: [
            {
              key: "repoFullName",
              match: { value: params.repoFullName },
            },
          ],
        },
      }),
    },
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Qdrant search failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as {
    result: Array<{
      score: number;
      payload?: {
        repoFullName?: string;
        filePath?: string;
        content?: string;
      };
    }>;
  };

  return data.result.map((hit) => ({
    score: hit.score,
    repoFullName: hit.payload?.repoFullName ?? params.repoFullName,
    filePath: hit.payload?.filePath ?? "unknown",
    content: hit.payload?.content ?? "",
  }));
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
