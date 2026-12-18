import "dotenv/config";
import { indexRepository } from "../services/indexer.service.js";

async function main() {
  const installationIdArg = process.argv[2];
  const owner = process.argv[3] ?? "KeLar36";
  const repo = process.argv[4] ?? "documind-ai";
  const ref = process.argv[5];

  const installationId = Number(installationIdArg);
  if (!installationId || Number.isNaN(installationId)) {
    console.error(
      "Usage: npx tsx src/scripts/index-repo.ts <installationId> [owner] [repo] [ref]",
    );
    process.exit(1);
  }

  console.log(`Indexing ${owner}/${repo} (installationId=${installationId})...`);
  const start = Date.now();

  const result = await indexRepository({
    installationId,
    owner,
    repo,
    ref,
  });

  const elapsedSec = ((Date.now() - start) / 1000).toFixed(1);
  console.log(
    `Done in ${elapsedSec}s — files: ${result.filesCount}, chunks: ${result.chunksCount}`,
  );
}

main().catch((err) => {
  console.error("Indexing failed:", err);
  process.exit(1);
});