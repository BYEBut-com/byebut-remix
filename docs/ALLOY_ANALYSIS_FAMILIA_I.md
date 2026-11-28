# ANÁLISIS ALLOY MINING — FAMILIA I (Composición y extensión)

> Input: output de DeepSeek para FAMILIA I de `docs/ALLOY_MINING_PROMPTS.md` (15 snippets, std-only).
> Verificado contra disco. Esta familia resultó más "de framework" que de primitiva pura — gran parte YA EXISTE en el stack HTTP; el valor real está en aplicarla a los pipelines internos de agentes.

---

## 1. Cobertura existente

| Sub-familia            | Estado en repo                                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **I1 Middleware HTTP** | YA EXISTE — `axum` + `tower` nativos en los `main.rs` de todos los sidecars (auth, cors, tracing, rate-limit ya como layers HTTP)            |
| **I2 Plugins**         | PARCIAL — `plugin_marketplace.rs`, `meta_orchestrator/dispatcher.rs` (dispatch con 13 refs), registry de 41 subagentes en `subagents/mod.rs` |
| **I3 Policies**        | PARCIAL — `policy_validator.rs` existe en `rust-sidecar-core` y `rust-sidecar/modules` (28 refs) pero es código, no datos serializables      |
| **I4 DI**              | MANUAL — wiring por constructor en todos los sidecars; no hay container tipado ni phantom types                                              |

---

## 2. Veredictos por snippet

### I1 — Middleware stacks

| ID   | Patrón                       | Veredicto                     | Fit                                                                                                                                                                                                       |
| ---- | ---------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I1.1 | Service + Layer traits       | COMPONE                       | El patrón tower ya está en HTTP; el valor es replicarlo en pipelines internos de agentes (request de agente → capas → handler)                                                                            |
| I1.2 | Stack auth+ratelimit+logging | COMPONE                       | El orden importa: auth antes de consumir budget de rate-limit. Exactamente el pipeline que hoy está hardcodeado en los handlers de agentes                                                                |
| I1.3 | StackBuilder type-level      | NUEVA-lite                    | Type-state builder — elegante pero el equivalente axum (`Router::layer`) ya existe para HTTP                                                                                                              |
| I1.4 | Chain CPS con FnMut          | **NUEVA — la aleación de I1** | Middleware dinámico sobre `FnMut` — permite envolver llamadas a agentes/subagentes con logging+budget+retry+audit SIN reescribir el orchestrator. Encaja con `Box<dyn FnMut>` que ya usan los dispatchers |

### I2 — Plugin registries

| ID   | Patrón                                 | Veredicto | Fit                                                                                                                                                                                                                               |
| ---- | -------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I2.1 | Registry register/get dup-check        | YA EXISTE | Registry de subagentes + `meta_orchestrator/dispatcher.rs` ya hacen esto                                                                                                                                                          |
| I2.2 | Lifecycle FSM por plugin               | COMPONE   | Los plugins hoy no tienen FSM de estados unificado — Registered→Initialized→Running→Stopped conecta directo con A1 (FSMs data-driven): el lifecycle ES una FSM                                                                    |
| I2.3 | **Deps declaradas + topo sort (Kahn)** | **NUEVA** | Orden de arranque de sidecars/agentes por dependencias declaradas + detección de ciclos. Hoy el orden de init es manual en `main.rs`; un dep-graph declarativo lo haría verificable. Conecta con E1.4 (cycle detect) y E1.2 (DAG) |
| I2.4 | Hot-reload swap                        | DEMO      | Rust no hot-reloada sin cdylib/dynamic loading — conceptual, no aplica directo                                                                                                                                                    |

### I3 — Strategy / Policy as data ⭐

| ID   | Patrón                                         | Veredicto                     | Fit                                                                                                                                                                                                                                                                                                 |
| ---- | ---------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I3.1 | Trait Policy Allow/Deny/Throttle               | COMPONE                       | `policy_validator.rs` ya decide políticas pero en código; formalizar Decision enum compartido                                                                                                                                                                                                       |
| I3.2 | Config → Policy en runtime                     | COMPONE                       | Comportamiento por config sin recompilar — ya se hace con env vars; esto lo formaliza                                                                                                                                                                                                               |
| I3.3 | And/Or/FirstMatch combinators                  | NUEVA                         | Composición de políticas con short-circuit — para governance multi-regla (security_sentry + budget + capability checks)                                                                                                                                                                             |
| I3.4 | **Rule enum serializable + eval() intérprete** | **NUEVA — la aleación de I3** | Política como DATO puro (enum serializable a JSON) evaluada por un intérprete — sin traits, sin dispatch dinámico. **Conexión directa con el evolution ledger**: una proposal del ledger podría SER un `Rule` — self-describing, auditable, reversible. Esto es "política como propuesta evolutiva" |

### I4 — Dependency injection

| ID   | Patrón                       | Veredicto  | Fit                                                                                                             |
| ---- | ---------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------- |
| I4.1 | Container TypeId/Any         | REEMPLAZA  | Service-locator global — el antipatrón que el propio prompt dice evitar; el repo usa wiring manual que es mejor |
| I4.2 | DI phantom types Set/Missing | NUEVA-lite | Compile-time wiring verification — elegante pero el wiring actual por constructor ya es explícito y funciona    |
| I4.3 | Builder Option + build()     | YA EXISTE  | Patrones builder estándar ya usados en configs de los sidecars                                                  |

---

## 3. El cluster que esta familia crea

### Cluster 18: "Todo es dato interpretable" — I + A1.3 + E1.2 + evolution ledger ⭐⭐⭐

