# Cognitive Mesh — Implementación con Agentes Existentes

> **Enfoque**: Extender `ImprovementDiscoveryAgent` + `ContextBrokerAgent` en lugar de crear agentes nuevos.
> La capa cognitiva se implementa como **modos/pipelines** sobre los agentes existentes.

---

## 1. Componentes Existentes a Extender

### 1.1 ImprovementDiscoveryAgent (ya existe)
- **Ubicación**: `rust-autonomous-sidecar/src/subagents/improvement_discovery_agent.rs`
- **Modo actual**: `scan|catalog|record_outcome` — detecta smells en código
- **Extensión propuesta**: agregar modo `cognitive_discovery`
  - Escanea patrones cross-domain (no solo código)
  - Detecta correlaciones entre features/endpoints/sidecars
  - Genera `pattern_candidates` con `correlation_score`

### 1.2 ContextBrokerAgent (ya existe)
- **Ubicación**: `rust-autonomous-sidecar/src/subagents/context_broker.rs`
- **Modo actual**: mergea canonical RAG + web research
- **Extensión propuesta**: agregar parámetro `domain:"strategy"` para queries de oportunidades
  - Filtra canonical RAG por domain="strategy"
  - Agrega web research con query "market opportunity [domain]"

### 1.3 PlanningAgent (ya existe)
- **Ubicación**: `rust-autonomous-sidecar/src/subagents/planning_agent.rs`
- **Modo actual**: genera planes de implementación
- **Extensión propuesta**: modo `opportunity_plan` — genera plan para opportunity propuesta
  - Input: opportunity JSON del portfolio
  - Output: steps técnicos para implementar

---

## 2. Pipeline Cognitivo (sin agentes nuevos)

### 2.1 Discovery Sweep (cada 24h)

```json
{
  "name": "cognitive-discovery-sweep",
  "description": "Descubrimiento autónomo de oportunidades vía cross-domain pattern analysis",
  "goal": "discover cross-domain patterns synthesize opportunities business reasoning portfolio score",
  "steps": [
    {
      "agent_name": "ImprovementDiscoveryAgent",
      "task_type": "improvement",
      "parameters": {
        "mode": "cognitive_discovery",
        "include_reports": true,
        "max_proposals": 30,
        "dirs": ["rust-sidecar/src", "rust-autonomous-sidecar/src", "server/routes", "landing-next/src"]
      }
    },
    {
      "agent_name": "ContextBrokerAgent",
      "task_type": "broker",
      "parameters": {
        "query": "Cross-domain patterns discovered by ImprovementDiscoveryAgent. Map to portfolio opportunities: revenue, traction, funding_anii, tech_debt. Score each with axes.",
        "k": 12,
        "domain": "strategy"
      }
    },
    {
      "agent_name": "SemanticReviewAgent",
      "task_type": "semantic_review",
      "parameters": {
        "scope": "opportunity-validation",
        "query": "Validate opportunity candidates against portfolio invariants: local-first, no spend without approval, evidence_level requirements."
      }
    }
  ],
  "synthesize": true,
  "synthesis_query": "Rank discovered opportunities by weighted portfolio score (revenue×30 + traction×25 + funding×25 + debt×20)/5. For each: evidence_level, invariant violations, business case summary."
}
```

### 2.2 Mode Extension: `cognitive_discovery`

Agregar a `ImprovementDiscoveryAgent`:

```rust
// Modo: cognitive_discovery
// Detecta patrones cross-domain:
// 1. Features sin monetización (endpoint + no billing)
// 2. Sidecars sin UI (capability sin consumer)
// 3. Docs stale + código fresco (oportunidad de documentación)
// 4. Tests sin coverage (debt técnico)
// 5. APIs sin auth (security gap)

async fn execute_cognitive_discovery(&self, task: &Task) -> SubagentResult {
    // 1. Scan features/endpoints
    let features = self.scan_features(&workspace_root())?;
    
    // 2. Detect gaps (feature without consumer, capability without UI)
    let gaps = self.detect_gaps(&features)?;
    
    // 3. Score patterns (cross-domain correlation)
    let patterns = self.score_patterns(&gaps)?;
    
    // 4. Generate opportunity candidates
    let candidates = self.generate_candidates(&patterns)?;
    
    SubagentResult::success(
        task.task_id.clone(),
        self.name(),
        json!({
            "mode": "cognitive_discovery",
            "patterns": patterns,
            "candidates": candidates,
            "count": candidates.len(),
        }),
        elapsed_ms,
    )
}
```

### 2.3 Cross-Domain Correlation (sin LLM)

Usar embeddings del RAG battery para detectar similitud entre dominios:

```rust
async fn detect_cross_domain_patterns(&self, features: &[Feature]) -> Vec<Pattern> {
    let mut patterns = Vec::new();
    
    // 1. Embedding similarity entre features de dominios distintos
    for (i, f1) in features.iter().enumerate() {
        for f2 in features.iter().skip(i + 1) {
            let similarity = self.embedding_similarity(&f1.description, &f2.description);
            if similarity > 0.7 {
                // 2. Check if domains are different
                if f1.domain != f2.domain {
                    // 3. Check if both have assets (implemented, tested)
                    if f1.asset_level >= AssetLevel::Partial && f2.asset_level >= AssetLevel::Partial {
                        patterns.push(Pattern {
                            feature1: f1.clone(),
                            feature2: f2.clone(),
                            similarity,
                            opportunity_hint: self.generate_opportunity_hint(&f1, &f2),
                        });
                    }
                }
            }
        }
    }
    
    patterns.sort_by(|a, b| b.similarity.partial_cmp(&a.similarity).unwrap());
    patterns.truncate(30); // max_proposals
    patterns
}
```

---

## 3. Business Reasoning (sin LLM)

### 3.1 Portfolio Scoring

```rust
fn score_opportunity(&self, candidate: &OpportunityCandidate) -> f64 {
    let revenue = candidate.revenue_potential; // 0-5
    let traction = candidate.traction_potential; // 0-5
    let funding = candidate.funding_alignment; // 0-5
    let debt = candidate.tech_debt_reduction; // 0-5
    
    // Weighted score per portfolio.json
    (revenue * 30.0 + traction * 25.0 + funding * 25.0 + debt * 20.0) / 5.0
}
```

### 3.2 Invariant Validation

```rust
fn validate_invariants(&self, candidate: &OpportunityCandidate) -> Vec<InvariantViolation> {
    let mut violations = Vec::new();
    
    // Invariant: local-first for minors
    if candidate.requires_cloud_for_minors {
        violations.push(InvariantViolation {
            rule: "local-first-minors",
            severity: Severity::Critical,
            message: "Requires cloud processing for minors data",
        });
    }
    
    // Invariant: no spend without approval
    if candidate.monthly_cost_usd > 0.0 && !candidate.has_budget_approval {
        violations.push(InvariantViolation {
            rule: "budget-approval-required",
            severity: Severity::Warning,
            message: format!("Estimated cost ${:.2}/month exceeds budget without approval", candidate.monthly_cost_usd),
        });
    }
    
    // Invariant: evidence_level requirements
    if candidate.evidence_level < EvidenceLevel::Observed {
        violations.push(InvariantViolation {
            rule: "evidence-level-minimum",
            severity: Severity::Warning,
            message: "Evidence level below 'observed' - requires more verification",
        });
    }
    
    violations
}
```

---

## 4. Integration con Guardian Briefing

El resultado del `cognitive-discovery-sweep` se agrega al Guardian Briefing:

```json
{
  "guardian_briefing": {
    "discovered_opportunities": [
      {
        "title": "Capability Evidence Catalog",
        "score": 78.5,
        "evidence_level": "observed",
        "invariant_violations": [],
        "business_case": "Productize capability gate + approval workflow as B2B API",
        "next_step": "human_review_required"
      }
    ]
  }
}
```

---

## 5. Fases de Implementación

### Fase 1: Extension Mode (1-2 días)
- [ ] Agregar `mode: "cognitive_discovery"` a `ImprovementDiscoveryAgent`
- [ ] Implementar `scan_features` + `detect_gaps` + `score_patterns`
- [ ] Output: `.agents/patterns/discovered_*.jsonl`

### Fase 2: Portfolio Integration (1 día)
- [ ] Cargar `.harness/strategy/portfolio.json` en runtime
- [ ] Implementar `score_opportunity` + `validate_invariants`
- [ ] Output: `strategic_score` + `invariant_violations`

### Fase 3: Mission Recurrente (0.5 día)
- [ ] Crear `.agents/missions/cognitive-discovery-sweep.json`
- [ ] Agregar a `.agents/loop/queue.jsonl` (recurrente cada 24h)
- [ ] Wirear a Guardian Briefing

### Fase 4: Duo Verification (opcional, 1 día)
- [ ] Para opportunities con score > 70, lanzar duo debate
- [ ] Proposer: OpportunitySynthesisAgent (futuro)
- [ ] Verifier: SemanticReviewAgent

---

## 6. Kill-Switches

```env
BYEBUT_COGNITIVE_DISCOVERY=off          # Desactiva todo discovery autónomo
BYEBUT_COGNITIVE_MIN_SCORE=50           # Score mínimo para proponer (0-100)
BYEBUT_COGNITIVE_MAX_PROPOSALS=10       # Máximo de opportunities por sweep
BYEBUT_COGNITIVE_INCLUDE_WEB=false      # Desactiva web research en broker
```

---

## 7. Diferencia con Implementación Original

