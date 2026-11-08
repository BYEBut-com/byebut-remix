# Schema de Validación Estricto para Dataset Canónico

**Vigencia**: 2026-11-06 onwards
**Nivel**: DURO — todos los ejemplos SFT DEBEN cumplir estas reglas

## Campos Requeridos

```json
{
  "entry_id": "uuid-v4",
  "domain": "repo:code_quality | knowledge:ESG | operations | security:scanning | testing:omni-test | ...",
  "input": {
    "query": "string, ≥20 caracteres, descripción clara de la tarea"
  },
  "expected_output": "string, respuesta verificada (NO hallucinated, NO [SIMULATED])",
  "confidence": 0.6–1.0,
  "source_agent": "agente que generó (o null si manual)",
  "verified_by": "agente que validó (REQUERIDO si confidence ≥ 0.8)",
  "ingested_at": "ISO 8601 datetime",
  "training_pass_count": 0,
  "avg_accuracy_when_used": 0.0,
  "tags": ["tag1", "tag2"],
  "audit_log": []
}
```

## Reglas de Validación

### 1. Campo `domain`

- **Valores válidos**: Enumeración fija (ver DOMAIN_MAPPING abajo)
- **No permitido**: valores ad-hoc — TODO nuevo dominio debe declararse en AGENTS.md + DOMAIN_MAPPING
- **Ejemplos**:
  - `repo:discovery` — autodiscovery, workspace structure
  - `repo:code_quality` — debt tracking, metrics analysis
  - `security:scanning` — GUARDIAN checks, vulnerability detection
  - `testing:omni-test` — test execution, impact analysis
  - `knowledge:ESG` — ESG certifications, compliance
  - `operations:routing` — nexus mesh, path optimization
  - `repairs:fixes` — autorepair output, code generation

### 2. Campo `input.query`

- **Min length**: 20 caracteres
- **No permitido**: queries vacías, triviales ("test", "x", "hello")
- **Debe contener**: contexto suficiente para que un agente lo entienda sin docs externas
- **Ejemplo VÁLIDO**: "¿Cuál es la cobertura de tests para el módulo de autenticación y cómo mejorarlo?"
- **Ejemplo INVÁLIDO**: "test"

### 3. Campo `expected_output`

- **Regla DIAMANTE**: NO puede contener:
  - `"simulated": true` o `"simulated": "true"`
  - Substring `[SIMULATED]`
  - Simulaciones de `testing.rs` (IntegrationTestAgent, E2ETestAgent, etc. — ver SUBAGENT_REGISTRY.md)
  - Valores hallucinated / inventados sin fuente de datos verificable
- **Debe contener**: respuesta verificada, citando fuentes reales (código, tests, docs)
- **Longitud**: 50–5000 caracteres (respetar balance entre concisión y completitud)

### 4. Campo `confidence`

- **Rango**: 0.6–1.0 (nunca < 0.6 — si es tan bajo, rechazar entrada)
- **Interpretación**:
  - 0.6–0.7: LOW — puede contener errores, requiere validación manual
  - 0.7–0.85: MEDIUM — verificado parcialmente, usado en RAG few-shot pero con advertencia
  - 0.85–1.0: HIGH — validado exhaustivamente, puede usarse como ground truth

### 5. Campos `source_agent` y `verified_by`

- **source_agent**: Nombre del agente que generó la entrada (ej: "AutoRepairAgent", "InsightsAgent"). Null si entrada manual.
- **verified_by**: REQUERIDO si confidence ≥ 0.8. Nombre del agente que validó (DEBE ser diferente de source_agent). Null si confidence < 0.8.
- **Regla**: Si confidence ≥ 0.8 pero verified_by está vacío → RECHAZO automático en ingesta

### 6. Campo `ingested_at`

- **Formato**: ISO 8601 (ej: "2026-11-06T14:32:00Z")
- **Auto-populated**: Sistema relleña esto en `POST /api/v1/subagents/dataset/examples`
- **No mutable**: Una vez ingestionado, no se puede cambiar

### 7. Campo `audit_log` (array)

- **Cada evento**: `{ "action": "created|validated|tagged|...", "actor": "agent|system", "timestamp": "ISO", "details": {...} }`
- **Inicial**: entrada creada
  - `{ "action": "created", "actor": "<source_agent o 'manual'>", "timestamp": "...", "details": { ... } }`
- **Validación**:
  - `{ "action": "validated", "actor": "<verified_by agent>", "timestamp": "...", "details": { "confidence": 0.92, "passed_checks": [...] } }`
- **Ingesta**:
  - `{ "action": "added_to_canonical", "actor": "system", "timestamp": "...", "details": { "ingestion_batch": "...", "canonical_url": "..." } }`

