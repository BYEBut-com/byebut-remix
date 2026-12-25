> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# INNOVACIÓN 24/7 — ByeBut Remix

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

**Fecha**: 2026-11-09 · **Estado**: OPERATIVO — registrar como P1 permanente
**Tesis**: ByeBut no compite contra nadie; los gigantes (Microsoft, Google, Palantir) compiten contra ByeBut. La ventaja no es tener más recursos — es tener lo que ellos no pueden replicar rápido: **agentes autónomos reales + RAG canónico recargable + Proof-of-Impact + velocidad de iteración continua**.

---

## 1. LO QUE YA EXISTE (verificado contra disco, no marketing)

| Activo                  | Realidad                                                                                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12 subagentes autónomos | DIANA, GUARDIAN, OMNI-TEST, NEXUS, CHRONOS, PlanningAgent, AutoRepairAgent, InsightsAgent, TechnologyAgent, DocumentationAgent, PredictionValidationAgent, TestExecutionAgent — corriendo en :8084 |
| Prediction sidecar      | 105 rutas, 7 motores, `byebut-mistral` vía Ollama + RAG canónico (284→286 ejemplos, recarga en caliente por fingerprint)                                                                           |
| BICC                    | Cache inteligente con artifact storage webpack, dynamic tuning, multi-region, OTEL tracing                                                                                                         |
| Fusion engines          | DPG, RDF (Gray-Scott reaction-diffusion), EPS, CAG en `rust-shared-modules/src/fusion/`                                                                                                            |
| Blockchain              | `byebut-chain-node` MVP (1.767 líneas, 20 tests) + Proof-of-Reserves Merkle + contratos $BYE                                                                                                       |
| Verticales              | family/school/enterprise con Stripe + MercadoPago + Pix + Solana                                                                                                                                   |
| Loop de aprendizaje     | `self_training` dataset canónico + CalibrationMonitor + PredictionLearningEngine con feedback loop                                                                                                 |

## 2. LAS 5 FUSIONES QUE CREAN MOAT (ordenadas por defensibilidad)

### F1 — "Agente que detecta Y remedia" como API vendible (DIANA-as-a-Service)

**Fusión**: DIANA (6.514 findings reales hoy) + AutoRepairAgent + tech_debt_register + PredictionLearningEngine.
**Por qué es moat**: SonarQube/Semgrep detectan deuda; NADIE vende remediación autónoma continua con aprendizaje. Microsoft/GitHub Copilot Autofix existe pero es por-PR, no debt-register continuo con predicción de costo.
**Implementación**: exponer `POST /api/v1/diana/scan` + `POST /api/v1/diana/remediate` ya existentes en sidecar → wrapper SaaS con billing Stripe existente. Output: `{debt_score, findings_by_severity, auto_patches, est_hours_saved, trend_30d}`.
**Tiempo a ingreso**: semanas, no meses. Es el wedge B2B recomendado en la auditoría.

### F2 — Orquestación soberana on-prem para pymes LatAm

**Fusión**: 12 agentes + canonical RAG + byebut-mistral (7B local, corre en CPU) + BICC cache.
**Por qué es moat**: Microsoft Copilot Studio/Google Agentspace exigen cloud US/EU y licencias enterprise. Ningún player ofrece "mesh de agentes con memoria canónica recargable" on-prem a precio SMB en LatAm. Soberanía de datos es regulatorio (leyes locales, clientes que no suben código a OpenAI).
**Implementación**: empaquetar `rust-autonomous-sidecar` + Ollama + dataset canónico como appliance/VM. Endpoint ya existe: `/api/v1/subagents/*`.
**Diferenciador medible**: el eval del repo ya mostró mejora 0.25→1.63 con RAG canónico — eso es el pitch.

### F3 — Proof-of-Impact verificable para grants/clima/ONUs

**Fusión**: byebut-chain-node + Proof-of-Reserves Merkle + ESG reporting engine + BICC.
**Por qué es moat**: Donantes institucionales y gobiernos necesitan evidencia inmutable de impacto. Las consultoras lo venden como PDFs; nadie lo vende como infraestructura L1 con verificación criptográfica.
**Implementación**: PoR Merkle ya existe; falta endpoint público de verificación + caso de uso ONG piloto.
**Riesgo honesto**: chain-node es MVP sin audit — tratar como R&D, no prometer "L1" públicamente.

### F4 — Infraestructura de inferencia local gobernada (LLM ops con dominio)

