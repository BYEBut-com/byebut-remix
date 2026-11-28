# ANÁLISIS ALLOY MINING — FAMILIAS E+F+G+H (consolidado)

> Input: output de DeepSeek para FAMILIAS E, F, G, H de `docs/ALLOY_MINING_PROMPTS.md` (~52 snippets).
> Verificado contra disco. Nota: G usó FNV-1a casero "NO criptográfico" (DeepSeek lo aclaró) — en producción se reemplaza por hashes/HMAC reales que YA existen en el repo.

---

## 1. Hallazgos meta

### 1.1 El repo ya tiene más de lo esperado en G y H

| Familia              | Cobertura existente                                                                                                                                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **G (confianza)**    | `crypto_envelope.rs`, `verifiable_credentials.rs`, `blind_relay.rs` (firmas reales), `swarm_mesh.rs` (firmas), `uptime_sentry` (proof-of-uptime firmado), `websocket/auth.rs`                                                            |
| **H (coordinación)** | `consensus_engine.rs` (blockchain, 25 refs), `swarm_consensus.rs`, `service_bridge.rs`, leases de ServiceGuardian, `tokio::sync::Barrier` disponible                                                                                     |
| **E (datos)**        | `predictive_lru.rs` (bicc, 34 refs — LRU real), `cached_report` TTL 60s (battery), `media_cache.rs`, `rust-intelligent-cache` (sidecar entero), `LlmCache` (game-dev), dedup union-find (battery/compactor), `migration_validator_agent` |
| **F (errores)**      | `error.rs` con `ErrorCode`/`ErrorSeverity`/`retryable`/`suggestion`, `catch_unwind` en orchestrator                                                                                                                                      |

### 1.2 Los gaps reales concentrados

- **E1: evaluación incremental (salsa-style)** — NO existe. Es la familia con menos cobertura: ni DAG dirty-propagation ni memoización con dependencias. El prediction engine y el swarm recomputan de cero.
- **E5: delta/snapshot sync** — NO existe para estado interno (los CRDTs de A6 son el primo teórico).
- **G1: hash-chained audit log** — event sourcing existe pero SIN encadenamiento criptográfico; UptimeSentry firma proofs pero no hay cadena tamper-evident de eventos.
- **H3: fencing en locks distribuidos** — refuerza el gap de C3.3 (segunda aparición del patrón).

---

## 2. Veredictos por familia (compacto)

### E — Datos y pipelines (19 snippets)

| ID        | Patrón                            | Veredicto                                    | Fit                                                                                                                           |
| --------- | --------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| E1.1      | Memoize por key                   | COMPONE                                      | `cached_report` TTL ya hace esto ad-hoc; formalizar un Memo<K,V> reusable                                                     |
| E1.2      | **DAG con dirty propagation**     | **NUEVA — la aleación de la familia**        | Recomputar solo lo afectado por un cambio — prediction engine, dependency graphs de agentes, invalidación de caches           |
| E1.3      | Salsa-lite con revisions          | NUEVA (misma familia que E1.2, más compleja) | Versión más ambiciosa del incremental; E1.2 es el 80% del valor con 20% complejidad                                           |
| E1.4      | Detección de ciclos DFS           | NUEVA-lite                                   | Complementa A1.3 (FSM data-driven) y K2 (task graphs) — validación previa a ejecución                                         |
| E2.1-E2.4 | Windows/group_by/merge            | YA EXISTE parcial                            | `chunks()`/`windows()` de std + itertools cubren lo básico; group_by con estado y k-way merge son utilities nuevas pero nicho |
| E3.1      | TTL cache                         | YA EXISTE                                    | `cached_report` (battery, TTL 60s), `LlmCache` (game-dev)                                                                     |
| E3.2      | Versioned cache                   | NUEVA                                        | Invalidación por versión sin borrar — distinto de TTL                                                                         |
| E3.3      | LRU                               | YA EXISTE                                    | `predictive_lru.rs` (bicc) + `media_cache`                                                                                    |
| E3.4      | **Single-flight dedup**           | **NUEVA**                                    | Una computación por key concurrente — stampede protection para RAG queries, LLM calls, canonical_rag retrieve                 |
| E4.1      | Migrator chain                    | YA EXISTE conceptual                         | `migration_validator_agent` + serde defaults; versioned fields en JSONL records                                               |
| E4.2-E4.4 | add_optional/unknown fields/audit | NUEVA-lite                                   | Útiles para schema drift en battery JSONL y proposals del evolution ledger                                                    |
| E5.1      | Delta encoding Vec                | NUEVA                                        | Comprimir resync de estado — fit bajo salvo replicación                                                                       |
| E5.2      | Snapshot+deltas+vector clocks     | NUEVA                                        | Primas de A6 CRDTs — para sync multi-sidecar futuro                                                                           |
| E5.3      | Bidirectional sync + conflictos   | DEMO                                         | La lógica de conflicto es trivial (mayor versión gana); versión real necesita CRDTs o LWW de A6                               |

### F — Errores y resiliencia (11 snippets)

