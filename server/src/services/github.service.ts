import fs from "node:fs";
import path from "node:path";
import { Octokit } from "@octokit/rest";
import { createAppAuth } from "@octokit/auth-app";

export interface PullRequestFileDiff {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
}

function loadPrivateKey(): string {
  const keyPath = process.env.GITHUB_PRIVATE_KEY_PATH;
  if (keyPath) {
    return fs.readFileSync(path.resolve(process.cwd(), keyPath), "utf8");
  }

  const rawKey = process.env.GITHUB_PRIVATE_KEY;
  if (rawKey) {
    return rawKey.replace(/^["']|["']$/g, "").replace(/\\n/g, "\n");
  }

  throw new Error(
    "Missing GITHUB_PRIVATE_KEY_PATH or GITHUB_PRIVATE_KEY in environment",
  );
}

export function createInstallationOctokit(installationId: number): Octokit {
  const appId = process.env.GITHUB_APP_ID;
  if (!appId) {
    throw new Error("Missing GITHUB_APP_ID in environment");
  }

  return new Octokit({
    authStrategy: createAppAuth,
    auth: {
      appId: Number(appId),
      privateKey: loadPrivateKey(),
      installationId,
    },
  });
}

const ALLOWED_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
  ".md",
  ".prisma",
  ".yml",
  ".yaml",
  ".sql",
]);

const IGNORED_PATH_PARTS = [
  "node_modules/",
  "dist/",
  "build/",
  ".next/",
  "coverage/",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
];

function shouldIndexPath(filePath: string): boolean {
  if (IGNORED_PATH_PARTS.some((part) => filePath.includes(part))) return false;
  const dotIndex = filePath.lastIndexOf(".");
  if (dotIndex === -1) return false;
  const ext = filePath.slice(dotIndex).toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext);
}

export async function getRepositoryFiles(params: {
  installationId: number;
  owner: string;
  repo: string;
  ref?: string;
}): Promise<Array<{ path: string; content: string }>> {
  const octokit = createInstallationOctokit(params.installationId);

  const branchRef = params.ref ?? "HEAD";
  const { data: treeData } = await octokit.rest.git.getTree({
    owner: params.owner,
    repo: params.repo,
    tree_sha: branchRef,
    recursive: "true",
  });

  const targetFiles = treeData.tree.filter(
    (item) =>
      item.type === "blob" &&
      item.path &&
      item.sha &&
      (item.size ?? 0) < 200_000 && // пропускаємо гігантські файли >200KB
      shouldIndexPath(item.path),
  );

  const results: Array<{ path: string; content: string }> = [];

  for (const file of targetFiles) {
    const { data: blob } = await octokit.rest.git.getBlob({
      owner: params.owner,
      repo: params.repo,
      file_sha: file.sha!,
    });

    const content = Buffer.from(blob.content, "base64").toString("utf-8");
    if (content.trim().length > 0) {
      results.push({ path: file.path!, content });
    }
  }

  return results;
}

export interface InlineReviewComment {
  path: string;
  line: number;
  body: string;
  side?: "RIGHT" | "LEFT";
}

export async function postPullRequestReview(params: {
  installationId: number;
  owner: string;
  repo: string;
  pullNumber: number;
  commitId?: string;
  body: string;
  event?: "COMMENT" | "APPROVE" | "REQUEST_CHANGES";
  comments?: InlineReviewComment[];
}): Promise<{ reviewId: number; htmlUrl: string }> {
  const octokit = createInstallationOctokit(params.installationId);

  const { data } = await octokit.rest.pulls.createReview({
    owner: params.owner,
    repo: params.repo,
    pull_number: params.pullNumber,
    commit_id: params.commitId,
    body: params.body,
    event: params.event ?? "COMMENT",
    comments: params.comments?.map((c) => ({
      path: c.path,
      line: c.line,
      side: c.side ?? "RIGHT",
      body: c.body,
    })),
  });

  return {
    reviewId: data.id,
    htmlUrl: data.html_url,
  };
}

export async function getPullRequestFiles(params: {
  installationId: number;
  owner: string;
  repo: string;
  pullNumber: number;
}): Promise<PullRequestFileDiff[]> {
  const octokit = createInstallationOctokit(params.installationId);

  const { data } = await octokit.rest.pulls.listFiles({
    owner: params.owner,
    repo: params.repo,
    pull_number: params.pullNumber,
    per_page: 100,
  });

  return data.map((file) => ({
    filename: file.filename,
    status: file.status,
    additions: file.additions,
    deletions: file.deletions,
    patch: file.patch,
  }));
}