La familia I cierra el círculo que empezaron A (FSMs data-driven), E (DAG/incremental) y el evolution ledger del autonomous sidecar:

```text
A1.3 (FSM = Vec<Transition> como dato)
+ I2.2 (plugin lifecycle = FSM)
+ I3.4 (policy = Rule enum serializable)
+ I2.3 (deps = grafo declarativo)
+ E1.2 (dirty propagation sobre el grafo)
→ El sistema se describe a sí mismo en datos puros que un intérprete evalúa
```

**Implicación concreta**: el evolution ledger (proposals de auto-mejora) podría emitir `Rule`, `Transition` o `DepEdge` como datos — cada proposal sería un fragmento de configuración evolutiva, verificable antes de aplicar, reversible al revertir. Hoy las proposals son texto/plan; con esto serían **código como dato**.

### Cluster 19: "Pipeline de agente como middleware stack" — I1.4 + D2 + D4 + G1 + B6

```text
Request de agente → Logging (I1.4) → Auth/Capability (G2.2)
→ RateLimit por agente (D2.4 HierLimiter) → Budget/Deadline (B6)
→ Retry con CB (D4.4) → Handler → Audit log hash-chain (G1)
```

Hoy cada concern está hardcodeado en puntos distintos del orchestrator. Como capas componibles (`Chain` CPS de I1.4), cada pieza es enchufable, testeable aisladamente, y el orden es explícito. El orden del stack define las garantías: auth antes de consumir budget, retry dentro del deadline, audit siempre.

---

## 4. Notas de calidad del output

- **I1.3 test débil**: DeepSeek lo admite — el test "reorder" produce el mismo output porque las transformaciones conmutan; el tipo cambia pero el comportamiento no lo demuestra.
- **I1.4 usa `Rc<RefCell>`/`Box<dyn FnMut>`**: single-threaded — para el orchestrator async real se necesita `Arc<Mutex>` o mejor, tower nativo en el boundary HTTP y CPS solo en pipelines internos single-thread.
- **I3.4 Rule::Or tiene edge case**: `rs.first().map(eval).unwrap_or(Deny)` — si el primer rule da Throttle y el segundo Allow, devuelve el Throttle del primero (correcto para FirstMatch semántico pero sutil).
- **I2.3 Kahn correcto**: detecta missing deps Y ciclos — mejor que E1.4 DFS para este caso porque produce orden de ejecución, no solo detección.
- **I4.x honesto**: el propio resumen reconoce el tradeoff runtime vs compile-time — I4.1 es deliberadamente el antipatrón para contraste.

---

## 5. Mapa consolidado FINAL (familias A-I)

| #      | Cluster                          | Familias         | Estado                                 |
| ------ | -------------------------------- | ---------------- | -------------------------------------- |
| 8      | Generational handles             | A+C              | Gap real confirmado ×2                 |
| 11     | Gobierno del tiempo              | B+C+D            | schedule+deadline+lease                |
| 12     | Degradación en cascada           | B+D              | rate limit→CB→DLQ                      |
| 14     | Estado incremental               | E+A              | **Mayor gap, mayor potencial**         |
| 15     | Confianza verificable            | G                | 70% existe, faltan hash-chain+keyring  |
| 16     | Supervisión completa             | A+C+F+H          | Piezas sueltas, modelo unificado falta |
| 17     | Provenance/lineage               | G+E              | Nuevo                                  |
| **18** | **Todo es dato interpretable**   | **A+E+I+ledger** | **El cluster arquitectónico central**  |
| **19** | **Agente como middleware stack** | **I+D+G+B**      | **Pipeline unificado de agente**       |

---

## 6. Top aleaciones reordenadas (A-I completo)

| #   | Aleación                               | Esfuerzo   | Impacto    | Nota                                                          |
| --- | -------------------------------------- | ---------- | ---------- | ------------------------------------------------------------- |
| 1   | **D1.4 Jitter en schedulers**          | ~30 líneas | Alto       | Thundering herd real post-boot                                |
| 2   | **E1.2 DAG dirty propagation**         | Medio      | Muy alto   | Recomputo selectivo sistémico                                 |
| 3   | **I3.4 Rule-as-data + I2.3 topo deps** | Medio      | Muy alto   | Evolution ledger emite código-como-dato; arranque verificable |
| 4   | **G1 hash-chain audit**                | Medio      | Alto       | Tamper-evidence para ledger+logs                              |
| 5   | **I1.4 Chain CPS para agentes**        | Medio      | Alto       | Middleware de resiliencia+observabilidad por agente           |
| 6   | C4.3 Slab generacional                 | Medio      | Medio-alto | Cluster 8, handles sin stale                                  |
| 7   | B6 Deadline propagation                | Medio      | Medio-alto | Presupuesto divisible en chains                               |
| 8   | E3.4 Single-flight                     | Bajo       | Medio      | Stampede protection para RAG/LLM calls                        |

**Familias restantes en catálogo**: J (algoritmos), K (domain modeling), L (testing/property), M (observabilidad). J y K probablemente agreguen poco (ya cubierto por `algorithms.rs`, `data_structures.rs`, `design_patterns.rs` de autonomous — archivos catálogo). L y M pueden tener utilidades concretas (proptest-style, tracing estructurado).

**Recomendación**: ya hay material suficiente para 2-3 sprints de implementación. Sugerencia: implementar **D1.4 + E3.4** (ambos <100 líneas, problemas reales inmediatos) y diseñar **Cluster 18** como la dirección arquitectónica del evolution ledger.