| ID        | Patrón                            | Veredicto                  | Fit                                                                                                                            |
| --------- | --------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| F1.1      | Error enum con strategy()         | COMPONE                    | `error.rs` ya tiene ErrorCode+severity+retryable+suggestion — strategy() formalizaría la decisión de recuperación por variante |
| F1.2      | Handler que ejecuta estrategia    | NUEVA                      | Ejecutar Retry/Skip/Fallback/Abort automáticamente — hoy cada call site decide ad-hoc                                          |
| F1.3      | validate_all acumulativo          | NUEVA-lite                 | Fail-fast vs acumular — útil en validación de proposals/config                                                                 |
| F1.4      | ChainedError con causa            | YA EXISTE                  | `std::error::Error::source()` + `anyhow`-style chains ya disponibles; el snippet es la versión manual                          |
| F2.1-F2.4 | Combinators                       | YA EXISTE                  | std tiene `inspect`/`inspect_err`/`transpose` estables; `context()` existe en anyhow/thiserror ecosystem                       |
| F3.1      | spawn_guarded catch_unwind        | YA EXISTE                  | `catch_unwind` ya usado en orchestrator (`subagents/mod.rs`, `main.rs`)                                                        |
| F3.2      | **Supervisor con restart budget** | **NUEVA — conecta con A2** | Reinicia task panickeada con límite — es la pieza que falta del supervision cluster (A2.3/A2.4)                                |
| F3.3      | AssertUnwindSafe patterns         | NUEVA-lite                 | Detalle de implementación de F3.1/F3.2                                                                                         |

### G — Identidad y auditoría (12 snippets)

| ID        | Patrón                        | Veredicto            | Fit                                                                                                                                                                                                                                        |
| --------- | ----------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| G1.1-G1.3 | Hash-chained audit log        | **NUEVA — gap real** | `event_sourcing.rs` graba eventos pero SIN cadena hash — un atacante con acceso al store puede editar sin detección. Encadenar prev_hash convierte el log en tamper-evident. Aplica a nervio events.jsonl, evolution ledger, uptime proofs |
| G2.1      | Envelope firmado HMAC         | YA EXISTE — superado | `crypto_envelope.rs`, `blind_relay.rs`, `verifiable_credentials.rs` usan crypto real (no FNV demo)                                                                                                                                         |
| G2.2      | Capability token scope+expiry | YA EXISTE conceptual | `agent_capabilities.rs`, auth tokens, capability_runtime — verificar si tienen expiry+scope formales                                                                                                                                       |
| G2.3      | KeyRing rotación              | NUEVA                | Rotación de keys de firma — hoy no hay key rotation en envelopes                                                                                                                                                                           |
| G3.1      | Provenanced\<T\>              | NUEVA                | Valor + origen — para data lineage en battery/RAG/predictions                                                                                                                                                                              |
| G3.2      | Lineage hop log               | NUEVA                | Trazar transforms A→B→C — para debugging de pipelines de datos                                                                                                                                                                             |
| G3.3      | Reverse descendants           | NUEVA                | Dado un nodo, qué depende de él — invalidación hacia adelante (conecta con E1.2 dirty propagation)                                                                                                                                         |
| G4.1      | IdempotencyStore TTL          | YA EXISTE parcial    | Dedup en battery/event_hub existe; store formal con TTL es reusable                                                                                                                                                                        |
| G4.2      | Idempotent wrapper run-once   | NUEVA                | Operación que corre una sola vez por key — para side-effects de agentes                                                                                                                                                                    |
| G4.3      | dedup_events por key          | YA EXISTE            | `jsonl_compactor` dedup union-find + `node_dedup.rs`                                                                                                                                                                                       |

### H — Coordinación (10 snippets)

| ID        | Patrón                             | Veredicto            | Fit                                                                                                                                                                 |
| --------- | ---------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H1.1      | CountDownLatch                     | YA EXISTE            | `tokio::sync::Barrier`/`Notify` cubre esto async                                                                                                                    |
| H1.2      | CyclicBarrier                      | YA EXISTE            | `tokio::sync::Barrier` nativo                                                                                                                                       |
| H1.3      | Phaser por generación              | NUEVA-lite           | Fases con generación — más expresivo que Barrier para pipelines multi-etapa; fit medio                                                                              |
| H1.4      | Barrier con timeout                | YA EXISTE            | `tokio::time::timeout` sobre Barrier                                                                                                                                |
| H2.1-H2.3 | Quorum reads / W+R>N / stale check | YA EXISTE conceptual | `consensus_engine.rs` + `swarm_consensus.rs` (blockchain) implementan consenso real; los snippets son la versión didáctica. Fit: entender el patrón ya implementado |
| H3.1      | DistLock lease+fencing             | COMPONE              | ServiceGuardian lease + C3.3 fencing gap — la versión distribuida formaliza lo que falta                                                                            |
| H3.2      | AutoRenewLock                      | NUEVA                | Lease que se auto-renueva mientras el holder vive — mejora del lease manual de ServiceGuardian                                                                      |
| H3.3      | SafeRelease compare-and-delete     | NUEVA                | Solo libera si token coincide — complemento de C3.3/H3.1                                                                                                            |

