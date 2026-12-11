# Inventario maestro de IPs — ByeBut (2026-12-10)

> Tabla consolidada de TODA la propiedad intelectual del sistema: qué hace cada una, su valoración real (madurez + patentabilidad, verificada contra código — no los $440M de los docs viejos) y la mejor estrategia de monetización por separado.
>
> **Fuentes**: `docs/IP_REGISTRY_V4.md` (76 filas verificadas 2026-11-13/24), olas de registro PatentForge 2026-12-09/10 (`docs/IP_ROADMAP_2026-12-10.md`), `docs/TV_ENGINE_STRATEGY.md`, `docs/BEDS_MARKET_MODEL.md`, `docs/MONETIZATION_*.md`, `docs/GLYPH_MONETIZATION_ANALYSIS.md`.
>
> **Disclaimer legal**: ninguna IP tiene patente presentada. Los `IP_REGISTRATION_*` son defensive publication + timestamp Merkle (fecha cierta), NO filings USPTO/INPI. "Valoración" acá = potencial de negocio + patentabilidad estimada, no tasación.

**Leyenda de monetización**:
- **SaaS** = suscripción por vertical/usuario
- **API** = pay-per-use B2B (ya existe billing: FactCheck $49/$299, Carbon API, api-keys `bb_*`)
- **Licencia** = venta de producto empaquetado (CLI, on-prem, SDK)
- **Marketplace** = fee por transacción del ecosistema
- **Defensiva** = sin revenue directo; protege la plataforma (publicación defensiva ya hecha o recomendada)
- **TS (trade secret)** = moat interno, nunca se vende ni se publica
- **Drop** = no vale filing ni producto; queda como código interno o se archiva

---

## 1. Las 28 "registradas" históricas (verificadas contra código)

