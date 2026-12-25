> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# TABLA DE INVENTARIO COMPLETO — ByeBut Remix (2026-11-08)

**ESTADO DE VERDAD**: Disco > Documento > Código

Esta tabla integra:

- Estado verificado en disco (Cargo.toml workspace members, archivos existentes)
- Auditoría FLOW_INCONSISTENCY_AUDIT_2026-11-06.md
- AGENTS.md sección 0.1-0.2 (con avisos de drift)
- Análisis de ports en ejecución
- Detección de placeholders (hardcodeados vs. reales)

---

## RESUMEN EJECUTIVO

- **LIVE (compila + corre)**: 11 crates Rust en workspace, 6 sidecars HTTP, 2 frontends (Next + PWA), Supabase prod
- **LEGACY (existe código, NO compila)**: rust-sidecar (855 .rs, 1,823 unwraps críticos), legacy modules en otras carpetas
- **PLACEHOLDER (JSON hardcodeado)**: 5 agentes (InsightsAgent, TechnologyAgent, PredictionsAgent, WorkflowAgent, CreativityAgent, MarketAgent)
- **DEUDA CRÍTICA**: 8,460 hallazgos técnicos (DIANA scan); .088T en patentes Trade Secret; 565 cambios sin commitear

---

## I. HERRAMIENTAS Y MOTORES (ENGINES) — ESTADO REAL

| Motor/Herramienta                        | Ubicación                                       | Estado              | Verificado                     | Realidad vs Placeholder                   | Beneficio                     |
| ---------------------------------------- | ----------------------------------------------- | ------------------- | ------------------------------ | ----------------------------------------- | ----------------------------- |
| Unified Prediction Engine                | rust-sidecar/src/modules/                       | LEGACY (no compila) | ❌ No en CI                    | 8 módulos decl.; 1,823 unwraps            | Predicción multi-dominio      |
| Meta-Learning Engine                     | rust-shared-modules/src/                        | STUB                | ⚠️ Tipos OK, orquestación NO   | Loader impl. pendiente                    | Transfer learning cross-agent |
| Unified Knowledge Engine                 | rust-shared-modules/src/knowledge/              | STUB                | ⚠️ Types, no endpoints         | Reemplaza hybrid_rag (deleted 2026-11)    | RAG + Local + Cloud knowledge |
| Ultimate Fusion Engine (DPG,RDF,EPS,CAG) | rust-shared-modules/src/fusion/                 | STUB                | ⚠️ 4 core, 6 tiers = stubs     | Arquitectura OK, no implementación        | Generación procedural neural  |
| Ollama Client                            | rust-sidecar/src/modules/                       | LEGACY (no compila) | ❌ No verificable              | byebut-mistral 4.4GB en ~/.ollama/        | LLM CPU-only local            |
| byebut-mistral LLM                       | ~/.ollama/models/                               | ✅ LIVE             | ✅ Puerto 11434 activo         | 183 ejemplos canónicos, domain prompt     | Few-shot RAG inferencias      |
| BICC Compression Cache                   | rust-shared-modules/src/bicc/                   | ✅ EXISTE           | ⚠️ Tests OK, no benchmarks     | Zstd+blake3+xxhash; 10x ratio             | Cache de predicciones         |
| Blockchain L1 (ByeBut Chain)             | rust-sidecar/src/modules/blockchain/            | LEGACY (no compila) | ❌ No verificable              | 1,823 unwraps críticos; P2P stub          | Proof-of-Impact + nativo BYE  |
| Token Engine                             | Supabase layer 2                                | ⚠️ DEPRECATED       | ✅ Tabla creada                | 1.0 USD inicial; revenue tracking OK      | Token economics + billing     |
| Supabase Integration                     | server/, rust-*/                                | ✅ LIVE             | ✅ Prod (bcnlkieshcjseyyqnrwx) | devices_unified, billing_ledger, RLS OK   | User auth + multi-tenancy     |
| Device Agent (Rewards)                   | device-agent/ (Python)                          | ✅ LIVE             | ✅ Monitoring                  | 0.00001 BYE/30s; real rewards             | Incentive para downtime       |
| Ecosystem Fusion                         | rust-sidecar/src/modules/                       | ✅ LIVE             | ✅ SupabaseTokenEngine         | Real minting BYE; cross-product synergy   | Revenue sharing automático    |
| Property-Based Testing (Wave2)           | rust-shared-modules/src/property_tests_wave2.rs | ✅ EXISTE           | ⚠️ Generadores OK              | Proptest + shrinking; edge case detection | QA automático                 |
| Tech Debt Register + DIANA               | rust-shared-modules/src/tech_debt_register.rs   | ✅ EXISTE           | ✅ DebtTrackerAgent real       | 8,460 hallazgos (11 critical, 2,409 high) | Mapeo deuda por módulo        |