### 8. Campos Derivados (Read-only, actualizados por sistema)

- **training_pass_count**: Cantidad de veces que fue usado en training
- **avg_accuracy_when_used**: Accuracy promedio en esas pasadas
- **last_used_at**: Timestamp de última vez que un agente lo utilizó

---

## Domain Mapping (Definitivo)

| Domain                      | Agentes Asignados         | Dataset Primario                              | Propósito               |
| --------------------------- | ------------------------- | --------------------------------------------- | ----------------------- |
| `repo:discovery`            | AutoDiscoveryAgent        | `codebase_facts.jsonl`                        | Workspace, deps, config |
| `repo:code_quality`         | DebtTrackerAgent          | TBD — crear                                   | Debt markers, metrics   |
| `security:scanning`         | SecurityAgent, GUARDIAN   | TBD — crear                                   | Vuln detection          |
| `testing:omni-test`         | TestExecutionAgent        | TBD — crear                                   | Test impact, execution  |
| `docs:generation`           | DocumentationAgent        | `ultra_master_ide_dashboards_ux.jsonl`        | API docs, README        |
| `insights:patterns`         | InsightsAgent             | `cross_agent_learning_dataset.jsonl`          | Architecture, patterns  |
| `tech:recommendations`      | TechnologyAgent           | `ultra_maestro_rust_excellence.jsonl`         | Stack, tools            |
| `ops:routing`               | NexusAgent                | `agent_operations.jsonl`                      | Mesh, paths             |
| `ops:builds`                | ChronosAgent              | `agent_operations.jsonl`                      | Builds, optimization    |
| `repairs:fixes`             | AutoRepairAgent           | TBD — crear                                   | Code generation         |
| `planning:tasks`            | PlanningAgent             | TBD — crear                                   | Task scheduling         |
| `validation:predictions`    | PredictionValidationAgent | TBD — crear                                   | Predictor validation    |
| `knowledge:ESG`             | Custom agents             | `esg_unified_dataset.jsonl`                   | Compliance, ESG         |
| `knowledge:emergingmarkets` | Custom agents             | `cross_agent_learning_emerging_markets.jsonl` | Market context          |
| `pricing:calculations`      | Custom agents             | `pricing_calculations.jsonl`                  | Billing formulas        |
| `fusion:calculations`       | Custom agents             | `fusion_calculations.jsonl`                   | Fusion math             |

---

## Rechazo Automático: Checklist

Entrada será RECHAZADA (sin ingesta) si:

- [ ] `input.query` < 20 chars
- [ ] `expected_output` contiene `"simulated": true` o `[SIMULATED]`
- [ ] `confidence` < 0.6 o > 1.0
- [ ] `domain` no está en Domain Mapping
- [ ] `confidence ≥ 0.8` pero `verified_by` está vacío
- [ ] `expected_output` es vacío o trivial (< 50 chars)
- [ ] Valor hallucinated detectado (heurística: claims de métricas sin source)
- [ ] Duplicado exacto de entrada ya existente (dedup por `(domain, input.query)` hash)

---

## Conversión de Formatos Legacy

### Formato 1: SFT tradicional (2026-10-28 style)

```json
{"task_id": "...", "domain": "...", "input": {"query": "..."}, "expected_output": {...}}
```

→ Migrar a:

```json
{
  "entry_id": "uuid(task_id)",
  "domain": "...",
  "input": { "query": "..." },
  "expected_output": "...",
  "confidence": 0.75,
  "source_agent": null,
  "verified_by": null,
  "ingested_at": "2026-11-06T00:00:00Z",
  "tags": ["legacy_sft"],
  "audit_log": [{ "action": "migrated", "actor": "system", "timestamp": "..." }]
}
```

### Formato 2: Knowledge records (pain_point + solution)

```json
{
  "pain_point": "...",
  "solution": "...",
  "capability_byebut": "...",
  "region": "...",
  "vertical": "..."
}
```

→ Convertir a SFT:

```json
{
  "entry_id": "uuid",
  "domain": "knowledge:<vertical>",
  "input": {"query": "<pain_point>"},
  "expected_output": "<solution>. Capability: <capability>. Region: <region>.",
  "confidence": 0.8,
  "source_agent": null,
  "verified_by": null,
  "ingested_at": "...",
  "tags": ["knowledge", vertical],
  "audit_log": [{"action": "converted_from_knowledge", "actor": "system", ...}]
}
```

---

## Workflow: Self-Training Ingesta

