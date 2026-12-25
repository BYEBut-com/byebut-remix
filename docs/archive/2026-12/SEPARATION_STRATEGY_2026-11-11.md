> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Estrategia de Separación de Crates - Modularización del Monolito

**Fecha**: 2026-11-11
**Objetivo**: Aliviar el monolito rust-sidecar (372K líneas) creando crates standalone con valor comercial

---

## CRITERIOS DE SEPARACIÓN

1. **Valor comercial standalone** → Se puede vender como producto independiente
2. **Baja dependencia del monolito** → No depende de 50+ módulos internos
3. **Estado de implementación** → Tiene código real (no solo scaffolding)
4. **Patentabilidad** → Tiene IP separada o potential patentable
5. **Tamaño** → >1K líneas (justifica crate propio)

---

## 🟢 PRIORIDAD ALTA (Separar YA)

### 1. Patent Forge → `rust-patent-forge`

- **Estado**: NO implementado (solo descripción de patente)
- **Valor**: $100M-$200M valuación, SaaS standalone
- **Patent**: Trade Secret + Patent Pending (5 claims)
- **Dependencias**: Bajas (AST parsing, hashing, timestamps)
- **Prioridad**: #1 - Herramienta para patentar todo lo demás
- **Acción**: Crear desde cero como crate independiente

### 2. Presentation Agent → `rust-presentation-agent`

- **Estado**: Restaurado (7 archivos en rust-sidecar/src/modules/presentation_agent/), pero huérfano (sin API ni wiring)
- **Valor**: $3.8B TAM (AI-powered presentation tools)
- **Patent**: Pending (Application Presentation Agent 2026-10-21)
- **Dependencias**: Medias (Ollama, RAG canónico, emotional engine)
- **Tamaño**: ~2K líneas
- **Prioridad**: #2 - SaaS de presentaciones adaptativas
- **Acción**: Extraer a crate + exponer API + wiring real

### 3. Blockchain L1 → `rust-byebut-chain`

- **Estado**: Parcialmente separado (crates/byebut-chain-node tiene MVP 1.7K líneas), pero monolito tiene ~34.9K líneas en rust-sidecar/src/modules/blockchain/ huérfanos
- **Valor**: L1 blockchain con Proof-of-Impact (niche alto valor)
- **Patent**: Pending (BICC Patent Disclosure 2026-10-28)
- **Dependencias**: Medias (crypto, p2p, state_db)
- **Tamaño**: ~34.9K líneas en monolito
- **Prioridad**: #3 - Blockchain as-a-Service
- **Acción**: Migrar modules/blockchain/ a crate completo + integrar con byebut-chain-node

### 4. UDLP → `rust-udlp`

- **Estado**: ~900 líneas en rust-sidecar/src/modules/uruguay_digital_legislative_protocol.rs, scaffolding real pero auth/PDI stubs
- **Valor**: $500M-$2B TAM (digital legislative platforms), Priority Patent #1
- **Patent**: Trade Secret + Patent Pending (UDLP Patent Disclosure 2026-11-06)
- **Dependencias**: Altas (Unified Prediction Engine, Meta-Orchestrator, blockchain L1, Agesic PDI, Microsoft GCC, Google Workspace)
- **Tamaño**: ~900 líneas + dependencias
- **Prioridad**: #4 - Protocolo legislativo digital
- **Acción**: Extraer a crate + completar wiring auth/PDI + Proof-of-Impact voting

---

## 🟡 PRIORIDAD MEDIA (Separar después)

### 5. Code Clone Army → `rust-code-clone-army`

- **Estado**: YA está como CLI standalone (generated_apps/code_clone_army/ 689 líneas)
- **Valor**: Producto vendible ($49 lifetime, backend de licencias ya existe)
- **Patent**: No (pero código único)
- **Dependencias**: Bajas (tree-sitter, AST parsing)
- **Prioridad**: #5 - Ya está separado, solo formalizar como crate oficial
- **Acción**: Mover generated_apps/code_clone_army/ a crates/ + agregar al workspace

### 6. Fusion Engines Suite → `rust-fusion-engines`

- **Estado**: YA en rust-shared-modules/src/fusion/ (7 engines reales: DPG, RDF, EPS, CAG, QSP, DQG, BNF)
- **Valor**: Expuestos vía rust-media-sidecar :8083, API para generation procedimental
- **Patent**: Pendiente (BICC incluye fusion engines)
- **Dependencias**: Bajas (matemáticas, gradient descent, neural fields)
- **Prioridad**: #6 - YA está bien posicionado en shared-modules
- **Acción**: Mantener actual, NO necesita separación adicional

### 7. Meta-Orchestrator → `rust-meta-orchestrator`