---

## 3. Clusters de cohesión consolidados

### Cluster 14: "Estado como cómputo incremental" — E1 + A1.3 + event sourcing ⭐

La pieza que falta para que el sistema "sepa qué recalcular":

```text
E1.2 (DAG dirty propagation) + E1.3 (salsa revisions) + E1.4 (cycle detect)
+ A1.3 (FSM data-driven) + A3 (event sourcing existente)
→ Estado del swarm como grafo computable: cambio → dirty → recompute solo lo afectado
```

Hoy TODO se recomputa (capacity_snapshot, métricas, predicciones). Con dirty propagation, un agente que falla solo invalida su subgrafo. Es el cluster con mayor potencial de performance real.

### Cluster 15: "Confianza verificable end-to-end" — G1 + G2.3 + uptime_sentry + crypto_envelope

```text
G1 (hash-chain audit) + G2.3 (key rotation) + uptime proofs existentes + envelopes existentes
→ Audit trail tamper-evident con keys rotables
```

El 70% ya existe; el gap es G1 (encadenamiento) y G2.3 (rotación). Aplicación directa: evolution ledger proposals, agent action logs, uptime proofs.

### Cluster 16: "Supervisión completa" — A2 + F3.2 + C3 + H3

```text
A2.3/A2.4 (supervision tree + strategies) + F3.2 (restart budget)
+ C3 (lease/heartbeat) + H3 (fencing tokens)
→ Agentes que se supervisan, se recuperan de panics, y no se pisan entre procesos
```

ServiceGuardian tiene las piezas sueltas; el cluster las formaliza en un solo modelo.

### Cluster 17: "Datos con procedencia" — G3 + E1 + canonical_rag

```text
G3.1 (Provenanced<T>) + G3.2 (lineage hops) + E1.2 (dirty graph)
→ Cada valor sabe de dónde vino y qué depende de él
```

Para battery/RAG/predictions: si un record cambia, saber qué caches/proyecciones invalidar y por qué camino llegó el dato.

---

## 4. Notas de calidad del output de DeepSeek (E-H)

- **G usó FNV-1a casero**: honestamente declarado "NO criptográfico" — correcto para demo, en producción se usa blake3/sha2 que ya están en el repo (slots math_cert usa blake3).
- **H2 quorum es didáctico**: `read_with_stale_check` tiene un test que no realmente detecta stale (comenta "al leer todas no detecta"). La versión real está en consensus_engine.
- **E1.3 salsa-lite tiene bug sutil**: `set_deps` llama `compute` dentro de `entry().or_insert_with` que toma `&self` mientras `nodes` está mutably borrowed — probablemente no compila tal cual o requiere restructure. E1.2 es más limpio y suficiente.
- **E3.3 LRU usa VecDeque::retain O(n)**: correcto pero lento para caps grandes; `predictive_lru.rs` ya tiene la versión eficiente.
- **E5.3 bidir_sync es simplista**: conflictos se "resuelven" por versión mayor sin merge semantics — E5.2+CRDTs de A6 son el camino real.
- **F3.2 supervise() es busy-loop**: reintenta inmediatamente sin backoff — en producción necesita delay entre restarts (conecta con A2.2 backoff).

---

## 5. Mapa consolidado de clusters (todas las familias)

| #   | Cluster                | Familias | Madurez                                        |
| --- | ---------------------- | -------- | ---------------------------------------------- |
| 8   | Generational handles   | A+C      | Confirmado ×2 familias, gap real               |
| 5   | Presupuesto de tiempo  | A+B      | wall_budget plano → divisible                  |
| 11  | Gobierno del tiempo    | B+C+D    | schedule+deadline+lease                        |
| 12  | Degradación en cascada | B+D      | rate limit→CB→DLQ                              |
| 14  | Estado incremental     | E+A      | **Gap más grande, mayor potencial**            |
| 15  | Confianza verificable  | G        | 70% existe, faltan hash-chain + key rotation   |
| 16  | Supervisión completa   | A+C+F+H  | Piezas sueltas existen, modelo unificado falta |
| 17  | Provenance/lineage     | G+E      | Nuevo, fit para RAG/battery                    |

## 6. Recomendación actualizada

**Top 5 aleaciones por ROI (todo el mining A-H):**

1. **D1.4 Jitter** — ~30 líneas, resuelve thundering herd real post-boot
2. **E1.2 DAG dirty propagation** — habilita recomputo selectivo en todo el sistema
3. **G1 hash-chained audit** — tamper-evidence para evolution ledger + agent logs
4. **C4.3 Slab generacional** — Cluster 8 confirmado, handles que no quedan stale
5. **B6 Deadline propagation** — presupuesto divisible para chains de agentes

**Siguiente familia sugerida**: FAMILIA I (composición) — la única del catálogo que predije como "más aleación pura" y que puede crear el cluster más transversal de todos (cómo se enchufan las piezas de los otros 7 clusters).
