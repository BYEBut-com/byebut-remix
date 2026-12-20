# Manual de Innovación — ByeBut

> **Qué es**: cómo se exploran, proponen y validan ideas nuevas sin romper lo que funciona.
> **Principio**: innovar con evidencia — oracle primero, spike acotado, spec escrita, decisión documentada.
> **Invalidan este manual**: nuevo mecanismo de exploración (simulador, studio, radar), cambio del portfolio estratégico.

## 1. Pipeline de innovación (cómo entra una idea)

1. **Señal**: usuario, auditoría, metricas del swarm, o insight del oracle.
2. **Selection pressure**: toda idea se mapea a una `opportunity.id` del portfolio (`.harness/strategy/portfolio.json`) — sin mapeo es entropía (AGENTS.md §22).
3. **Oracle-first** (`.agents/rules/oracle-first-design.md`): consultar al predictor antes de decidir — `GET /api/v1/subagents/strategy` rankea oportunidades; cada `SubagentResult` trae `strategy_assessment`.
4. **Spike/misión**: si es exploratorio, mission con `WebSearchAgent`/`PlanningAgent`/`WorkspaceWriterAgent` que produce SPEC en `docs/` (ej: `RADIO_ONLINE_SPEC.md`, `DASHBOARD_THEMING_SPEC.md`). Spec ≠ implementación.
5. **Decisión**: humano promueve status en el portfolio; agentes proponen, humano dispone.
6. **Excepción temporal** (§18 AGENTS.md) y **bleeding edge** (§19) cubren los casos de velocidad.

## 2. Activos de exploración existentes

- **UNIVERSE_SIM** (`docs/UNIVERSE_SIM_SPEC.md`): simulador determinista de escenarios — probar ideas sin tocar prod.
- **ByeBut Studio** (`docs/STUDIO.md`): generador de apps.
- **Game dev sidecar** (`docs/GAME_DEV_SIDECAR.md`): casino, assets, plugins Godot/Unity.
- **Tech Radar** (`docs/TECH_RADAR.md` + AGENTS.md §19): ADOPT/TRIAL/ASSESS/HOLD.
- **Portfolio** (`.harness/strategy/portfolio.json`): las 4 oportunidades ponderadas (revenue 30 / tracción 25 / funding ANII 25 / deuda técnica 20).
- **Swarm como instrumento**: missions de auditoría (`auditoria-fallos-total`), wiring triage, specs — el swarm explora el repo mismo.

## 3. Dogfooding — el sistema se usa a sí mismo (regla de excelencia)

La plataforma vende orquestación de agentes, aprendizaje y UX predictiva — **esos mismos activos se aplican al desarrollo del repo**:

| Activo de producto | Uso interno actual | Cómo extenderlo |
|---|---|---|
| Oracle/predicción (:8092) | Genera contenido de docs/writes | Consultarlo antes de decisiones de arquitectura (oracle-first ya es regla) |
| Learning loops / battery RAG | `session_learnings.jsonl` + knowledge-distill | **Implementado (2026-12-19)**: `execute_mission` inyecta `assembled_context` del ContextBrokerAgent (canonical_rag + learnings) en cada step — opt-out `BYEBUT_MISSION_CONTEXT=0`. `execute_goal` ya lo hacía |
| Agent metrics + silicon binning | Grados por familia, capacity endpoint | Dashboard interno de "salud del swarm" para priorizar mejoras del loop |
| Facts manifest (`.harness/facts.json`) | `docs:gen` genera snapshot y bloques; `docs:verify` detecta drift | Los bloques Markdown seleccionados entran al RAG; la inyección directa del JSON queda fuera del contrato actual |
| Missions | Ejecución de trabajo | Preset `docs_cycle` audita manuales vs disco periódicamente → PENDIENTES |
| IDE predictivo (hooks) | Solo uso interno IDE | Los mismos hooks de pattern-detection aplican a cualquier agente que edite código |

## 4. Mecanismos anti-entropía documental (implementados 2026-12-19)

El problema histórico: AGENTS.md/manuales acumulaban catálogo volátil y mentían en semanas. Solución en 3 capas:

1. **Separación doctrina/estado**: `AGENTS.md` = solo invariantes; lo volátil vive en `docs/STATE.md`, `docs/PENDIENTES.md` y manuales con secciones `GENERATED`.
2. **Generación desde disco**: `scripts/docs/gen-facts.mjs` recolecta rutas/servicios/agentes/env/missions una vez, escribe `.harness/facts.json` y regenera bloques `<!-- GENERATED:* -->` desde el mismo objeto.
3. **Verificación en gate**: `npm run docs:check` prueba la comparación del snapshot, comprueba los bloques contra disco y detecta drift del OpenAPI exportado. Corre en CI; `npm run docs:refresh` actualiza las salidas locales antes de verificar.
4. **El swarm audita sus manuales**: mission permanente `docs-manuales-audit` (RepoInspector→DocFreshness→DocsVerifier→Insights) — la documentación se mantiene con el mismo mecanismo que mantiene el código. Correr periódicamente: `POST /api/v1/subagents/mission/docs-manuales-audit`.
5. **El swarm hereda su IP**: `execute_mission` ahora enriquece cada step con el contexto canónico del broker (learnings destilados + broker_contexts) — las misiones arrancan sabiendo lo que el sistema ya aprendió. Kill switch: `BYEBUT_MISSION_CONTEXT=0`.

## 5. Reglas de innovación

- Toda feature nueva declara su `opportunity.id` antes de ejecutarse.
- Specs exploratorias van a `docs/` con fecha; si no se implementa en 30 días, se archiva o se mata — nada de specs zombis.
- Prohibido presentar mocks como producción (Mock Transparency).
- Lo que se construye para el usuario final debe poder reusarse para el desarrollo interno — si no, evaluar si el diseño es demasiado específico.
