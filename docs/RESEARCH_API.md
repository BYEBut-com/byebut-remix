# ByeBut Research Service — API multi-fuente de investigación web

> **Estado**: producción en `rust-prediction-sidecar` (:8087) — módulo
> `src/prediction_modules/web_research.rs`. Expuesto vía Express en
> `/api/v1/predictions/research/*` (`server/routes/predictions-rust.ts`).
> **Última revisión**: 2026-11-20.

Servicio de investigación web que consulta **19 proveedores públicos en
paralelo**, con query planner por categorías, circuit breaker, caché,
corroboración cruzada entre fuentes y auth por API keys con tiers
(billing-ready). Nunca inventa datos: solo reporta lo que cada fuente
devolvió, con `retrieval_date` real por `DataSource`.

## Proveedores (catálogo vivo: `GET /research/sources`)

| Categoría | Proveedores                                                                                    | Tier                   |
| --------- | ---------------------------------------------------------------------------------------------- | ---------------------- |
| academic  | arXiv, Semantic Scholar, OpenAlex, Europe PMC, Crossref, Unpaywall (post-pass DOI→PDF OA)      | primary / aggregator   |
| news      | GDELT DOC 2.0 (global, tiempo real, 7d), Google News RSS (es-419/UY, en-US/US)                 | aggregator             |
| dev       | GitHub Search + READMEs (`GITHUB_TOKEN` opcional), crates.io, npm, Hugging Face, StackExchange | primary / community    |
| data      | Wikidata (`wbsearchentities`)                                                                  | primary                |
| community | HackerNews (Algolia), Reddit                                                                   | aggregator / community |
| web       | Wikipedia (es/en), DuckDuckGo Instant Answer, Brave Search (`BRAVE_SEARCH_API_KEY` opcional)   | community / aggregator |

Todo sin API key obligatoria. Opcionales por env: `GITHUB_TOKEN`,
`BRAVE_SEARCH_API_KEY`. Unpaywall usa `BYEBUT_RESEARCH_EMAIL` (default
`research@byebut.com`).

## Endpoints

### `POST /api/v1/predictions/research/query`

Body:

```json
{
  "query": "fine-tuning llm medical study",
  "interpret": false,
  "learn": false,
  "mode": "fast",
  "repo": "byebut-remix",
  "sources": "auto",
  "depth": "fast"
}
```

| Campo       | Default  | Descripción                                                          |
| ----------- | -------- | -------------------------------------------------------------------- |
| `query`     | —        | requerido, texto libre es/en                                         |
| `interpret` | `true`   | interpretación LLM (`mode:"llm"`) o digest determinista              |
| `learn`     | `true`   | destila interpretación al dataset canónico (research_learnings)      |
| `mode`      | `fast`   | `"fast"` digest determinista ms / `"llm"` síntesis+autocrítica local |
| `repo`      | repo_tag | namespacing multi-workspace del aprendizaje                          |
| `sources`   | `auto`   | filtro: ids separados por coma (`"arxiv,gdelt"`) o `"all"`           |
| `depth`     | `fast`   | `"deep"` → todos los providers + per_page 10 + Unpaywall             |

Response (campos nuevos vs. versión anterior):

```json
{
  "status": "ok",
  "sources_retrieved": 9,
  "sources": [
    {
      "name": "...",
      "url": "...",
      "retrieval_date": "...",
      "data_points": ["..."],
      "is_validated": true,
      "provider": "arxiv",
      "category": "academic",
      "tier": "primary",
      "latency_ms": 812
    }
  ],
  "findings": ["..."],
  "provider_matrix": [
    {
      "provider": "arxiv",
      "name": "arXiv API",
      "category": "academic",
      "tier": "primary",
      "status": "ok",
      "latency_ms": 812,
      "results": 6
    }
  ],
  "corroboration": {
    "shared_identifiers": [
      {
        "kind": "doi",
        "value": "10.xxxx/...",
        "providers": ["semanticscholar", "openalex"],
        "mentions": 2
      }
    ],
    "category_coverage": { "academic": 4, "web": 2 },
    "sources_with_data": 9,
    "providers_consulted": 11
  },
  "plan": [
    "arxiv",
    "semanticscholar",
    "openalex",
    "europepmc",
    "crossref",
    "wikipedia",
    "duckduckgo",
    "brave"
  ],
  "cache_hit": false,
  "depth": "fast",
  "plan_tier": "open"
}
```

`provider_matrix[].status`: `ok` | `empty` | `failed` | `skipped_breaker`
| `skipped_no_key`.

### `GET /api/v1/predictions/research/sources`

Catálogo público: providers con `{id,name,category,tier,auth_required,
configured}` + `stats` agregadas (queries, cache hits, provider calls,
failures) + planes disponibles.

### `GET /api/v1/predictions/research/usage`

Consumo por API key del día UTC. Con keys configuradas requiere key válida
y solo muestra la propia.

## Query planner

