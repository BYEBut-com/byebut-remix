# Innovation Map — ByeBut Remix (2026-11-19)

**Método**: inventario verificado en disco + runtime (`:8084` health, `:8087` health, endpoints relevados en `main.rs`). Los agentes LLM del swarm (MarketAgent/InsightsAgent/CreativityAgent en `mode=llm`) fueron ejecutados pero devolvieron salida genérica de baja confianza (modelo `byebut-mistral` alucinó contexto del repo — "framework Remix", "app de contraseñas"). Se registran como evidencia de limitación, no como análisis. Este documento se basa en hechos de disco.

## Capacidades verificadas que son genuinamente poco comunes

| Capacidad                                       | Dónde                                                                          | Por qué es disruptiva                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fact-check soberano con ClaimReview**         | `rust-prediction-sidecar/src/api/factcheck.rs` + `factcheck_gate` en marketing | Verificador factual propio sin APIs pagas (series nacionales INE/BCB/FRED/Eurostat + World Bank + RSS + 7 APIs públicas), veredictos conservadores, JSON-LD ClaimReview schema.org listo para SEO, tiers por API key, webhooks, rate limiting. Ningún competidor SaaS pequeño tiene esto integrado al pipeline de marketing. |
| **Prediction-validated loops**                  | `rust-prediction-sidecar` (learning_engine, validation/) + battery :8087       | Cada decisión del sistema puede grabarse en battery y re-entrenar; hay backtesting/validation layer. Marketing/UX que aprende de métricas reales con verificación, no analytics vanity.                                                                                                                                      |
| **Swarm de 41 agentes con escritura de código** | `rust-autonomous-sidecar` :8084                                                | No es un chatbot: agentes que ejecutan pipelines, escriben código (CodeGenerationAgent/PatchAgent/WorkspaceWriterAgent), corren tests reales, auditan wiring, y se registran en nervio (intents/conflicts/ownership). Un "equipo" persistente en vez de prompts.                                                             |
| **Landing Intelligence propio**                 | `server/services/landingIntelligenceService.ts`                                | Perfiles de sesión en Postgres, predicción de segmento + probabilidad de conversión + intervención recomendada, A/B server-side determinista, funnel real. Sin trackers de terceros (PostHog descartado por privacidad).                                                                                                     |
| **Landing Concierge (nuevo, hoy)**              | `next-action` + `intervention` endpoints + `ConciergeLayer`                    | El "mozo": agente siempre despierto que observa cada sesión y sirve la acción correcta en el momento justo, con cooldown/caps/dismiss — predictivo y no intrusivo.                                                                                                                                                           |
| **Marketing Nervous System (parcial)**          | `rust-shared-modules/src/marketing/`                                           | content_brief → conectores (email/LinkedIn/Instagram/YouTube) → factcheck_gate pre-publicación → referral_engine. Loop de métricas→predicción pendiente.                                                                                                                                                                     |
| **Multi-repo namespacing del aprendizaje**      | `repo_scope.rs`, canonical dataset                                             | El aprendizaje (battery, eventos, RAG) está taggeado por repo — infra reutilizable sin contaminar conocimiento entre proyectos.                                                                                                                                                                                              |

## Gaps honestos (lo que NO tenemos)

- Conectores sociales: X, Reddit, TikTok, Discord, Telegram (solo drafts internos por ahora).
- Loop cerrado de métricas de marketing → PredictionLearningEngine.
- `/refer` pública (landing del programa de referidos pre-login).
- Anuncios pagados (ads APIs) — fuera de scope actual.
- LLM del swarm (`byebut-mistral`) produce análisis genérico para tareas de estrategia — para innovation-grade reasoning conviene `qwen2.5-coder:14b` o modelo mayor vía `parameters.model`.

## Apuestas de alto impacto (propuestas, a validar con datos)

1. **"Concierge comercial verificable"** — extender el Landing Concierge a las verticales y al dashboard: el sistema que atiende, predice y cierra con evidencia de predicción (no vanity metrics). Diferenciador: cada intervención muestra su confidence y se audita.
2. **Factcheck-as-a-Service embebido** — empaquetar el factcheck soberano como API B2B con ClaimReview (ya tiene tiers/webhooks/usage). Mercado: medios, agencias, compliance. Es la pieza más "nadie más la tiene".
3. **Marketing que se auto-abastece de prueba** — cerrar el loop métricas→briefs con A/B real del concierge (los `intervention_*` events ya alimentan `landing_ab_assignments`-style evidence). Si el concierge demuestra lift, es el caso de estudio mundial.

## Próximos pasos sugeridos por este mapa

- Implementar `/refer` + botón en Header (Fase 2 pendiente).
- Conectar `concierge` events al funnel del `/dashboard/marketing`.
- Evaluar `parameters.model="qwen2.5-coder:14b"` en tareas de análisis estratégico del swarm.