| ID | Qué hace | Valoración real | Monetización óptima |
|---|---|---|---|
| IP-V4-001 ByeBut Chain (Proof-of-Impact) | L1 blockchain propio + anclaje de atestaciones (Merkle proofs, `chainAnchor`) | PARCIAL — L1 es MVP sin P2P/storage; la parte útil hoy es el anchor/hash-chain | **Marketplace/infra**: vender anclaje de atestaciones verificables como servicio (ver docs/PDF verificable, §5 roadmap) — el ancla L1 ya monetiza vía avatar mint E2E |
| IP-V4-002 Multi-Agent Cohesion | Bridge de cohesión entre módulos Rust del monolito | PARCIAL — plumbing interno | **TS/Defensiva**: no es producto; es el pegamento del swarm |
| IP-V4-003 Biological Biomimetic Recovery | "Shark immunity"/"mitochondrial" = naming metafórico sobre recovery orchestration + swarm consensus | PARCIAL — la parte real es recovery, no biología | **Drop (como patente bio)** — si sirve, es feature de resiliencia dentro de SaaS plataforma |
| IP-V4-004 Hybrid RAG Local-First | Retrieval de contexto canónico para LLM local (canonical_rag + dataset SFT) | PROD | **TS**: el dataset canónico es el foso (T2/T9); se monetiza indirecto como calidad del producto, no se vende el RAG |
| IP-V4-005 Post-Quantum Lattice Crypto | Criptografía lattice en rust-shared-modules | PARCIAL — pendiente auditoría si es real o stub | **Licencia/seguridad enterprise**: solo si la auditoría confirma implementación real; si no, DROP |
| IP-V4-006 Autonomous Development Agent | Orquestador :8084 con 29 subagentes + PredictionBridge | PROD | **API B2B / SaaS dev-tools**: vender "equipo de agentes" como servicio (bug-fix, audits, docs) — es el motor detrás de Studio y repairs |
| IP-V4-007 Inactive Rewards Anti-Cheat | Rewards para usuarios inactivos con anti-trampa | PARCIAL (Express, no Rust) | **SaaS engagement**: retención dentro de verticales (familias, school); no producto standalone |
| IP-V4-008 Neural Learning Bridge | Fusionado en Meta-Learning Engine (ya no existe como unidad) | PARCIAL — claim debe re-scoparse | **TS**: absorber en IP-V4-133 |
| IP-V4-009 Ecosystem Fusion Engine | Motor de fusión de ecosistema, sin API propia | HUÉRFANO | **Drop**: sin wiring ni consumidor |
| IP-V4-010 5 Superpoderes Rust Core | NLP local, Crypto Envelope, CO2 Tracker, Security Sentry, "Energy Discovery" | PARCIAL | **SaaS por superpoder**: NLP→features internos; CO2→ESG vertical; Sentry→seguridad B2B; el "quantum" de energy NO es vendible (claims falsos) |
| IP-V4-011 Rust Subagent Orchestration | Orquestación de 29 agentes + contratos + registry | PROD | **API**: es la base del Autonomous Dev Agent (006) — se monetiza junto, no aparte |
| IP-V4-012 Game Dev SDK Studio | Sidecar :8090 casino/assets/plugins Godot/Unity | PARCIAL | **Licencia SDK + marketplace**: vender plugins/asset packs; casino vertical = revenue share responsable |
| IP-V4-013 Educational Sovereign Sentinel | "Sentinel educativo" — no localizado en código | ASPIRACIONAL | **Drop hasta tener código**: si se construye, SaaS school vertical |
| IP-V4-014 Autonomous Patent Forge | Crate real: extractor AST multi-lenguaje, prior-art, claims, vault Merkle+TSA | PARCIAL→PROD | **Licencia/servicio**: es la herramienta que ya está registrando estas IPs — vender "patent mining as a service" a empresas de I+D (pitch ANII ya existe) |
| IP-V4-015 BICC (Intelligent Compression Cache) | Cache inteligente: compresión + Merkle + DAG + tiering + ML tuning, Prometheus | PROD | **API infra**: vender como capa de cache/observabilidad B2B; también habilita el resto del swarm (TS de tuning T4) |
| IP-V4-016 ByePay Sovereign Payment Protocol | "Protocolo de pagos soberano" — NO EXISTE en código | ASPIRACIONAL | **Reemplazado por IP 2026-12-09 ($BYE/Byetopup/MercadoPago/ByePricing)** — archivar el claim viejo |
| IP-V4-017 Blind Relay E2E Sync | Sync E2E "ciego" entre dispositivos vía sidecar-core | PROD | **Licencia enterprise/edge**: sync soberano on-prem para empresas que no quieren cloud — nicho pero real |
| IP-V4-018 DRP Orchestrator | Orquestador Disaster Recovery Planning + ESG | PROD | **SaaS B2B continuity**: vender DR/ESG-reporting como servicio a PyMEs (compliance + reportes) |
| IP-V4-019 DIANA Debt Intelligence | Wrapper agente + dead-code/quality detectors | PARCIAL | **SaaS dev-tools**: "auditoría de deuda técnica continua" como feature de API de agentes o reporte mensual |
| IP-V4-020 SPARK Performance | Wrapper agente + monitoring/Prometheus | PARCIAL | **SaaS observabilidad**: performance insights por API; gran parte es commodity → bundlear, no vender solo |
| IP-V4-021 NEXUS Agent Mesh | Swarm orquestador local in-process (Curfew/Co2/Security/Relay) | PROD — pero NO es mesh P2P | **Interno**: es el sistema nervioso del producto; el claim P2P/CRDT está mal atribuido (vive en swarm_mesh huérfano) |
| IP-V4-022 CHRONOS Build Orchestration | Wrapper agente de builds | PARCIAL — claims sobre-declaradas | **SaaS CI**: si se profundiza, "build orchestration con agents"; hoy débil |
| IP-V4-023 GUARDIAN Security | Wrapper agente + security_scanner/sentry/DLP | PARCIAL | **API seguridad B2B**: scanning+Sentry como endpoint vendible (complementa ThreatMesh nuevo, §3) |
| IP-V4-024 Dev-Core Gateway | Gateway crate :4040 | PARCIAL | **Infra interna**: habilita el resto; no producto propio |
| IP-V4-025 Quantum Speculative Engine | "Quantum" = metáfora multiverse router, sin física cuántica | HUÉRFANO | **Drop como "quantum"**: si se rescata, es multi-scenario simulation — defensiva a lo sumo |
| IP-V4-026 Adversarial Game Theory Engine | MCTS/self-play + opponent modeling | PARCIAL | **TS/licencia research**: útil para training de agentes y casino responsable; no es SaaS directo |
| IP-V4-027 Sovereign Render Engine | Render engine en DOS sidecars (duplicado) | PARCIAL | **API media**: render on-prem soberano para quien no quiere Runway/Pika cloud; consolidar duplicación primero |
| IP-V4-028 Market Research Engine | Research web real (7 APIs públicas) + scoring heurístico, 2 implementaciones | PARCIAL | **API pay-per-use**: "market research report" ya es producto candidato (F1/F2 del roadmap); unificar duplicados primero |