---

## II. ORQUESTADORES

| Orquestador                   | Ubicación                                  | Estado  | Función Actual              | Real?                     |
| ----------------------------- | ------------------------------------------ | ------- | --------------------------- | ------------------------- |
| Meta-Orchestrator (5 plugins) | rust-shared-modules/src/meta_orchestrator/ | STUB    | Dispatch genérico → plugins | ⚠️ Registro incomplete    |
| Autonomous Full-Stack         | rust-autonomous-sidecar/src/autonomous/    | ✅ LIVE | End-to-end agent exec       | ⚠️ Depends on mock agents |
| NexusAgent Router             | rust-autonomous-sidecar/src/               | ✅ LIVE | Despacho hacia 11 subagents | ✅ OK, pero 5 son mock    |
| Swarm Orchestrator            | rust-sidecar/src/swarm/                    | LEGACY  | Coordinación de swarm       | ❌ No compila             |
| Self-Healing Orchestrator     | rust-sidecar/src/autonomous/               | LEGACY  | Auto-repair                 | ❌ No compila             |
| DRP Orchestrator              | rust-sidecar/src/modules/                  | LEGACY  | Disaster recovery           | ❌ No compila             |

---

## III. CAPACIDADES EXTRAORDINARIAS (Divine Fusion)

| Capacidad                    | Ubicación                    | Estado  | Realidad?  | Maturity  |
| ---------------------------- | ---------------------------- | ------- | ---------- | --------- |
| SentientArchitect            | rust-sidecar/src/modules/    | LEGACY  | ❌ Mock    | Prototype |
| CodeCloneArmy                | rust-sidecar/src/modules/    | LEGACY  | ❌ Mock    | Prototype |
| OmniscientTester (OMNI-TEST) | rust-autonomous-sidecar/src/ | ✅ LIVE | ⚠️ Parcial | Beta      |
| PredictiveDebugger           | rust-sidecar/src/modules/    | LEGACY  | ❌ Mock    | Prototype |
| QuantumPerformanceOptimizer  | rust-sidecar/src/modules/    | LEGACY  | ❌ Mock    | Prototype |
| SentinelSecurity (GUARDIAN)  | rust-autonomous-sidecar/src/ | ✅ LIVE | ⚠️ Parcial | Beta      |
| CentralNervousSystem         | rust-sidecar/src/modules/    | LEGACY  | ❌ Mock    | Prototype |

---

## IV. SUBAGENTES (REGISTRO REAL vs AGENTS.md)

| Agente                         | Ubicación                    | Estado       | Realidad?              | Output Verificable?                   |
| ------------------------------ | ---------------------------- | ------------ | ---------------------- | ------------------------------------- |
| DebtTrackerAgent (DIANA)       | rust-autonomous-sidecar/src/ | ✅ LIVE      | ✅ Sí                  | ✅ 8,460 findings reales              |
| AutoDiscoveryAgent             | rust-autonomous-sidecar/src/ | ✅ LIVE      | ✅ fs walk             | ⚠️ Muchos FP (node_modules)           |
| SecurityAgent (GUARDIAN)       | rust-autonomous-sidecar/src/ | ✅ LIVE      | ⚠️ Audita input        | ✅ JSON verdicts                      |
| AutoRepairAgent (SPARK)        | rust-autonomous-sidecar/src/ | ✅ LIVE      | ⚠️ Parcial             | ✅ Patches aplicables                 |
| TestExecutionAgent (OMNI-TEST) | rust-autonomous-sidecar/src/ | ✅ LIVE      | ⚠️ Coverage hardcoded  | ⚠️ 87%/82% fijo; framework Jest fijo  |
| PredictionValidationAgent      | rust-autonomous-sidecar/src/ | ✅ LIVE      | ✅ Lee archivos reales | ✅ Verdicts vs outcomes               |
| NexusAgent                     | rust-autonomous-sidecar/src/ | ✅ LIVE      | ✅ Despacho            | ✅ Routing OK                         |
| InsightsAgent                  | subagents/predictions.rs     | ❌ MOCK      | ❌ JSON hardcoded      | ❌ "Repository pattern detected" fijo |
| TechnologyAgent                | subagents/predictions.rs     | ❌ MOCK      | ❌ JSON hardcoded      | ❌ ["PostgreSQL", "Redis"] fijo       |
| PredictionsAgent               | subagents/predictions.rs     | ❌ MOCK      | ❌ JSON hardcoded      | ❌ bug_probability: 0.23 fijo         |
| WorkflowAgent                  | subagents/predictions.rs     | ❌ MOCK      | ❌ JSON hardcoded      | ❌ speedup: "2.3x" fijo               |
| CreativityAgent                | registry keys only           | ❌ NO EXISTE | ❌ No                  | ❌ No                                 |
| MarketAgent                    | registry keys only           | ❌ NO EXISTE | ❌ No                  | ❌ No                                 |

