import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type {
  BenchmarkResponse,
  ModelBenchmarkResult,
  ModelItem,
  QuestionCategory,
  ReasoningEffort,
} from "../api/types";
import { ModelSelector } from "./components/ModelSelector";
import { PromptPanel } from "./components/PromptPanel";
import { RankingTable } from "./components/RankingTable";
import { ResultCards } from "./components/ResultCards";
import { CATEGORY_MAP } from "./presets";

function App() {
  const [models, setModels] = useState<ModelItem[]>([]);
  const [loadingModels, setLoadingModels] = useState(true);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);

  const [category, setCategory] = useState<QuestionCategory>("classification");
  const [systemPrompt, setSystemPrompt] = useState(
    CATEGORY_MAP.classification.defaultSystemPrompt
  );
  const [prompt, setPrompt] = useState(CATEGORY_MAP.classification.samplePrompt);
  const [temperature, setTemperature] = useState(0.2);
  const [maxTokens, setMaxTokens] = useState(2048);
  const [reasoningEffort, setReasoningEffort] =
    useState<ReasoningEffort>("default");

  const [running, setRunning] = useState(false);
  const [runningTotal, setRunningTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<BenchmarkResponse[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const activeRun =
    history.find((run) => run.id === selectedRunId) ?? history[0] ?? null;
  const isViewingLatest = activeRun !== null && activeRun.id === history[0]?.id;

  useEffect(() => {
    fetch("/models/chat")
      .then((res) => {
        if (!res.ok) throw new Error(`Error HTTP ${res.status}`);
        return res.json() as Promise<ModelItem[]>;
      })
      .then((data) => {
        setModels(data);
        setSelectedModels(data.map((m) => m.id));
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "No se pudieron cargar los modelos"
        );
      })
      .finally(() => setLoadingModels(false));

    fetch("/benchmark/history")
      .then((res) => (res.ok ? (res.json() as Promise<BenchmarkResponse[]>) : []))
      .then((data) => setHistory(data))
      .catch(() => {});
  }, []);

  const handleCategoryChange = (nextCategory: QuestionCategory) => {
    setCategory(nextCategory);
    const preset = CATEGORY_MAP[nextCategory];
    setSystemPrompt(preset.defaultSystemPrompt);
    if (nextCategory !== "custom") {
      setPrompt(preset.samplePrompt);
    }
  };

  const handleLoadPreset = () => {
    const preset = CATEGORY_MAP[category];
    setSystemPrompt(preset.defaultSystemPrompt);
    setPrompt(preset.samplePrompt);
  };

  const handleCancelBenchmark = () => {
    abortRef.current?.abort();
  };

  const handleRunBenchmark = async () => {
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setRunningTotal(selectedModels.length);
    setError(null);

    try {
      const res = await fetch("/benchmark/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          models: selectedModels,
          category,
          prompt,
          systemPrompt,
          temperature,
          maxTokens,
          reasoningEffort,
        }),
      });

      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Error HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let activeRunId: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          let eventType = "message";
          const dataLines: string[] = [];

          for (const line of rawEvent.split("\n")) {
            if (line.startsWith("event:")) {
              eventType = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5).trim());
            }
          }

          if (dataLines.length === 0) continue;
          const rawData = dataLines.join("\n");

          if (eventType === "start") {
            const run = JSON.parse(rawData) as BenchmarkResponse;
            activeRunId = run.id;
            setHistory((prev) => [run, ...prev]);
            setSelectedRunId(run.id);
          } else if (eventType === "result" && activeRunId) {
            const result = JSON.parse(rawData) as ModelBenchmarkResult;
            const targetId = activeRunId;
            setHistory((prev) =>
              prev.map((run) =>
                run.id === targetId
                  ? { ...run, results: [...run.results, result] }
                  : run
              )
            );
          }
        }
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError")) {
        setError(
          err instanceof Error ? err.message : "Error ejecutando el benchmark"
        );
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
      setRunningTotal(0);
    }
  };

  const handleRate = async (runId: string, model: string, score: number) => {
    setHistory((prev) =>
      prev.map((run) =>
        run.id !== runId
          ? run
          : {
              ...run,
              results: run.results.map((item) =>
                item.model === model ? { ...item, rating: score } : item
              ),
            }
      )
    );

    try {
      await fetch(`/benchmark/${runId}/rating`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, rating: score }),
      });
    } catch {
      setError("No se pudo guardar la calificación en SQLite.");
    }
  };

  const handleClearHistory = async () => {
    const confirmed = window.confirm(
      "¿Seguro que quieres borrar todo el historial y las respuestas guardadas en SQLite? Esta acción no se puede deshacer."
    );
    if (!confirmed) return;

    try {
      const res = await fetch("/benchmark/history", { method: "DELETE" });
      if (res.ok) {
        setHistory([]);
        setSelectedRunId(null);
      }
    } catch {
      setError("No se pudo borrar el historial en SQLite.");
    }
  };

  return (
    <main className="container">
      <header className="header">
        <div>
          <h1>LLM Benchmark</h1>
          <p className="subtitle">
            Comparación por categoría guardada en SQLite (data/benchmark.db)
          </p>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <div className="setup-grid">
        <ModelSelector
          models={models}
          loading={loadingModels}
          selected={selectedModels}
          onChange={setSelectedModels}
        />

        <PromptPanel
          category={category}
          systemPrompt={systemPrompt}
          prompt={prompt}
          temperature={temperature}
          maxTokens={maxTokens}
          reasoningEffort={reasoningEffort}
          running={running}
          canRun={selectedModels.length > 0 && prompt.trim().length > 0}
          onCategoryChange={handleCategoryChange}
          onSystemPromptChange={setSystemPrompt}
          onPromptChange={setPrompt}
          onTemperatureChange={setTemperature}
          onMaxTokensChange={setMaxTokens}
          onReasoningEffortChange={setReasoningEffort}
          onLoadPreset={handleLoadPreset}
          onRun={handleRunBenchmark}
          onCancel={handleCancelBenchmark}
        />
      </div>

      {activeRun && (
        <ResultCards
          benchmark={activeRun}
          history={history}
          pendingCount={
            running && isViewingLatest
              ? Math.max(0, runningTotal - activeRun.results.length)
              : 0
          }
          totalCount={running && isViewingLatest ? runningTotal : undefined}
          onSelectRun={setSelectedRunId}
          onRate={handleRate}
        />
      )}

      <RankingTable
        history={history}
        selectedModels={selectedModels}
        running={running}
        onClearHistory={handleClearHistory}
      />
    </main>
  );
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(<App />);
}