## 2. Disclosed — drafts de filing en curso

| ID | Qué hace | Valoración real | Monetización óptima |
|---|---|---|---|
| IP-V4-101 UDLP — Uruguay Digital Legislative Protocol | Protocolo legislativo digital UY: auth e-ID + votación + orquestación MS Graph/Google | PARCIAL — scaffolding con stubs (auth no resuelve credenciales reales, "PoI proof" sin L1 tx real, métricas del draft NO verificadas) | **Gobierno/licencia**: vender al Estado/municipios como modernización legislativa — pero primero completar auth real o el producto no existe. Filing INPI/US es prioridad #1 del roadmap |
| IP-V4-102 Presentation Agent | Generación de presentaciones con RAG local (candle embeddings MVP) | PARCIAL→PROD (wiring confirmado 2026-11-11) | **SaaS prosumidor**: "Gamma/Beautiful.ai soberano y local" — único diferenciador vs nube es privacidad; mercado chico pero defendible |

## 3. Candidatas de estrategia (IP_PATENT_STRATEGY) — 14

| ID | Qué hace | Valoración real | Monetización óptima |
|---|---|---|---|
| IP-V4-131 Unified Prediction Engine (:8087) | 8+ engines de predicción + feedback loop + repo context + WebResearch | PROD | **API pay-per-use**: predicciones multi-dominio como endpoint B2B (fintech, agro, retail ya tienen dashboards). Resolver duplicación monolito↔:8087 ANTES de filing |
| IP-V4-132 Technology Fusion Engine | Detección de fusiones tecnológicas (17 categorías, scoring) | HUÉRFANO | **TS/defensiva**: algoritmo de scoring es más secreto que patente |
| IP-V4-133 Meta-Learning Engine | Aprendizaje cruzado persistente entre 25+ agentes | HUÉRFANO | **TS**: es el flywheel interno; el dataset/balances son el foso (T1/T5/T9) |
| IP-V4-134 Sovereign Edge + CRDT | Edge local-first con sync CRDT zero-cloud | ASPIRACIONAL→PARCIAL — CRDT real NO localizado | **Licencia on-prem**: solo si se implementa de verdad; "sovereign edge" es buen pitch enterprise pero hoy es papel |
| IP-V4-135 Zero-Knowledge Crypto Envelope | Envelope cripto con anti-replay + nonces para parental control | PARCIAL | **TS/licencia**: prior art alto (Signal); el valor está en el binding a control parental → parte de Device Agent/BEDS |
| IP-V4-136 Quantum Performance Optimizer | Profiling multi-servicio + auto-optimización | PARCIAL — score 91/100 del doc es optimista | **SaaS observabilidad**: competido por Datadog/eBPF; bundlear en plataforma, no standalone |
| IP-V4-137 Swarm Mesh Networking | P2P mesh: discovery, Ed25519, consensus, task distribution | HUÉRFANO — solo demo bin; 31 patentes prior art | **Drop hoy**: solo revivir si se productiza Y se diferencia |
| IP-V4-138 Fusion engines DPG/EPS/CAG/QSP/DQG/BNF | 7 engines de generación procedural (reaction-diffusion, evolutivo, carbon-aware) | PROD (API :8083) pero chicos (~150-330 líneas c/u) | **API media/creative**: generación procedural como endpoint para Studio/game-dev; commodity parcial, el valor está en la combinación DPG+BSRE |
| IP-V4-139 DPG-BSRE Pipeline | Pipeline: optimizador DPG + render para generar landings | PROD | **SaaS site-builder**: "landing que se optimiza sola" — vendible como feature de Studio/Code Clone Army, no standalone |
| IP-V4-140 Carbon Credits Blockchain | Carbon credits + marketplace + impact verification on-chain | PARCIAL→PROD | **Marketplace**: fee por créditos de carbono transados — se potencia con BEDS (device-level MRV es lo que falta en el mercado) |
| IP-V4-141 Cross-Agent Learning | Absorbido en Meta-Learning | — | **TS**: mismo destino que 133 |
| IP-V4-142 SDF Ray Marching | Ray marching sobre SDF + procedural texture | ASPIRACIONAL — no localizado | **Licencia game-dev**: si se implementa en rust-game-dev-sidecar; prior art Unity/Unreal alto |
| IP-V4-143 AI Asset Generation | Generación de assets con IA | PARCIAL — commodity | **Marketplace**: asset packs/licensing vía Game Dev SDK; no vender el generador (Runway/Pika ganan) |
| IP-V4-144 Cross-Platform Code Translation | Traducción de código cross-platform | ASPIRACIONAL — no localizado | **Drop**: débil, sin código ni diferenciación |

