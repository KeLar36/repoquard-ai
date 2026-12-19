import { GoogleGenAI } from "@google/genai";
import type { CodeSearchHit } from "./qdrant.service.js";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";

export interface ReviewFinding {
  file: string;
  severity: RiskLevel;
  title: string;
  details: string;
  suggestion?: string;
}

export interface ReviewResult {
  summary: string;
  riskLevel: RiskLevel;
  findings: ReviewFinding[];
  tokensUsed: number;
}

export async function generatePrReview(params: {
  repoFullName: string;
  pullNumber: number;
  files: Array<{
    filename: string;
    status: string;
    additions: number;
    deletions: number;
    patch?: string;
  }>;
  ragChunks: CodeSearchHit[];
}): Promise<ReviewResult> {
  const model = process.env.GEMINI_REVIEW_MODEL ?? "gemini-3.5-flash";

  const diffBlock = params.files
    .map((f) => {
      const patch = (f.patch ?? "(no patch available)").slice(0, 3000);
      return `### ${f.filename} (${f.status}, +${f.additions}/-${f.deletions})\n\`\`\`diff\n${patch}\n\`\`\``;
    })
    .join("\n\n")
    .slice(0, 12000);

  const contextBlock =
    params.ragChunks.length > 0
      ? params.ragChunks
          .map(
            (c) =>
              `--- ${c.filePath} (score: ${c.score.toFixed(3)}) ---\n${c.content.slice(0, 1500)}`,
          )
          .join("\n\n")
      : "Релевантний контекст із репозиторію відсутній.";

  const prompt = `Ти — senior code reviewer у системі RepoGuard AI.
Проаналізуй зміни в PR #${params.pullNumber} репозиторію ${params.repoFullName}, використовуючи додатковий контекст із кодової бази (RAG).

Правила:
- Пиши українською мовою (назви файлів, змінних і коду залишай англійською).
- Не вигадуй проблем, яких немає в diff. Якщо зміни безпечні (наприклад, лише документація), так і напиши та постав riskLevel: "LOW".
- Поверни ВИНЯТКОВО валідний JSON без markdown-обгорток у форматі:
{
  "summary": "короткий підсумок рев'ю (1-2 речення)",
  "riskLevel": "LOW" | "MEDIUM" | "HIGH",
  "findings": [
    {
      "file": "шлях/до/файлу",
      "severity": "LOW" | "MEDIUM" | "HIGH",
      "title": "коротка назва зауваження",
      "details": "що не так або чому це важливо",
      "suggestion": "як краще виправити (опціонально)"
    }
  ]
}

## Зміни в PR (diff)
${diffBlock}

## Контекст із кодової бази (Qdrant RAG)
${contextBlock}`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
    },
  });

  const rawText = (response.text ?? "{}").trim();
  const tokensUsed = response.usageMetadata?.totalTokenCount ?? 0;

  let parsed: Partial<ReviewResult>;
  try {
    parsed = JSON.parse(rawText) as Partial<ReviewResult>;
  } catch {
    return {
      summary: "Не вдалося розпарсити структуровану відповідь моделі.",
      riskLevel: "LOW",
      findings: [],
      tokensUsed,
    };
  }

  const riskLevel: RiskLevel =
    parsed.riskLevel === "HIGH" || parsed.riskLevel === "MEDIUM"
      ? parsed.riskLevel
      : "LOW";

  return {
    summary: parsed.summary ?? "Рев'ю завершено.",
    riskLevel,
    findings: Array.isArray(parsed.findings) ? parsed.findings : [],
    tokensUsed,
  };
}