# Capability Fabric — "existir solo cuando se necesita" (diseño GTA6-style)

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

> Estado: DISEÑO (2026-11-28). Síntesis de la misión swarm `capability-fabric-design`
> (RepoInspector ×4 + ContextBroker sobre :8084) + verificación manual de paths.
> Doctrina: cada capacidad se materializa on-demand, se mantiene warm con TTL,
> y hiberna cuando está idle. Fail-open a la implementación eager existente.

## 1. Primitivas existentes (verificadas en disco)

| Primitiva            | Path                                                                                                                            | Qué aporta a la fabric                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Lifecycle FSM        | `rust-shared-modules/src/common/lifecycle.rs`                                                                                   | Transiciones de estado declarativas para capabilities (Registered→Warm→Active→Hibernate)   |
| Generational handles | `rust-shared-modules/src/common/generational.rs`                                                                                | Handles con epoch — invalidación segura al hibernar/re-materializar                        |
| DI compile-time      | `rust-shared-modules/src/common/di_builder.rs`                                                                                  | Wiring estático de dependencias entre capacidades                                          |
| Code-as-data         | `rust-shared-modules/src/common/code_as_data.rs`                                                                                | Capacidades como datos serializables (registry JSON)                                       |
| Multiverse router    | `rust-sidecar/src/modules/multiverse_router.rs` + `api/multiverse.rs`                                                           | Forks especulativos CoW + wormholes zero-copy — materialización "portal" entre realidades  |
| Capability gates     | `rust-autonomous-sidecar/src/subagents/` (`write_scope`: read_only/llm_generate/delegates_http/workspace_write/service_control) | Política de qué puede ejecutarse bajo demanda vs. qué requiere aprobación                  |
| Agent contracts      | `rust-autonomous-sidecar/src/agent_contracts.rs`                                                                                | 48+ agentes declarados con task_types, inputs, outputs, limits — ES el registry proto-tipo |
| Service guardian     | `rust-autonomous-sidecar/src/subagents/service_guardian_agent.rs`                                                               | Watchdog de servicios — hibernación supervisada                                            |
| Schedulers           | `JitteredInterval` en rust-sidecar + autonomous                                                                                 | Warm TTL / idle detection periódicos                                                       |
| Wake-on-demand       | `rust-shared-modules/src/power.rs` (`ensure_url`)                                                                               | Ya existe: despierta un servicio gobernable antes de usarlo (:8092 llm-sidecar)            |
| Event hub            | `rust-autonomous-sidecar/src/event_hub.rs`                                                                                      | `publish_agent_completed` — telemetría de materialización                                  |

## 2. Arquitectura propuesta

```text
request → CapabilityRegistry.resolve(name)
            │ miss │ hit-warm │ hit-hibernating
            ▼
        Materializer ──► impl local (crate fn)   → instantiate, mark warm
                     ──► impl sidecar (HTTP :port) → power::ensure_url → proxy
                     ──► impl llm (provider)       → route :8092 / DeepSeek
                     ──► impl codegen (mission)    → human gate → write+compile
            │
            ▼ warm TTL ──► HibernatePolicy (idle timeout | memory pressure | cost)
            ▼ hibernate ──► generational epoch++ (handles viejos invalidan)
```

### 2.1 Capability Registry (declarativo)

```jsonc
// .agents/capabilities/<name>.json  (o sección en agent_contracts.rs)
{
  "name": "tasacion.forecast",
  "impl": "sidecar", // local | sidecar | llm | codegen | composite
  "endpoint": "http://127.0.0.1:8087/api/v1/predictions/forecast",
  "warm_ttl_secs": 300,
  "hibernate_after_secs": 900,
  "cost_class": "cpu-light",
  "gate": "read_only", // write_scope equivalente
  "fallback": "eager", // si materialización falla → comportamiento actual
}
```

El registry inicial se **genera desde agent_contracts.rs + el censo S12**
(53 agentes, ~1.228 endpoints Express, 1.066 rutas Rust, 21 dominios battery):
cada contrato/agente/endpoint es una capability candidata.