## 4. Capacidades sin doc de PI (IP-V4-201 a 232) — 32

| ID | Qué hace | Valoración real | Monetización óptima |
|---|---|---|---|
| IP-V4-201 **FactCheck Pipeline** | Verificación factual soberana: claims → stats UY/BR/US/DE + World Bank + 7 APIs → veredicto + ClaimReview JSON-LD + billing MP | **PROD — launch-ready, el más maduro** | **API ya monetizada** ($49 pro/$299 business + créditos + bot WhatsApp/Telegram). Escalar: factcheck-por-API para medios y marketplaces LatAm |
| IP-V4-202 Battery Flywheel | Loop de auto-entrenamiento del dataset canónico: dedup + quality gate + regulator de dominios | PROD | **TS**: es el foso de calidad del LLM. Revenue indirecto (mejor producto) — defensive publication para fecha |
| IP-V4-203 Ensemble Forecaster | Fusión de predicciones con pesos online por (dominio,método) | PROD | **TS**: los pesos aprendidos son el secreto; va dentro de la API de predicciones (131) |
| IP-V4-204 Repo Context / Repo API | Snapshot medido del repo + query NL al LLM | PROD :8087 | **Defensiva**: nicho, publicación barata; si se productiza → feature de dev-tools |
| IP-V4-205 **Nervio** | Sistema nervioso multi-agente: médula determinista sin LLM, eventos replayables, kill switch | PROD — crate real | **Licencia/framework**: vender "runtime gobernado para swarms de agentes" a empresas que arman agentes propios — filing conjunto con 206 |
| IP-V4-206 **Swarm Harness** | Runtime harness: event→contract→sensors→GATE (Observe/RecordOnly/NeedsApproval/Execute/Block)→trace→deviation | PROD | **Licencia B2B governance**: "policy gate para agentes de IA" es vendible a compliance/risk — filing conjunto con 205 |
| IP-V4-207 ByeBut Notebook | Research assistant local-first con artifacts (slides, audio, mind maps) | PROD (API montada) | **SaaS prosumidor/NLM soberano**: compite con NotebookLM pero local; pricing freemium. Defensive publication ya justificada |
| IP-V4-208 Code Evolution Engine | Auto-mejora de código: AST, refactor, bug detection, optimización | PROD | **SaaS dev-tools**: "repo que se mejora solo" — bundlear con DIANA (019) como suite de deuda técnica |
| IP-V4-209 Code Mirror | Auto-reflexión pasiva: snapshots, drift detection, opciones priorizadas | PROD | **SaaS dev-tools**: drift reports periódicos ("qué cambió y qué conviene arreglar") — complemento de 208 |
| IP-V4-210 **Code Clone Army** | Producto vendible: CLI `cca` + licencias $49 lifetime + Mercado Pago + keys SHA-256 | **PROD — vendible HOY** | **Licencia directa**: $49 lifetime ya implementado. Escalar: más verticales clonables (hoy code; mañana landings, reportes, agentes verticales) |
| IP-V4-211 Tick Scheduler | Scheduler con tick groups presupuestados (estilo Unreal) | PROD pero prior art admitido | **Drop (patente)** — interno; habilita latencia del swarm |
| IP-V4-212 Binary WS Protocol | Protocolo binario TLV+CRC16 para device agents | PARCIAL/STUB — sin montaje | **Drop**: commodity (protobuf/MessagePack) |
| IP-V4-213 Device Agent | Agente parental en dispositivo: enrolamiento, heartbeat, enforcement (firewall/DNS/screen-time) | PARCIAL — Windows-only, enforcement depende de plataforma | **Licencia/fold**: su valor de PI migró a BEDS; parental control compite con Qustodio — monetizar como parte de BEDS device fabric |
| IP-V4-214 Landing DPG Optimizer | Optimización de layouts por gradient descent | PROD (~300 líneas) | **FOLD → 139**: se absorbe en DPG-BSRE pipeline |
| IP-V4-215 Swarm Mesh (P2P) | Mesh P2P zero-trust: Ed25519, consensus, task distribution | HUÉRFANO — solo demo | **Drop hoy** (duplicado 137 + prior art masivo) |
| IP-V4-216 Financial Sovereignty | Simulador cap table + tokenomics Monte Carlo (196 líneas) | HUÉRFANO | **Drop**: commodity financiero |
| IP-V4-217 Biomimesis Simulator | Simulador de sistemas "biológicos" (metáfora) | PROD (API) pero naming engañoso | **Drop (patente)**: si se usa, es feature interna de recovery |
| IP-V4-218 NECT (Nuclear Climate Tracker) | Extiende CO2 tracker con isótopos IAEA (N-15, C-13, O-18) | PARCIAL — suite IAEA sin API | **Defensiva**: nicho contable; si hay demanda enterprise ESG, va dentro del vertical ESG SaaS |
| IP-V4-219 Decision Fabric | Tejido de decisión: RiskLevel classification + routing | PROD | **TS/defensiva**: patrón conocido; habilita governance del swarm |
| IP-V4-220 Sentient Architect | Arquitecto "consciente": knowledge graph + impact analysis + guardrails + auto-docs | PROD — API expuesta | **SaaS arquitectura**: "arquitecto IA con guardrails" para equipos dev — guardrail engine es lo vendible |
| IP-V4-221 Strategic Risk Orchestrator | Gestión de riesgo estratégico para deep tech (barrera entrada, expertos raros) | PROD | **SaaS consultoras/VC**: framework de riesgo para inversores deep-tech — mercado chico, ticket alto |
| IP-V4-222 Proof of Reserves | PoR con Merkle trees + cold/hot 95/5 | PROD | **Drop (PI)** / **feature ESG**: PoR es commodity; si se usa, va dentro del vertical crypto/fintech como feature, no producto |
| IP-V4-223 Verifiable Credentials | W3C VC: emisión did:web, verificación, selective disclosure + CO2 binding | PROD | **Infra**: estándar público — su valor es como building block de identidad soberana (ver IP nueva IDENTITY_RECOVERY 2026-12-10, §5) y BYEGlyph |
| IP-V4-224 ESG Onchain Engine | Report hash + compliance + Merkle + CarbonCredits mint/transfer/retire + ZK stats | PROD | **Marketplace/ESG SaaS**: bundle on-chain para carbon credits — se potencia con BEDS (device-level es el diferencial) |
| IP-V4-225 System Bridge | Chat↔estado real: query devices/CO2/curfews + ejecutar acciones | PROD | **SaaS hogar/IoT**: "asistente que controla la casa/oficina real" — NL→acciones es aplicable; defensiva + feature de verticales |
| IP-V4-226 Smart TV | Landing + backend pairing/dispositivos/sesiones + PWA agente | PARCIAL→PROD (backend+PWA reales 2026-11-24) | **FOLD → BEDS**: es el primer nodo del estándar; monetización = BEDS market model (precio por dispositivo + créditos) |
| IP-V4-227 Energy Discovery v2 | "Energías renovables" — pero `quantum_effects = energy_level/1000`, sin física real | PROD (API) con claims NO verificables | **Drop**: jamás presentar como quantum — sería materialmente falso (F.3). Si hay algo real, reescribir honestamente |
| IP-V4-228 Video Studio | Studio de video con generación | PARCIAL — UI existe, generación real limitada | **SaaS media**: mercado commodity (Runway/Pika); solo viable como módulo del ecosistema local-first, no standalone |
| IP-V4-229 15 Verticales | Landings por industria (gov, health, retail, school, enterprise, etc.) | PARCIAL — ~16 landings, varias "NO evaluadas" | **No patentable**: son canales de venta. Monetización = la de cada vertical (SaaS/API según `MONETIZACION_CERTIFICACIONES_INDUSTRIAS`) |
| IP-V4-230 byebut-lab | Workspace re-cableado a módulos reales (anomaly, anticipation, security, DLP, test gen, prediction) | PARCIAL→PROD | **HEREDA**: sin claim propio; cada módulo aporta su disposición |
| IP-V4-231 **BEDS-2026 — ByeBut Energy Device Standard** | Protocolo device-level: pairing→telemetría con dedup→emission_factors con provenance→comandos→atestación SHA-256+L1→créditos/ESRS | PARCIAL→PROD — backend+PWA E2E 2026-11-24 | **EL ASSET ESTRATÉGICO #1**: precio por dispositivo + créditos de carbono + ESRS reporting. Mercado: TV fleet, cartelería, kioscos, BMS-litio, flotas EV, industrial. Ver `BEDS_MARKET_MODEL.md` |
| IP-V4-232 BEDS Hardware Expansion | Perfiles de transporte (MQTT/LoRaWAN/gateway edge/OBD-II/NVML) + verticales no-pantalla + battery-health credit + efficiency passport | ASPIRACIONAL — diseño documentado, sin código | **Defensiva→filing condicional**: cuando haya implementación. Battery-health credit y efficiency passport son los claims más fuertes — asset class nuevo de carbon |

