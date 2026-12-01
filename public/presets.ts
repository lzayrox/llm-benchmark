import type { QuestionCategory } from "../api/types";

export interface CategoryPreset {
  id: QuestionCategory;
  label: string;
  description: string;
  defaultSystemPrompt: string;
  samplePrompt: string;
}

export const CATEGORY_PRESETS: CategoryPreset[] = [
  {
    id: "classification",
    label: "Clasificación de páginas",
    description: "Etiquetar texto scrapeado en categorías cerradas sin inventar etiquetas.",
    defaultSystemPrompt:
      "Eres un clasificador estricto de páginas web. Responde únicamente con un JSON válido con las claves: category, confidence (0-1) y reason (máx. 15 palabras).",
    samplePrompt: `Clasifica el siguiente fragmento scrapeado en UNA sola categoría de esta lista: [academico, noticias, ecommerce, foro, spam].

Texto scrapeado:
"Publicado en 2025 - Evaluamos 14 modelos abiertos de lenguaje en tareas de extracción estructurada sobre corpus HTML multilingüe usando F1 macro y latencia p95. Descargar PDF | Citar BibTeX."`,
  },
  {
    id: "extraction",
    label: "Extracción (Scraping → JSON)",
    description: "Convertir texto o HTML sucio en JSON estructurado sin inventar datos.",
    defaultSystemPrompt:
      "Extrae únicamente datos presentes en el texto. Si un campo no existe, usa null. Responde solo con JSON válido.",
    samplePrompt: `Extrae { "titulo", "autor", "fecha", "precio", "moneda", "etiquetas" } del siguiente HTML sucio:

<div class="post">
  <h1>Guía práctica de Crawling Distribuido</h1>
  <span class="meta">Por Ana Gómez · 14/03/2026</span>
  <p>Aprende a evitar bloqueos y manejar colas con Redis.</p>
  <ul class="tags"><li>scraping</li><li>python</li><li>redis</li></ul>
</div>`,
  },
  {
    id: "research_qa",
    label: "Investigación / Q&A",
    description: "Responder preguntas de investigación con rigor y sin alucinaciones.",
    defaultSystemPrompt:
      "Responde de forma precisa y concisa basándote solo en la evidencia proporcionada. Si la respuesta no está en el texto, indícalo explícitamente.",
    samplePrompt: `Contexto:
"En nuestro estudio con 5,000 páginas web gubernamentales, el filtrado previo por heurísticas DOM redujo el costo de tokens en un 42%, pero disminuyó el recall de tablas incrustadas en un 6%. No se midió el consumo energético."

Preguntas:
1. ¿Cuál fue el trade-off principal del filtrado previo por heurísticas DOM?
2. ¿Qué reducción de consumo energético se obtuvo?`,
  },
  {
    id: "architecture",
    label: "Arquitectura y Diseño",
    description: "Diseñar pipelines, elegir componentes y evaluar trade-offs técnicos.",
    defaultSystemPrompt:
      "Eres un arquitecto de software senior. Da respuestas estructuradas, concretas y justifica los trade-offs.",
    samplePrompt: `Diseña una arquitectura sencilla y escalable para hacer web scraping de 50,000 páginas diarias, limpiar el HTML, clasificar cada página con un LLM y guardar resultados para consultas analíticas.
Incluye: componentes principales, manejo de reintentos/rate-limits y cómo evitar cuellos de botella en la clasificación con LLM.`,
  },
  {
    id: "coding",
    label: "Código y Debugging",
    description: "Escribir parsers, scrapers o corregir bugs con código ejecutable.",
    defaultSystemPrompt:
      "Eres un ingeniero de software experto. Entrega código limpio, tipado y listo para ejecutar, seguido de una explicación breve.",
    samplePrompt: `Escribe una función en TypeScript que reciba un array de URLs y un límite de concurrencia (ej. 5), descargue cada página con timeout de 5 segundos y reintente hasta 2 veces en caso de error 429 o 5xx con backoff exponencial. Devuelve un resumen con éxitos y fallos sin abortar todo el lote.`,
  },
  {
    id: "custom",
    label: "Personalizada",
    description: "Prueba libre con cualquier prompt o texto real de tu proyecto.",
    defaultSystemPrompt: "",
    samplePrompt: "",
  },
];

export const CATEGORY_MAP: Record<QuestionCategory, CategoryPreset> =
  CATEGORY_PRESETS.reduce(
    (acc, preset) => {
      acc[preset.id] = preset;
      return acc;
    },
    {} as Record<QuestionCategory, CategoryPreset>
  );
