import {
	ChevronLeft,
	ChevronRight,
	Clock,
	Search,
	Terminal,
 } from "lucide-react";
 import type { RunsListResponse } from "../types/runs";
 import { RiskBadge, StatusBadge } from "./Badges";
 
 interface RunsTableProps {
	runsData?: RunsListResponse;
	isLoading: boolean;
	isError: boolean;
	limit: number;
	offset: number;
	statusFilter: string;
	riskFilter: string;
	repoSearch: string;
	onStatusChange: (value: string) => void;
	onRiskChange: (value: string) => void;
	onRepoSearchChange: (value: string) => void;
	onPrevPage: () => void;
	onNextPage: () => void;
	onSelectRun: (runId: string) => void;
 }
 
 export function RunsTable({
	runsData,
	isLoading,
	isError,
	offset,
	statusFilter,
	riskFilter,
	repoSearch,
	onStatusChange,
	onRiskChange,
	onRepoSearchChange,
	onPrevPage,
	onNextPage,
	onSelectRun,
 }: RunsTableProps) {
	return (
	  <section className="rounded-2xl bg-white/[0.02] border border-white/10 overflow-hidden">
		 <div className="p-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
			<h2 className="text-sm font-semibold text-white">
			  Останні запуски агента
			</h2>
 
			<div className="flex flex-wrap items-center gap-2">
			  <div className="relative">
				 <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
				 <input
					value={repoSearch}
					onChange={(e) => onRepoSearchChange(e.target.value)}
					placeholder="Пошук репо..."
					className="pl-8 pr-3 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-purple-500/50"
				 />
			  </div>
 
			  <select
				 value={statusFilter}
				 onChange={(e) => onStatusChange(e.target.value)}
				 className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-xs text-zinc-200 focus:outline-none focus:border-purple-500/50"
			  >
				 <option value="">Усі статуси</option>
				 <option value="QUEUED">QUEUED</option>
				 <option value="COMPLETED">COMPLETED</option>
				 <option value="RUNNING">RUNNING</option>
				 <option value="FAILED">FAILED</option>
			  </select>
 
			  <select
				 value={riskFilter}
				 onChange={(e) => onRiskChange(e.target.value)}
				 className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-xs text-zinc-200 focus:outline-none focus:border-purple-500/50"
			  >
				 <option value="">Усі ризики</option>
				 <option value="LOW">LOW</option>
				 <option value="MEDIUM">MEDIUM</option>
				 <option value="HIGH">HIGH</option>
			  </select>
			</div>
		 </div>
 
		 {isLoading ? (
			<div className="p-8 text-center text-sm text-zinc-400 animate-pulse">
			  Завантажую запуски...
			</div>
		 ) : isError ? (
			<div className="p-8 text-center text-sm text-red-300">
			  Помилка завантаження `/api/runs`. Перевір, чи запущений бекенд і CORS.
			</div>
		 ) : !runsData || runsData.items.length === 0 ? (
			<div className="p-8 flex flex-col items-center justify-center text-center">
			  <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/25 flex items-center justify-center mb-3">
				 <Terminal className="w-6 h-6 text-purple-400" />
			  </div>
			  <h3 className="text-sm font-semibold text-zinc-200">
				 Немає запусків за цими фільтрами
			  </h3>
			  <p className="text-xs text-zinc-400 mt-1 max-w-md">
				 Відкрий або онови Pull Request у{" "}
				 <code className="text-purple-300">documind-ai</code>, і тут з’явиться
				 покрокове трасування.
			  </p>
			</div>
		 ) : (
			<>
			  <div className="overflow-x-auto">
				 <table className="w-full text-left text-xs">
					<thead className="bg-zinc-900/50 text-zinc-400 border-b border-white/10">
					  <tr>
						 <th className="py-3 px-4 font-medium">Репозиторій / PR</th>
						 <th className="py-3 px-4 font-medium">Статус</th>
						 <th className="py-3 px-4 font-medium">Ризик</th>
						 <th className="py-3 px-4 font-medium">Час</th>
						 <th className="py-3 px-4 font-medium">Токени</th>
						 <th className="py-3 px-4 font-medium text-right">Дата</th>
					  </tr>
					</thead>
					<tbody className="divide-y divide-white/5">
					  {runsData.items.map((run) => (
						 <tr
							key={run.id}
							onClick={() => onSelectRun(run.id)}
							className="hover:bg-purple-500/10 transition cursor-pointer"
						 >
							<td className="py-3 px-4">
							  <div className="font-mono text-zinc-100 font-medium">
								 {run.repository}{" "}
								 <span className="text-purple-400">
									#{run.pullNumber}
								 </span>
							  </div>
							  {run.summary && (
								 <div className="text-[11px] text-zinc-500 truncate max-w-sm mt-0.5">
									{run.summary}
								 </div>
							  )}
							</td>
							<td className="py-3 px-4 whitespace-nowrap">
							  <StatusBadge status={run.status} />
							</td>
							<td className="py-3 px-4 whitespace-nowrap">
							  <RiskBadge risk={run.riskLevel} />
							</td>
							<td className="py-3 px-4 font-mono text-zinc-300 whitespace-nowrap">
							  <span className="inline-flex items-center gap-1">
								 <Clock className="w-3 h-3 text-zinc-500" />
								 {run.durationMs} ms
							  </span>
							</td>
							<td className="py-3 px-4 font-mono text-purple-300 whitespace-nowrap">
							  {run.totalTokens.toLocaleString()}
							</td>
							<td className="py-3 px-4 text-zinc-400 text-right whitespace-nowrap">
							  {new Date(run.createdAt).toLocaleString("uk-UA")}
							</td>
						 </tr>
					  ))}
					</tbody>
				 </table>
			  </div>
 
			  <div className="px-4 py-3 border-t border-white/10 flex items-center justify-between text-xs text-zinc-400">
				 <span>
					Показано {offset + 1}–{offset + runsData.items.length} із{" "}
					{runsData.pagination.total}
				 </span>
				 <div className="flex items-center gap-2">
					<button
					  onClick={onPrevPage}
					  disabled={offset === 0}
					  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-purple-500/20 border border-white/10 text-zinc-200 disabled:opacity-40 cursor-pointer transition"
					>
					  <ChevronLeft className="w-3.5 h-3.5" />
					  Назад
					</button>
					<button
					  onClick={onNextPage}
					  disabled={!runsData.pagination.hasMore}
					  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-purple-500/20 border border-white/10 text-zinc-200 disabled:opacity-40 cursor-pointer transition"
					>
					  Далі
					  <ChevronRight className="w-3.5 h-3.5" />
					</button>
				 </div>
			  </div>
			</>
		 )}
	  </section>
	);
 }