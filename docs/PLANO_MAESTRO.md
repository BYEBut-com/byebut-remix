# PLANO MAESTRO — ByeBut Swarm

> **Qué es este documento**: el plano del edificio terminado. No es un
> snapshot de aspiraciones — cada capacidad listada tiene implementación
> real en disco (archivo/endpoint/cron citado) y estado verificado.
> Los pendientes vivos viven en `docs/PENDIENTES.md`; el estado volátil en
> `docs/STATE.md`. Este doc define **hacia dónde va todo y en qué orden**,
> para que ninguna sesión redescubra gaps ni declare "listo" algo que el
> disco contradice.
>
> Última revisión integral: 2026-12-20.

---

## 1. La visión terminada (el edificio)

Un swarm de ~80 subagentes Rust que **ejecuta trabajo end-to-end de
software** (leer repo → planificar → escribir → testear → revisar →
commitear → abrir PR → verificar deploy) con autonomía creciente y un
humano que **aprueba excepciones, no cada paso**. Aprende de cada
ejecución (battery canónica con provenance), se verifica contra disco,
se auto-repara, y **reporta roturas antes de que el operador se entere**.

Estado de madurez honesto (ver `docs/COMPETITIVE_ANALYSIS_2026-12-20.md`):
la plomería es de Serie A; faltan los últimos tramos para "ejecuta solo,
humano aprueba excepciones" (~80-150h de iteración estimadas).

## 2. Las prácticas que hacen que no se rompa (NO son opcionales)

Estas son las reglas que convierten al swarm en arquitecto y no en
parchero. Cada una tiene enforcement concreto:

| Práctica | Qué significa | Dónde se enforcea |
|---|---|---|
| **Verificar contra disco** | Ningún agente ni sesión declara algo "hecho" sin evidencia en filesystem (archivo existe, test pasa, endpoint responde) | `session-check.mjs`, `docs:verify`/`docs:check` en CI, `DocFreshnessAgent`, write-engine `expected_hashes` (read-before-write sha256) |
| **Leer antes de escribir** | Read-before-write con hash esperado; conflicto → reject, no overwrite silencioso | `write_engine.rs` `expected_hashes` |
| **El grafo manda** | Steps con `depends_on` real: un productor debe completar antes de que su consumidor corra; deps inválidas se rechazan con warn, no se ignoran | `goal_pipeline.rs` `step_dep_indices` + `plan_to_pipeline_steps` (fix 2026-12-20) |
| **Cuestionarse y salir a buscar** | Si falta información, el agente la obtiene (web, repo, docs, sidecars) en vez de inventar | `ContextBrokerAgent` (web deduplicada), `RepoInspectorAgent`, `WebEvidence` provenance; gap abierto: agente "preguntador" perspicaz |
| **Aprender de todo** | Toda ejecución → battery record con provenance; digest periódico sintetiza; few-shot inyectado en prompts | `battery_hook`, `canonical_rag.rs`, `SwarmDigestAgent` (cron hourly), `BatteryVerifier` (600s) |
| **Reportar antes de que duela** | Fallos de schedulers/duos/missions agregados en digest + guardian briefing; nada de "enterarse a los 2 meses" | `SwarmDigestAgent` → `.agents/data/swarm-digest.json`, `GuardianBriefingAgent`, `failure_observer` |
| **Mutaciones gated** | Todo lo que escribe/git/exec pasa por policy + confirmación explícita | `GitAgent` (allowlist/denylist/confirm), `policy_lists.json`, `smoke_quarantine` |
| **Blue-green deploy** | Ningún deploy tumba producción; standby toma el tráfico | `scripts/setup/rebuild-sidecar.mjs` + `.local-runtime/subagent-active.json` |
| **Cerrar con destilado** | Fin de sesión → learnings a la battery canónica | skill `byebut-knowledge-distill` + `distill-candidates.mjs` |

## 3. Mapa de capacidades → estado REAL

### 3.1 Núcleo swarm (rust-autonomous-sidecar :8084/:9084)

