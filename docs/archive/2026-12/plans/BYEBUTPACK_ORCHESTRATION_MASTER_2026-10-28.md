> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# ByeButPack Orchestration Master Plan

**Fecha**: 2026-10-28
**Objetivo**: Orquestación integral de ByeButPack - Packs técnicos + Roadmaps estratégicos
**Tiempo estimado**: 10-14 meses (paralelización máxima)
**Orquestador**: Devin (agente actual) → Delegación a agentes Rust

---

## 🎯 VISIÓN GENERAL

ByeButPack es el conjunto completo de innovaciones ByeBut para escalar a producción:

### PACKS TÉCNICOS (corto plazo, integración inmediata)

1. **SWARM_HARNESS_PACK** - Gatekeeping para agentes de decisión
2. **Video Generator Enhancement** - 6 engines integrados
3. **BICC Integration** - Intelligent Cache completo

### ROADMAPS ESTRATÉGICOS (largo plazo, desarrollo incremental)

4. **ByeBut Chain L1** - Blockchain propia con Proof-of-Impact (10-14 meses)
5. **CO2 & ESG** - Carbon credits y ESG compliance (8-12 meses)
6. **Ecosystem** - Bienestar digital y rewards (6-10 meses)

---

## 📊 ARQUITECTURA DE ORQUESTACIÓN

### Principios

- **Paralelización máxima**: Packs técnicos y roadmaps corren en paralelo
- **Dependencias claras**: Packs técnicos habilitan roadmaps
- **Delegación especializada**: Agentes Rust dominan cada dominio
- **Checkpoints mensuales**: Verificación de progreso y ajustes
- **Zero technical debt**: Sin TODOs sin autorización explícita

### Tracks de Ejecución

```
┌─────────────────────────────────────────────────────────────────┐
│                    ORQUESTADOR (Devin)                          │
│  Coordina, delega, verifica, reporta                            │
└─────────────────────────────────────────────────────────────────┘
         │              │              │              │
         ▼              ▼              ▼              ▼
    PACK TÉCNICO    ROADMAP     ROADMAP     ROADMAP
     TRACK 1         BLOCKCHAIN     CO2      ECOSYSTEM
   (SWARM+VIDEO+    (L1 PoI)     (ESG)     (Bienestar)
      BICC)
```

---

## 📅 FASE 0: PREPARACIÓN (Week 1)

### Objetivo: Setup de orquestación y ambiente

| Tarea                        | Owner | Entregable                        | Estado       |
| ---------------------------- | ----- | --------------------------------- | ------------ |
| Documento maestro creado     | Devin | Este archivo                      | ✅ COMPLETO  |
| Verificar estado de sidecars | Devin | Health check de 6 sidecars        | ⏳ Pendiente |
| Revisar SWARM_HARNESS_PACK   | Devin | Plan de integración               | ⏳ Pendiente |
| Revisar Video Generator plan | Devin | Plan de integración               | ⏳ Pendiente |
| Verificar BICC estado        | Devin | Checklist BICC completo           | ⏳ Pendiente |
| Definir agentes Rust         | Devin | Lista de agentes + especialidades | ⏳ Pendiente |

---

## 📅 FASE 1: PACKS TÉCNICOS (Weeks 2-8)

### Objetivo: Integrar packs técnicos para habilitar roadmaps

### TRACK 1.1: SWARM_HARNESS_PACK (Weeks 2-3)

**Estado actual**: ✅ Production-ready, listo para integrar

**Tareas**:

1. Copiar crate a `rust-sidecar/crates/swarm-harness/`
2. Updatear `rust-sidecar/Cargo.toml` (workspace + dependencies)
3. Hookear en `SwarmOrchestrator.dispatch()`
4. Implementar `TraceSink` para Supabase (multi-tenant)
5. Adaptar Device Agent Python (cuando exista)
6. CI test en GitHub Actions

**Entregables**:

- SWARM_HARNESS integrado en sidecar
- 8 invariantes pasando en cargo test
- TraceSink conectado a Supabase
- Documentación de integración

**Métricas**:

- Tests: 8/8 invariantes pasando
- Clippy: limpio
- Integration time: <1 semana

### TRACK 1.2: Video Generator Enhancement (Weeks 4-6)

**Estado actual**: Plan existente en `docs/plans/plan-video-generator-enhancement.md`

**Fases del plan**:

- **Week 4**: CreativityEngine → 21 estilos visuales
- **Week 5**: ContentGenerationEngine → prompts ricos + platform-aware
- **Week 6**: DomainPredictionEngines → segment-aware (12 segmentos)

