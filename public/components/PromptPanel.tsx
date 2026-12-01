import type { QuestionCategory, ReasoningEffort } from "../../api/types";
import { CATEGORY_MAP, CATEGORY_PRESETS } from "../presets";

interface PromptPanelProps {
  category: QuestionCategory;
  systemPrompt: string;
  prompt: string;
  temperature: number;
  maxTokens: number;
  reasoningEffort: ReasoningEffort;
  running: boolean;
  canRun: boolean;
  onCategoryChange: (category: QuestionCategory) => void;
  onSystemPromptChange: (value: string) => void;
  onPromptChange: (value: string) => void;
  onTemperatureChange: (value: number) => void;
  onMaxTokensChange: (value: number) => void;
  onReasoningEffortChange: (value: ReasoningEffort) => void;
  onLoadPreset: () => void;
  onRun: () => void;
  onCancel: () => void;
}

export function PromptPanel({
  category,
  systemPrompt,
  prompt,
  temperature,
  maxTokens,
  reasoningEffort,
  running,
  canRun,
  onCategoryChange,
  onSystemPromptChange,
  onPromptChange,
  onTemperatureChange,
  onMaxTokensChange,
  onReasoningEffortChange,
  onLoadPreset,
  onRun,
  onCancel,
}: PromptPanelProps) {
  const activePreset = CATEGORY_MAP[category];

  return (
    <section className="card">
      <div className="section-title">
        <span>Tipo de pregunta y Prompt</span>
        {category !== "custom" && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={onLoadPreset}
          >
            Restaurar ejemplo
          </button>
        )}
      </div>

      <div className="category-pills">
        {CATEGORY_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`pill ${preset.id === category ? "active" : ""}`}
            onClick={() => onCategoryChange(preset.id)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <p className="category-desc">{activePreset.description}</p>

      <div className="field">
        <label htmlFor="system-prompt">System prompt (opcional)</label>
        <textarea
          id="system-prompt"
          className="textarea"
          rows={2}
          value={systemPrompt}
          onChange={(e) => onSystemPromptChange(e.target.value)}
          placeholder="Instrucciones de rol o formato de salida..."
        />
      </div>

      <div className="field">
        <label htmlFor="user-prompt">Prompt de prueba</label>
        <textarea
          id="user-prompt"
          className="textarea"
          rows={6}
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder="Escribe o pega aquí el texto scrapeado, duda de investigación, arquitectura o código..."
        />
      </div>

      <div className="controls-row">
        <div className="mini-inputs">
          <div className="field">
            <label htmlFor="temperature">Temperature</label>
            <input
              id="temperature"
              className="input"
              type="number"
              min={0}
              max={2}
              step={0.1}
              value={temperature}
              onChange={(e) => onTemperatureChange(Number(e.target.value))}
            />
          </div>
          <div className="field">
            <label htmlFor="max-tokens">Max tokens</label>
            <input
              id="max-tokens"
              className="input"
              type="number"
              min={64}
              max={8192}
              step={128}
              value={maxTokens}
              onChange={(e) => onMaxTokensChange(Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ width: "160px" }}>
            <label htmlFor="reasoning-effort">Razonamiento</label>
            <select
              id="reasoning-effort"
              className="select"
              value={reasoningEffort}
              onChange={(e) =>
                onReasoningEffortChange(e.target.value as ReasoningEffort)
              }
            >
              <option value="default">Por defecto</option>
              <option value="none">Desactivado</option>
              <option value="low">Bajo (low)</option>
              <option value="medium">Medio (medium)</option>
              <option value="high">Alto (high)</option>
            </select>
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.5rem" }}>
          {running && (
            <button
              type="button"
              className="btn"
              onClick={onCancel}
            >
              Cancelar
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canRun || running}
            onClick={onRun}
          >
            {running ? "Ejecutando benchmark..." : "Ejecutar benchmark"}
          </button>
        </div>
      </div>
    </section>
  );
}
