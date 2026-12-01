import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type {
  BenchmarkRequest,
  BenchmarkResponse,
  ModelBenchmarkResult,
  ModelItem,
  QuestionCategory,
  ReasoningEffort,
} from "./types";

const DB_PATH = Bun.env.DB_PATH ?? "data/benchmark.db";

if (DB_PATH !== ":memory:") {
  mkdirSync(dirname(DB_PATH), { recursive: true });
}

const CATEGORIES: Array<{
  id: QuestionCategory;
  label: string;
  description: string;
}> = [
  {
    id: "classification",
    label: "Clasificación de páginas",
    description:
      "Etiquetar texto scrapeado en categorías cerradas sin inventar etiquetas.",
  },
  {
    id: "extraction",
    label: "Extracción (Scraping → JSON)",
    description:
      "Convertir texto o HTML sucio en JSON estructurado sin inventar datos.",
  },
  {
    id: "research_qa",
    label: "Investigación / Q&A",
    description:
      "Responder preguntas de investigación con rigor y sin alucinaciones.",
  },
  {
    id: "architecture",
    label: "Arquitectura y Diseño",
    description:
      "Diseñar pipelines, elegir componentes y evaluar trade-offs técnicos.",
  },
  {
    id: "coding",
    label: "Código y Debugging",
    description:
      "Escribir parsers, scrapers o corregir bugs con código ejecutable.",
  },
  {
    id: "custom",
    label: "Personalizada",
    description:
      "Prueba libre con cualquier prompt o texto real de tu proyecto.",
  },
];

export const db = new Database(DB_PATH, { create: true });

db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

db.exec(`
  CREATE TABLE IF NOT EXISTS models (
    id TEXT PRIMARY KEY,
    owned_by TEXT,
    first_seen_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    description TEXT
  );

  CREATE TABLE IF NOT EXISTS benchmark_runs (
    id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL REFERENCES categories(id),
    system_prompt TEXT,
    prompt TEXT NOT NULL,
    temperature REAL,
    max_tokens INTEGER,
    reasoning_effort TEXT,
    executed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS benchmark_responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL REFERENCES benchmark_runs(id) ON DELETE CASCADE,
    model_id TEXT NOT NULL REFERENCES models(id),
    ok INTEGER NOT NULL,
    content TEXT,
    error TEXT,
    latency_ms INTEGER NOT NULL,
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    tokens_per_second REAL,
    rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
    notes TEXT,
    UNIQUE(run_id, model_id)
  );

  CREATE INDEX IF NOT EXISTS idx_runs_category ON benchmark_runs(category_id);
  CREATE INDEX IF NOT EXISTS idx_responses_run ON benchmark_responses(run_id);
  CREATE INDEX IF NOT EXISTS idx_responses_model ON benchmark_responses(model_id);

  CREATE VIEW IF NOT EXISTS v_ranking_by_category AS
  SELECT
    r.category_id,
    c.label AS category_label,
    res.model_id,
    COUNT(*) AS runs,
    SUM(res.ok) AS successes,
    ROUND(AVG(res.latency_ms)) AS avg_latency_ms,
    ROUND(AVG(res.tokens_per_second), 1) AS avg_tokens_per_second,
    ROUND(AVG(res.rating), 2) AS avg_rating,
    COUNT(res.rating) AS rated_count
  FROM benchmark_responses res
  JOIN benchmark_runs r ON r.id = res.run_id
  JOIN categories c ON c.id = r.category_id
  GROUP BY r.category_id, res.model_id;
`);

// Migración segura para bases de datos creadas antes de agregar reasoning_effort
const runColumns = db
  .query<{ name: string }, []>("PRAGMA table_info(benchmark_runs)")
  .all();
if (!runColumns.some((col) => col.name === "reasoning_effort")) {
  db.exec("ALTER TABLE benchmark_runs ADD COLUMN reasoning_effort TEXT;");
}

// Seed categorías y crear vistas por categoría
const upsertCategory = db.prepare(`
  INSERT INTO categories (id, label, description)
  VALUES (?1, ?2, ?3)
  ON CONFLICT(id) DO UPDATE SET
    label = excluded.label,
    description = excluded.description
`);

for (const cat of CATEGORIES) {
  upsertCategory.run(cat.id, cat.label, cat.description);
  db.exec(`
    CREATE VIEW IF NOT EXISTS v_${cat.id} AS
    SELECT
      r.id AS run_id,
      r.executed_at,
      r.prompt,
      res.model_id,
      res.ok,
      res.latency_ms,
      res.completion_tokens,
      res.tokens_per_second,
      res.rating,
      res.content,
      res.error
    FROM benchmark_responses res
    JOIN benchmark_runs r ON r.id = res.run_id
    WHERE r.category_id = '${cat.id}'
    ORDER BY r.executed_at DESC;
  `);
}

