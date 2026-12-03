# Solicitud de Patente Provisional (borrador de trabajo)

> **Estado**: borrador técnico para revisión con agente de patentes.
> **Titular propuesto**: ByeBut / Cognition-partner (completar entidad legal).
> **Fecha**: 2026-11-24.
> **Aviso**: esto NO es una presentación ante oficina de patentes; es la
> documentación técnica que la sustenta. Revisar con profesional de PI antes
> de presentar (prior art search formal pendiente — ver §7).

---

## 1. Título

**Sistema y método de verificación factual automatizada multi-jurisdicción
con entrega de evidencia trazable y gobernanza de capacidades para enjambres
de agentes de software autónomos.**

(Método: pipeline FactCheck multi-país + Capability Gate de agentes.)

## 2. Resumen (Abstract)

Un método implementado por computadora que recibe una afirmación textual
debe verificarla contra fuentes estadísticas oficiales nacionales frescas de
múltiples jurisdicciones, contradiciéndola o sosteniéndola con evidencia
citable y salida estructurada conforme a schema.org ClaimReview, entregando
el resultado por webhook asíncrono y monetizando el consumo mediante API
keys con cuotas y ledger de créditos. El sistema se combina con un
orquestador de agentes autónomos que ejecuta tareas de escritura sobre un
workspace mediante un "capability gate": cada operación de escritura se
clasifica por nivel de riesgo, las de control de proceso requieren aprobación
humana persistida, idempotente y de consumo único con deduplicación por
fingerprint, y las destructivas nunca se auto-aprueban.

## 3. Campo técnico

Verificación automatizada de contenido (fact-checking), sistemas multi-agente
autónomos, control de acceso basado en capacidades, pipelines de datos
estadísticos gubernamentales.

## 4. Antecedentes

