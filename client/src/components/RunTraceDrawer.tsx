import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { AlertTriangle, X } from "lucide-react";
import type { AgentRunDetail, RiskLevel, TraceStep } from "../types/runs";
import { CopyButton, NodeIcon, RiskBadge, StatusBadge } from "./Badges";

function FormattedStepOutput({ step }: { step: TraceStep }) {
  const out = step.outputData ?? {};

  if (step.nodeName === "diff_parser") {
    const files = Array.isArray(out.files)
      ? (out.files as Array<{
          filename: string;
          status: string;
          additions: number;
          deletions: number;
        }>)
      : [];

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="text-zinc-400 border-b border-white/10">
            <tr>
              <th className="py-2 pr-3 font-medium">Файл</th>
              <th className="py-2 px-3 font-medium">Статус</th>
              <th className="py-2 pl-3 font-medium text-right">Зміни</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {files.map((f) => (
              <tr key={f.filename}>
                <td className="py-2 pr-3 font-mono text-zinc-200">{f.filename}</td>
                <td className="py-2 px-3 text-zinc-400">{f.status}</td>
                <td className="py-2 pl-3 text-right font-mono whitespace-nowrap">
                  <span className="text-emerald-400">+{f.additions}</span>{" "}
                  <span className="text-red-400">-{f.deletions}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (step.nodeName === "rag_retriever") {
    const matches = Array.isArray(out.matches)
      ? (out.matches as Array<{ filePath: string; score: number }>)
      : [];
    const error = typeof out.error === "string" ? out.error : null;

    return (
      <div className="space-y-2">
        {error && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
            RAG fallback: {error}
          </div>
        )}
        {matches.length === 0 ? (
          <p className="text-xs text-zinc-500">Збігів у Qdrant не знайдено.</p>
        ) : (
          <div className="space-y-2">
            {matches.map((m) => (
              <div
                key={m.filePath}
                className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-white/[0.02] border border-white/5 text-xs"
              >
                <span className="font-mono text-zinc-200 truncate">{m.filePath}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-20 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-purple-500 to-fuchsia-500"
                      style={{ width: `${Math.min(m.score * 100, 100)}%` }}
                    />
                  </div>
                  <span className="font-mono text-purple-300 w-12 text-right">
                    {m.score.toFixed(4)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (step.nodeName === "llm_reviewer") {
    return (
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <RiskBadge risk={(out.riskLevel as RiskLevel) ?? null} />
          {typeof out.modelUsed === "string" && (
            <span className="font-mono px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/10 text-zinc-300">
              {out.modelUsed}
            </span>
          )}
          {typeof out.analyzedFilesCount === "number" &&
            typeof out.totalFilesCount === "number" && (
              <span className="px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/10 text-zinc-300">
                Покриття: {out.analyzedFilesCount}/{out.totalFilesCount}
              </span>
            )}
          {out.truncated === true && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300">
              truncated
            </span>
          )}
        </div>
        {typeof out.summary === "string" && (
          <p className="text-zinc-200 leading-relaxed">{out.summary}</p>
        )}
      </div>
    );
  }

  return (
    <pre className="text-[11px] font-mono text-zinc-300 overflow-x-auto">
      {JSON.stringify(out, null, 2)}
    </pre>
  );
}

export function RunTraceDrawer({
  runId,
  onClose,
}: {
  runId: string;
  onClose: () => void;
}) {
  const [stepView, setStepView] = useState<Record<string, "formatted" | "raw">>({});

  const { data, isLoading, isError } = useQuery({
    queryKey: ["run-detail", runId],
    queryFn: async () => {
      const res = await axios.get<AgentRunDetail>(`/api/runs/${runId}`);
      return res.data;
    },
  });

  const totalStepsMs =
    data?.traceSteps.reduce((sum, s) => sum + s.latencyMs, 0) ||
    data?.durationMs ||
    1;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-3xl bg-zinc-950 border-l border-white/10 h-full flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-4 bg-zinc-900/60">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-semibold text-white truncate">
                {data
                  ? `${data.repository} · PR #${data.pullNumber}`
                  : "Завантаження трейсу..."}
              </h2>
              {data && <StatusBadge status={data.status} />}
              {data && <RiskBadge risk={data.riskLevel} />}
            </div>
            <p className="text-[11px] font-mono text-zinc-500 mt-1 truncate">
              runId: {runId}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/10 text-zinc-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {isLoading && (
            <div className="text-sm text-zinc-400 animate-pulse">
              Завантажую кроки виконання з PostgreSQL...
            </div>
          )}
          {isError && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
              Не вдалося завантажити трейс цього запуску.
            </div>
          )}

          {data && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10">
                  <div className="text-[11px] text-zinc-500">Загальний час</div>
                  <div className="text-lg font-semibold font-mono text-white mt-0.5">
                    {data.durationMs} ms
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10">
                  <div className="text-[11px] text-zinc-500">Токени</div>
                  <div className="text-lg font-semibold font-mono text-purple-300 mt-0.5">
                    {data.totalTokens.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10 col-span-2 sm:col-span-1">
                  <div className="text-[11px] text-zinc-500">Кроків у трейсі</div>
                  <div className="text-lg font-semibold font-mono text-white mt-0.5">
                    {data.traceSteps.length}
                  </div>
                </div>
              </div>

              {data.errorMessage && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{data.errorMessage}</span>
                </div>
              )}

              <div className="space-y-4">
                {data.traceSteps.map((step) => {
                  const mode = stepView[step.id] ?? "formatted";
                  const share = Math.max(
                    4,
                    Math.round((step.latencyMs / totalStepsMs) * 100),
                  );

                  return (
                    <div
                      key={step.id}
                      className="rounded-2xl bg-white/[0.02] border border-white/10 overflow-hidden"
                    >
                      <div className="px-4 py-3 border-b border-white/5 flex flex-wrap items-center justify-between gap-2 bg-zinc-900/40">
                        <div className="flex items-center gap-2.5">
                          <span className="w-6 h-6 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-300 text-xs font-mono flex items-center justify-center">
                            {step.stepOrder}
                          </span>
                          <NodeIcon nodeName={step.nodeName} />
                          <span className="font-mono text-sm font-semibold text-white">
                            {step.nodeName}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-xs font-mono">
                          <span className="text-zinc-400">{step.latencyMs} ms</span>
                          <span className="text-purple-300">
                            {step.tokensUsed} tok
                          </span>
                          <div className="flex rounded-lg border border-white/10 overflow-hidden">
                            <button
                              onClick={() =>
                                setStepView((prev) => ({
                                  ...prev,
                                  [step.id]: "formatted",
                                }))
                              }
                              className={`px-2 py-1 text-[11px] cursor-pointer transition ${
                                mode === "formatted"
                                  ? "bg-purple-500/25 text-purple-200"
                                  : "text-zinc-400 hover:text-zinc-200"
                              }`}
                            >
                              Formatted
                            </button>
                            <button
                              onClick={() =>
                                setStepView((prev) => ({
                                  ...prev,
                                  [step.id]: "raw",
                                }))
                              }
                              className={`px-2 py-1 text-[11px] cursor-pointer transition ${
                                mode === "raw"
                                  ? "bg-purple-500/25 text-purple-200"
                                  : "text-zinc-400 hover:text-zinc-200"
                              }`}
                            >
                              Raw JSON
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="h-1 w-full bg-zinc-900">
                        <div
                          className="h-full bg-gradient-to-r from-purple-500 to-fuchsia-500"
                          style={{ width: `${share}%` }}
                        />
                      </div>

                      <div className="p-4">
                        {mode === "formatted" ? (
                          <FormattedStepOutput step={step} />
                        ) : (
                          <div className="space-y-3">
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                                  inputData
                                </span>
                                <CopyButton value={step.inputData} />
                              </div>
                              <pre className="p-3 rounded-xl bg-zinc-900 border border-white/10 text-[11px] font-mono text-zinc-300 overflow-x-auto max-h-60">
                                {JSON.stringify(step.inputData, null, 2)}
                              </pre>
                            </div>
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                                  outputData
                                </span>
                                <CopyButton value={step.outputData} />
                              </div>
                              <pre className="p-3 rounded-xl bg-zinc-900 border border-white/10 text-[11px] font-mono text-zinc-300 overflow-x-auto max-h-80">
                                {JSON.stringify(step.outputData, null, 2)}
                              </pre>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}