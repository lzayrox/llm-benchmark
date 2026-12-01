import { useState } from "react";
import type { BenchmarkResponse } from "../../api/types";
import { CATEGORY_MAP } from "../presets";

interface ResultCardsProps {
  benchmark: BenchmarkResponse;
  history: BenchmarkResponse[];
  pendingCount?: number;
  totalCount?: number;
  onSelectRun: (runId: string) => void;
  onRate: (runId: string, model: string, score: number) => void;
}

function formatLatency(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
}

function buildEvaluationText(benchmark: BenchmarkResponse): string {
  const category = CATEGORY_MAP[benchmark.category];
  const sections = benchmark.results.map((item, idx) => {
    const metrics = [
      `latencia: ${formatLatency(item.latencyMs)}`,
      item.tokensPerSecond !== undefined ? `${item.tokensPerSecond} tok/s` : null,
      item.completionTokens !== undefined ? `${item.completionTokens} tokens` : null,
    ]
      .filter(Boolean)
      .join(" | ");

    const body = item.ok
      ? item.content || "(Respuesta vacía)"
      : `ERROR: ${item.error ?? "Desconocido"}`;

    return `### ${idx + 1}. ${item.model}\n- Estado: ${item.ok ? "OK" : "Error"} (${metrics})\n\n\`\`\`\n${body}\n\`\`\``;
  });

  return [
    `Evalúa las siguientes respuestas de LLMs para la categoría **${category.label}** (${category.description}).`,
    `Puntúa cada modelo del 1 al 5 en calidad, comenta brevemente aciertos/errores y recomienda el ganador considerando calidad y velocidad.`,
    ``,
    `## Prompt`,
    `\`\`\`\n${benchmark.prompt}\n\`\`\``,
    ``,
    `## Respuestas (${benchmark.results.length} modelos)`,
    ...sections,
  ].join("\n\n");
}

export function ResultCards({
  benchmark,
  history,
  pendingCount = 0,
  totalCount,
  onSelectRun,
  onRate,
}: ResultCardsProps) {
  const [copied, setCopied] = useState(false);
  const categoryLabel = CATEGORY_MAP[benchmark.category].label;

  const handleCopy = async () => {
    const text = buildEvaluationText(benchmark);
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="card">
      <div className="section-title">
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
          <span>
            Resultados · {categoryLabel}
            {pendingCount > 0 && totalCount !== undefined
              ? ` (${benchmark.results.length}/${totalCount} recibidos...)`
              : ""}
          </span>
          {benchmark.reasoningEffort && (
            <span className="badge">
              razonamiento: {benchmark.reasoningEffort}
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
          {history.length > 1 ? (
            <select
              className="select"
              style={{ width: "auto", fontSize: "0.8rem", padding: "0.25rem 0.5rem" }}
              value={benchmark.id}
              onChange={(e) => onSelectRun(e.target.value)}
            >
              {history.map((run, idx) => (
                <option key={run.id} value={run.id}>
                  #{history.length - idx} · {CATEGORY_MAP[run.category].label} (
                  {new Date(run.executedAt).toLocaleTimeString()}
                  {run.reasoningEffort ? ` · ${run.reasoningEffort}` : ""})
                </option>
              ))}
            </select>
          ) : (
            <span className="subtitle">
              {new Date(benchmark.executedAt).toLocaleTimeString()}
            </span>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleCopy}
            disabled={benchmark.results.length === 0}
          >
            {copied ? "Copiado ✓" : "Copiar para evaluar"}
          </button>
        </div>
      </div>

      {benchmark.results.length === 0 && pendingCount > 0 && (
        <p className="subtitle">Esperando primeras respuestas...</p>
      )}

      <div className="results-grid">
        {benchmark.results.map((item) => {
          const currentRating = item.rating ?? 0;

          return (
            <article
              key={item.model}
              className={`result-card ${item.ok ? "" : "error"}`}
            >
              <div className="result-header">
                <span className="result-model">{item.model}</span>
                <span className={`badge ${item.ok ? "ok" : "err"}`}>
                  {item.ok ? "OK" : "Error"}
                </span>
              </div>

              <div className="badges">
                <span className="badge">⏱ {formatLatency(item.latencyMs)}</span>
                {item.tokensPerSecond !== undefined && (
                  <span className="badge">⚡ {item.tokensPerSecond} tok/s</span>
                )}
                {item.completionTokens !== undefined && (
                  <span className="badge">{item.completionTokens} tokens</span>
                )}
              </div>

              <pre className="response-box">
                {item.ok ? item.content || "(Respuesta vacía)" : item.error}
              </pre>

              {item.ok && (
                <div className="rating-row">
                  <span>Calidad:</span>
                  <div className="stars">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={score}
                        type="button"
                        className={`star-btn ${currentRating >= score ? "active" : ""}`}
                        onClick={() => onRate(benchmark.id, item.model, score)}
                        title={`Calificar con ${score}/5`}
                      >
                        {score}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