## 5. Registradas vía PatentForge — ola 2026-12-09 (6)

> Todas: defensive publication + sello Merkle, claims draft, novelty ~0.985. Estado: registradas, NO patentadas.

| Invención | Qué hace | Valoración | Monetización óptima |
|---|---|---|---|
| Chat persona+avatar (DialogueGate) | Consejero/chat con persona y avatar del repo | Registrada | **SaaS/B2C**: capa de "compañero" sobre cualquier producto ByeBut; upsell de verticales |
| Blue-green deploy + Nervio lease | Deploy sin downtime + lease de ownership entre instancias del swarm | Registrada | **Infra B2B**: "deploy agentic sin downtime" — licencia a equipos que corren swarms propios |
| **$BYE pagos circuito cerrado** (Byetopup/MercadoPago/Layer2Wallet/ByePricing) | Loop de pagos con token $BYE, top-ups Mercado Pago, wallet L2, pricing dinámico | Registrada | **Marketplace + treasury**: fee por transacción + emisión/valuación del token. Es el sucesor real de ByePay (IP-V4-016) — el claim viejo queda obsoleto |
| Router LLM UCB1 (:8092) | Selector de providers LLM con bandit algorithm (UCB1) | Registrada | **API infra**: "LLM routing inteligente" como servicio; hoy habilita todos los agentes (costo/latencia) |
| Consulta cruzada agentes (GoalPipeline) | Pipeline de goals donde agentes consultan predicciones entre sí | Registrada | **Habilitador interno**: es plumbing del swarm; defensivo, no producto directo |
| LiveTranslator (i18nLive) | Traducción en vivo | Registrada | **SaaS/API i18n**: traducción live para apps/dashboards — mercado grande, competencia alta; diferenciar por soberanía local |