`plan_providers(query, filter, deep)`:

- **Categorías detectadas** por keywords es/en → `academic`, `news`,
  `dev`, `data`, `community` (+ siempre `web`: Wikipedia, DDG, Brave).
- **Sin categoría detectada** → plan legacy (las 10 fuentes originales).
- **`sources:"all"` o `depth:"deep"`** → los 19 query providers.
- **Filtro explícito** `sources:"arxiv,gdelt"` → solo esos.

## Resiliencia

- Timeout 12s por request HTTP (+4s wrapper por provider).
- Deadline total síncrono de 90s para `/research/query` en `mode:"fast"` (default); si vence, responde HTTP 504 con `error:"research_timeout"`. El proxy Express espera hasta 95s para propagar esa respuesta.
- **`mode:"llm"` es asíncrono (HTTP 202)**: responde inmediatamente con `{"status":"accepted","job_id":"<uuid>","mode":"llm","poll_url":"/api/v1/predictions/research/jobs/<uuid>"}`, persiste el estado en `data/research_jobs.jsonl` y ejecuta el pipeline completo (traducción + recolección + interpretación LLM) en background con timeout de 300s. Consultar el resultado con `GET /api/v1/predictions/research/jobs/{job_id}` (`status`: `"pending"` | `"completed"` | `"failed"`).
- **Circuit breaker**: 3 fallos consecutivos por provider → skip 5min
  (`skipped_breaker` en la matriz).
- **Caché**: TTL 10min por (query normalizada, plan, depth), máx 256
  entradas con evicción por antigüedad. `cache_hit:true` en la respuesta.
- Paralelismo real vía `tokio::task::JoinSet` — todos los providers del
  plan disparan a la vez; el tiempo total ≈ provider más lento, no la suma.

## Corroboración

`corroboration.shared_identifiers` lista DOIs/URLs que aparecen en **más
de una fuente independiente** — la señal de verificación cruzada. Un DOI
presente en Semantic Scholar + OpenAlex + Crossref es evidencia más fuerte
que un solo paper indexado.

## Auth y billing (producto)

`BYEBUT_RESEARCH_API_KEYS` (comma-sep, formato `key` o `key:plan`):

| Plan               | Requests/día |
| ------------------ | ------------ |
| `free`             | 30           |
| `pro` / `business` | 500          |
| `enterprise`       | ilimitado    |

- Sin env configurada → API abierta (dev/staging).
- Rate limit por minuto: `BYEBUT_RESEARCH_RATE_PER_MIN` (default 30).
- Contadores in-memory por worker (día UTC + minuto). Para billing real
  persistente, migrar a `factcheck_store`-style SQLite como hace
  `/api/v1/factcheck/billing`.
- Auth: `Authorization: Bearer <key>` o header `x-api-key`.

## Consumidores internos

- `WebSearchAgent` / `DocumentationAgent` (:8084) → `search_agents.rs`
  (passthrough de `sources`/`depth`/`repo` vía `parameters`).
- `ContextBroker` → merge canónico + web.
- `factcheck.rs`, `strategic.rs`, `market_research_engine.rs`,
  `crypto_health_engine.rs`, `battery_regulator.rs` → `research()`
  (firma histórica `Vec<DataSource>`, plan auto + fast).

## Investigación pública de patrones

`node scripts/research/public-pattern-loop.mjs --query "..."` usa esta API
con `interpret:false` y `learn:false`, y luego pide al LLM local una síntesis
abstracta con adaptación original e hipótesis verificable. Las propuestas se
guardan en `.agents/data/public-research/proposals.jsonl`, fuera de la batería
canónica. Se persisten citas y síntesis, no los extractos usados como evidencia;
las frases extensas copiadas se rechazan. El script no genera ni modifica
código y no promueve resultados sin implementación y verificación posteriores.
Reenvía `SIDECAR_API_KEY` al servicio de investigación, `BYEBUT_RESEARCH_API_KEY`
si se configuró autenticación de producto y `BYEBUT_LLM_API_KEY` al LLM; nunca
persiste esos valores. La clave de investigación local debe coincidir con una
de las claves configuradas en `BYEBUT_RESEARCH_API_KEYS`.

`python scripts/github_harvest.py` es una etapa separada: consulta una
watchlist fija y deja solo metadatos de repositorios en
`.agents/data/public-research/candidates.jsonl`. No descarga README, código o
assets ni escribe en la batería. Los harvests legacy permanecen archivados,
pero se excluyen del RAG.


---

## Auditoría de frescura — 2026-12-21 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-20
> - Último commit del archivo: 2026-12-20
> - Commits del repo en la ventana de auditoría: 406
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-21T00-10-07Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-22 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-20
> - Último commit del archivo: 2026-12-21
> - Commits del repo en la ventana de auditoría: 400
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-22T00-09-05Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-23 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-20
> - Último commit del archivo: 2026-12-21
> - Commits del repo en la ventana de auditoría: 400
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-23T18-40-44Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