| Aspecto | Propuesta Original (nuevos agentes) | Implementación Real (extensión) |
|---------|-----------------------------------|--------------------------------|
| Agentes nuevos | 3 (PatternDiscovery, OpportunitySynthesis, BusinessReasoning) | 0 (extender existentes) |
| Complejidad | Alta (3 structs + contracts + registry) | Baja (1 modo nuevo) |
| Mantenimiento | 3 contratos a mantener | 1 contrato existente |
| Reutilización | Baja | Alta (usa todo lo existente) |
| Velocidad | Lenta (diseño + implementación) | Rápida (extensión + test) |

---

## 8. Próximos Pasos Inmediatos

1. **Implementar `cognitive_discovery` mode** en `ImprovementDiscoveryAgent`
2. **Crear mission** `cognitive-discovery-sweep.json`
3. **Test** con `cargo test --lib improvement_discovery`
4. **Wirear** a improvement-loop queue
5. **Documentar** en `docs/COGNITIVE_MESH.md`

---

## 9. Implementado — cognitive_discovery v2 (2026-12-09)

El modo `cognitive_discovery` de `ImprovementDiscoveryAgent` está
implementado y verificado end-to-end. Evolucionó de heurística simple
(similitud por nombre, scores fijos) a pipeline con señales de negocio
reales.

### Pipeline real

1. **Scan** — `scan_cognitive_features`: detecta endpoints Express
   (`server/routes/*.ts`), sidecars Rust (archivos con Router),
   componentes Next.js. Cada `CognitiveFeature` lleva
   `business_signals`: tags `monetization:*` / `traction:*` /
   `cost:*` / `risk:*` inferidos por keywords sobre nombre+path+
   contenido (billing, auth, redis, kyc, etc.).
2. **Gaps** — `detect_cognitive_gaps`: features sin consumer, sin
   tests → `gaps_summary` en el reporte.
3. **Patterns** — `detect_cross_domain_patterns`: similarity
   compuesta `name×0.4 + path×0.3 + signals×0.3`, bonus por kinds
   complementarios (sidecar↔endpoint↔component), penalización mismo
   kind. Con `semantic_embeddings:true` mezcla 60% léxico + 40%
   coseno de embeddings nomic-embed-text (:8092 `/api/embed`,
   batch, timeout `embed_timeout_secs` default 60 — degrada a
   léxico si el servicio no responde).
4. **Portfolio real** — `StrategyGate::load()` lee
   `.harness/strategy/portfolio.json`; cada par de features se
   evalúa con `gate.assess()` (match_terms) → si matchea, los axes
   0-5 y el `weighted_score` vienen del portfolio real, no de
   heurística. `portfolio_opportunity_id` identifica la oportunidad.
5. **Business case** — título = `"{portfolio_title}: {f1} ↔ {f2}"`
   cuando hay match; `business_case` describe qué habilita
   (monetización/tracción/riesgo según signals).
6. **Dedup** — un solo representative por `portfolio_opportunity_id`
   (muchos pares mapean a la misma oportunidad).
7. **Market research** — `market_research:true` hace self-call
   best-effort a `ContextBrokerAgent` (:8084 o `BYEBUT_SIDECAR_URL`)
   por cada top-N opportunity; extrae snippets de
   `canonical.examples[]` + `assembled_context`. Nunca falla el
   task — degrada a `market_research_queries` sugeridas.

### Resultado verificado (2026-12-09, :8184 debug)

- 349 features, 190 gaps, 30 patterns → 3 opportunities únicas
  (dedup por portfolio id).
- Top: `mediaforge-api` (score 54, axes reales 5/3/1/1,
  evidence observed), `secure-rust-agent-gateway` (43),
  IDE orchestration (35).
- `market_evidence` con snippets del canonical dataset cuando
  `market_research:true`.

### Notas operativas

- `nervio_intent:"read"` requerido en parameters — el agente es
  `workspace_write` por contrato y el gate fail-closed rechaza
  tasks sin paths declarados (la misión solo lee código + escribe
  su reporte).
- En producción (:8084, `BYEBUT_AGENT_VC_MODE=enforce`) el self-call
  de market research necesita un VC de servicio — hoy degrada a
  queries sugeridas. `semantic_embeddings` requiere el endpoint
  `/api/embed` del llm-sidecar respondiendo (verificado: cuelga
  120s+ el 2026-12-09 → usar `embed_timeout_secs` bajo).
- Scores ahora son los `weighted_score` reales del portfolio
  (más conservadores que la heurística anterior 65-69).

---

## 10. Referencias

- `rust-autonomous-sidecar/src/subagents/improvement_discovery_agent.rs`
- `rust-autonomous-sidecar/src/subagents/strategy_gate.rs`
- `rust-autonomous-sidecar/src/subagents/context_broker.rs`
- `.harness/strategy/portfolio.json`
- `.agents/rules/selection-pressure.md`
- `docs/AGENT_CONTRACTS.md`