### 2.2 Materializador

- `resolve(capability, args)` → si no está warm: instancia según `impl`.
- Local: `di_builder` + `lifecycle::SpecMachine` (Registered→Active).
- Sidecar: `power::ensure_url(endpoint)` (patrón ya probado con :8092) → HTTP proxy con timeout por `cost_class`.
- LLM: provider remoto (:8092 DeepSeek — misión `deepseek-provider-8092`) — NUNCA llama.cpp local para agentes (kill-switch `BYEBUT_OLLAMA_DISABLE` ya deployado).
- Codegen: deriva a mission swarm → repair-approval gate → bridge a conversación humana.

### 2.3 Hibernate Policy

| Señal                              | Acción                                  |
| ---------------------------------- | --------------------------------------- |
| idle > `hibernate_after_secs`      | drop handles + `epoch++` (generational) |
| memory pressure (PM2 host metrics) | hibernar `cost_class=heavy` primero     |
| service_control scope              | nunca hibernar sin approval persistido  |

### 2.4 Multiverse para forks especulativos

Capabilities con `impl=codegen` o experimentales pueden forkearse vía
`multiverse_router` (CoW): el usuario pide "qué pasaría si X" → fork barato,
se materializa, se evalúa, se mergea o se descarta. Es el portal de Rick
aplicado a capacidades, no solo a datos.

## 3. Mapa de wiring priorizado (qué materializar primero)

| #   | Capacidad                                        | Impl                               | Por qué primero                                                                |
| --- | ------------------------------------------------ | ---------------------------------- | ------------------------------------------------------------------------------ |
| 1   | `groundtruth.collect` / `due-diligence`          | local (script .mjs → futuro crate) | Ya es on-demand por naturaleza; ciclo de valuación                             |
| 2   | `tasacion.forecast`                              | sidecar :8087                      | Producto Motor de Tasación — tráfico externo esporádico = warm/hibernate ideal |
| 3   | `agents.valuation` (GroundTruthAgent task_types) | local orchestrator                 | Misma familia que #1                                                           |
| 4   | `llm.deepseek`                                   | remote :8092                       | Desbloquea content-agents sin Ollama                                           |
| 5   | `battery.domain:<d>` (21 dominios)               | sidecar :8087                      | Dominios fríos hoy ocupan memoria igual                                        |
| 6   | `docs.search` (DocumentationAgent)               | local index                        | Read-only, cold-start barato                                                   |
| 7   | `missions.execute`                               | orchestrator :8084                 | Ya es on-demand; formalizar como capability                                    |

## 4. Fases de implementación

- **F1 — Registry estático**: script que emite `.agents/capabilities/*.json` desde agent_contracts + censo. Sin runtime nuevo. (1 misión swarm: RepoInspector + WorkspaceWriter con content estático.)
- **F2 — Materializer sidecar**: resolver `impl=sidecar` con ensure_url + proxy + métricas en event_hub. Primer consumidor: `tasacion.forecast`.
- **F3 — Hibernate**: idle sweeper (JitteredInterval) + generational epoch en handles + métricas de ahorro (memoria/CPU antes-después).
- **F4 — LLM provider**: DeepSeek en :8092 (misión `deepseek-provider-8092` en curso) → `impl=llm` real.
- **F5 — Multiverse forks**: capabilities experimentales CoW, gated por approval.
- **F6 — Self-audit**: DocFreshnessAgent/WiringAuditAgent verifican que el registry no drifte del disco (misma doctrina que STATE.md).

## 5. Reglas duras

1. **Fail-open**: si la fabric no puede materializar, cae al camino eager actual — nunca rompe un feature que hoy funciona.
2. **Human gate** para `workspace_write`/`service_control` — igual que repair_policy hoy; la aprobación vive en conversación (mission-bridge).
3. **Cero Ollama para agentes**: `BYEBUT_OLLAMA_DISABLE=1` en :8084 ya activo; `impl=llm` apunta a provider remoto.
4. **Honestidad de métricas**: toda materialización/hibernación publica en event_hub → censo S12 puede medir "capacidades frías vs calientes".