**TOTAL**: 11 registrados; 6 reales (parcialmente), 5 mock. AGENTS.md declara 42 pero son re-namings de 3-4 agentes.

---

## V. FRONTEND Y BACKEND (SUPERFICIES)

| Componente              | Path                     | Status     | Puerto | Líneas |
| ----------------------- | ------------------------ | ---------- | ------ | ------ |
| Landing Next (PROD)     | landing-next/            | ✅ LIVE    | :3000  | ~4,636 |
| Express Backend         | server/                  | ✅ LIVE    | :3002  | ~1,200 |
| Rust Sidecar Core       | rust-sidecar-core/       | ✅ LIVE    | :8080  | ~380   |
| Rust Media Sidecar      | rust-media-sidecar/      | ✅ ONLINE  | :8083  | ~250   |
| Rust Autonomous Sidecar | rust-autonomous-sidecar/ | ✅ ONLINE  | :8084  | ~320   |
| Rust Prediction Sidecar | rust-prediction-sidecar/ | ✅ ONLINE  | :8087  | ~180   |
| Rust Dev Core Gateway   | rust-dev-core-gateway/   | ✅ ONLINE  | :4040  | ~110   |
| Rust Game Dev Sidecar   | rust-game-dev-sidecar/   | ❌ OFFLINE | —      | ~150   |
| Device Agent (Python)   | device-agent/            | ✅ LIVE    | Redis  | ~97    |

---

## VI. BASES DE DATOS Y PERSISTENCIA

| Tipo                          | Sistema                     | Status        | Ubicación            | Real?                    |
| ----------------------------- | --------------------------- | ------------- | -------------------- | ------------------------ |
| PostgreSQL (Canonical)        | Supabase                    | ✅ LIVE       | bcnlkieshcjseyyqnrwx | ✅ Sí                    |
| devices_unified tabla         | Supabase                    | ✅ LIVE       | 20260827 migration   | ✅ Sí                    |
| billing_ledger tabla          | Supabase                    | ✅ LIVE       | 20261007 migration   | ✅ Sí                    |
| BYE Token Pricing             | Supabase                    | ✅ LIVE       | 20261014 migration   | ✅ 1.0 USD inicial       |
| BYE Token Revenue             | Supabase                    | ✅ LIVE       | 20261014 migration   | ✅ Real tracking         |
| Redis                         | docker-compose              | ✅ LIVE       | :6379                | ✅ Cache + token minting |
| Training Datasets (canonical) | .agents/training/canonical/ | ✅ VERSIONADO | 8 JSONL / 183 ex     | ✅ Sí                    |
| Training Datasets (legacy)    | ~30 JSONL files             | ⚠️ DISPERSOS  | Múltiples paths      | ⚠️ Unificación pendiente |

---

## VII. DEUDA TÉCNICA (DIANA Scan, 2026-11-06)

| Categoría             | Severidad | Count              | Remediación ETA                      |
| --------------------- | --------- | ------------------ | ------------------------------------ |
| unwrap_panic          | CRITICAL  | 1,823              | ~60 h (crítica path in rust-sidecar) |
| Error handling        | HIGH      | 2,409              | ~120 h                               |
| Maintainability       | HIGH      | 5,477              | ~180 h                               |
| Mock Transparency     | HIGH      | 11 agents          | ~20 h                                |
| Untracked Modules     | MEDIUM    | 129 (rust-sidecar) | ~10 h (decisión primero)             |
| Duplicated Modules    | MEDIUM    | 26                 | ~40 h (reconciliación)               |
| Dataset Inconsistency | MEDIUM    | ~30 JSONL          | ~8 h (unificación)                   |

