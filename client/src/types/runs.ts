export interface HealthResponse {
	status: "ok";
	service: string;
	timestamp: string;
}

export type RunStatus = "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | string;
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | null;

export interface AgentRunListItem {
	id: string;
	repository: string;
	pullNumber: number;
	commitSha: string | null;
	status: RunStatus;
	riskLevel: RiskLevel;
	summary: string | null;
	errorMessage: string | null;
	durationMs: number;
	totalTokens: number;
	stepsCount: number;
	createdAt: string;
}

export interface RunsListResponse {
	items: AgentRunListItem[];
	pagination: {
		total: number;
		limit: number;
		offset: number;
		hasMore: boolean;
	};
}

export interface TraceStep {
	id: string;
	nodeName: string;
	stepOrder: number;
	latencyMs: number;
	tokensUsed: number;
	inputData: Record<string, unknown> | null;
	outputData: Record<string, unknown> | null;
	createdAt: string;
}

export interface AgentRunDetail {
	id: string;
	repository: string;
	pullNumber: number;
	commitSha: string | null;
	status: RunStatus;
	riskLevel: RiskLevel;
	summary: string | null;
	errorMessage: string | null;
	durationMs: number;
	totalTokens: number;
	createdAt: string;
	traceSteps: TraceStep[];
}