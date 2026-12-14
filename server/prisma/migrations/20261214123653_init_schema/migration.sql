-- CreateEnum
CREATE TYPE "TriggerType" AS ENUM ('PR_REVIEW', 'ISSUE_TRIAGE');

-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "CommentSeverity" AS ENUM ('CRITICAL', 'WARNING', 'SUGGESTION');

-- CreateEnum
CREATE TYPE "CommentCategory" AS ENUM ('BUG', 'SECURITY', 'PERFORMANCE', 'ARCHITECTURE', 'TYPES');

-- CreateTable
CREATE TABLE "Repository" (
    "id" TEXT NOT NULL,
    "githubRepoId" INTEGER NOT NULL,
    "owner" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "installationId" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "indexedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Repository_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentRun" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "triggerType" "TriggerType" NOT NULL,
    "targetNumber" INTEGER NOT NULL,
    "targetTitle" TEXT,
    "commitSha" TEXT,
    "deliveryId" TEXT,
    "status" "RunStatus" NOT NULL DEFAULT 'QUEUED',
    "riskLevel" "RiskLevel",
    "summary" TEXT,
    "errorMessage" TEXT,
    "totalTokens" INTEGER NOT NULL DEFAULT 0,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TraceStep" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "nodeName" TEXT NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "inputData" JSONB,
    "outputData" JSONB,
    "tokensUsed" INTEGER NOT NULL DEFAULT 0,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TraceStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewComment" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "lineNumber" INTEGER NOT NULL,
    "severity" "CommentSeverity" NOT NULL,
    "category" "CommentCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "suggestedCode" TEXT,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "wasFilteredOut" BOOLEAN NOT NULL DEFAULT false,
    "filterReason" TEXT,
    "githubReviewId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Repository_githubRepoId_key" ON "Repository"("githubRepoId");

-- CreateIndex
CREATE UNIQUE INDEX "Repository_fullName_key" ON "Repository"("fullName");

-- CreateIndex
CREATE UNIQUE INDEX "AgentRun_deliveryId_key" ON "AgentRun"("deliveryId");

-- CreateIndex
CREATE INDEX "AgentRun_repositoryId_createdAt_idx" ON "AgentRun"("repositoryId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "TraceStep_runId_stepOrder_idx" ON "TraceStep"("runId", "stepOrder");

-- CreateIndex
CREATE INDEX "ReviewComment_runId_idx" ON "ReviewComment"("runId");

-- AddForeignKey
ALTER TABLE "AgentRun" ADD CONSTRAINT "AgentRun_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TraceStep" ADD CONSTRAINT "TraceStep_runId_fkey" FOREIGN KEY ("runId") REFERENCES "AgentRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewComment" ADD CONSTRAINT "ReviewComment_runId_fkey" FOREIGN KEY ("runId") REFERENCES "AgentRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
