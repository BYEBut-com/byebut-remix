# Análisis competitivo — swarm ByeBut vs agentes de código / robótica (2026-12-20)

Datos públicos relevados 2026-12-20. Cifras de terceros (Sacra, CB Insights,
Axis Intelligence) son estimaciones — marcadas como tales.

## Tabla comparativa — agentes de software

| Player | Qué hace | Velocidad | Software/base | Revenue (último dato) | Valuation | Diferencial vs ByeBut |
|---|---|---|---|---|---|---|
| **GitHub Copilot** (Microsoft) | Autocomplete + agent mode + code review agent | Respuesta en segundos (inline) | Modelo propietario OpenAI + distribución GitHub | ~$900M–1.1B ARR est. (4.7M pagos) | Dentro de MSFT ($3T+) | Distribución masiva; ByeBut gana en autonomía async y multi-repo propio |
| **Cursor / Anysphere** | IDE AI-native + agents async | "Fastest growing SaaS ever" ($1M→$100M en 12 meses) | VS Code fork + modelos frontier | $500M+ ARR (jun-2025), ~720k paying | $9.9B | UX de IDE; ByeBut gana en swarm multi-agente y memoria canónica propia |
| **Devin / Cognition** | "AI software engineer" async end-to-end | Tareas en minutos-horas, delegation real | Devin cloud + Windsurf IDE (adquirido jul-2025) | ~$1.4B annualized (nov-2026 est. Sacra); $73M jun-2025 → $492M may-2026 | $48B (sep-2026) | El referente directo. Devin = 1 agente frontier; ByeBut = flota de ~80 subagentes + battery + duos + schedulers |
| **Factory (Droids)** | Agents agnósticos de modelo/IDE, #1 Terminal Bench | Tareas SDLC completas | CLI/IDE/Slack/Linear/browser | ~$150M raised; enterprise (MongoDB, EY, Bayer) | $1.5B (abr-2026) | Modelo-agnóstico como ByeBut (mesh :8092); Factory es SaaS pulido, ByeBut es infra propia |
| **OpenAI Codex / Jules (Google)** | Agents async en cloud | Minutos | Modelos OpenAI/Google | No separado | — | Sin memoria de portfolio ni multi-repo registry como ByeBut |
| **ByeBut swarm** | ~80 subagentes con contratos + battery canónica + duos + missions + 11 sidecars propios | Tarea típica: segundos (deterministas) a minutos (LLM) | Stack 100% propio: Rust sidecars + Actix/Bevy + canonical RAG + Nervio | $0 (pre-revenue) | $0 | **Ventaja estructural**: memoria canónica con provenance, multi-repo registry (9 repos), duos proposer↔verifier, self-healing infra. **Desventaja**: sin GTM, sin SLOs públicos, modelo frontier depende de mesh externo |

## Tabla comparativa — robótica humanoide (contexto "robots que facturan")

| Company | Robot | Deployment real | Funding/Valuation | Estado |
|---|---|---|---|---|
| **Figure AI** | Figure 02/03 + Helix VLA | BMW Spartanburg: 11 meses, 1.250h runtime, 90k partes, 30k autos X3 | >$1B Series C, $39B post (sep-2025) | El más avanzado en producción real |
| **Tesla Optimus** | Optimus Gen 2/3 | Interno (factory Tesla), sin deployment externo facturado | Dentro de TSLA | Promesas de 2026-27 |
| **Boston Dynamics** | Atlas/Spot | Spot en industria/logística; Atlas en R&D | Hyundai-owned | Spot vende; Atlas no |
| **1X Technologies** | NEO | Hogares/pre-ventas Europa | ~$100M+ | Consumer early |
| **Apptronik** | Apollo | Mercedes/GV factory pilots | ~$935M raised | Pilotos |
| **ByeBut "robots"** | Swarm de agentes (no físico) | 11 sidecars 24/7 en la máquina del usuario | $0 | **Categoría distinta**: no compite con Figure en hardware; compite con Devin/Cursor en "trabajador digital" |

## Quién invertiría mañana

Nadie invierte en ByeBut *como empresa* mañana — no hay entidad, traction
ni revenue. Lo invertible HOY es el **patrón**: un swarm auto-hospedado
con battery canónica + duos + Nervio + multi-repo registry es un sistema
que ningún competidor tiene abierto. Si se quisiera monetizar: el wedge
natural es **"AI employee para pymes LatAm"** — el usuario ya tiene el
producto (él es el caso de uso #1).

## Predicción: horas/días hasta autonomía "solo aprobación"

Estimación honesta basada en el estado real del sistema (no en hopes):

| Capacidad | Estado | Gap para "solo aprueba" |
|---|---|---|
| Read/write/exec/git/web | ✅ Live (GitAgent deployado hoy) | PR workflow + checkpoints de tarea larga |
| Plan→execute→verify | ✅ Duos convergen (approve hoy) | Verificación E2E browser a escala (Playwright existe, falta rutina) |
| Memoria/aprendizaje | ✅ Battery + rag_inject + SwarmDigest (hoy) | Digest → planning prioritization medido (A/B) |
| Self-healing infra | ✅ bind-retry fleet + auto-remediate | Semanas de soak test sin crash-loop |
| Decisiones de producto | 🟡 GuardianBriefing existe | Juicio de veto automático con thresholds |

**Estimación**: con ritmo actual de iteración (esta sesión cerró 4
capacidades grandes en ~6h), el estado "ejecuta solo, humano aprueba
excepciones" es alcanzable en **~80-150 horas de trabajo efectivo del
sistema** (2-4 semanas de iteración continua), concentrado en: PR
workflow, task checkpoints, E2E browser routine, y 2-3 semanas de soak
test de estabilidad. La autonomía "total sin aprobación" no es la meta
correcta — el diseño actual (policy gates + confirm=true en mutaciones)
ya es el modelo de los líderes (Devin también pide confirmación en
acciones destructivas).

## Lo que falta para "Serie A" del swarm (priorizado)

1. **PR workflow** (issue→branch→PR→CI→merge) — GitAgent es la base.
2. **Task checkpoint persistence** — missions largas sobreviven restarts.
3. **SwarmDigest → PlanningAgent A/B** — medir que el digest mejora planes.
4. **Browser/E2E routine** — ReleaseTesterAgent + Playwright contra los 9 repos.
5. **Soak test** — 2-3 semanas de métricas de crash-loop/restart.