| Capacidad | Implementación | Estado |
|---|---|---|
| Routing task_type→agente + fallback silicon | `mod.rs` registry, `silicon_self_heal` | ✅ live |
| ~80 subagentes especializados | `src/subagents/*.rs` | ✅ live |
| Planning con DAG de dependencias | `planning_agent.rs` + `goal_pipeline.rs` | ✅ fix deps 2026-12-20 |
| Duo proposer↔verifier | `/api/v1/subagents/duo`, `duo-loop` cron | ✅ convergencia verificada |
| Git (status/diff/commit allowlist) | `git_agent.rs` | ✅ live, mutaciones gated |
| Read-before-write sha256 | `write_engine.rs` `expected_hashes` | ✅ live |
| Multi-repo workspace registry | `WorkspaceRegistry` 8 roots | ✅ live |
| Bind-retry (puerto ocupado → espera) | `main.rs` pre-flight 45×2s | ✅ live :8084 |
| RAG canónico + few-shot | `canonical_rag.rs` fingerprint reload | ✅ live |
| Digest de aprendizaje | `swarm_digest_agent.rs` + cron hourly | ✅ live |

### 3.2 Flota de sidecars (pm2, bind-retry en los 11)

:8080 byebut-sidecar · :8084/:9084 autonomous (blue-green) · :8085 ws ·
:8083 media · :8090 game-dev · :8091 sidecar-core · :8092 llm/oracle ·
:8094 tech-lead · :8087 prediction/battery · landing :3100 · api :3102.

### 3.3 Memoria y aprendizaje

| Pieza | Estado |
|---|---|
| Battery canónica (jsonl + provenance + verified) | ✅ 16k+ records, verifier 10min |
| Hybrid retrieval FTS5+embeddings | ✅ live |
| SwarmDigestAgent (síntesis→digest→feedback) | ✅ live hourly |
| `rag_feedback.jsonl` consumidor | ❌ dead-end (PENDIENTES) |
| `feedback_collection` capability | ❌ no declarada (PENDIENTES) |

### 3.4 Lo que falta para el objetivo final (orden = la pista)

**Pista 1 — Integridad de ejecución** (que nada se rompa en silencio):
1. `depends_on` en goal pipeline → ✅ HECHO 2026-12-20 (este commit).
2. Handoff de missions: 0/695 steps con deps — falta declarar en mission files.
3. `acceptance` auto-verificado: hoy es informativo; falta `acceptance_verified`.
4. Repair que re-ejecute descendientes del DAG, no todo.
5. `feedback_collection` capability + consumidor de `rag_feedback.jsonl`.

**Pista 2 — Manos completas** (que el swarm haga lo que un agente frontier hace):
6. Wrapper "Manos" unificado (read+write+exec+git+web ya existen sueltos).
7. Task-checkpoint persistence (misiones sobreviven reinicios).
8. PR workflow: issue→branch→PR→CI→merge (GitAgent es la base).

**Pista 3 — Calidad de razonamiento**:
9. Model tiering fino por task_type (planning/review ya en sonnet-5).
10. Agente "preguntador" — perspicaz, busca info faltante en fuentes reacias.
11. Deep-research pipeline multi-fuente con citas.

**Pista 4 — Verificación continua** (reportar antes de que duela):
12. E2E browser routine (Playwright sobre los 9 workspaces).
13. Soak test + SLOs por sidecar.

**Pista 5 — Producto** (decisión del usuario, no de agentes):
14. GTM, entidad que cobre, pricing — bucket 🧭 decision.

## 4. Cómo se mantiene vivo este plano

- **Cada sesión que cierra**: tick en `PENDIENTES.md` lo resuelto, entrada
  en `STATE.md`, destilado a battery.
- **`SwarmDigestAgent`** (hourly): agrega learnings + detecta anomalías
  (agentes sobre-representados, verified_ratio bajo, dominios sin
  verifier) → `swarm-digest.json`.
- **Auditorías de secuencia** (como la del 2026-12-20 que encontró los
  gaps de depends_on/acceptance/handoff): re-correr periódicamente —
  los gaps de "el grafo no se cumple" son la clase de bug que más duele.
- **Regla de oro**: si un pendiente lleva >1 sesión sin avanzar, se
  promueve a Pista 1 (integridad) — el sistema no puede construir
  FEATURES nuevas sobre ejecución rota.

## 5. Anti-patrones prohibidos (aprendidos a los golpes)

- ❌ Declarar "deployado" sin verificar puerto activo (`subagent-active.json`).
- ❌ `depends_on`/`context_from_results` asumidos — verificar en mission JSON.
- ❌ Escritura sin `expected_hashes` en archivos que otro agente toca.
- ❌ Commits que mezclan dominios (desglose por bloques, siempre).
- ❌ Builds en paralelo sobre el mismo crate (cargo lock serializa; usar `rebuild-sidecar.mjs`).