- Los fact-checkers existentes (ClaimReview adopters: Google Fact Check
  Explorer, Duke Reporters' Lab, Chequeado, etc.) producen veredictos pero
  rara vez integran **fuentes estadísticas oficiales nacionales por país**
  como primitiva del pipeline ni exponen el servicio como API B2B
  facturable con webhooks.
- Los orquestadores de agentes de código (Devin, SWE-agent, AutoGen,
  LangGraph) ejecutan tareas de escritura sin una capa declarativa de
  clasificación de riesgo por operación ni aprobaciones persistentes
  idempotentes integradas al enrutador.

## 5. Descripción detallada

### 5.1 Pipeline de verificación factual (FactCheck)

1. **Ingesta**: `POST /api/v1/factcheck` con claims de texto libre o
   estructurados, `webhook_url` opcional, tier por API key.
2. **Query planning**: descomposición del claim en consultas contra fuentes
   priorizadas: estadísticas nacionales oficiales (INE UY, BCRA AR, BCB BR,
   FRED US, Eurostat, World Bank — sin API keys para el set base), RSS de
   verificación y el servicio de research web multi-proveedor.
3. **Veredicto**: clasificación supported/contradicted/unclear con
   confianza, evidencia citada por fuente y `ClaimReview` JSON-LD.
4. **Entrega**: respuesta síncrona + notificación webhook firmada con el
   reporte completo al finalizar.
5. **Monetización**: API keys por plan (free/pro/business/enterprise) con
   cuotas diarias, ledger append-only de créditos pay-per-use
   (`fc_wallet_ledger`, idempotencia por `(ref,reason)`), y funnel de billing
   medido por eventos checkout→paid con suscripciones externas (Mercado
   Pago) reconciliadas por `external_reference`.

### 5.2 Capability Gate para enjambre de agentes

1. **Contrato declarativo por agente** (`agent_contracts.rs`): propósito,
   task_types, write_scope (`read_only`/`safe_write`/`workspace_write`/
   `service_control`/`llm_generate`) y límites — fuente única de verdad del
   enrutador.
2. **Clasificación en el gateway** (`repair_policy::gate` aplicado en
   `execute_for_agent` antes de cualquier ejecución): las operaciones
   `process_control` (agentes que escriben código/docs en el workspace)
   generan una **aprobación pendiente persistida**
   (`.agents/data/repair_approvals.json`) con fingerprint de deduplicación,
   TTL y consumo único; la decisión humana
   (`POST /repair-approvals/{id}/decision`) re-ejecuta la tarea exactamente
   una vez. Las operaciones `destructive` siempre requieren aprobación
   humana sin bypass. Existe un modo dev explícito
   (`BYEBUT_REPAIR_REQUIRE_APPROVAL=off`) que exime solo `process_control`.
3. **Preservación de contexto**: al re-ejecutar tras aprobación se propagan
   `approval_id` y `required_capability`, y el resultado alimenta el
   event-bus/learning battery con etiqueta `verified:*` solo cuando hay
   evidencia objetiva (exit codes, tests reales).

### 5.3 Combinación

Ambos subsistemas comparten la misma infraestructura de agentes: el
Capability Gate gobierna qué agentes pueden escribir/verificar, y el
FactCheck es uno de los productos monetizables que el enjambre verifica
(endpoints, quotas, webhooks) antes de cada release.

## 6. Reivindicaciones (borrador)

1. Un método implementado por computadora para verificar afirmaciones
   textuales contra fuentes estadísticas oficiales nacionales de múltiples
   jurisdicciones, produciendo un veredicto con evidencia citada y salida
   estructurada ClaimReview, con entrega por webhook asíncrono.
2. El método de la reivindicación 1, donde el acceso se monetiza mediante
   API keys con cuotas por plan y un ledger de créditos append-only
   idempotente por par (referencia, razón).
3. Un sistema de gobernanza de capacidades para un enjambre de agentes
   autónomos, donde cada operación de escritura se clasifica por nivel de
   riesgo y las operaciones de control de proceso requieren una aprobación
   humana persistida, deduplicada por fingerprint, de vida limitada y de
   consumo único, cuya aprobación re-ejecuta la operación exactamente una
   vez.
4. El sistema de la reivindicación 3, donde las operaciones clasificadas
   como destructivas no admiten bypass de aprobación en ningún modo de
   operación.
5. Un método donde los resultados de verificación objetiva de agentes
   (tests con exit code, auditorías) alimentan un dataset de aprendizaje
   con confianza diferenciada de resultados no verificados.

## 7. Prior art — búsqueda inicial ejecutada (2026-11-30)

Búsqueda web preliminar (NO es el search formal de oficina — sigue
pendiente antes de presentar). Hallazgos que cambian el riesgo:

### FactCheck (reivindicaciones 1-2)

- **US8229795B1** — fact checking automático comparando contra fuentes,
  con rating de confiabilidad de fuentes. Amplio.
- **WO2019043379A1** — verification score combinado auto+manual.
- **US20230401213A1** — fact checking iterativo contra knowledge graph.
- **US8682913B1** — corroboración de facts desde múltiples fuentes.
- Google FactCheck Tools API (ClaimReview Read/Write + Search) — producto,
  no patente, pero es prior art de facto para ClaimReview.
- **Lectura honesta**: la reivindicación 1 tal como está redactada
  (verificar contra fuentes + veredicto + ClaimReview) tiene alto riesgo
  de anticipated. El diferencial que sobrevive es la **combinación**:
  fuentes estadísticas oficiales nacionales por jurisdicción como
  primitiva del pipeline + API B2B con cuotas + ledger de créditos
  append-only idempotente + webhooks firmados. Conviene reescribir los
  claims independientes hacia esa combinación, no hacia "fact-checking".

### Capability Gate (reivindicaciones 3-5)

El espacio está **caliente** — varios filings 2025-2026 cubren approval
gates para agentes:

- **US20260267882A1** — runtime access control para tool invocations de
  LLM agents; incluye "approval gate outcome" en el decision pipeline.
  El más cercano a nuestro gate.
- **US20260067335A1** — clasificación safe/risky + step-up auth +
  approval panel + audit log inmutable (browser agent).
- **US12671588B1** — autorización delegada identity-bound, risk scoring,
  human-approval path, receipt lineage offline-verifiable.
- **US20260359488** — policy-governed agentic action control, approval
  routing de mutaciones como propuestas estructuradas.
- **US20260244749** — approval-bound execution con hash pre-ejecución +
  provenance tamper-evident chained.
- **Lectura honesta**: "clasificar riesgo + pedir aprobación humana" ya
  está reclamado por otros. Lo que sigue siendo distintivo en el nuestro:
  aprobaciones **persistidas con fingerprint de deduplicación + TTL +
  consumo único** que **re-ejecutan la tarea exactamente una vez**,
  destructivas sin bypass en ningún modo, y la integración con el
  event-bus/learning battery (`verified:*`). Hay que apuntar los claims
  a esos mecanismos específicos, no al concepto general de gate.

### Candidato nuevo no cubierto por este borrador: A8 Self-Calibrating Confidence

Implementado 2026-11-30 (`POST :8087/api/v1/predictions/calibration/anchor`

- `GET .../calibration/latest` público). Prior art cercano:

* **US11483154B2** — certificación blockchain de AI factsheets.
* **US20240305465A1** — accuracy validation de modelos con artefacto
  firmado por tercero confiable (TEE) — el más cercano.
* **US11736300** — provenance de inferencias en distributed ledger.
* **Diferencial propio**: el sistema publica **su propia calibración
  operativa continua** (Brier score, curva, drift, error por dominio)
  auto-anclada on-chain con dedup por contenido y endpoint público de
  "último informe verificado". No es endorsement de un tercero ni eval
  one-shot: es **declaración pública continua de imprecision** — nadie
  found prior art que haga exactamente eso. Candidato a familia de
  patentes separada o continuación de esta.

### Pendiente real antes de presentar

Search formal en USPTO/EPO/WIPO por clase (G06F 16/30, G06N 20/00,
G06F 21/62) + opinión de agente de patentes. Costo estimado del filing
provisional US: ~USD 2-5K con profesional. **No presentar sin eso.**

## 8. Notas de implementación (evidencia en repo)

- `rust-prediction-sidecar/src/prediction_modules/factcheck.rs` +
  `api/factcheck.rs` (pipeline, keys, wallet, billing-events, metrics).
- `server/services/mercadoPago.ts` + `server/services/factcheckKeyService.ts`
  - `server/routes/factcheckBilling.ts` + `server/routes/factcheckKeys.ts`
    (checkout MP, webhooks firmados, créditos, reveal post-pago).
- `rust-autonomous-sidecar/src/agent_contracts.rs` +
  `src/subagents/repair_policy.rs` + `src/subagents/mod.rs`
  (`execute_for_agent` → `repair_policy::gate`).
- `docs/FACTCHECK_API.md`, `docs/CARBON_DOMAIN.md`,
  `docs/ROADMAP_PRODUCCION_2026-11-23.md`.
