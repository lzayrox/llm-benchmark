import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import {
  clearBenchmarkHistory,
  getBenchmarkHistory,
  getChatModels,
  getModels,
  runBenchmark,
  runBenchmarkStream,
  updateResponseRating,
} from "./services";
import type { BenchmarkRequest, QuestionCategory } from "./types";

const VALID_CATEGORIES: ReadonlySet<string> = new Set<QuestionCategory>([
  "classification",
  "extraction",
  "research_qa",
  "architecture",
  "coding",
  "custom",
]);

export const apiRouter = new Hono();

apiRouter.get("/models", async (c) => {
  const models = await getModels();
  return c.json(models);
});

apiRouter.get("/models/chat", async (c) => {
  const chatModels = await getChatModels();
  return c.json(chatModels);
});

apiRouter.post("/benchmark", async (c) => {
  const body = (await c.req.json()) as Partial<BenchmarkRequest>;

  if (!Array.isArray(body.models) || body.models.length === 0) {
    return c.json({ error: "Debes seleccionar al menos un modelo." }, 400);
  }

  if (typeof body.prompt !== "string" || body.prompt.trim().length === 0) {
    return c.json({ error: "El prompt no puede estar vacío." }, 400);
  }

  const category: QuestionCategory =
    typeof body.category === "string" && VALID_CATEGORIES.has(body.category)
      ? (body.category as QuestionCategory)
      : "custom";

  const response = await runBenchmark({
    models: body.models,
    category,
    prompt: body.prompt.trim(),
    systemPrompt: body.systemPrompt,
    temperature: body.temperature,
    maxTokens: body.maxTokens,
    reasoningEffort: body.reasoningEffort,
  });

  return c.json(response);
});

apiRouter.post("/benchmark/stream", async (c) => {
  const body = (await c.req.json()) as Partial<BenchmarkRequest>;

  if (!Array.isArray(body.models) || body.models.length === 0) {
    return c.json({ error: "Debes seleccionar al menos un modelo." }, 400);
  }

  if (typeof body.prompt !== "string" || body.prompt.trim().length === 0) {
    return c.json({ error: "El prompt no puede estar vacío." }, 400);
  }

  const category: QuestionCategory =
    typeof body.category === "string" && VALID_CATEGORIES.has(body.category)
      ? (body.category as QuestionCategory)
      : "custom";

  const request: BenchmarkRequest = {
    models: body.models,
    category,
    prompt: body.prompt.trim(),
    systemPrompt: body.systemPrompt,
    temperature: body.temperature,
    maxTokens: body.maxTokens,
    reasoningEffort: body.reasoningEffort,
  };

  return streamSSE(c, async (stream) => {
    const keepAlive = setInterval(() => {
      void stream.writeSSE({ event: "ping", data: "" }).catch(() => {});
    }, 5000);

    try {
      await runBenchmarkStream(request, {
        onStart: async (run) => {
          await stream.writeSSE({
            event: "start",
            data: JSON.stringify(run),
          });
        },
        onResult: async (result) => {
          await stream.writeSSE({
            event: "result",
            data: JSON.stringify(result),
          });
        },
      });

      await stream.writeSSE({
        event: "done",
        data: "{}",
      });
    } finally {
      clearInterval(keepAlive);
    }
  });
});

apiRouter.get("/benchmark/history", (c) => {
  const history = getBenchmarkHistory();
  return c.json(history);
});

apiRouter.patch("/benchmark/:runId/rating", async (c) => {
  const runId = c.req.param("runId");
  const body = (await c.req.json()) as { model?: string; rating?: number };

  if (typeof body.model !== "string" || body.model.trim().length === 0) {
    return c.json({ error: "Falta el campo model." }, 400);
  }

  if (
    typeof body.rating !== "number" ||
    !Number.isInteger(body.rating) ||
    body.rating < 1 ||
    body.rating > 5
  ) {
    return c.json({ error: "El rating debe ser un entero entre 1 y 5." }, 400);
  }

  const updated = updateResponseRating(runId, body.model, body.rating);
  if (!updated) {
    return c.json({ error: "Respuesta no encontrada." }, 404);
  }

  return c.json({ ok: true });
});

apiRouter.delete("/benchmark/history", (c) => {
  clearBenchmarkHistory();
  return c.json({ ok: true });
});
