import { useState } from "react";
import type { ModelItem } from "../../api/types";

interface ModelSelectorProps {
  models: ModelItem[];
  loading: boolean;
  selected: string[];
  onChange: (next: string[]) => void;
}

export function ModelSelector({
  models,
  loading,
  selected,
  onChange,
}: ModelSelectorProps) {
  const [search, setSearch] = useState("");

  const filtered = models.filter((m) =>
    m.id.toLowerCase().includes(search.toLowerCase())
  );

  const toggle = (id: string) => {
    if (selected.includes(id)) {
      onChange(selected.filter((item) => item !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  return (
    <section className="card">
      <div className="section-title">
        <span>Modelos ({selected.length}/{models.length})</span>
        <div style={{ display: "flex", gap: "0.35rem" }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onChange(filtered.map((m) => m.id))}
            disabled={filtered.length === 0}
          >
            Todos
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onChange([])}
            disabled={selected.length === 0}
          >
            Limpiar
          </button>
        </div>
      </div>

      <input
        className="input"
        type="text"
        placeholder="Filtrar modelo..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {loading ? (
        <p className="subtitle" style={{ marginTop: "0.75rem" }}>
          Cargando modelos...
        </p>
      ) : filtered.length === 0 ? (
        <p className="subtitle" style={{ marginTop: "0.75rem" }}>
          No se encontraron modelos.
        </p>
      ) : (
        <div className="model-list">
          {filtered.map((model) => (
            <label key={model.id} className="model-option">
              <input
                type="checkbox"
                checked={selected.includes(model.id)}
                onChange={() => toggle(model.id)}
              />
              <span>{model.id}</span>
            </label>
          ))}
        </div>
      )}
    </section>
  );
}
