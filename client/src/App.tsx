import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import {
  Activity,
  Coins,
  GitPullRequest,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useAdaptiveLimit } from "./hooks/useAdaptiveLimit";
import { RunsTable } from "./components/RunsTable";
import { RunTraceDrawer } from "./components/RunTraceDrawer";
import type { HealthResponse, RunsListResponse } from "./types/runs";

export function App() {
  const limit = useAdaptiveLimit();
  const [offset, setOffset] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [riskFilter, setRiskFilter] = useState("");
  const [repoSearch, setRepoSearch] = useState("");
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  useEffect(() => {
    setOffset(0);
  }, [limit, statusFilter, riskFilter, repoSearch]);

  const {
    data: health,
    isLoading: isHealthLoading,
    isError: isHealthError,
    refetch: refetchHealth,
    isFetching: isHealthFetching,
  } = useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const res = await axios.get<HealthResponse>("/api/health");
      return res.data;
    },
    refetchInterval: 15000,
  });

  const {
    data: runsData,
    isLoading: isRunsLoading,
    isError: isRunsError,
    refetch: refetchRuns,
    isFetching: isRunsFetching,
  } = useQuery({
    queryKey: ["runs", { limit, offset, statusFilter, riskFilter, repoSearch }],
    queryFn: async () => {
      const res = await axios.get<RunsListResponse>("/api/runs", {
        params: {
          limit,
          offset,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(riskFilter ? { riskLevel: riskFilter } : {}),
          ...(repoSearch.trim() ? { repo: repoSearch.trim() } : {}),
        },
      });
      return res.data;
    },
    refetchInterval: 10000,
  });

  const pageTokens =
    runsData?.items.reduce((sum, item) => sum + item.totalTokens, 0) ?? 0;

  const handleRefreshAll = () => {
    refetchHealth();
    refetchRuns();
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <header className="border-b border-white/10 bg-zinc-900/60 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-purple-500/20">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight">
                RepoGuard <span className="text-purple-400">AI</span>
              </span>
              <span className="ml-2.5 text-xs px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                v0.1.0-alpha
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/10 text-xs">
              <span
                className={`w-2 h-2 rounded-full ${
                  isHealthLoading
                    ? "bg-amber-400 animate-pulse"
                    : isHealthError
                      ? "bg-red-500"
                      : "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]"
                }`}
              />
              <span className="text-zinc-300">
                {isHealthLoading
                  ? "Connecting..."
                  : isHealthError
                    ? "Agent Offline"
                    : `Connected (${health?.service})`}
              </span>
            </div>

            <button
              onClick={handleRefreshAll}
              disabled={isHealthFetching || isRunsFetching}
              className="p-2 rounded-lg bg-white/[0.04] hover:bg-purple-500/20 border border-white/10 hover:border-purple-500/40 text-zinc-300 hover:text-purple-300 transition cursor-pointer disabled:opacity-50"
              title="Оновити дані"
            >
              <RefreshCw
                className={`w-4 h-4 ${
                  isHealthFetching || isRunsFetching
                    ? "animate-spin text-purple-400"
                    : ""
                }`}
              />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="p-6 rounded-2xl bg-gradient-to-br from-purple-950/40 via-zinc-900/80 to-zinc-900 border border-purple-500/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white">
                Autonomous PR Review & Issue Triage
              </h1>
              <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
                Контрольна панель RepoGuard AI: історія запусків, покрокове
                трасування, RAG-контекст і витрати токенів.
              </p>
            </div>
            {health?.timestamp && (
              <div className="text-xs font-mono text-purple-300 bg-purple-500/10 border border-purple-500/25 px-3 py-2 rounded-xl">
                Last ping: {new Date(health.timestamp).toLocaleTimeString()}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10">
            <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
              <span>PR REVIEWS EXECUTED</span>
              <GitPullRequest className="w-4 h-4 text-purple-400" />
            </div>
            <div className="mt-3 text-3xl font-bold text-white">
              {runsData?.pagination.total ?? 0}
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              Всього запусків за обраними фільтрами
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10">
            <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
              <span>TOKENS (CURRENT PAGE)</span>
              <Coins className="w-4 h-4 text-fuchsia-400" />
            </div>
            <div className="mt-3 text-3xl font-bold text-white">
              {pageTokens.toLocaleString()}
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              Агреговано на стороні PostgreSQL (limit {limit})
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10">
            <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
              <span>AGENT PIPELINE</span>
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-3 text-xl font-semibold text-zinc-200">
              {isHealthError ? "Offline" : "3-Step Active"}
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              diff_parser → rag_retriever → llm_reviewer
            </p>
          </div>
        </div>

        <RunsTable
          runsData={runsData}
          isLoading={isRunsLoading}
          isError={isRunsError}
          limit={limit}
          offset={offset}
          statusFilter={statusFilter}
          riskFilter={riskFilter}
          repoSearch={repoSearch}
          onStatusChange={setStatusFilter}
          onRiskChange={setRiskFilter}
          onRepoSearchChange={setRepoSearch}
          onPrevPage={() => setOffset((prev) => Math.max(0, prev - limit))}
          onNextPage={() => setOffset((prev) => prev + limit)}
          onSelectRun={setSelectedRunId}
        />
      </main>

      {selectedRunId && (
        <RunTraceDrawer
          runId={selectedRunId}
          onClose={() => setSelectedRunId(null)}
        />
      )}
    </div>
  );
}

export default App;