## 6. Registradas vía PatentForge — ola 2026-12-10 (17)

| Invención | Qué hace | Valoración | Monetización óptima |
|---|---|---|---|
| BYEGlyph — credencial visual densa | Credencial/glyph visual verificable en producción | Registrada + **ya en producción** | **Licencia/API**: análisis propio en `GLYPH_MONETIZATION_ANALYSIS.md` — credenciales verificables para documentos, market reports (F1 live), edu/gov |
| Vault Merkle+TSA | Núcleo de timestamping del PatentForge (Merkle proofs + TSA) | Registrada (novelty 0.982) | **API trust**: "timestamping/notarización soberana" — vender proofs alegal-adjacent: contratos, PI, ESG reports |
| Nervio ownership/lease/epoch/medulla | Capa de ownership, leases, epochs y médula determinista del Nervio | Registrada (0.985) | **Licencia governance**: complemento de 205/206 — "quién es dueño de qué agente y cuándo" es el pitch enterprise |
| Identidad soberana (VC+recovery+attestation) | Identidad descentralizada: verifiable credentials + recovery Shamir + web attestation | Registrada (0.981) | **SaaS identidad**: "self-sovereign identity" para LatAm/gobierno/health — mercado caliente (eIDAS-like), prior art a cuidar |
| AgentCredentials (VC como auth de agentes) | Credenciales verificables como autenticación entre agentes IA | Registrada (0.977) | **API B2B agentic**: authN/Z para ecosistemas de agentes — temprano pero es la capa que faltan los frameworks |
| Anclaje L1 + verificación pública | Anchor de hashes en la L1 + endpoint público `/verify/[kind]/[ref]` | Registrada (0.980) | **API attestations**: verificación pública de documentos/claims — habilita el "PDF verificable" del roadmap |
| Compass (motor estratégico) | Motor de forecast + portfolio + duo selection (6 features) | Registrada (0.995) | **Interno/TS**: es el "cerebro estratégico" del propio sistema — posiblemente no vender, sí defender |
| Escuadra (motor de conformidad) | Motor de conformidad/squareness scoring | Registrada (0.998) | **API compliance**: squareness/conformity score vendible a auditors y regulated industries |
| Primitivas Alloy (hash chain generacional + fencing + idempotencia + FSM) | Primitivas de consistencia para sistemas distribuidos | Registrada (0.993) | **Licencia infra**: "consistency primitives" para builders de sistemas distribuidos — nicho dev-tools |
| Adaptive Memory / Peso Cero | Memoria adaptativa con embeddings "peso cero" | Registrada ⚠️ claims delgadas (cluster chico) | **TS**: memoria de agentes es commodity; el dataset/pesos son el foso. Re-scan quirúrgico pendiente antes de confiar en ella |
| Agent-forge + pantheon + composites | Generador de subagentes (spec JSON→3 capas+wiring) + panteón de roles | Registrada (608 units/50 files) | **Licencia dev-tools**: "factory de agentes" — vender a equipos que construyen swarms; complementa Nervio+Harness |
| Oracle grid (24 oráculos) | Grid de oráculos de ground truth (GHArchive, CoinGecko, NASA, SEC, etc.) | Registrada 🟡 claim dominante desviado | **API data**: ground-truth feeds para validación/predicciones — el ORACLE es data product, no patente |
| Dev-outcome stream | Stream de predicciones de outcome de desarrollo | Registrada 🟡 naming desviado | **API/TS**: métricas de "¿esta predicción se cumplió?" — habilita calibration; TS probable |
| SpeculativeExecutor | Ejecución especulativa de tareas | Registrada ✅ limpio | **Infra**: habilita latencia del swarm; defensivo |
| ThreatMesh | Mesh de amenazas/security intelligence | Registrada ✅ limpio | **API seguridad**: threat intel mesh — complemento de GUARDIAN (023) y PanicMode; vendible a SOCs |
| PanicMode + threatBan | Modo pánico + baneo de amenazas | Registrada ✅ limpio | **Feature seguridad**: kill-switch de amenazas — va dentro de ThreatMesh/Sentry, no standalone |
| ACP terminal (session/permission) | Agent Client Protocol: sesiones de terminal con permisos | Registrada 🔴 scan muy amplio (189 files) | **Licencia dev-tools**: protocolo de terminal para agentes — estándar emergente (Zed ACP); re-scan acotado pendiente |

