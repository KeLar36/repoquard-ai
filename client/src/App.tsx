import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import {
  ShieldCheck,
  GitPullRequest,
  CircleDot,
  Activity,
  RefreshCw,
  Terminal,
} from "lucide-react";

interface HealthResponse {
  status: "ok";
  service: string;
  timestamp: string;
}

export function App() {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const res = await axios.get<HealthResponse>("/api/health");
      return res.data;
    },
    refetchInterval: 15000,
  });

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
                  isLoading
                    ? "bg-amber-400 animate-pulse"
                    : isError
                      ? "bg-red-500"
                      : "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]"
                }`}
              />
              <span className="text-zinc-300">
                {isLoading
                  ? "Connecting..."
                  : isError
                    ? "Agent Offline"
                    : `Connected (${data?.service})`}
              </span>
            </div>

            <button
              onClick={() => refetch()}
              disabled={isFetching}
              className="p-2 rounded-lg bg-white/[0.04] hover:bg-purple-500/20 border border-white/10 hover:border-purple-500/40 text-zinc-300 hover:text-purple-300 transition cursor-pointer disabled:opacity-50"
              title="Перевірити з'єднання"
            >
              <RefreshCw
                className={`w-4 h-4 ${isFetching ? "animate-spin text-purple-400" : ""}`}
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
                Agentic control plane for automated code reviews, AST context
                retrieval, and GitHub issue classification.
              </p>
            </div>
            {data?.timestamp && (
              <div className="text-xs font-mono text-purple-300 bg-purple-500/10 border border-purple-500/25 px-3 py-2 rounded-xl">
                Last ping: {new Date(data.timestamp).toLocaleTimeString()}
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
            <div className="mt-3 text-3xl font-bold text-white">0</div>
            <p className="mt-1 text-xs text-zinc-500">
              Awaiting GitHub App webhook integration
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10">
            <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
              <span>ISSUES TRIAGED</span>
              <CircleDot className="w-4 h-4 text-fuchsia-400" />
            </div>
            <div className="mt-3 text-3xl font-bold text-white">0</div>
            <p className="mt-1 text-xs text-zinc-500">
              Qdrant semantic deduplication standby
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10">
            <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
              <span>LANGGRAPH PIPELINE</span>
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-3 text-xl font-semibold text-zinc-200">
              Sprint 1 Ready
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              Fastify + Docker infrastructure online
            </p>
          </div>
        </div>

        <div className="p-8 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/25 flex items-center justify-center mb-3">
            <Terminal className="w-6 h-6 text-purple-400" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-200">
            Немає активних запусків агента
          </h2>
          <p className="text-xs text-zinc-400 mt-1 max-w-md">
            Після підключення GitHub App та відкриття Pull Request у{" "}
            <code className="text-purple-300">documind-ai</code> тут з’явиться
            покрокове трасування графа та витрати токенів.
          </p>
        </div>
      </main>
    </div>
  );
}

export default App;