1. **Agent genera output** (ej: AutoRepairAgent genera fix)
2. **POST `/api/v1/subagents/dataset/examples`** with:

   ```json
   {
     "query": "Cómo refactorizar este módulo de auth",
     "output": "Sugerir split en 3 submodules...",
     "domain": "repairs:fixes",
     "source_agent": "AutoRepairAgent",
     "confidence": 0.88
   }
   ```

3. **Backend validation**:
   - ✅ query ≥ 20 chars
   - ✅ output ≥ 50 chars, NO `[SIMULATED]`
   - ✅ domain en mapping
   - ✅ 0.6 ≤ confidence ≤ 1.0
   - ✅ Dedup check (no existe entrada idéntica)
   - ❌ Si confidence ≥ 0.8 sin verified_by → **RECHAZA** y sugiere "Schedule cross-validation"

4. **Cross-validation loop** (Optional, para confidence ≥ 0.85):
   - Si confidence > 0.85, **auto-trigger** `POST /api/v1/training/cross-validate-example`
   - Validador cruzado (todos 12 agentes) procesa
   - Si consenso ≥ 80%, ingesta APROBADA
   - Si consenso < 80%, **HOLD** en `pending_validation_queue` (humano decide)

5. **Ingesta final**:
   - Write a `.agents/training/canonical/self_generated/self_training.jsonl`
   - Append entry completa con audit_log + timestamps
   - **Reload dataset** vía `reload_canonical_dataset()`
   - Return 201 + `{"ingested": true, "canonical_url": "...", "total_examples": 247}`

---

## Políticas de Coherencia

### No Contradiction Rule

Dos ejemplos en el mismo `domain` no pueden contener outputs contradictorios.
**Detección**: Agente 1 dice "X es malo", Agente 2 dice "X es bueno" para el mismo input.
**Resolución**: Flag como DIVERGENCE, hold ambos, requiere humano o LLM arbitration.

### Currency Policy

Ejemplos > 30 días sin ser usados en training pueden ser archivados (pero no eliminados).
**Objetivo**: Mantener dataset fresco, reflejar cambios en codebase.
**Refresh**: `POST /api/v1/training/refresh-dataset-currency` cada semana (compara contra AGENTS.md fingerprint).

### Unknown Unknowns Policy

Toda anomalía detectada (predicción errónea) DEBE convertirse en nuevo ejemplo SFT.
**Pipeline**: PredictionFeedbackLoop → unknown_unknowns list → extract_training_data() → ingesta automática.

---

## Ejemplos Válidos e Inválidos

### ✅ VÁLIDO

```json
{
  "entry_id": "550e8400-e29b-41d4-a716-446655440000",
  "domain": "testing:omni-test",
  "input": {
    "query": "¿Cuál es el impacto de cambios en rust-sidecar/src/main.rs en los tests?"
  },
  "expected_output": "Impacto: 3 tests en rust-sidecar/tests/, 5 en integration suite. Reason: main.rs exports AgentRegistry y CohesionBridge usados por tests. Recomendación: run full suite post-merge.",
  "confidence": 0.92,
  "source_agent": "TestExecutionAgent",
  "verified_by": "AutoDiscoveryAgent",
  "ingested_at": "2026-11-06T14:32:00Z",
  "tags": ["impact_analysis", "rust-sidecar"],
  "audit_log": [
    { "action": "created", "actor": "TestExecutionAgent", "timestamp": "2026-11-06T14:25:00Z" },
    {
      "action": "validated",
      "actor": "AutoDiscoveryAgent",
      "timestamp": "2026-11-06T14:31:00Z",
      "details": { "checks_passed": ["no_simulation", "sourced", "coherent"] }
    },
    { "action": "added_to_canonical", "actor": "system", "timestamp": "2026-11-06T14:32:00Z" }
  ]
}
```

### ❌ INVÁLIDO (rechazo automático)

```json
{
  "entry_id": "...",
  "domain": "unknown_domain",  // ❌ NO en Domain Mapping
  "input": {"query": "test"},  // ❌ < 20 chars
  "expected_output": "",       // ❌ vacío
  "confidence": 0.5,           // ❌ < 0.6
  "source_agent": "CustomAgent",
  "verified_by": null,  // ❌ confidence=0.5 pero null verified_by (aunque aquí no requiere porque < 0.6)
  ...
}
```

---

## Migration & Rollout

**Date**: 2026-11-06 onwards

**Step 1**: Migrar formatos legacy → nuevo schema (script: `scripts/migrate_dataset_schema.sh`)
**Step 2**: Activar validación estricta en endpoint `/api/v1/subagents/dataset/examples`
**Step 3**: Crear cross-validation loop automático (ChronosAgent semanal)
**Step 4**: Reporting de coherence dashboard (landing-next component)
**Step 5**: Self-training ingesta con audit trail completo