**Otras fases del plan original** (futuras):

- Week 7-8: PredictionOrchestrator → prediction-aware
- Week 9-10: VisualizationEngine → thumbnails/storyboard
- Week 11-14: Eliminar ffmpeg → 100% soberano

**Entregables (Weeks 4-6)**:

- 21 estilos visuales generados dinámicamente
- Platform-aware video generation (TikTok, YouTube, Instagram)
- Segment-aware por 12 verticals
- API endpoints actualizados

**Métricas**:

- Estilos: 7 → 21 (3x)
- Plataformas: 3 (TikTok, YouTube, Instagram)
- Segmentos: 12
- Valor agregado: $100k-$200k → $250k-$500k

### TRACK 1.3: BICC Integration Completa (Weeks 7-8)

**Estado actual**: ✅ COMPLETO en `rust-shared-modules/src/bicc/`

**Tareas**:

1. Verificar que BICC server está escuchando
2. Verificar integración con Next.js handler
3. Verificar prefetch opt-in con métricas
4. Verificar almacenamiento/restauración de assets Webpack
5. Correr benchmark de producción (`bicc-production-bench`)
6. Documentar IP (ya está en `BICC_PATENT_DISCLOSURE_2026-10-28.md`)

**Entregables**:

- BICC server operativo
- Métricas de prefetch optimizadas
- Benchmark de producción pasado
- Documentación legal de IP actualizada

**Métricas**:

- Server uptime: 99.9%
- Prefetch hit rate: >80%
- Cache size reduction: >60%
- Build time improvement: >40%

---

## 📅 FASE 2: ROADMAPS ESTRATÉGICOS (Weeks 9-56)

### Objetivo: Ejecutar roadmaps en paralelo, delegando a agentes Rust

### TRACK 2.1: ByeBut Chain L1 (Weeks 9-56)

**Estado actual**: STRATEGY - 0% built

**Documentación**: `docs/ROADMAP_BLOCKCHAIN_2026-10-14.md`

**Fases del roadmap**:

1. **Fase 1: Core** (Weeks 9-20) - Consensus, P2P, RPC, Genesis
2. **Fase 2: Impact Integration** (Weeks 21-32) - Impact Tracker, ESG Engine, Carbon Credits
3. **Fase 3: Smart Contracts** (Weeks 33-44) - Marketplace, DAO, Staking
4. **Fase 4: Bridges** (Weeks 45-52) - ETH/Polygon/Solana bridges
5. **Fase 5: Launch** (Weeks 53-56) - Mainnet, 100 validators, bug bounty

**Delegación a agentes Rust**:

- Agente Rust 1: Consensus Engine + P2P Network
- Agente Rust 2: WASM VM Runtime + State DB
- Agente Rust 3: Impact Tracker + ESG Engine
- Agente Rust 4: Smart Contracts
- Agente Rust 5: Bridges

**Entregables**:

- ByeBut Chain core funcional
- 100+ validadores
- 3 bridges funcionales
- Security audits (3)
- Bug bounty program $100k+

**Métricas**:

- Block time: 100ms
- TPS: 50,000
- Uptime: 99.9%
- Validators: 100+

### TRACK 2.2: CO2 & ESG (Weeks 9-48)

**Estado actual**: ESG Reporting LIVE, Carbon Credits pending

**Documentación**: `docs/ROADMAP_CO2_2026-10-14.md`

**Fases del roadmap**:

1. **Fase 1: CO2 Tracker** (Weeks 9-20) - Tracking energía/CO2, grid factors, Merkle certificates
2. **Fase 2: Carbon Credits** (Weeks 21-32) - Verra/Gold Standard/EU CRCF, minting engine
3. **Fase 3: ESG Reporting** (Weeks 33-44) - GRI/SASB/TCFD/ESRS, dashboard
4. **Fase 4: Marketplace** (Weeks 45-48) - UI, bidding, trading, liquidity
5. **Fase 5: Certificación** (Weeks 49-56) - ISO 14064 certification

**Delegación a agentes Rust**:

- Agente Rust 1: CO2 Tracker + grid factors
- Agente Rust 2: Carbon Credits minting
- Agente Rust 3: ESG Reporting engine
- Agente Rust 4: Marketplace logic

**Entregables**:

- CO2 tracker optimizado
- Carbon credits minting funcional
- ESG reporting automatizado (4 frameworks)
- Marketplace UI funcional
- ISO 14064 certification

**Métricas**:

- kWh tracked: 10,000,000+/año
- CO2 calculated: 5,000 tCO2e/año
- Carbon credits minted: 100,000 tCO2e/año
- Marketplace volume: $10M+/año

### TRACK 2.3: Ecosystem (Weeks 9-44)

**Estado actual**: Inactive Rewards LIVE, Fusion Engine LIVE

**Documentación**: `docs/ROADMAP_ECOSYSTEM_2026-10-14.md`

**Fases del roadmap**:

1. **Fase 1: Inactive Rewards** (Weeks 9-16) - Optimización, anti-cheat, API, UI
2. **Fase 2: Ecosystem Fusion** (Weeks 17-28) - Integración CO2/ESG/Layer 2
3. **Fase 3: Auth & Security** (Weeks 29-36) - JWT, rate limiting, idempotency
4. **Fase 4: Frontend Dashboard** (Weeks 37-44) - Impact dashboard, real-time counter
5. **Fase 5: Mobile App** (Weeks 45-56) - iOS + Android apps
6. **Fase 6: Scaling** (Weeks 57-64) - DB optimization, caching, load balancing

**Delegación a agentes Rust**:

- Agente Rust 1: Fusion Engine integration
- Agente Rust 2: Backend API endpoints
- Agente Python: Device-agent integration
- Agente Frontend: Dashboard Next.js
- Agente Mobile: React Native apps

**Entregables**:

- Inactive rewards optimizado
- Fusion Engine integrado
- Ecosystem impact dashboard
- iOS + Android apps
- Scaling a 10k+ usuarios

**Métricas**:

- Users: 10,000+
- Rewards issued: 1,000 $BYE/día
- Daily active users: 5,000+
- Screen time reclaimed: 10,000 horas/día

---

## 🔄 PARALELIZACIÓN CRUCIAL

### Dependencias entre tracks

```
PACKS TÉCNICOS (Weeks 2-8)
    │
    ├─ SWARM_HARNESS → Habilita gatekeeping para Ecosystem
    ├─ Video Generator → Independiente, valor inmediato
    └─ BICC → Optimiza builds para todos los proyectos

ROADMAPS (Weeks 9-56)
    │
    ├─ ByeBut Chain L1 (independiente) → Can run solo
    ├─ CO2 & ESG (depende de ByeBut Chain para minting on-chain)
    └─ Ecosystem (depende de CO2 & ESG para rewards)
```

### Optimización de tiempo

**Sin paralelización**: 10-14 + 8-12 + 6-10 = 24-36 meses (lineal)
**Con paralelización**: 10-14 meses (paralelo)

---

## 👥 DELEGACIÓN A AGENTES RUST

### Agentes Rust necesarios

| Agente              | Especialidad                      | Track             | Cargo                   |
| ------------------- | --------------------------------- | ----------------- | ----------------------- |
| **Rust-Blockchain** | Consensus, P2P, libp2p, WASM      | ByeBut Chain L1   | rust-sidecar-chain/     |
| **Rust-CO2**        | Carbon credits, ESG, grid factors | CO2 & ESG         | rust-sidecar-co2/       |
| **Rust-Ecosystem**  | Fusion Engine, inactive rewards   | Ecosystem         | rust-sidecar-ecosystem/ |
| **Rust-Media**      | Video generator, media generation | Video Enhancement | rust-media-sidecar/     |
| **Rust-Core**       | SWARM_HARNESS, BICC integration   | Packs técnicos    | rust-sidecar-core/      |

### Workflow de delegación

1. **Orquestador (Devin)** crea plan detallado por track
2. **Orquestador** invoca `run_subagent` con perfil `subagent_general`
3. **Agente Rust** recibe task específica + archivos relevantes
4. **Agente Rust** implementa, tests, documenta
5. **Orquestador** verifica resultado (tests, lint, docs)
6. **Orquestador** marca como completado en este plan
7. **Checkpoint mensual**: Revisión de progreso + ajustes

### Template de task para agente Rust

```
TAREA: [Nombre específico]
TRACK: [ByeBut Chain / CO2 / Ecosystem / Media / Core]
DURACIÓN: [X semanas]
DEPENDENCIAS: [Listar]
ENTREGABLES: [Listar]
VERIFICACIÓN: [Tests a correr, métricas a verificar]
ARCHIVOS CLAVE: [Listar archivos a modificar/crear]
```

---

## 📊 CHECKPOINTS MENSUALES

### Week 8 (Checkpoint 1: Packs técnicos)

