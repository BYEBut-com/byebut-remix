# Trend Signals — minería de metadata pública de video viral

**Estado**: spec v1 · **Fecha**: 2026-12-23
**Propósito**: cosechar metadata pública y factual de video (YouTube primero)
para patrones virales, series temporales de señal y briefs de contenido.
**Hereda la regla de oro de `EXTERNAL_SIGNALS_SOURCES.md` §0**: ningún dato
entra sin `{source, url, fetched_at, tier}`. Metadata ≠ contenido: solo
campos factuales. Nunca audio, video, frames ni transcripts.

## 2. Fuentes y tiers

| Fuente | Método | Campos | Tier | Notas |
|---|---|---|---|---|
| YouTube oEmbed | `youtube.com/oembed?url=…&format=json` | title, author | T1 | oficial, sin key |
| Channel RSS | `feeds/videos.xml?channel_id=UC…` | últimos uploads: id, title, desc, published | T1 | oficial, sin key, sin stats |
| YouTube Data API v3 | `videos.list` (50 ids/call), `channels.list` | views, likes, comments, tags, duration, subs | T1 | key gratis, 10k units/día |
| Trending page | scrape | ranking país | T3 | gris → solo manual |
| Trackers (viralshooter, virallab, socialblade) | manual | velocity, outlier, trending rank | T3 | jamás en loop, nunca sostienen belief solos |
| TikTok Creative Center | — | trends por región | T3 | fase posterior |

Pipeline automático: **solo fuentes oficiales keyless** + Data API si hay
`YOUTUBE_API_KEY`. Trackers = enriquecimiento manual bajo demanda.

## 3. Datos

- Fase 0 (pre-tabla): `.agents/data/public-research/video-signals.jsonl`
  — append-only, dedup por (video_id, source_id) con ventana `--refresh-hours`.
- Fase 2 (producto): tabla `video_signals` (migración
  `20261223120000_video_signals.sql`) — series temporales consultables.
  Velocidad = diff entre snapshots del mismo video_id (nunca se almacena
  un derivado que no se pueda recalcular).
- Derivados calculados al leer: `outlier_ratio = views/channel_subs`,
  `velocity`, `format_bucket` (<60s = shorts), `niche` (watchlist).

## 4. Pipeline

```
.harness/video-watchlist.json
  → scripts/research/video-signals-harvest.mjs   (RSS→oEmbed→Data API batch)
  → .agents/data/public-research/video-signals.jsonl
  → scripts/research/video-pattern-distill.mjs   (batch → LLM :8092 → patrones)
  → .agents/data/public-research/video-patterns.jsonl  (fuera de batería canónica)
  → [fase 2] tabla video_signals + endpoint /api/v1/trends/{niche}
    + oráculo prediction-sidecar + briefs Studio/marketing
```

## 5. Guardarraíles

1. Solo metadata factual — nunca media ni transcripts.
2. Cuota Data API: `videos.list` 50 ids/call; `search.list` (100 u) solo
   bootstrap manual de watchlist.
3. Trackers T3 jamás en fetch autónomo ni sosteniendo beliefs.
4. Politeness: ≥300ms entre requests, UA `ByeBut-TrendSignals/1.0`,
   sequential (nunca paralelo contra youtube.com).
5. Anti-copia en destilación: patrones abstractos + hipótesis, evidence =
   video_ids citables, nunca excerpts.
6. `niche` viene de la watchlist, no del LLM — el clasificador no inventa
   categorías.

## 6. Watchlist semilla

`.harness/video-watchlist.json` — canales por nicho alineado a producto
(familias/parental-tech, edtech es-419, creator-tools, ai-tools,
gaming/casino-adjacent). Channel IDs verificables; los no confirmados van
en `to_verify` hasta resolverlos vía oEmbed.

## 7. Métricas de éxito (fase 0)

- ≥80% de videos de watchlist con stats T1 en <24h de publicación.
- ≥1 propuesta de patrón útil por corrida semanal (≥5 videos evidencia).
- <1% de cuota diaria Data API en régimen.
