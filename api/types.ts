export interface ModelItem {
  id: string;
  object: string;
  created: number;
  owned_by: string;
  status: "healthy" | "unhealthy" | string;
}

export interface ModelsResponse {
  object: "list";
  data: ModelItem[];
}

export type QuestionCategory =
  | "classification"
  | "extraction"
  | "research_qa"
  | "architecture"
  | "coding"
  | "custom";

export type ReasoningEffort = "default" | "none" | "low" | "medium" | "high";

export interface BenchmarkRequest {
  models: string[];
  category: QuestionCategory;
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  reasoningEffort?: ReasoningEffort;
}

export interface ModelBenchmarkResult {
  model: string;
  ok: boolean;
  content?: string;
  error?: string;
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
  tokensPerSecond?: number;
  rating?: number;
}

export interface BenchmarkResponse {
  id: string;
  category: QuestionCategory;
  prompt: string;
  reasoningEffort?: ReasoningEffort;
  executedAt: string;
  results: ModelBenchmarkResult[];
}