const upsertModelStmt = db.prepare(`
  INSERT INTO models (id, owned_by, first_seen_at)
  VALUES (?1, ?2, ?3)
  ON CONFLICT(id) DO UPDATE SET
    owned_by = COALESCE(excluded.owned_by, models.owned_by)
`);

const insertRunStmt = db.prepare(`
  INSERT INTO benchmark_runs (
    id, category_id, system_prompt, prompt, temperature, max_tokens, reasoning_effort, executed_at
  ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
`);

const insertResponseStmt = db.prepare(`
  INSERT INTO benchmark_responses (
    run_id, model_id, ok, content, error, latency_ms,
    prompt_tokens, completion_tokens, tokens_per_second, rating
  ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
`);

const updateRatingStmt = db.prepare(`
  UPDATE benchmark_responses
  SET rating = ?1
  WHERE run_id = ?2 AND model_id = ?3
`);

export function upsertModels(models: ModelItem[]): void {
  const now = new Date().toISOString();
  const tx = db.transaction((items: ModelItem[]) => {
    for (const m of items) {
      upsertModelStmt.run(m.id, m.owned_by ?? null, now);
    }
  });
  tx(models);
}

export function createBenchmarkRun(
  request: BenchmarkRequest,
  meta: { id: string; executedAt: string }
): void {
  insertRunStmt.run(
    meta.id,
    request.category,
    request.systemPrompt ?? null,
    request.prompt,
    request.temperature ?? 0.2,
    request.maxTokens ?? 2048,
    request.reasoningEffort ?? "default",
    meta.executedAt
  );
}

export function saveModelResponse(
  runId: string,
  res: ModelBenchmarkResult,
  seenAt: string = new Date().toISOString()
): void {
  const tx = db.transaction(() => {
    upsertModelStmt.run(res.model, null, seenAt);
    insertResponseStmt.run(
      runId,
      res.model,
      res.ok ? 1 : 0,
      res.content ?? null,
      res.error ?? null,
      res.latencyMs,
      res.promptTokens ?? null,
      res.completionTokens ?? null,
      res.tokensPerSecond ?? null,
      res.rating ?? null
    );
  });
  tx();
}

export function saveBenchmarkRun(
  request: BenchmarkRequest,
  response: BenchmarkResponse
): void {
  const now = response.executedAt;
  const tx = db.transaction(() => {
    createBenchmarkRun(request, { id: response.id, executedAt: now });
    for (const res of response.results) {
      upsertModelStmt.run(res.model, null, now);
      insertResponseStmt.run(
        response.id,
        res.model,
        res.ok ? 1 : 0,
        res.content ?? null,
        res.error ?? null,
        res.latencyMs,
        res.promptTokens ?? null,
        res.completionTokens ?? null,
        res.tokensPerSecond ?? null,
        res.rating ?? null
      );
    }
  });
  tx();
}

interface RunRow {
  id: string;
  category_id: QuestionCategory;
  prompt: string;
  reasoning_effort: ReasoningEffort | null;
  executed_at: string;
}

interface ResponseRow {
  run_id: string;
  model_id: string;
  ok: number;
  content: string | null;
  error: string | null;
  latency_ms: number;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  tokens_per_second: number | null;
  rating: number | null;
}

export function getBenchmarkHistory(): BenchmarkResponse[] {
  const runs = db
    .query<RunRow, []>(
      `SELECT id, category_id, prompt, reasoning_effort, executed_at
       FROM benchmark_runs
       ORDER BY executed_at DESC`
    )
    .all();

  if (runs.length === 0) return [];

  const responses = db
    .query<ResponseRow, []>(
      `SELECT run_id, model_id, ok, content, error, latency_ms,
              prompt_tokens, completion_tokens, tokens_per_second, rating
       FROM benchmark_responses
       ORDER BY id ASC`
    )
    .all();

  const byRun = new Map<string, ModelBenchmarkResult[]>();
  for (const row of responses) {
    const list = byRun.get(row.run_id) ?? [];
    list.push({
      model: row.model_id,
      ok: row.ok === 1,
      content: row.content ?? undefined,
      error: row.error ?? undefined,
      latencyMs: row.latency_ms,
      promptTokens: row.prompt_tokens ?? undefined,
      completionTokens: row.completion_tokens ?? undefined,
      tokensPerSecond: row.tokens_per_second ?? undefined,
      rating: row.rating ?? undefined,
    });
    byRun.set(row.run_id, list);
  }

  return runs.map((run) => ({
    id: run.id,
    category: run.category_id,
    prompt: run.prompt,
    reasoningEffort: run.reasoning_effort ?? undefined,
    executedAt: run.executed_at,
    results: byRun.get(run.id) ?? [],
  }));
}

export function updateResponseRating(
  runId: string,
  modelId: string,
  rating: number
): boolean {
  const info = updateRatingStmt.run(rating, runId, modelId);
  return info.changes > 0;
}

export function clearBenchmarkHistory(): void {
  db.exec("DELETE FROM benchmark_runs;");
}