- **Estado**: YA en rust-shared-modules/src/meta_orchestrator/ (core, plugins, dispatcher)
- **Valor**: Plugin system para coordinación autónoma
- **Patent**: No (pero arquitectura única)
- **Dependencias**: Medias (plugins específicos)
- **Prioridad**: #7 - YA está bien posicionado en shared-modules
- **Acción**: Mantener actual, NO necesita separación adicional

---

## 🔴 PRIORIDAD BAJA (Mantener en monolito por ahora)

### 8. Engines Divinos (Fusión Divina)

- **Estado**: Restaurados en rust-sidecar/src/modules/ (sentient_architect, omniscient_tester, predictive_debugger, quantum_performance_optimizer, sentinel_security, central_nervous_system, code_clone_army)
- **Valor**: Alta conceptualidad, pero sin implementación real
- **Patent**: No (solo nombres como labels en ux_master_orchestrator)
- **Dependencias**: Altas (dependen de monolito)
- **Prioridad**: #8 - Esperar hasta tener implementación real
- **Acción**: Mantener en monolito hasta estar funcional

### 9. Extraordinary Modules

- **Estado**: rust-sidecar/src/extraordinary/ (intelligence_core, swarm_agent, code_evolution)
- **Valor**: Alta conceptualidad, pero experimental
- **Patent**: No
- **Dependencias**: Altas
- **Prioridad**: #9 - Mantener experimental en monolito
- **Acción**: NO separar hasta tener product-market fit

### 10. Landing Generator

- **Estado**: YA está como crate (generated_apps/landing_generator/backend/)
- **Valor**: Generador de landing pages
- **Patent**: No
- **Dependencias**: Bajas
- **Prioridad**: #10 - YA está separado
- **Acción**: Mantener actual

---

## 📊 RESUMEN DE SEPARACIÓN

| #   | Crate                   | Estado                      | Valor               | Prioridad | Acción                     |
| --- | ----------------------- | --------------------------- | ------------------- | --------- | -------------------------- |
| 1   | rust-patent-forge       | NO implementado             | $100M-$200M         | 🟢 #1     | Crear desde cero           |
| 2   | rust-presentation-agent | Huérfano (7 archivos)       | $3.8B TAM           | 🟢 #2     | Extrair + exponer API      |
| 3   | rust-byebut-chain       | Parcial (34.9K en monolito) | Blockchain L1       | 🟢 #3     | Migrar modules/blockchain/ |
| 4   | rust-udlp               | Scaffolding (900 líneas)    | $500M-$2B TAM       | 🟢 #4     | Extraer + completar wiring |
| 5   | rust-code-clone-army    | YA separado (CLI)           | Producto vendible   | 🟡 #5     | Formalizar como crate      |
| 6   | rust-fusion-engines     | YA en shared-modules        | API procedimental   | 🟡 #6     | Mantener actual            |
| 7   | rust-meta-orchestrator  | YA en shared-modules        | Plugin system       | 🟡 #7     | Mantener actual            |
| 8   | Engines Divinos         | Restaurados (huérfanos)     | Alta conceptualidad | 🔴 #8     | Mantener en monolito       |
| 9   | Extraordinary           | Experimental                | Experimental        | 🔴 #9     | Mantener en monolito       |
| 10  | Landing Generator       | YA separado                 | Landing generator   | 🔴 #10    | Mantener actual            |

---

## 🚀 ROADMAP DE SEPARACIÓN

### Fase 1 (Esta semana)

- **Patent Forge**: Crear crate + Núcleo 1 (Invariant Extractor) + Núcleo 4 (Timestamping Vault)
- **Presentation Agent**: Extraer a crate + exponer API básica

### Fase 2 (Próxima semana)

- **Blockchain L1**: Migrar modules/blockchain/ a rust-byebut-chain crate
- **UDLP**: Extraer a crate + wiring auth real

### Fase 3 (Mes siguiente)

- **Code Clone Army**: Formalizar como crate oficial
- **Engines Divinos**: Evaluar cuáles tienen implementación real y separar

---

## 💡 RECOMENDACIÓN FINAL

**Separar en este orden**:

1. **Patent Forge** → Primero porque nos permite patentar todo lo demás gratis
2. **Presentation Agent** → Segundo porque tiene IP, mercado grande y código real
3. **Blockchain L1** → Tercero porque tiene MVP separado + 34.9K líneas huérfanas
4. **UDLP** → Cuarto porque es Priority Patent #1 + gobierno uruguayo target

**Mantener en monolito**:

- Fusion Engines (ya bien en shared-modules)
- Meta-Orchestrator (ya bien en shared-modules)
- Engines Divinos (sin implementación real)
- Extraordinary (experimental)

---

**Próximo paso**: ¿Empezamos con Patent Forge (crear crate) o con Presentation Agent (extraer existente)?
