import { useState } from "react";
import { Bot, Check, Copy, Database, FileCode2 } from "lucide-react";
import type { RiskLevel, RunStatus } from "../types/runs";

export function RiskBadge({ risk }: { risk: RiskLevel }) {
  if (!risk) {
    return (
      <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">
        —
      </span>
    );
  }

  const styles: Record<string, string> = {
    LOW: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    MEDIUM: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    HIGH: "bg-red-500/15 text-red-300 border-red-500/30",
  };

  return (
    <span
      className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
        styles[risk] ?? "bg-zinc-800 text-zinc-300 border-zinc-700"
      }`}
    >
      {risk}
    </span>
  );
}

export function StatusBadge({ status }: { status: RunStatus }) {
  const styles: Record<string, string> = {
    COMPLETED: "bg-purple-500/15 text-purple-300 border-purple-500/30",
    RUNNING: "bg-blue-500/15 text-blue-300 border-blue-500/30 animate-pulse",
    FAILED: "bg-red-500/15 text-red-300 border-red-500/30",
    QUEUED: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
  };

  return (
    <span
      className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
        styles[status] ?? "bg-zinc-800 text-zinc-300 border-zinc-700"
      }`}
    >
      {status}
    </span>
  );
}

export function NodeIcon({ nodeName }: { nodeName: string }) {
  if (nodeName === "diff_parser") {
    return <FileCode2 className="w-4 h-4 text-purple-400" />;
  }
  if (nodeName === "rag_retriever") {
    return <Database className="w-4 h-4 text-fuchsia-400" />;
  }
  return <Bot className="w-4 h-4 text-emerald-400" />;
}

export function CopyButton({ value }: { value: unknown }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(value, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-md bg-white/[0.04] hover:bg-purple-500/20 border border-white/10 text-zinc-300 hover:text-purple-200 transition cursor-pointer"
    >
      {copied ? (
        <Check className="w-3 h-3 text-emerald-400" />
      ) : (
        <Copy className="w-3 h-3" />
      )}
      {copied ? "Скопійовано" : "Copy"}
    </button>
  );
}