## 7. Pendientes de registrar (del roadmap 2026-12-10)

| Candidato | Estado | Monetización potencial |
|---|---|---|
| Custody Scan-Chain logística | **No implementado** — diseñar primero | **Marketplace logística**: el loop del Correo Uruguayo como servicio licenciado — la vertical de producto más prometedora según roadmap §3.6 |
| PDF verificable criptográficamente | Piezas sueltas (VC+ZKP+L1+react-pdf), falta pipeline | **API docs**: carta de porte, pólizas, balances verificables — mercado doc-verification ~$4-11B |
| Certificación documental multi-vertical | Misma infra, nuevos verticales | **SaaS por vertical**: seguros, escribanía, contaduría, salud, educación |
| Blue-green traffic-switch v2 | Media | **Infra** (ver §5) |
| Cognitive Mesh v2, Power Governor, Market Data+Tasador UY, Auto-remediation daemon | Media | Power Governor→efficiency SaaS; Tasador UY→API avalúos; auto-remediation→SRE-as-a-service |
| Tier A (~10) | Secundarias | Workflow Engine+Policy Engine→licencia governance; uptime auto-healing→SaaS; agro yield ensemble→API agro; CBAM calculator→ESG API |
| Tier B (~10) | Trade secret | FTS5 index, DedupIndex, JSONL→SQLite, Capability Ledger, Studio determinista, agro ensemble, canonical delta, CBAM — **TS, no filing** |

