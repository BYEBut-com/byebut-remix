# Cognitive Mesh — Arquitectura de Razonamiento Autónomo y Descubrimiento de Oportunidades

> **Objetivo**: El enjambre ByeBut debe tener capacidad de razonamiento autónomo para descubrir oportunidades de mejora, concatenar conocimiento de dominios distintos, y generar propuestas disruptivas con lógica de negocio — sin que el humano las plantee previamente.

---

## 1. El Problema Actual

**Estado hoy**: Reactivo, no proactivo
- `consult-capability-ideation` cruza assets con opportunities predefinidas en portfolio.json
- `innovation-candidates` cruza catálogo de innovaciones con estado del repo
- `improvement-loop` corre auditorías recurrentes pero son checks mecanicistas
- Los agentes ejecutan tareas planteadas, no descubren nuevas tareas

**Gap**: No hay capa de razonamiento que:
1. Conecte patrones de dominios distintos (ej: attestation L1 → paywall conversion → funding ANII)
2. Descubra oportunidades no predefinidas (serendipity dirigida)
3. Razone sobre business logic (revenue, traction, cost, risk)
4. Genere propuestas disruptivas, no solo optimización incremental

---

## 2. Arquitectura Propuesta: Cognitive Mesh

### 2.1 Componentes

```
┌─────────────────────────────────────────────────────────────────┐
│                    Cognitive Mesh Layer                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐       │
│  │ Pattern      │    │ Opportunity  │    │ Business     │       │
│  │ Discovery    │───→│ Synthesis    │───→│ Reasoning    │       │
│  │ Engine       │    │ Engine       │    │ Engine       │       │
│  └──────────────┘    └──────────────┘    └──────────────┘       │
│         │                    │                    │              │
│         ↓                    ↓                    ↓              │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐       │
│  │ Cross-Domain │    │ Portfolio    │    │ Duo Debate   │       │
│  │ Correlator   │    │ Scorer      │    │ Verifier     │       │
│  └──────────────┘    └──────────────┘    └──────────────┘       │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
         │                    │                    │
         ↓                    ↓                    ↓
┌─────────────────────────────────────────────────────────────────┐
│                    Knowledge Sources                            │
├─────────────────────────────────────────────────────────────────┤
│  • RAG Battery (canonical_rag, strategic_learnings)             │
│  • Codebase (state verificado por session-check)                 │
│  • Portfolio (opportunities + scoring axes)                      │
│  • External Research (via research API)                          │
│  • Market Signals (via factcheck/external APIs)                  │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Motores Cognitivos

#### **Pattern Discovery Engine**
- **Propósito**: Descubrir patrones de correlación entre dominios distintos
- **Input**: Estado del repo (sidecars, endpoints, features), logs, métricas
- **Output**: Patrones no obvios + correlaciones cruzadas
- **Ejemplo**: "Attestation L1 anclada en :8080 + paywall en Next → opportunity de cobro verificable"
- **Técnica**: Graph traversal + embedding similarity + anomaly detection

#### **Opportunity Synthesis Engine**
- **Propósito**: Traducir patrones técnicos en oportunidades de negocio
- **Input**: Patrones del Discovery Engine + Portfolio (ejes de scoring)
- **Output**: Candidatos a opportunity con scores preliminares
- **Ejemplo**: "Pattern: capability gate + approval workflow → Opportunity: capability-evidence-catalog"
- **Técnica**: Template matching + portfolio scoring + business logic synthesis

#### **Business Reasoning Engine**
- **Propósito**: Evaluar viabilidad de negocio (revenue, traction, cost, risk)
- **Input**: Candidatos + constraints (budget, timeline, resources)
- **Output**: Opportunity estructurada con `axes` (revenue, traction, funding, debt)
- **Ejemplo**: "Capability evidence catalog: revenue=3, traction=2, funding=4, debt=2"
- **Técnica**: Constraint satisfaction + cost-benefit analysis + risk assessment

### 2.3 Verificadores

#### **Cross-Domain Correlator**
- Verifica que la correlación entre dominios sea causal, no spurious
- Usa Duo engine para debate proposer ↔ verifier
- Output: `correlation_confidence` (0-1) + `causal_mechanism`

#### **Portfolio Scorer**
- Calcula score ponderado según ejes del portfolio
- Valida contra invariants (local-first, no gasto sin aprobación, etc.)
- Output: `strategic_score` + `invariant_violations`

#### **Duo Debate Verifier**
- Para oportunidades propuestas → debate sobre validity
- Proposer: "X es opportunity porque..."
- Verifier: "X NO es opportunity porque..."
- Output: `debate_outcome` + `evidence_level`

---

## 3. Pipeline de Descubrimiento Autónomo

### 3.1 Triggers

```
┌─────────────────────────────────────────────────────────────────┐
│ Triggers de Discovery                                           │
├─────────────────────────────────────────────────────────────────┤
│ 1. Temporal (cada 24h)                                          │
│    - "discovery-sweep" recurrente en improvement-loop             │
│                                                                  │
│ 2. Event-driven                                                  │
│    - Nuevo sidecar → "sidecar-capability-discovery"          │
│    - Nuevo endpoint → "endpoint-opportunity-scan"                │
│    - Cambio en portfolio → "portfolio-gap-analysis"              │
│                                                                  │
│ 3. Serendipity dirigida                                          │
│    - "cross-domain-mutant" → combina patrones aleatorios         │
│    - "innovation-burst" → generación divergente con filtro       │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 Flujo