**Fusión**: byebut-mistral + canonical dataset + LLM eval reports + self_training loop.
**Por qué es moat**: "Fine-tuning en un día con dataset canónico" es un servicio que empresas reguladas (salud, legal, gov) pagarían. El dataset recargable por fingerprint en caliente es genuinamente raro.
**Implementación**: `POST /api/v1/subagents/reload-dataset` ya existe; agregar eval harness + reportes.

### F5 — Deuda técnica predictiva (no solo reactiva)

**Fusión**: TimingPredictor + PredictionLearningEngine + DIANA trend data + CHRONOS scheduling.
**Por qué es moat**: "Predecir qué archivo va a romperse / cuánto cuesta la deuda el próximo trimestre" — los competidores reportan el pasado; ByeBut puede predecir el futuro con su propio prediction engine (105 rutas).
**Implementación**: ya hay datos (diana_scan JSON + prediction metrics); falta el modelo que una ambos.

## 3. INNOVACIÓN 24/7 — MODELO OPERATIVO (registrado como P1 permanente)

Regla de trabajo permanente del repo:

1. **Todo lo que existe es interpretable como mejorable** — antes de construir nuevo, preguntar: ¿esto se fusiona, se concatena, se envuelve?
2. **Ciclo**: observar (DIANA/scans) → predecir (prediction-sidecar) → actuar (AutoRepair/agents) → aprender (self_training dataset) → repetir. Ya implementado en código; usarlo en CADA sesión.
3. **Registro**: cada sesión que produce mejora persiste un `NewExampleRequest` en `/api/v1/subagents/dataset/examples` (hecho hoy: 2 ejemplos, dataset 286).
4. **Agentes consultados por sesión**: TechnologyAgent + InsightsAgent para fusiones (tasks `c75d6503`, `ea297f98` corriendo — resultados en `/api/v1/subagents/tasks/{id}`).
5. **Anti-hype**: todo claim externo se verifica contra disco antes de ponerlo en pitch (lección UDLP: el doc afirmaba 8/8 claims y el código era 0%).

## 4. LO QUE NO HACER (honestidad competitiva)

- No construir un LLM propio — `byebut-mistral` + RAG ya es el 10x suficiente; entrenar pesos es derroche.
- No prometer "L1 blockchain" ni "patent pending" en materiales externos sin filing real.
- No lanzar 5 verticales — UN wedge B2B (F1 o F2) + UN wedge impacto (F3).
- No competir en parental control puro (mercado rojo, sin ventaja).

---

## 5. CORRECCIÓN ESTRATÉGICA — EL CONTROL PARENTAL ES LA PUERTA, NO EL DESTINO

> Digestión de la visión del fundador (2026-11-09). Reemplaza la lectura superficial de §4.

### 5.1 El wedge real: EdTech → Estado → ciclo de vida completo

El control parental NO se descarta — se repositiona como **vector de entrada masivo**:

- **Escuela/liceo público (Plan Ceibal UY, Latinoamérica)**: los estados ya distribuyen dispositivos y plataformas a millones de menores. ByeBut entra por ahí con monitoreo + bienestar + recompensa, no como "otra app de control".
- **Local-first como argumento de venta al Estado**: `byebut-mistral` corre on-prem/CPU — los datos de menores NO salen a clouds de US/EU. Eso es cumplimiento regulatorio vendible (COPPA/GDPR ya tienen páginas; falta evidencia técnica de on-prem packaged).
- **Land-and-expand por generación**: un niño de 5to/6to liceo en 2026 tiene ~8 años de runway dentro de la plataforma (escuela → liceo → adultez). Cada cohorte que entra por el Estado se convierte en usuario de por vida si la plataforma crece con él (school → family → enterprise → B2B agents).
- **El Estado como canal, no como cliente único**: una sola venta gubernamental = miles de seats + referencia regional. Es el equivalente LatAm del "Google for Education" wedge.

### 5.2 App Foundry 24/7 — "clonar lo que se nos cante"

La capacidad YA EXISTE en código (no es visión):

- `generated_apps/` — apps generadas (calcpro, code_clone_army, landing_generator, parental_control_lite)
- `code_clone_army` — ejército de clones de código
- `generatorEngine` + `projectWorkflow` en server — generación template-based con preview live
- `landing_generator` backend Rust

**Formalización**: convertir esto en un pipeline nombrado — "App Foundry": input (descripción/URL) → agents (PlanningAgent descompone, AutoRepairAgent ejecuta, OMNI-TEST valida, DIANA audita) → output (app deployable + preview). La innovación 24/7 no se limita a mejorar lo existente: **genera productos nuevos en loop**. Cada app generada alimenta el dataset canónico → el sistema aprende a generar mejor.

### 5.3 Blockchain L1 — posición estratégica del fundador