---

## 8. Síntesis — dónde está la plata

**Ya monetizables HOY** (código + billing real):
1. **FactCheck API** (201) — $49/$299 + bot WhatsApp/Telegram. Escalar a LatAm.
2. **Code Clone Army** (210) — $49 lifetime + Mercado Pago, live.
3. **Carbon API B2B** (140/224) — api-keys `bb_*` + metering live.
4. **BEDS-2026** (231) — el asset estratégico: device telemetry + créditos + ESRS, pricing por dispositivo.
5. **BYEGlyph** — ya en producción, monetización analizada.

**Alto potencial, falta producto**:
- **Custody Scan-Chain + PDF verificable** — el mercado más grande identificado (doc verification $4-11B, supply chain $10B+); hoy es diseño.
- **UDLP** — filing #1 pero el producto tiene stubs de auth; sin auth real no hay demo vendible a gobierno.
- **Nervio+Harness+Agent-forge** — "governance de agentes IA" es categoría nueva y ByeBut ya tiene el runtime; empaquetar como licencia B2B.

**Defender, no vender**: Compass, Escuadra, Battery Flywheel, dataset canónico, LLM router weights — son el foso interno.

**Descartados** (no gastar ni filing ni producto): ByePay viejo (016, reemplazado por $BYE), Energy Discovery (227, claims falsos), Proof of Reserves (222), Verifiable Credentials standalone (223), Video Studio (228), Verticales como IP (229), Quantum Speculative (025), Swarm Mesh P2P (137/215), Financial Sovereignty (216), Binary WS (212), Tick Scheduler (211), Biomimesis (217), Cross-Platform Translation (144).

**Advertencia de portfolio**: hay ~99 IPs registradas/identificadas pero solo ~5 generan revenue potencial directo. El riesgo real no es falta de PI — es dispersión: 40+ landings/verticales/parciales compiten por el mismo tiempo de desarrollo. La estrategia ganadora del propio repo (selection-pressure) sugiere concentrar en: BEDS + FactCheck + Code Clone Army + PDF verificable/Custody + governance de agentes (Nervio/Harness).