```
1. State Capture (session-check + Compass + Escuadra)
   ↓
2. Pattern Discovery (cross-domain correlator)
   ↓
3. Opportunity Synthesis (portfolio scorer)
   ↓
4. Business Reasoning (constraint analysis)
   ↓
5. Duo Debate (verifier vs proposer)
   ↓
6. Opportunity Proposal (human review)
   ↓
7. [Si aprobado] → Portfolio update + task generation
```

### 3.3 Example: End-to-End

**Trigger**: Nuevo sidecar `rust-autonomous-sidecar` en modo green-blue deploy

**Pattern Discovery**:
- Detecta: "blue-green deploy con lease Nervio + health-gate 90s"
- Correla con: "capability gate + approval workflow + duo_pass"
- Pattern: "Zero-downtime deployment con verificación"

**Opportunity Synthesis**:
- Traduce: "Pattern → Opportunity: production-hardening-lite"
- Portfolio match: "revenue=2, traction=3, funding=2, debt=4"
- Score: (2×30 + 3×25 + 2×25 + 4×20)/5 = 58/100

**Business Reasoning**:
- Cost: Ya implementado (blue-green deploy live)
- Risk: Bajo (ya verificado en :8084)
- Traction: "Deploy estable es prerrequisito de tracción"
- Constraint: "$5/mes budget OK"

**Duo Debate**:
- Proposer: "Blue-green reduce downtime → production más estable → tracción"
- Verifier: "Ya existe en :8084, NO es nueva opportunity"
- Outcome: "refine-audit" → opportunity = "extender blue-green a todos sidecars"

**Human Review**:
- Opportunity propuesta en Guardian Briefing
- Humano decide: promoted / parked / rejected

---

## 4. Implementación: Roadmap

### Fase 1: Pattern Discovery (Foundation)
- [ ] Crear `PatternDiscoveryAgent` en :8084
- [ ] Implementar cross-domain graph traversal
- [ ] Usar RAG battery para embeddings de patrones
- [ ] Output: `.agents/patterns/discovered_*.jsonl`

### Fase 2: Opportunity Synthesis
- [ ] Crear `OpportunitySynthesisAgent`
- [ ] Template matching contra portfolio schema
- [ ] Scoring preliminar con ejes del portfolio
- [ ] Output: `.agents/opportunities/candidates_*.jsonl`

### Fase 3: Business Reasoning
- [ ] Crear `BusinessReasoningAgent`
- [ ] Constraint satisfaction (budget, timeline, resources)
- [ ] Cost-benefit analysis con métricas reales
- [ ] Output: `axes` calculados + risk assessment

### Fase 4: Duo Integration
- [ ] Integrar duo debate en pipeline de discovery
- [ ] Proposer: PatternDiscoveryAgent
- [ ] Verifier: BusinessReasoningAgent
- [ ] Output: `debate_outcome` + `evidence_level`

### Fase 5: Recurrent Sweep
- [ ] Agregar "discovery-sweep" a improvement-loop
- [ ] Schedule: cada 24h (configurable)
- [ ] Output: Guardian Briefing con opportunities nuevas

### Fase 6: Serendipity Dirigida
- [ ] "cross-domain-mutant" — combinación aleatoria de patrones
- [ ] "innovation-burst" — generación divergente con filtro de viabilidad
- [ ] Kill-switch: `BYEBUT_COGNITIVE_SERENDIPITY=off`

---

## 5. Principios de Diseño

### 5.1 Evidencia antes que Claims
- Todo pattern debe tener `evidence_level` (observed < inferred < proposed < validated)
- Solo patterns con `validated` (test reproducible) pueden generar opportunities

### 5.2 Human Approval Gate
- Ninguna opportunity se promueve en portfolio sin `human_approval_required=true`
- Duo debate es advisor, no autorizador

### 5.3 Budget Conscious
- Cost de implementación estimado antes de proponer
- Constraint: `$5/mes budget max` (del portfolio)

### 5.4 Fail-Safe
- `BYEBUT_COGNITIVE_MESH=off` desactiva todo discovery autónomo
- Nervio ownership enforced para writes
- Portfolio invariants checked antes de cualquier proposal

---

## 6. Diferencia con lo Existente

| Aspecto | Hoy (reactivo) | Cognitive Mesh (proactivo) |
|---------|---------------|---------------------------|
| Discovery | Solo opportunities predefinidas | Patrones autodiscovered |
| Correlation | Manual (humano cruza dominios) | Cross-domain correlator automático |
| Business Logic | Manual (humano asigna axes) | Business Reasoning Engine |
| Serendipity | Cero | Serendipity dirigida (mutant/burst) |
| Verification | Manual (human valida) | Duo debate automático |

---

## 7. Próximos Pasos

1. **Diseñar PatternDiscoveryAgent** — especificación técnica
2. **Implementar cross-domain graph** — usando rust-shared-modules
3. **Crear mission recurrente** — "cognitive-discovery-sweep"
4. **Integrar con Nervio** — ownership de writes
5. **Wirear a Guardian Briefing** — output al briefing

---

## 8. Referencias

- Portfolio: `.harness/strategy/portfolio.json`
- Selection Pressure: `.agents/rules/selection-pressure.md`
- Nervio: `.agents/skills/byebut-nervio/SKILL.md`
- Duo Engine: `docs/DUO_ENGINE.md`
- RAG Battery: `.agents/training/canonical/`
