import "dotenv/config";
import { embedText } from "../services/embedding.service.js";

const QDRANT_URL = process.env.QDRANT_URL ?? "http://localhost:6335";
const COLLECTION_NAME = "repoguard_code_chunks";

interface QdrantSearchHit {
  id: string | number;
  score: number;
  payload?: {
    repoFullName?: string;
    filePath?: string;
    content?: string;
  };
}

async function main() {
  const query = process.argv[2];
  const repoFullName = process.argv[3] ?? "KeLar36/documind-ai";
  const limit = Number(process.argv[4] ?? 5);

  if (!query) {
    console.error(
      'Usage: npx tsx src/scripts/search-code.ts "<query>" [owner/repo] [limit]',
    );
    process.exit(1);
  }

  console.log(`Searching in "${repoFullName}" for: "${query}"\n`);

  // 1. Перетворюємо текстовий запит у вектор тією ж моделлю, що й код
  const queryVector = await embedText(query);

  // 2. Шукаємо найближчі вектори в Qdrant із фільтром по репозиторію
  const res = await fetch(
    `${QDRANT_URL}/collections/${COLLECTION_NAME}/points/search`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vector: queryVector,
        limit,
        with_payload: true,
        filter: {
          must: [
            {
              key: "repoFullName",
              match: { value: repoFullName },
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

  const data = (await res.json()) as { result: QdrantSearchHit[] };

  if (!data.result.length) {
    console.log("Нічого не знайдено (перевір назву репо або колекції).");
    return;
  }

  for (let i = 0; i < data.result.length; i++) {
    const hit = data.result[i];
    const filePath = hit.payload?.filePath ?? "unknown";
    const preview = (hit.payload?.content ?? "")
      .split("\n")
      .slice(0, 8)
      .join("\n");

    console.log(
      `#${i + 1} [score: ${hit.score.toFixed(4)}] ${filePath}\n${preview}\n${"-".repeat(60)}`,
    );
  }
}

main().catch((err) => {
  console.error("Search failed:", err);
  process.exit(1);
});