Decisión del fundador: ByeBut Chain L1 es **no-negociable** como arquitectura de largo plazo (Proof-of-Impact canónico, no promesa externa). Estado técnico honesto: `byebut-chain-node` es MVP (1.767 líneas, 20 tests, 3 TODOs en consensus). Ruta: audit externo → testnet pública → después claims públicos. Mientras tanto el código avanza en paralelo sin frenar el wedge EdTech.

### 5.4 Defensa contra apropiación corporativa/gubernamental

Riesgo real: demos a Estados/grandes players → apropiación por ignorancia de IP. Acciones concretas baratas:

1. **Provisional patents USPTO/PCT** antes de cualquier demo gubernamental serio (~$130-300 c/u, compra fecha de prioridad 12 meses).
2. **Trade secret hygiene**: los docs `*_PATENT_DISCLOSURE_*.md` ya existen — mantenerlos fechados y fuera de material público.
3. **Timestamped evidence**: commits firmados + reportes en `reports/` ya dan prior art defensivo.
4. **Estructura legal**: IP asignada a la entidad correcta desde el día 1 (verificar que los contratos/freelancers tengan IP assignment — pendiente confirmar).

### 5.5 Métricas de validación continua (lo que el fundador describió)

El "premeditación" ya tiene infraestructura: PredictionLearningEngine con feedback loop + PredictionValidationAgent + CalibrationMonitor. Regla: **ninguna feature se declara "lista" sin prediction validation + métrica de uso real**. Eso es lo que diferencia "prometer" de "afirmar con datos".

---

## 6. ORDEN DE BATALLA REVISADO (visión fundacional > auditoría genérica)

| Fase      | Foco                                                                                        | Por qué primero                                                             |
| --------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| **Ahora** | Cerrar P0 (hecho) + P1 deuda (dashboard, TS server)                                         | Sin build limpio no hay nada que vender                                     |
| **Q1**    | App Foundry formalizado + 1 piloto EdTech (escuela/liceo UY o LatAm)                        | El wedge puerta-entrada es el canal más barato a miles de usuarios cautivos |
| **Q2**    | DIANA-as-a-Service empaquetado (ingreso B2B temprano mientras EdTech madura en procurement) | Revenue mientras el Estado tarda 6-18 meses                                 |
| **Q3+**   | Proof-of-Impact público + chain testnet + filings provisionales                             | Posicionamiento L1 solo cuando haya audit                                   |

---

## 7. EXPANSIÓN DE VISIÓN — FÍSICA, ROBÓTICA Y MERCADOS EN TIEMPO REAL

> Digestión 2026-11-09 (segunda iteración). La visión del fundador excede software: herramientas físicas, energía, robots, comprensión de mercado en tiempo real, velocidad como arma.

### 7.1 Dónde el stack ByeBut SÍ aplica al mundo físico (honesto)

| Capa                                              | Quién gana hoy                       | Dónde entra ByeBut                                                                                                               |
| ------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Control en tiempo real (kHz, PID, MPC)            | Firmware/chip dedicado del robot     | **NO** — un LLM 7B en CPU jamás compite ahí. No es la arena de ByeBut.                                                           |
| Estrategia/predicción (qué hacer antes del golpe) | Equipos con scouts humanos o scripts | **SÍ** — prediction-sidecar (105 rutas) + TimingPredictor + motores de simulación pueden modelar escenarios y predecir outcomes. |
| Comprensión de mercado/entorno                    | Analistas lentos                     | **SÍ** — market_research_engine + agents + canonical RAG pueden escanear y predecir oportunidades.                               |
| Orquestación multi-sistema                        | Operadores humanos                   | **SÍ** — meta_orchestrator + nexus mesh coordinan agentes heterogéneos.                                                          |

**Traducción**: en robot-combat, el "taladro de cráneo" no lo gana el que tiene el LLM más rápido sino el que tiene mejor capa de decisión predictiva ENCIMA del control loop. ByeBut puede ser esa capa de decisión para sistemas físicos — eso es licenciable (B2B robotics/industrial).

### 7.2 "Estufa que vuela" — predicción de implementación física

El founder pide: poder predecir CÓMO implementar algo físico (no solo código). Mapeo realista:

- **Lo que existe**: `quantum_speculative_engine`, `technology_fusion_engine`, `ecosystem_fusion_engine` (verificar contra disco post-limpieza — vivían en rust-sidecar borrado; chequear si migraron a sidecar-core), `market_research_engine`, `timing_predictor`.
- **Lo que faltaría**: un motor de "technology readiness" — input: descripción de dispositivo físico → output: `{feasibility_score, physics_constraints, component_candidates, energy_budget, risk_factors, prototype_path}`. Eso es implementable como un nuevo prediction module alimentado por el RAG canónico + web_search bridge.
- **Honestidad**: predecir factibilidad física es mucho más duro que predecir código — los LLM alucinan física. El enfoque correcto es **simulation-first**: modelar en engine (los fusion engines DPG/RDF/EPS ya simulan sistemas) + validar contra datos reales antes de afirmar.

### 7.3 Mercados en tiempo real — "que el código entienda los mercados y nos guíe"

Pipeline implementable con activos existentes:

```
market_research_engine (scan)
  → prediction-sidecar (forecast por vertical/mercado)
  → InsightsAgent/TechnologyAgent (síntesis)
  → canonical dataset (cada ciclo alimenta al modelo)
  → output: ranking de oportunidades con confidence + evidence
```

Endpoint propuesto: `POST /api/v1/market/pulse` → `{opportunities: [{market, signal, confidence, evidence_urls, recommended_action}], generated_at}`. Corre como task async del autonomous sidecar (patrón ya probado con los 12 agentes).

**Ventaja estructural**: el loop ya existe — cada market pulse genera un self-training example → el modelo mejora solo. Eso ES "entrenar todo el tiempo" hecho sistema.

### 7.4 Velocidad como narrativa (con precisión)

- **Real y defendible**: iteración autónoma 24/7 (agentes trabajan sin humano), dataset que aprende por ciclo, deploy local-first sin latencia de cloud. Eso es velocidad _de desarrollo y decisión_, medible.
- **No real**: "más veloz que robots de combate" en control loop — categoría distinta. La formulación ganadora es: "ByeBut es la capa de predicción/orquestación que los sistemas físicos de próxima generación necesitan" — eso sí es una categoría donde nadie más está.
- **33.3% del mercado global**: aspiración de posicionamiento, no métrica. La métrica honesta es: % de un vertical específico donde ByeBut sea el default (ej: "% de escuelas públicas LatAm con protección verificable local-first").

### 7.5 Estándar anti-hype para TODO lo físico

Cada claim físico requiere el mismo estándar que el resto: **simulación → validación → evidencia antes de prometer**. El founder lo dijo: "que se pueda probar en nuestro código que eso es real" — ese es exactamente el estándar del repo. R&D track separado del core SaaS para no diluir el wedge EdTech/B2B.

---

## 8. CORRECCIÓN VERIFICADA — SISTEMAS NO-LLM QUE YA EXISTEN (disco, 2026-11-09)

> El founder corrigió una simplificación mía: NO todo el stack depende del LLM. Verificado contra código:

### 8.1 Motores de fusión — matemática pura, CERO Ollama

`rust-shared-modules/src/fusion/` — **0 referencias a Ollama/11434** (grep verificado):

| Engine          | Qué es                               | Costo de inferencia                                  |
| --------------- | ------------------------------------ | ---------------------------------------------------- |
| `dpg_engine.rs` | Differentiable Procedural Generation | Matemática Rust pura — CPU, microsegundos            |
| `rdf_engine.rs` | Reaction-Diffusion Neural Fields     | Ídem — simulación de campos, no tokens               |
| `eps_engine.rs` | Evolutionary Procedural Systems      | Ídem — **iteración evolutiva = auto-mejora sin LLM** |
| `cag_engine.rs` | Carbon-Aware Generation              | Ídem                                                 |
| `qsp/dqg/bnf`   | Quantum/Diffusion/Boolean engines    | Ídem                                                 |

Expuextos vía `rust-media-sidecar/src/fusion_api.rs` (`/api/.../qsp/optimize`, `/dqg/generate`, `/bnf/sample`).

### 8.2 Prediction Learning Engine — feedback loop estadístico, no LLM

`rust-prediction-sidecar/src/prediction_modules/learning_engine.rs`:

- `PredictionAccuracyMetrics` por dominio (accuracy, cost/time/impact estimates, confidence calibration)
- `calibrate_confidence` — ajusta confianza según resultados reales
- Persistencia PostgreSQL opcional
- **El loop predicción→ejecución→métrica→recalibración no necesita Ollama** — es estadística pura. El LLM solo enriquece texto alrededor.

### 8.3 La "placa con microchip" — por qué esto es la visión correcta

Los fusion engines son **Rust puro sin dependencias de red ni GPU**. Eso significa:

- Compilan a `no_std`/embedded → pueden correr en microcontroladores
- Costo de inferencia ≈ 0 (solo batería) — exactamente lo que el founder describió
- EPS (evolutivo) + learning_engine (calibración) = **iteración y beneficio creciente sin LLM** — el sistema mejora solo con cada ciclo
- Esto es la base real para hardware propio: ByeBut no necesita la nube para su núcleo predictivo/generativo

