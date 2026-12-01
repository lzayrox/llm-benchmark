# LLM Benchmark

Herramienta ligera con **Bun + Hono + React + SQLite (`bun:sqlite`)** para comparar modelos LLM en paralelo por tipo de pregunta (clasificación de páginas scrapeadas, extracción HTML → JSON, investigación Q&A, arquitectura y código).

## Requisitos

* [Bun](https://bun.sh) v1.2+

## Instalación y uso

1. **Instalar dependencias:**
   ```bash
   bun install
   ```

2. **Configurar variables de entorno:**
   ```bash
   cp .env.example .env
   ```
   Edita `.env` con la `BASE_URL` y `API_KEY` de tu servidor compatible con OpenAI.

3. **Ejecutar el servidor:**
   ```bash
   # Modo desarrollo (con hot-reload)
   bun run dev

   # Modo normal
   bun run start
   ```

4. Abre [http://localhost:3000](http://localhost:3000) en tu navegador.

## Qué incluye

* **Ejecución en paralelo con streaming (SSE):** las respuestas aparecen en el orden en que responde cada modelo, con timeout de 90s por modelo y botón **Cancelar**.
* **6 categorías con prompts de ejemplo:** Clasificación de páginas, Extracción (Scraping → JSON), Investigación / Q&A, Arquitectura y Diseño, Código y Debugging, y Personalizada.
* **Control de parámetros:** `Temperature`, `Max tokens` y nivel de **Razonamiento** (`default`, `none`, `low`, `medium`, `high`).
* **Persistencia local en SQLite (`data/benchmark.db`):** tablas `models`, `categories`, `benchmark_runs` y `benchmark_responses`, más vistas por categoría (`v_classification`, `v_extraction`, `v_research_qa`, `v_architecture`, `v_coding`, `v_custom`) y `v_ranking_by_category`.
* **Evaluación rápida:** calificación `1–5`, selector de corridas anteriores, botón **Copiar para evaluar** y **Exportar JSON**.

## Scripts disponibles

* `bun run dev` — arranca con recarga en caliente (`bun --hot index.ts`).
* `bun run start` — arranca el servidor (`bun index.ts`).
* `bun run typecheck` — verifica tipos TypeScript (`bun check`).
