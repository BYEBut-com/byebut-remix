# Duo Engine — Estrategia de Negocio, Velocidad, IP y Conexiones

> Generado a partir de la auditoría real del Duo Engine (`rust-autonomous-sidecar/src/subagents/duo/`) y sus 299 trazas en `.agents/data/duo_traces.jsonl`.

## 1. Artefacto de Auditoría Visible (Producto y Monetización)
- **Endpoint de certificado**: `GET /api/v1/autonomous-rust/duo/certificate/:id` (`server/routes/autonomous-rust.ts`).
- Convierte la traza interna del debate en un certificado JSON limpio (`certificate_version`, `task_id`, `pair`, `proposer`, `verifiers`, `rounds_run`, `converged`, `final_verdict`, `warnings`, `objections`, `issued_at`) con header `X-Duo-Certificate: true`.
- **Uso comercial**: permite ofrecer "Salidas Auditadas con Dúo" como tier Pro/Enterprise para verticales reguladas (fintech, legal, healthcare, gobierno) y fact-checking de claims públicos.

## 2. Destilación de Trazas para Aprendizaje
- **Script**: `node scripts/duo-distill-traces.mjs [--json]`.
- **Hallazgo base (299 trazas)**: 94 convergieron en ronda 1, **0** convergieron tras `revise`, y 205 no convergieron.
- **Mejora aplicada en `orchestrator.rs`**:
  - `duo_history` + `duo_previous_feedback` compartidos entre `proposer` y `verifiers`.
  - `duo_proposer` + `duo_peer_verifiers` para dar contexto de rol a cada voz.
  - *Stagnation guard*: corte temprano cuando las objeciones se repiten idénticas en rondas consecutivas.

## 3. Enrutamiento por Riesgo y Velocidad
- **Regla de costo/latencia**: no correr Dúo en tareas triviales de lectura o formato.
- **Agente solo**: exploración, resúmenes internos, tareas `read_only` de bajo riesgo.
- **Dúo obligatorio**: mutaciones críticas (`duo_patch`, `duo_codegen`), auditoría de seguridad (`duo_security`), y claims/documentos públicos (`duo_facts`, `duo_docs`).
- **Velocidad**: los `verifiers` corren en paralelo (`join_all`) y el *stagnation guard* evita quemar rondas sin progreso.

## 4. Arquitectura Defendible / Patentable
**Nombre del patrón**: *Bounded Deterministic-Verdict Multi-Agent Debate with Per-Round Rollback*.
1. **Separación estricta de mutación**: el `proposer` muta bajo `repair_policy::gate` y emite `rollback` por archivo/workspace; los `verifiers` tienen `write_scope` no mutante forzado en runtime.
2. **Veredicto determinista**: `verdict.rs` evalúa señales reales de herramientas (`cargo check`, tests, grep, `:8087`) en lugar de otro LLM opinando.
3. **Continuidad + corte por estancamiento**: `duo_history` entre rondas y detección de objeciones repetidas.

## 5. Conexiones en el Ecosistema ByeBut
- **Compass** (`server/services/compass/engine.ts` y `actions.ts`): `suggestDuos` recomienda pares según el estado del sistema y dispara debates reales vía `:8084`.
- **Evolution** (`rust-autonomous-sidecar/src/subagents/evolution/mod.rs`): las propuestas de auto-evolución pasan por `/debate` antes de `awaiting_approval`.
- **Prediction Sidecar** (`:8087`): cada ejecución dentro del dúo pasa por `execute_for_agent`, alimentando el loop `predict → execute → learn`.
