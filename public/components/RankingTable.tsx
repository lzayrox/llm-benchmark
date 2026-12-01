import { useState } from "react";
import type { BenchmarkResponse, QuestionCategory } from "../../api/types";
import { CATEGORY_PRESETS } from "../presets";

interface RankingTableProps {
  history: BenchmarkResponse[];
  selectedModels: string[];
  running: boolean;
  onClearHistory: () => void;
}

interface ModelStats {
  model: string;
  runs: number;
  successes: number;
  totalLatencyMs: number;
  tpsSum: number;
  tpsCount: number;
  ratingSum: number;
  ratingCount: number;
}

export function RankingTable({
  history,
  selectedModels,
  running,
  onClearHistory,
}: RankingTableProps) {
  const [filter, setFilter] = useState<QuestionCategory | "all">("all");

  const filteredRuns =
    filter === "all"
      ? history
      : history.filter((entry) => entry.category === filter);

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      filter,
      totalRuns: filteredRuns.length,
      runs: filteredRuns,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `benchmark-${filter}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const statsMap = new Map<string, ModelStats>();

  for (const modelId of selectedModels) {
    statsMap.set(modelId, {
      model: modelId,
      runs: 0,
      successes: 0,
      totalLatencyMs: 0,
      tpsSum: 0,
      tpsCount: 0,
      ratingSum: 0,
      ratingCount: 0,
    });
  }

  for (const entry of filteredRuns) {
    for (const res of entry.results) {
      const current = statsMap.get(res.model) ?? {
        model: res.model,
        runs: 0,
        successes: 0,
        totalLatencyMs: 0,
        tpsSum: 0,
        tpsCount: 0,
        ratingSum: 0,
        ratingCount: 0,
      };

      current.runs += 1;
      current.totalLatencyMs += res.latencyMs;

      if (res.ok) {
        current.successes += 1;
        if (res.tokensPerSecond !== undefined) {
          current.tpsSum += res.tokensPerSecond;
          current.tpsCount += 1;
        }
      }

      if (res.rating !== undefined && res.rating > 0) {
        current.ratingSum += res.rating;
        current.ratingCount += 1;
      }

      statsMap.set(res.model, current);
    }
  }

  const rows = Array.from(statsMap.values()).sort((a, b) => {
    if (a.runs === 0 && b.runs > 0) return 1;
    if (b.runs === 0 && a.runs > 0) return -1;
    if (a.runs === 0 && b.runs === 0) return a.model.localeCompare(b.model);
    const ratingA = a.ratingCount > 0 ? a.ratingSum / a.ratingCount : -1;
    const ratingB = b.ratingCount > 0 ? b.ratingSum / b.ratingCount : -1;
    if (ratingB !== ratingA) return ratingB - ratingA;
    return a.totalLatencyMs / a.runs - b.totalLatencyMs / b.runs;
  });

  return (
    <section className="card">
      <div className="section-title">
        <span>Ranking acumulado ({filteredRuns.length} ejecuciones)</span>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
          <select
            className="select"
            style={{ width: "auto" }}
            value={filter}
            onChange={(e) =>
              setFilter(e.target.value as QuestionCategory | "all")
            }
          >
            <option value="all">Todas las categorías</option>
            {CATEGORY_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleExportJson}
            disabled={filteredRuns.length === 0}
          >
            Exportar JSON
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onClearHistory}
            disabled={history.length === 0}
          >
            Borrar historial
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="subtitle">
          Aún no hay ejecuciones en esta categoría. Ejecuta un benchmark para ver el ranking.
        </p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Modelo</th>
                <th>Pruebas</th>
                <th>Éxito</th>
                <th>Latencia prom.</th>
                <th>Velocidad prom.</th>
                <th>Calidad prom.</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const hasRuns = row.runs > 0;
                const avgLatency = hasRuns
                  ? Math.round(row.totalLatencyMs / row.runs)
                  : null;
                const avgTps =
                  row.tpsCount > 0
                    ? `${(row.tpsSum / row.tpsCount).toFixed(1)} tok/s`
                    : "—";
                const avgRating =
                  row.ratingCount > 0
                    ? `${(row.ratingSum / row.ratingCount).toFixed(1)} / 5`
                    : hasRuns
                      ? "Sin calificar"
                      : "—";

                return (
                  <tr key={row.model}>
                    <td>
                      <strong>{row.model}</strong>
                    </td>
                    <td>{row.runs}</td>
                    <td>
                      {hasRuns ? (
                        `${row.successes}/${row.runs}`
                      ) : (
                        <span className={`badge ${running ? "" : "err"}`}>
                          {running
                            ? "Esperando..."
                            : filteredRuns.length > 0
                              ? "Sin respuesta"
                              : "Pendiente"}
                        </span>
                      )}
                    </td>
                    <td>
                      {avgLatency === null
                        ? "—"
                        : avgLatency >= 1000
                          ? `${(avgLatency / 1000).toFixed(2)}s`
                          : `${avgLatency}ms`}
                    </td>
                    <td>{avgTps}</td>
                    <td>{avgRating}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