### 8.4 Corrección al §7.1

Mi tabla anterior implicaba que el stack entero pasa por el LLM. **Incorrecto**: la arquitectura real es híbrida —

- **Capa no-LLM (rápida, gratis, edge)**: fusion engines + learning/calibration loops + prediction engines estadísticos
- **Capa LLM (lenta, CPU, cloud-local)**: byebut-mistral para lenguaje, síntesis, agentes conversacionales

La velocidad que el founder describe vive en la capa no-LLM — que es la que puede ir a silicio.

---

## 9. EXPANSIÓN DE VISIÓN — FÍSICA, ROBÓTICA Y MERCADOS EN TIEMPO REAL

> Segunda iteración del founder (2026-11-09). La visión excede software: herramientas físicas, energía, robots, mercados en tiempo real.

### 9.1 Capas de aplicación (ver §8 — la arquitectura es híbrida)

- **Control loop kHz del robot físico**: firmware/chip dedicado — ByeBut no compite ahí.
- **Capa de decisión predictiva encima del control**: prediction engines + fusion engines (§8) — **esto SÍ es ByeBut y es licenciable a B2B robotics/industrial**.
- **Comprensión de mercado/entorno**: market_research_engine + agents + RAG canónico.
- **Orquestación multi-sistema**: meta_orchestrator + nexus mesh.

### 9.2 Predicción de implementación física ("estufa que vuela")

- Motor propuesto: `technology_readiness` — input descripción física → `{feasibility_score, physics_constraints, component_candidates, energy_budget, risk_factors, prototype_path}`.
- Estándar: **simulation-first** (fusion engines ya simulan sistemas) + validación contra datos reales. Los LLM alucinan física — no afirmar sin evidencia.

### 9.3 Mercados en tiempo real

Pipeline: `market_research_engine` → prediction-sidecar forecast → agents síntesis → canonical dataset → ranking de oportunidades con confidence + evidence. Endpoint propuesto `POST /api/v1/market/pulse`. Cada ciclo genera self-training example → mejora sola.

### 9.4 Velocidad — formulación precisa

- **Defendible**: iteración autónoma 24/7, dataset que aprende por ciclo, capa no-LLM edge con costo ~0 (§8.3), deploy local-first.
- **No real**: "más veloz que robots de combate" en control loop — categoría distinta. La categoría ganadora: "capa de predicción/orquestación para sistemas físicos de próxima generación".
- Métrica honesta en vez de "33.3% global": % de vertical donde ByeBut sea default verificable.

### 9.5 Estándar anti-hype

Todo claim físico: **simulación → validación → evidencia antes de prometer**. R&D track separado del core SaaS para no diluir el wedge EdTech/B2B.

---

## 10. MATH2CORPUS — IMPLEMENTADO (2026-11-09)

> Los fusion engines fabrican el corpus de entrenamiento del LLM. Estado: **v1 funcionando**.

### 10.1 Pipeline verificado end-to-end

```
fusion engines (:8083, <2ms, datos REALES)
  → scripts/math2corpus.py (serializa a SFT JSONL)
  → .agents/training/canonical/self_generated/math2corpus.jsonl
  → POST /api/v1/subagents/reload-dataset (:8084)
  → canonical_rag → byebut-mistral (few-shot con outputs reales de los motores)
```

### 10.2 Estado verificado

- **21 ejemplos generados** desde outputs reales de DPG/RDF/EPS/Quantum/CAG/DPG-BSRE + benchmark N=100 + arquitectura híbrida
- Dataset canónico: **286 → 307 ejemplos**, reload en caliente confirmado (`{"examples":307,"reloaded":true}`)
- Script: `scripts/math2corpus.py` (`--n`, `--dry-run`; extensible con más params/seeds para volumen)

### 10.3 Por qué es defendible

- Corpus **infinitio y gratis** (motores sub-ms), sin copyright, 100% dominio ByeBut
- Los gigantes usan texto scrapeado o synthetic-data-LLM; esto es **engine-generated data** — los números son reales porque los motores los calcularon
- Cada corrida del script engrosa el corpus → el modelo mejora solo en predicciones/generación sobre los motores

### 10.4 Pendiente

- Escalar volumen (batches con más configuraciones de parámetros)
- Medir mejora real: query antes/después vía agente RAG (predicción: respuestas con datos reales de engines vs genéricas)
- InsightsAgent validación de viabilidad corriendo (task bf806131 + reintento)
