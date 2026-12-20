-- CreateIndex
CREATE INDEX "AgentRun_createdAt_idx" ON "AgentRun"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "AgentRun_status_riskLevel_idx" ON "AgentRun"("status", "riskLevel");
