# PLAN — Sistema de Marketing Autónomo Extraordinario (SME)

**Fecha**: 2026-11-08
**Estado**: PROPUESTA DE ARQUITECTURA — pendiente de aprobación para implementación
**Alcance**: landing + dashboards + backend predictors/agentes + todas las plataformas sociales + programa de referidos

---

## 1. ESTADO ACTUAL VERIFICADO (disco > docs > memoria)

### 1.1 Lo que EXISTE y funciona

| Pieza                    | Ubicación                                                                                                                                                            | Estado                                                                                                                                                                            |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing + ~50 verticales | `landing-next/src/app/**`                                                                                                                                            | LIVE — Next.js, Header segment-aware                                                                                                                                              |
| Dashboard de referidos   | `landing-next/src/app/dashboard/referrals/page.tsx`                                                                                                                  | Existe — stats, tiers, link `?ref=CODE`, compartir                                                                                                                                |
| API de referidos         | `landing-next/src/app/api/referrals/route.ts`                                                                                                                        | Supabase (service role + RLS por token)                                                                                                                                           |
| Captura de `?ref=`       | `landing-next/src/hooks/useReferralCapture.ts`                                                                                                                       | Existe                                                                                                                                                                            |
| Neural Media Studio      | `rust-media-sidecar/src/main.rs`                                                                                                                                     | 15+ endpoints reales: `/api/v1/media/generate-image`, `generate-video`, `adaptive/*`, `batch-generate`, `quality-check`, `templates`, fusion DPG/RDF/EPS/CAG, `/media/learning/*` |
| Video Studio UI          | `landing-next/src/app/(dashboard)/video-studio`, `app/video-studio`, `components/video/*` (VideoComposer, SovereignTimeline, ImageGenerator, ScheduledVideoUploader) | Existe                                                                                                                                                                            |
| Predictores              | `rust-prediction-sidecar`, `ai_predictor` (Ollama `byebut-mistral` + RAG canónico), `rust-shared-modules/src/prediction*`                                            | LIVE                                                                                                                                                                              |
| Subagentes reales        | `rust-autonomous-sidecar` — 12 registrados (registry en `src/subagents/mod.rs`)                                                                                      | LIVE — ver `docs/SUBAGENT_REGISTRY.md`                                                                                                                                            |
| Hook de contenido        | `landing-next/src/hooks/useContentGeneration.ts`                                                                                                                     | **MUERTO** — llama a `${RUST_SIDECAR_URL}/api/content-generation/generate` que **no existe en ningún backend**                                                                    |

### 1.2 Lo que NO existe (brechas críticas)

1. **Cero conectores de plataformas sociales reales.** Solo hay links en `FooterPremium.tsx` y un botón de login Facebook OAuth (`components/auth/facebook-oauth-button.tsx`). No hay publicación, scheduling, ni lectura de métricas para X, Reddit, Instagram, TikTok, YouTube, Twitch, Discord, Telegram, LinkedIn, GitHub.
2. **No hay orquestador de marketing.** Ningún módulo en los crates del workspace implementa campaign/content/publish logic. `content_generation_engine.rs` y demás módulos citados en AGENTS.md bajo `rust-sidecar/src/modules/` **no existen en disco** (ese directorio está vacío — es legacy).
3. **No hay loop de feedback de marketing.** No se capturan métricas de engagement de posts publicados → no alimentan `PredictionLearningEngine`.
4. **Header sin botón de referidos.** `NAVIGATION_CONFIG` en `Header.tsx` solo tiene anchors internos + verticales; no hay entrada al programa de referidos (requisito estilo GoMining).
5. **Sin email marketing.** No hay integración de proveedor (Resend/SendGrid/Postmark/etc.) ni templates transaccionales/lifecycle.
6. **Landing no está en tiempo real con el backend.** No hay suscripción a eventos de predictors/agentes (Supabase Realtime o WS) que alimente secciones dinámicas.

---

## 2. VISIÓN: "Marketing Nervous System" (MNS)

Un sistema donde **los predictores deciden, los agentes ejecutan, las plataformas reciben, y las métricas re-entrenan** — en tiempo real, con el humano supervisando desde dashboard.

