import {
  clearBenchmarkHistory,
  createBenchmarkRun,
  getBenchmarkHistory,
  saveBenchmarkRun,
  saveModelResponse,
  updateResponseRating,
  upsertModels,
} from "./db";
import type {
  BenchmarkRequest,
  BenchmarkResponse,
  ModelBenchmarkResult,
  ModelItem,
  ModelsResponse,
} from "./types";

const baseUrl = Bun.env.BASE_URL;
const apiKey = Bun.env.API_KEY;

// Palabras clave de modelos excluidos o que NO son de chat estándar
const NON_CHAT_KEYWORDS = [
  "embedding",
  "whisper",
  "asr",
  "tts",
  "kokoro",
  "fish",
  "aligner",
  "diffusion",
  "laya",
];

interface ChatCompletionResponse {
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: string | null;
      reasoning_content?: string | null;
      reasoning?: string | null;
      thinking?: string | null;
      thought?: string | null;
      refusal?: string | null;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    completion_tokens_details?: {
      reasoning_tokens?: number;
    };
  };
}

export async function getModels(): Promise<ModelItem[]> {
  const res = await fetch(`${baseUrl}/models`, {
    headers: {
      Authorization: `Bearer ${apiKey ?? "no-key"}`,
    },
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Error HTTP ${res.status}: ${errorText}`);
  }

  const json = (await res.json()) as ModelsResponse;
  upsertModels(json.data);
  return json.data;
}

export async function getChatModels(): Promise<ModelItem[]> {
  const models = await getModels();

  return models.filter((m) => {
    const isHealthy = m.status === "healthy";
    const isNonChat = NON_CHAT_KEYWORDS.some((kw) =>
      m.id.toLowerCase().includes(kw)
    );
    return isHealthy && !isNonChat;
  });
}

async function runModelBenchmark(
  model: string,
  request: BenchmarkRequest
): Promise<ModelBenchmarkResult> {
  const start = performance.now();

  const messages: Array<{ role: "system" | "user"; content: string }> = [];
  if (request.systemPrompt?.trim()) {
    messages.push({ role: "system", content: request.systemPrompt.trim() });
  }
  messages.push({ role: "user", content: request.prompt });

  const basePayload: Record<string, unknown> = {
    model,
    messages,
    temperature: request.temperature ?? 0.2,
    max_tokens: request.maxTokens ?? 2048,
  };

  const payload: Record<string, unknown> = { ...basePayload };
  const effort = request.reasoningEffort;

  if (effort && effort !== "default") {
    if (effort === "none") {
      payload.reasoning_effort = "none";
      payload.chat_template_kwargs = { enable_thinking: false };
    } else {
      payload.reasoning_effort = effort;
      payload.chat_template_kwargs = { enable_thinking: true };
    }
  }

  const timeoutMs = 90_000;

  try {
    let res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey ?? "no-key"}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });

    // Si el modelo/servidor rechaza los campos de razonamiento con 400, reintentar sin ellos
    if (res.status === 400 && effort && effort !== "default") {
      res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey ?? "no-key"}`,
        },
        body: JSON.stringify(basePayload),
        signal: AbortSignal.timeout(timeoutMs),
      });
    }

    const latencyMs = Math.round(performance.now() - start);

    if (!res.ok) {
      const errorText = await res.text();
      return {
        model,
        ok: false,
        error: `HTTP ${res.status}: ${errorText}`,
        latencyMs,
      };
    }

    const json = (await res.json()) as ChatCompletionResponse;
    const choice = json.choices?.[0];
    const msg = choice?.message;
    const finishReason = choice?.finish_reason ?? "desconocido";
    const reasoningTokens =
      json.usage?.completion_tokens_details?.reasoning_tokens;

    const rawContent = typeof msg?.content === "string" ? msg.content.trim() : "";
    const rawReasoning = [
      msg?.reasoning_content,
      msg?.reasoning,
      msg?.thinking,
      msg?.thought,
    ]
      .find((v): v is string => typeof v === "string" && v.trim().length > 0)
      ?.trim() ?? "";
    const rawRefusal = typeof msg?.refusal === "string" ? msg.refusal.trim() : "";

    let content = rawContent;
    if (!content) {
      if (rawReasoning) {
        content = `[Respuesta vacía · finish_reason=${finishReason} · solo razonamiento]\n\n${rawReasoning}`;
      } else if (rawRefusal) {
        content = `[Rechazado por el modelo · finish_reason=${finishReason}]\n\n${rawRefusal}`;
      } else {
        const motivo =
          finishReason === "length"
            ? "Se alcanzó el límite de max_tokens antes de generar texto final (el servidor omitió los tokens de razonamiento)."
            : `El servidor devolvió content vacío (finish_reason=${finishReason}).`;
        const extra =
          reasoningTokens !== undefined
            ? `\nreasoning_tokens: ${reasoningTokens}`
            : "";
        content = `[Diagnóstico] ${motivo}${extra}\n\nRespuesta cruda de choices[0]:\n${JSON.stringify(choice ?? json, null, 2)}`;
      }
    }
    const promptTokens = json.usage?.prompt_tokens;
    const completionTokens = json.usage?.completion_tokens;
    const tokensPerSecond =
      completionTokens && latencyMs > 0
        ? Number((completionTokens / (latencyMs / 1000)).toFixed(1))
        : undefined;

    return {
      model,
      ok: true,
      content,
      latencyMs,
      promptTokens,
      completionTokens,
      tokensPerSecond,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    return {
      model,
      ok: false,
      error: isTimeout
        ? `Timeout: el modelo no respondió en ${Math.round(timeoutMs / 1000)}s`
        : err instanceof Error
          ? err.message
          : "Error desconocido",
      latencyMs,
    };
  }
}

export async function runBenchmark(
  request: BenchmarkRequest
): Promise<BenchmarkResponse> {
  const results = await Promise.all(
    request.models.map((model) => runModelBenchmark(model, request))
  );

  const response: BenchmarkResponse = {
    id: crypto.randomUUID(),
    category: request.category,
    prompt: request.prompt,
    reasoningEffort: request.reasoningEffort ?? "default",
    executedAt: new Date().toISOString(),
    results,
  };

  saveBenchmarkRun(request, response);
  return response;
}

export async function runBenchmarkStream(
  request: BenchmarkRequest,
  callbacks: {
    onStart: (run: BenchmarkResponse) => Promise<void> | void;
    onResult: (result: ModelBenchmarkResult) => Promise<void> | void;
  }
): Promise<void> {
  const id = crypto.randomUUID();
  const executedAt = new Date().toISOString();

  createBenchmarkRun(request, { id, executedAt });

  await callbacks.onStart({
    id,
    category: request.category,
    prompt: request.prompt,
    reasoningEffort: request.reasoningEffort ?? "default",
    executedAt,
    results: [],
  });

  await Promise.all(
    request.models.map(async (model) => {
      const result = await runModelBenchmark(model, request);
      saveModelResponse(id, result, executedAt);
      await callbacks.onResult(result);
    })
  );
}

export {
  clearBenchmarkHistory,
  getBenchmarkHistory,
  updateResponseRating,
};