- [ ] SWARM_HARNESS integrado y testeado
- [ ] Video Generator: 21 estilos + platform-aware
- [ ] BICC server operativo con métricas
- **Gol**: Packs técnicos listos para roadmaps

### Week 20 (Checkpoint 2: Core Blockchain)

- [ ] ByeBut Chain core funcional
- [ ] Genesis block + 21 validadores
- [ ] P2P network con 10+ nodes
- **Gol**: Blockchain base lista

### Week 32 (Checkpoint 3: Impact Integration)

- [ ] Impact Tracker integrado
- [ ] ESG Engine on-chain
- [ ] Carbon credits minting funcional
- **Gol**: Impact metrics en protocolo

### Week 44 (Checkpoint 4: Smart Contracts + Marketplace)

- [ ] Smart contracts deployables
- [ ] Marketplace de carbon credits
- [ ] Ecosystem dashboard frontend
- **Gol**: Marketplace funcional

### Week 56 (Checkpoint 5: Launch)

- [ ] ByeBut Chain mainnet live
- [ ] 100+ validadores
- [ ] 3 bridges funcionales
- [ ] Mobile apps iOS + Android
- **Gol**: PRODUCTION LAUNCH

---

## 🎯 MÉTRICAS DE ÉXITO GLOBAL

### Técnicas

- Sidecars operativos: 6 (core, media, autonomous, prediction, game-dev, dev-core-gateway)
- BICC cache hit rate: >80%
- ByeBut Chain block time: 100ms
- ByeBut Chain TPS: 50,000
- Uptime global: 99.9%

### De Negocio

- Valuación agregada: $250k-$500k (Video Generator) + $2.83B (Blockchain)
- Users: 10,000+
- Rewards issued: 1,000 $BYE/día
- Marketplace volume: $10M+/año
- Carbon credits minted: 100,000 tCO2e/año

### De Equipo

- Agentes Rust activos: 5
- Checkpoints cumplidos: 5/5
- Technical debt: Zero (sin TODOs sin autorización)
- Security audits: 3 (Blockchain)

---

## 🔴 RIESGOS Y MITIGACIÓN

| Riesgo                                           | Probabilidad | Impacto | Mitigación                                                           |
| ------------------------------------------------ | ------------ | ------- | -------------------------------------------------------------------- |
| Dependencia circular entre roadmaps              | 20%          | Alto    | Desacoplar vía interfaces; BYE token puede mintear off-chain primero |
| Performance de Video Generator con 21 estilos    | 30%          | Medio   | Benchmark antes de deploy; cache agresivo                            |
| Security bugs en ByeBut Chain                    | 30%          | Crítico | 3 security audits + bug bounty $100k+                                |
| Adopción lenta de Marketplace                    | 40%          | Alto    | Liquidity bootstrapping + market makers                              |
| Resource overflow con 5 agentes Rust en paralelo | 25%          | Medio   | Staggered start; priorización dinámica                               |

---

## ✅ CHECKLIST DE ORQUESTACIÓN

### Pre-delegación

- [ ] Documento maestro creado
- [ ] Estado de sidecars verificado
- [ ] Planes técnicos revisados
- [ ] Agentes Rust definidos
- [ ] Dependencias mapeadas

### Delegación inicial

- [ ] Agente Rust-Blockchain invocado (Fase 1)
- [ ] Agente Rust-CO2 invocado (Fase 1)
- [ ] Agente Rust-Ecosystem invocado (Fase 1)
- [ ] Agente Rust-Media invocado (Video Enhancement)
- [ ] Agente Rust-Core invocado (SWARM + BICC)

### Checkpoints

- [ ] Week 8: Packs técnicos ✅
- [ ] Week 20: Core Blockchain ✅
- [ ] Week 32: Impact Integration ✅
- [ ] Week 44: Smart Contracts + Marketplace ✅
- [ ] Week 56: Launch ✅

---

## 📝 PRÓXIMOS PASOS INMEDIATOS

1. **Verificar estado de sidecars** (health check)
2. **Revisar plan de Video Generator** existente
3. **Crear tareas específicas** para cada agente Rust
4. **Invocar primer batch de agentes Rust** (5 agentes)
5. **Establecer checkpoint Week 8** (Packs técnicos)

---

**ORQUESTACIÓN BYEBUTPACK CREADA**: 2026-10-28
**TIEMPO ESTIMADO**: 10-14 meses (paralelo)
**OBJETIVO**: Packs técnicos + Roadmaps estratégicos completos
**DELEGACIÓN**: 5 agentes Rust especializados