```text
┌─────────────────────────────────────────────────────────────────┐
│  CAPA DE DECISIÓN (cerebro)                                      │
│  Unified Prediction Engine + MarketAgent + TimingPredictor       │
│  + trend detectors + audience segment predictors                 │
│  → decide QUÉ, DÓNDE, CUÁNDO, CON QUÉ TONO                        │
└──────────────┬──────────────────────────────────────────────────┘
               │ ContentBrief { platform, format, topic, CTA, time }
┌──────────────▼──────────────────────────────────────────────────┐
│  CAPA DE PRODUCCIÓN (manos)                                      │
│  Content Engine (Ollama byebut-mistral + canonical RAG)          │
│  → copy adaptado por plataforma (nicho/formato/límites API)      │
│  Neural Media Studio (rust-media-sidecar)                        │
│  → imagen/video/thumbnail por formato (feed, story, reel,Short)  │
│  Compliance layer (legal disclaimers por vertical/mercado)       │
└──────────────┬──────────────────────────────────────────────────┘
               │ AssetPackage { copy, media, schedule, targets[] }
┌──────────────▼──────────────────────────────────────────────────┐
│  CAPA DE DISTRIBUCIÓN (voz)                                      │
│  Platform Connectors (1 adapter por red, con su "nicho")         │
│  → OAuth, rate limits, formatos nativos, scheduling, retries     │
│  Publish Queue (prioridad por predicted engagement)              │
└──────────────┬──────────────────────────────────────────────────┘
               │ Post IDs + webhooks de métricas
┌──────────────▼──────────────────────────────────────────────────┐
│  CAPA DE APRENDIZAJE (memoria)                                   │
│  Metrics Ingestion → Engagement Predictor → PredictionLearning  │
│  → ajusta próximos ContentBriefs (closed loop verificable)       │
└─────────────────────────────────────────────────────────────────┘
        ▲                                              │
        │ Supabase Realtime / WS events                ▼
┌───────┴─────────────────────────────────────────────────────────┐
│  SUPERFICIES: landing (secciones vivas), dashboard/control,     │
│  programmatic ads (fase posterior)                              │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. ADAPTADORES DE PLATAFORMA — "cada red tiene su nicho"

Cada conector encapsula: OAuth2, scopes mínimos, formatos nativos, límites de API, mejores prácticas 2026, y normalización de métricas a un esquema único (`PlatformMetrics`).

| Plataforma                  | Prioridad | Formatos dominantes                        | Particularidad clave                                                                                                   |
| --------------------------- | --------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| **X (Twitter)**             | P0        | tweet, thread, article(X Articles), spaces | API v2 Free tier muy limitada → conviene buffer propio + Community Notes awareness; threads = max engagement B2B       |
| **LinkedIn**                | P0        | post, article, newsletter, carousel PDF    | El mejor ROI orgánico B2B/gobierno; API Community Management; documents carousel                                       |
| **YouTube**                 | P0        | Short (<60s), video, community post        | Shorts = mayor alcance; titles/descriptions SEO; chapters; pinned comment con referral link                            |
| **Reddit**                  | P0        | post, comment                              | **NO es billboard** — requiere valor genuino por sub; karma gates; multi-cuenta por nicho; riesgo de ban si se spammea |
| **Instagram**               | P1        | Reel, carousel, story                      | Graph API; Reels > feed; hashtags menos relevantes que TikTok pero saves/shares pesan                                  |
| **TikTok**                  | P1        | video vertical, photo carousel             | API restrictiva (posting solo para auditable apps); Content Posting API; hooks en 1.5s                                 |
| **Discord**                 | P1        | embed, announcement                        | Webhooks por servidor/canal; ideal comunidad Telegram/Discord propia                                                   |
| **Telegram**                | P1        | canal post, bot DM                         | Bot API libre; canales = broadcast; bots para onboarding referidos                                                     |
| **Twitch**                  | P2        | clip, stream overlay                       | IRC/chat API; clips automáticos de momentos predichos                                                                  |
| **Facebook/Meta**           | P2        | post, reel, story                          | Graph API; Pages API; weakest organic reach → ads                                                                      |
| **GitHub**                  | P2        | release notes, discussions, README         | No es red social masiva pero crítico para credibilidad dev/tooling; GitHub Sponsors                                    |
| **WhatsApp**                | P3        | template msg, broadcast                    | Business API pago por conversación; opt-in estricto                                                                    |
| **Email (Resend/Postmark)** | P0        | lifecycle, digest, referral invites        | Entregabilidad = dominio autenticado (SPF/DKIM/DMARC), warmup, unsubscribe 1-click (Gmail/Yahoo 2024+)                 |

**Omnichannel orchestration**: un `ContentBrief` se expande a N variantes nativas — no copy-paste. El predictor elige el subset de plataformas por audiencia objetivo + predicted engagement + compliance del vertical (ej. healthcare no puede prometer en TikTok).

---

## 4. PROGRAMA DE REFERIDOS — estilo GoMining, mejorado

### 4.1 Lo que ya existe

Página `dashboard/referrals` con stats/tiers/link `?ref=CODE` + API Supabase. Falta:

1. **Botón en Header** (`landing-next/src/components/sections/Header.tsx`): entrada "Referí y ganá" visible para usuarios logueados (y CTA de login para anónimos). GoMining lo pone como ítem primario del nav con icono de regalo — replicar patrón: icono `Gift`, posición post-CTA o en user menu, highlight sutil.
2. **Página pública `/refer`** (pre-login): landing del programa — cuánto se gana, tiers, cómo funciona — para que el link compartido convierta (hoy `?ref=` cae en home genérica).
3. **Lógica de recompensas** (la parte difícil, como dijiste):
   - Atribución: `?ref=CODE` → cookie/localStorage (`useReferralCapture` ya existe) → claim en registro (`api/auth/register` ya acepta referral).
   - Tiers progresivos con recompensas en $BYE + bonus days + eco-sprouts (schema ya insinuado en `ReferralTier`).
   - **Anti-fraude**: fingerprinting básico, detección de self-referral, velocity checks, aprobación manual de payouts grandes — `Guardian`/`SecurityAgent` pueden auditar.
   - **Leaderboard** + notificaciones cuando un referido sube de tier (email + Telegram/Discord bot).
   - Dashboard del referido: "te invitó X" → progress bar a siguiente tier.
4. **Embeds para contenido**: cada post de marketing generado por el MNS incluye el referral link del "rostro" de la campaña o link genérico con UTM por plataforma (medición de qué red trae referidos).

---

## 5. TIEMPO REAL: landing ↔ predictors ↔ agentes

- **Canal**: Supabase Realtime (ya en stack) o WS del sidecar. Tabla `marketing_events` + canal por sesión.
- **En la landing**: `ByeButLiveFeed.tsx` y `ImpactCounter.tsx` ya son candidatos — conectarlos a métricas vivas (predicciones del día, referrals totales, impacto CO₂) alimentadas por el prediction sidecar. Badge "predicción en vivo" en secciones relevantes.
- **En dashboards**: `dashboard/agent`, `dashboard/predictions`, `dashboard/swarm-intelligence` ya existen — agregar vista "Marketing Command Center" (`/dashboard/marketing`): queue de contenido pendiente de aprobación, calendario editorial, métricas por plataforma, ROI por campaña.
- **Human-in-the-loop**: modo `auto` (publica directo) vs `approve` (cola de aprobación). Recomendado: P0 empieza en `approve`, pasa a `auto` por plataforma cuando el hit-rate predictor supere umbral.

---

## 6. MEJORES PRÁCTICAS A CODIFICAR (2026)

- **Deliverability email**: SPF+DKIM+DMARC, warmup de dominio, list-unsubscribe one-click, segmentación, no comprar listas.
- **Anti-ban social**: rate limits por plataforma muy por debajo del máximo, jitter, rotación de copy (no duplicar texto idéntico en N redes el mismo minuto), human-like scheduling (ventanas por timezone del audience), autenticidad (nunca engagement pods).
- **Contenido**: hooks <2s en video, subtítulos siempre, alt-text, aspect ratios nativos por plataforma (9:16 reel/short, 1:1 feed, 16:9 YouTube), thumbnail A/B.
- **Medición**: UTM taxonomy estándar (`utm_source=platform&utm_medium=organic|paid&utm_campaign=...&utm_content=variant`), conversion events a Supabase, attribution window.
- **Compliance**: disclaimers por vertical (healthcare/fintech/gobierno), FTC endorsement rules para referidos, GDPR/CCPA en tracking, disclosure de contenido generado por IA donde aplique.
- **SEO/GEO**: blog ya existe (`app/blog`, RSS route) — conectar el Content Engine para artículos long-form + schema.org + llms.txt para visibilidad en AI search.

---

## 7. ROADMAP PROPUESTO

### Fase 0 — Fundación (crítica, sin ella nada funciona)

- [ ] Crear crate `rust-marketing-sidecar` (o módulo en `rust-shared-modules/src/marketing/`) con: `ContentBrief` schema, publish queue, platform adapter trait, metrics normalizer.
- [ ] Revivir/conectar `useContentGeneration` → endpoint real `/api/v1/marketing/content/generate` (hoy apunta al vacío).
- [ ] Tabla Supabase `marketing_posts`, `platform_metrics`, `referral_attributions` + RLS.
- [ ] Botón "Referí y ganá" en `Header.tsx` + página `/refer` pública.

### Fase 1 — P0 orgánico

- [ ] Conectores: X, LinkedIn, YouTube (los 3 con mejor ratio esfuerzo/alcance).
- [ ] Email transaccional (Resend o Postmark) + templates referral/lifecycle.
- [ ] Marketing Command Center básico en dashboard.

### Fase 2 — Contenido generado

- [ ] Pipeline brief→copy→media (media-sidecar)→render por formato→cola de publicación.
- [ ] Video/Image creators conectados al 100% con briefs de marketing (hoy video-studio es manual).
- [ ] A/B de thumbnails/copy con métricas → PredictionLearningEngine.

### Fase 3 — P1 plataformas + loops

- [ ] Reddit (con estrategia de valor, no spam), Instagram, TikTok, Discord, Telegram.
- [ ] Loop cerrado: métricas reales → engagement predictor → briefs auto-ajustados.
- [ ] Referral leaderboard + notificaciones multi-canal.

### Fase 4 — Paid + expansión

- [ ] Integración ads APIs (Meta, Google, TikTok Ads) con budget guardrails.
- [ ] P2/P3: Twitch, Facebook Pages, GitHub, WhatsApp.

---

## 8. PREGUNTAS ABIERTAS PARA EL PREDICTOR / DECISIÓN

1. ¿`auto` vs `approve` por plataforma? (recomendación: approve hasta hit-rate >70%)
2. ¿Marca personal del founder vs marca ByeBut en redes? (afecta tono y cuentas)
3. ¿Presupuesto de APIs pagas? (TikTok posting, WhatsApp, ads)
4. ¿Prioridad de vertical para el primer push? (gobierno/enterprise = LinkedIn+X; families/schools = Instagram+TikTok+YouTube Shorts)

---

## 9. ARCHIVOS CLAVE (referencia rápida)

- `landing-next/src/components/sections/Header.tsx` — agregar botón referidos
- `landing-next/src/app/dashboard/referrals/page.tsx` — base del programa
- `landing-next/src/app/api/referrals/route.ts` — lógica Supabase existente
- `landing-next/src/hooks/useContentGeneration.ts` — hook muerto a reconectar
- `landing-next/src/hooks/useReferralCapture.ts` — atribución `?ref=`
- `rust-media-sidecar/src/main.rs` — Neural Media Studio (generate-image/video, learning)
- `rust-autonomous-sidecar/src/subagents/` — registry de 12 agentes reales
- `docs/SUBAGENT_REGISTRY.md`, `docs/MARKETING_DIGITAL_SUBAGENTS_ANALYSIS_2026-10-23.md`, `docs/PLAN_ESTRATEGICO_MARKETING_MERCADOS_2026-11-03.md`
- `research/best_practices/marketing_strategies.md`
