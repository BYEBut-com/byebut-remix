# AEO / Agent-Readiness — ByeBut Remix

> Estado: implementado y verificado en dev (2026-11-19). Deploy: próximo build de Vercel.

## Qué se implementó

| Pieza                | Archivo                                                                     | Qué hace                                                                                                                                                         |
| -------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `llms.txt` reescrito | `landing-next/public/llms.txt`                                              | Índice completo para agentes: verticales públicas, producto, APIs JSON, legales. Reemplaza links a `/dashboard/*` (inaccesibles sin auth) por landings públicas. |
| `llms-full.txt`      | `landing-next/src/app/llms-full.txt/route.ts`                               | Contenido consolidado: site map + **todo el blog completo** serializado a Markdown. Determinista (datos estructurados, sin LLM).                                 |
| Markdown del blog    | `landing-next/src/app/api/md/blog/[slug]/route.ts` + `api/md/blog/route.ts` | Cada post como `text/markdown` + índice por categoría.                                                                                                           |
| Content negotiation  | `landing-next/next.config.mjs` → `rewrites()`                               | Dos caminos al mismo Markdown: `/blog/{slug}.md` (sufijo) y `Accept: text/markdown` en `/blog/{slug}` (negociación de contenido).                                |
| Sitemap completo     | `landing-next/src/app/sitemap.ts`                                           | 56 URLs (antes ~20): verticales, producto, contenido, legal + **todos los posts del blog** importados desde `blogPosts.ts`.                                      |

## Decisión de diseño: route handlers, no middleware ni build-time

Se evaluaron tres opciones:

1. **Middleware runtime** (`middleware.ts`): descartada — el `middleware.ts` raíz de `landing-next` **no se ejecuta** (la app vive en `src/app`; Next exige `src/middleware.ts`). Además meter lógica ahí toca auth/subdominios/CSP — riesgo innecesario.
2. **Build-time estático** (script que emita `.md` en `public/`): descartada por ahora — requiere duplicar la serialización BlogPost→MD fuera de Next y regenerar en cada build; los route handlers dan el mismo resultado con una sola fuente de verdad.
3. **Route handlers + rewrites** (elegida): el contenido ya es data (`blogPosts.ts`), así que el Markdown se genera on-demand pero es determinista y cacheable (`force-static` + `s-maxage=86400`). Costo ~0, siempre fresco.

Cuando se agreguen landings estáticas en Markdown, la misma ruta `/api/md/{page}` puede extenderse; para páginas TSX pesadas la opción pasa a ser build-time con `turndown`/`readability`.

## URLs resultantes (verificadas en dev)

- `GET /llms-full.txt` → `text/markdown` (índice + blog completo)
- `GET /api/md/blog` → índice Markdown de posts por categoría
- `GET /api/md/blog/{slug}` o `GET /blog/{slug}.md` → post en Markdown
- `GET /blog/{slug}` con `Accept: text/markdown` → mismo Markdown (content negotiation)
- `GET /sitemap.xml` → 56 URLs

## Métricas de agentes (propuesta — no implementada aún)

Hoy solo hay señal indirecta: `X-Bot-Detection` en middleware (muerto) y headers de `next.config`. Para medir qué agentes leen qué:

- **Fase 1 (barata)**: Vercel Analytics/Web Analytics ya registra UAs y paths — filtrar bots conocidos (GPTBot, ClaudeBot, PerplexityBot, Google-Extended) en el dashboard. Costo: 0.
- **Fase 2**: route handlers `/api/md/*` pueden emitir un evento fire-and-forget al event bus (`rust-shared-modules/src/events/`, Redis Streams `byebut:agent_events`) con `{ua, path, format}` — reutiliza infra existente, alimenta ObservabilityAgent.
- **Métrica norte**: requests MD servidos/día por agente → valida si el ~80% token-saving tiene tráfico real y qué contenido conviene expandir.

## Pendiente conocido

- `middleware.ts` raíz está **muerto** (no corre con `src/app`). Si algún día se quiere content-negotiation por UA en TODAS las páginas, primero hay que moverlo a `src/middleware.ts` y auditar qué comportamiento latente se activa (auth gates, subdominios, CSP duplicada con next.config).
- Markdown de landings TSX (no blog) requiere build-time o render→MD; los APIs JSON públicas ya son la mejor superficie para agentes.