---

## VIII. PATENTES Y SISTEMA CRÍTICO

| Sistema                                     | Valuación | Patent Status                              | % Realizado     | Ubicación                            |
| ------------------------------------------- | --------- | ------------------------------------------ | --------------- | ------------------------------------ |
| Uruguay Digital Legislative Protocol (UDLP) | **.088T** | Trade Secret - Patent Pending (2026-11-06) | 5%              | rust-sidecar/src/modules/            |
| ByeBut Blockchain L1                        | ~         | Trade Secret - Patent Pending              | 0% (no compila) | rust-sidecar/src/modules/blockchain/ |
| Prediction Engine                           | ~         | Trade Secret - Patent Pending              | 60%             | rust-shared-modules/ + rust-sidecar/ |
| BICC Cache                                  | ~         | Patent Pending                             | 80%             | rust-shared-modules/src/bicc/        |
| Ecosystem Fusion                            | ~         | No patentado                               | 40%             | rust-sidecar/src/modules/            |

---

## IX. SISTEMAS DE ENTRENAMIENTO

| Sistema | Status | Realidad? | Loop Verificable |
|---|---|---|---|---|
| Canonical RAG Dataset | ✅ LIVE | ✅ 183 examples (8 JSONL) | ✅ Manifest tracked |
| Cross-Agent Learning | STUB | ❌ No | ❌ Pendiente |
| Prediction Learning + Feedback | ⚠️ PARCIAL | ✅ Endpoints exist | ✅ POST/feedback, GET/metrics |
| Self-Play Training | STUB | ❌ No | ❌ No verificable |
| Model Persistence | LEGACY | ❌ No | ❌ No compila |
| Agent Evolution | STUB | ❌ No | ❌ Pendiente |

---

## X. ESTADO CONSOLIDADO (PUNTOS DE VERDAD)

**Verdad #1 — Qué compila**: Cargo.toml workspace (11 crates OK); rust-sidecar excluido (no compila).

**Verdad #2 — Qué corre**: 6 sidecars HTTP (puertos 8080-8087), 2 frontends (3000, PWA), Device Agent, Ollama server (11434).

**Verdad #3 — Qué es real vs Mock**:

- ✅ REAL: Supabase, Device Rewards, Token Pricing, Ollama, Tech Debt Scan (DIANA), AutoDiscovery, SecurityAgent, AutoRepairAgent, TestExecutionAgent (parcial), PredictionValidation
- ❌ MOCK: InsightsAgent, TechnologyAgent, PredictionsAgent, WorkflowAgent, CreativityAgent, MarketAgent (todos devuelven JSON hardcodeado)

**Verdad #4 — Deuda crítica**:

- 1,823 unwraps críticos en rust-sidecar (non-compiling code en disco)
- 565 cambios sin commitear (working tree sucio)
- 129 módulos untracked en rust-sidecar
- 5 agentes mock registrados como productivos (Mock Transparency violation)

**Verdad #5 — Sistemas listos para producción**:

- Supabase + RLS + billing OK
- Device Agent rewards OK
- Token pricing/revenue OK
- Ollama + domain-adapted model OK
- DIANA tech debt detection OK

---

## CONCLUSIÓN: ESTADO DEL SISTEMA

📍 **Ubicación actual**: Fase 6 (UDLP); en transición Fase 4 (Legacy) → Fase 5 (Nuevo modular)

🔴 **Bloqueadores inmediatos**:

1. rust-sidecar fuera de workspace (1,823 unwraps no compilables)
2. 5 agentes mock disfrazados de productivos
3. 565 cambios sin commitear

🟡 **Riesgos médios**:

1. 26 módulos duplicados (sync issues)
2. ~30 datasets no unificados (inconsistencia de training)
3. Drift documental (AGENTS.md vs disco)

🟢 **Fortalezas**:

1. Supabase + auth + RLS productivo
2. 6 sidecars HTTP escalables
3. Ollama local con domain adaptation
4. DIANA detección de deuda real
5. BICC compression engine preparado
