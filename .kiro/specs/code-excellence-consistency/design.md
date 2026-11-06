# Design Document — Code Excellence & Consistency

## Overview

Este documento describe el diseño técnico para alcanzar consistencia extraordinaria y excelencia máxima en el codebase de ByeBut Remix. El feature abarca 15 áreas de mejora identificadas en el análisis de coherencia (`CODEBASE_COHERENCE_ANALYSIS_2026-11-03.md`): consolidación del workspace de Cargo, eliminación de módulos deprecated, deduplicación de Fusion Engines, integración de `rust-shared-modules`, consolidación de orquestadores, estandarización de naming, verificación de build/tests, detección de drift, inventario de deuda técnica, consolidación de configuración, limpieza del repositorio, estándares de cobertura, consolidación de documentación y un estándar de excelencia automatizado.

El diseño se organiza en tres capas:

1. **Capa de Consolidación Arquitectónica** (Req 1-5): Transforma el monorepo fragmentado en una estructura unificada con workspace de Cargo, módulos compartidos y orquestador central.
2. **Capa de Verificación y Automatización** (Req 7-9, 13, 15): Sistemas que detectan y reportan problemas automáticamente — Build_Verifier, Drift_Detector, Technical_Debt_Register y Excellence_Standard.
3. **Capa de Estándares y Limpieza** (Req 6, 10-12, 14): Reglas de naming, consolidación de configuración, limpieza de archivos stray y consolidación de documentación.

Cada componente se diseña como un módulo independiente con interfaces claras, reutilizando capacidades existentes como el motor DIANA (Debt Intelligence & Automated Remediation Assistant) en `rust-shared-modules`.

## Architecture

### Diagrama de Arquitectura General

```mermaid
graph TB
    subgraph "Capa de Consolidación Arquitectónica"
        CW[Cargo Workspace Unificado]
        RSM[rust-shared-modules<br/>Canónico]
        MO[Meta-Orchestrator<br/>Orquestador Central]
        NC[Naming Convention Guide]
    end

    subgraph "Capa de Verificación y Automatización"
        BV[Build_Verifier]
        DD[Drift_Detector]
        TDR[Technical_Debt_Register<br/>basado en DIANA]
        ES[Excellence_Standard<br/>Quality Gate]
    end

    subgraph "Capa de Estándares y Limpieza"
        CC[Config Consolidation]
        RC[Repo Cleanup]
        DC[Documentation Consolidation]
        TC[Test Coverage Standards]
    end

    subgraph "Servicios Existentes"
        SC[rust-sidecar-core<br/>8080]
        MS[rust-media-sidecar<br/>8083]
        AS[rust-autonomous-sidecar<br/>8084]
        PS[rust-prediction-sidecar<br/>8087]
        GW[rust-dev-core-gateway<br/>4040]
        SV[Express Server<br/>3002]
        NX[Next.js Frontend<br/>3000]
    end

    %% Consolidación
    CW --> SC
    CW --> MS
    CW --> AS
    CW --> PS
    CW --> GW
    RSM -->|use rust_shared_modules| SC
    RSM -->|use rust_shared_modules| MS
    RSM -->|use rust_shared_modules| AS
    RSM -->|use rust_shared_modules| PS
    MO -->|instanciado en| SC
    MO -->|OrchestratorPlugin trait| MO

    %% Verificación
    BV -->|cargo build| CW
    BV -->|npm run build| NX
    BV -->|tsc --noEmit| SV
    DD -->|compara| SV
    DD -->|compara| AGENTS[AGENTS.md]
    DD -->|compara| MIG[Supabase Migrations]
    TDR -->|escanea| CW
    TDR -->|escanea| SV
    TDR -->|escanea| NX
    ES -->|orchestra| BV
    ES -->|orchestra| TV[Test Verifier]
    ES -->|orchestra| TC

    %% Estándares
    NC -->|lint rules| BV
    CC -->|.env.example| CW
    CC -->|Dockerfiles| CW
    RC -->|limpia| ROOT[Repo Root]
    DC -->|consolida| DOCS[docs/]
    TC -->|coverage| TV

    style CW fill:#4CAF50,color:#fff
    style RSM fill:#2196F3,color:#fff
    style MO fill:#FF9800,color:#fff
    style ES fill:#9C27B0,color:#fff
    style TDR fill:#F44336,color:#fff
    style DD fill:#00BCD4,color:#fff
```

### Arquitectura del Workspace de Cargo Consolidado

El estado actual del `Cargo.toml` raíz excluye 6 de 8 sidecars del workspace. El diseño consolida todos los sidecars como miembros, con dependencias compartidas centralizadas en `[workspace.dependencies]`.

```mermaid
graph LR
    subgraph "Estado Actual - Fragmentado"
        EXCLUDE[exclude:<br/>rust-sidecar-core<br/>rust-media-sidecar<br/>rust-autonomous-sidecar<br/>rust-prediction-sidecar<br/>rust-game-dev-sidecar<br/>rust-dev-core-gateway<br/>rust-sidecar]
        MEMBERS[members:<br/>rust-shared-modules<br/>rust-intelligent-cache<br/>crates/byebut-chain-node<br/>ai_predictor]
    end

    subgraph "Estado Objetivo - Unificado"
        UNIFIED[workspace members:<br/>rust-shared-modules<br/>rust-sidecar-core<br/>rust-media-sidecar<br/>rust-autonomous-sidecar<br/>rust-prediction-sidecar<br/>rust-dev-core-gateway<br/>rust-game-dev-sidecar<br/>rust-intelligent-cache<br/>crates/byebut-chain-node<br/>ai_predictor]
        WDEPS[workspace.dependencies:<br/>tokio 1.42<br/>serde 1.0<br/>actix-web 4.9<br/>reqwest 0.12<br/>...una versión por dep]
    end

    EXCLUDE -->|consolidar| UNIFIED
    MEMBERS -->|consolidar| UNIFIED
    UNIFIED -->|resuelve| WDEPS

    style EXCLUDE fill:#f44336,color:#fff
    style UNIFIED fill:#4CAF50,color:#fff
    style WDEPS fill:#2196F3,color:#fff
```

**Decisión de diseño**: El `rust-sidecar` original (INACTIVO, 306 archivos, timeout) se excluye del workspace objetivo porque su reemplazo es `rust-sidecar-core`. Mantenerlo como miembro generaría conflictos de compilación. El `rust-sidecar` se archiva o elimina tras completar la migración de sus módulos únicos a `rust-shared-modules` o `rust-sidecar-core`.

### Arquitectura del Meta-Orchestrator

El `Meta-Orchestrator` ya existe en `rust-sidecar/src/modules/meta_orchestrator.rs` con el trait `OrchestratorPlugin`. El diseño lo migra a `rust-sidecar-core` como orquestador central integrado en `main.rs`.

```mermaid
graph TB
    subgraph "Meta-Orchestrator (rust-sidecar-core)"
        MOC[MetaOrchestrator<br/>registry: Vec Box dyn OrchestratorPlugin]

        P1[UserFlowPlugin<br/>plugin_type: UserFlow]
        P2[ExtraordinaryPlugin<br/>plugin_type: Extraordinary]
        P3[AiPlugin<br/>plugin_type: Ai]
        P4[NuclearPlugin<br/>plugin_type: Nuclear]
        P5[BiologicalRecoveryPlugin<br/>plugin_type: BiologicalRecovery]

        MOC -->|dispatch| P1
        MOC -->|dispatch| P2
        MOC -->|dispatch| P3
        MOC -->|dispatch| P4
        MOC -->|dispatch| P5
    end

    REQ[MetaOrchestratorRequest<br/>plugin_type, action, payload] -->|match plugin_type| MOC
    MOC -->|ejecuta plugin seleccionado| RESULT[MetaOrchestratorResponse<br/>success, data, error, execution_time_ms]
    MOC -->|no match| ERROR[PluginNotFound error]
    MOC -->|plugin falla| PROPAGATE[Propagar error<br/>sin continuar]

    style MOC fill:#FF9800,color:#fff
    style REQ fill:#2196F3,color:#fff
    style ERROR fill:#f44336,color:#fff
```

## Components and Interfaces

### Componente 1: Build_Verifier

Sistema que ejecuta comandos de compilación y type-check para todos los servicios del monorepo, recolectando resultados con timeouts y reportes estructurados.

```mermaid
graph TB
    subgraph "Build_Verifier"
        INV[BuildVerifier::new<br/>config: VerifierConfig]
        RUN[run_all<br/>-> Vec BuildResult]

        subgraph "Por servicio"
            EXEC[execute_build<br/>service: ServiceSpec]
            TIMEOUT[timeout guard<br/>max 600s Rust / 300s Next / 120s tsc]
            COLLECT[collect_errors<br/>primeros 20 errores]
            STATUS[BuildResult<br/>name, status, duration, errors]
        end

        INV --> RUN
        RUN -->|paralelo o serial| EXEC
        EXEC --> TIMEOUT
        TIMEOUT --> COLLECT
        COLLECT --> STATUS
        STATUS -->|agrega a| RUN
    end

    subgraph "ServiceSpec"
        NAME[name: String]
        CMD[command: String]
        CWD[cwd: PathBuf]
        TIMEOUT_CFG[timeout_secs: u64]
        TYPE_CHECK[check_type: CheckType]
    end

    subgraph "BuildReport"
        RESULTS[results: Vec BuildResult]
        SUMMARY[summary: total, passed, failed]
        DURATION[total_duration_secs: f64]
    end

    RUN -->|genera| BuildReport

    style INV fill:#4CAF50,color:#fff
    style RUN fill:#2196F3,color:#fff
    style BuildReport fill:#9C27B0,color:#fff
```

**Interfaz principal**:

```rust
/// Tipo de verificación a ejecutar
#[derive(Debug, Clone, PartialEq)]
pub enum CheckType {
    CargoBuild,
    NpmBuild,
    TscTypeCheck,
    Pytest,
    Vitest,
}

/// Especificación de un servicio a verificar
#[derive(Debug, Clone)]
pub struct ServiceSpec {
    pub name: String,
    pub command: String,
    pub cwd: PathBuf,
    pub timeout_secs: u64,
    pub check_type: CheckType,
}

/// Resultado de una verificación individual
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildResult {
    pub service_name: String,
    pub status: CheckStatus,
    pub duration_secs: f64,
    pub command_executed: String,
    pub errors: Vec<String>,      // primeros 20 errores
    pub timestamp: DateTime<Utc>,
}

/// Estado de una verificación
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum CheckStatus {
    Pass,
    Fail,
    Timeout,
}

/// Reporte consolidado del Build_Verifier
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildReport {
    pub results: Vec<BuildResult>,
    pub total_services: usize,
    pub passed: usize,
    pub failed: usize,
    pub total_duration_secs: f64,
    pub timestamp: DateTime<Utc>,
}

/// Configuración del Build_Verifier
#[derive(Debug, Clone)]
pub struct VerifierConfig {
    pub services: Vec<ServiceSpec>,
    pub max_errors_per_service: usize,  // default: 20
    pub continue_on_failure: bool,     // default: true
}
```

**Servicios verificados**: `rust-sidecar-core`, `rust-media-sidecar`, `rust-autonomous-sidecar`, `rust-prediction-sidecar`, `rust-dev-core-gateway`, `rust-shared-modules` (cargo build, 600s), `landing-next` (npm run build, 300s), `server` (tsc --noEmit, 120s).

### Componente 2: Drift_Detector

Sistema que compara documentación contra código vigente para detectar desvíos. Opera sobre cuatro fuentes de verdad: endpoints Express, schema Supabase, estado de servicios en AGENTS.md, y fechas de modificación de documentos.

```mermaid
graph TB
    subgraph "Drift_Detector"
        DD[DriftDetector::new<br/>config: DriftConfig]

        subgraph "Comparadores"
            EC[EndpointComparator<br/>server/README.md vs<br/>server/index.ts + loader.ts]
            SC[SchemaComparator<br/>docs schema vs<br/>supabase/migrations/]
            SVC[ServiceStatusComparator<br/>AGENTS.md vs disco<br/>entrypoints + puertos]
            DOC[DocAgeComparator<br/>fecha modificación vs<br/>90 días]
        end

        DD --> EC
        DD --> SC
        DD --> SVC
        DD --> DOC

        EC -->|produce| DR[DriftReport]
        SC -->|produce| DR
        SVC -->|produce| DR
        DOC -->|produce| DR
    end

    subgraph "DriftItem"
        TYPE[drift_type: DriftType]
        DOC_LOC[doc_location: String]
        CODE_LOC[code_location: String]
        RECO[recommendation: ResolutionAction]
    end

    subgraph "DriftType"
        MISSING_DOC[DocumentationAbsent<br/>existe en código, no en docs]
        OBSOLETE_DOC[DocumentationObsolete<br/>existe en docs, no en código]
        METHOD_MISMATCH[MethodDiscrepancy<br/>diferente método HTTP]
        COLUMN_MISMATCH[ColumnDivergence<br/>columna divergente]
        SERVICE_MISMATCH[ServiceStatusDivergence<br/>estado declarado vs real]
        POTENTIALLY_OBSOLETE[PotentiallyObsolete<br/>sin actualizar >90 días]
    end

    DR -->|contiene| DriftItem

    style DD fill:#00BCD4,color:#fff
    style DR fill:#9C27B0,color:#fff
    style DriftType fill:#FF9800,color:#fff
```

**Interfaz principal**:

```rust
/// Tipo de drift detectado
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum DriftType {
    DocumentationAbsent,
    DocumentationObsolete,
    MethodDiscrepancy,
    ColumnDivergence { column: String, expected_type: String, found_type: String },
    ServiceStatusDivergence,
    PotentiallyObsolete { days_since_update: u64 },
}

/// Acción de resolución recomendada
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ResolutionAction {
    UpdateDocumentation,
    UpdateCode,
    RemoveEndpoint,
    AddEndpoint,
    ArchiveDocument,
    Investigate,
}

/// Un item de drift individual
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftItem {
    pub drift_type: DriftType,
    pub doc_location: Option<String>,
    pub code_location: Option<String>,
    pub description: String,
    pub recommendation: ResolutionAction,
}

/// Reporte de drift completo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftReport {
    pub items: Vec<DriftItem>,
    pub errors: Vec<DriftError>,  // fuentes que no se pudieron parsear
    pub timestamp: DateTime<Utc>,
    pub summary: DriftSummary,
}

/// Error al procesar una fuente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftError {
    pub source_path: String,
    pub error_message: String,
}

/// Resumen del reporte
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftSummary {
    pub total_drifts: usize,
    pub by_type: HashMap<String, usize>,
}
```

**Estrategia de parsing de endpoints**: El `Drift_Detector` parsea `server/routes/loader.ts` para extraer las rutas montadas (patrones `apiV1Router.use('/path', ...)`), las compara contra los endpoints listados en `server/README.md`, y clasifica las diferencias. El parsing de `loader.ts` usa expresiones regulares sobre los patrones `apiV1Router.use('...'` y `app.use('...'` para extraer método HTTP (cuando aplica) y ruta.

### Componente 3: Technical_Debt_Register

Sistema que cataloga deuda técnica (TODOs, FIXMEs, HACKs, `#[allow(unused)]`, archivos stray), la clasifica por prioridad y rastrea su resolución entre escaneos. Reutiliza el motor DIANA existente en `rust-shared-modules/src/diana/` como núcleo de escaneo y clasificación.

```mermaid
graph TB
    subgraph "Technical_Debt_Register"
        TDR[TechDebtRegister::new<br/>config: RegisterConfig]

        subgraph "Núcleo DIANA (existente)"
            SCANNER[DebtScanner<br/>scan_directory / scan_content]
            CLASSIFIER[DebtClassifier<br/>classify_batch]
            PRIORITIZER[DebtPrioritizer<br/>prioritize + summarize]
        end

        subgraph "Extensiones nuevas"
            STRAY[StrayFileScanner<br/>archivos .pdb .exe .log<br/>test-*.* nul]
            UNUSED[UnusedAttrScanner<br/>#[allow(unused)] en Rust]
            RESOLVER[DebtResolver<br/>diff entre escaneos<br/>marca resueltos]
            PRIORITY[PriorityClassifier<br/>por nombre de archivo]
        end

        TDR --> SCANNER
        TDR --> STRAY
        TDR --> UNUSED
        SCANNER --> CLASSIFIER
        CLASSIFIER --> PRIORITIZER
        PRIORITIZER --> PRIORITY
        TDR --> RESOLVER
    end

    subgraph "DebtEntry"
        PATH[file_path: String]
        LINE[line_number: u32]
        MARKER[marker_type: DebtType]
        TEXT[comment_text: String]
        SEVERITY[severity: DebtSeverity]
        PRIORITY_LEVEL[priority: Priority]
        STATUS[status: DebtStatus]
        RESOLVED_AT[resolved_at: Option DateTime]
        COMMIT_HASH[resolution_commit: Option String]
    end

    subgraph "Priority Levels"
        CRITICAL[CRÍTICA<br/>main.rs, central_nervous_system.rs, executor.rs]
        HIGH[ALTA<br/>security, crypto, auth en el nombre]
        MEDIUM[MEDIA<br/>otros archivos fuente]
        LOW[BAJA<br/>tests, ejemplos]
    end

    TDR -->|produce| DebtEntry
    PRIORITY --> CRITICAL
    PRIORITY --> HIGH
    PRIORITY --> MEDIUM
    PRIORITY --> LOW

    style TDR fill:#F44336,color:#fff
    style SCANNER fill:#FF9800,color:#fff
    style RESOLVER fill:#4CAF50,color:#fff
```

**Interfaz principal**:

```rust
/// Niveles de prioridad asignados por nombre de archivo
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Priority {
    Critica,
    Alta,
    Media,
    Baja,
}

/// Estado de un item de deuda
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DebtStatus {
    Open,
    Resolved,
}

/// Entrada del registro de deuda técnica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtEntry {
    pub file_path: String,
    pub line_number: u32,
    pub marker_type: DebtType,        // reutiliza DIANA's DebtType
    pub comment_text: String,
    pub severity: DebtSeverity,       // reutiliza DIANA's DebtSeverity
    pub priority: Priority,
    pub status: DebtStatus,
    pub first_seen: DateTime<Utc>,
    pub resolved_at: Option<DateTime<Utc>>,
    pub resolution_commit: Option<String>,
}

/// Item de atención para módulos críticos con >5 TODOs
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CriticalModuleAlert {
    pub module_name: String,
    pub todo_count: u32,
}

/// Reporte completo del registro
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtRegisterReport {
    pub entries: Vec<DebtEntry>,
    pub stray_files: Vec<StrayFileEntry>,
    pub critical_alerts: Vec<CriticalModuleAlert>,
    pub summary: DebtMetricsSummary,  // reutiliza DIANA
    pub scan_timestamp: DateTime<Utc>,
}

/// Archivo stray detectado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrayFileEntry {
    pub file_path: String,
    pub pattern_matched: String,
    pub in_version_control: bool,
    pub deletion_commit: Option<String>,
}

/// Configuración del registro
#[derive(Debug, Clone)]
pub struct RegisterConfig {
    pub scan_extensions: Vec<String>,           // .rs, .ts, .tsx, .py
    pub stray_patterns: Vec<StrayPattern>,
    pub critical_module_names: Vec<String>,     // main.rs, central_nervous_system.rs, executor.rs
    pub high_priority_keywords: Vec<String>,    // security, crypto, auth
    pub critical_todo_threshold: u32,           // 5
}

/// Patrón de archivo stray
#[derive(Debug, Clone)]
pub struct StrayPattern {
    pub pattern: String,  // glob: *.pdb, *.exe, *.log, test-*.txt, nul
    pub description: String,
}
```

**Integración con DIANA**: El `DebtScanner` de DIANA ya implementa `scan_directory` y `scan_content` que detectan TODO, FIXME, HACK, BUG, XXX, Deprecated, unwrap, unsafe, y otros patrones. El `Technical_Debt_Register` extiende DIANA con: (1) `StrayFileScanner` para archivos en la raíz, (2) `PriorityClassifier` que mapea nombres de archivo a niveles de prioridad según Req 10.5, (3) `DebtResolver` que compara dos escaneos para marcar items resueltos, y (4) `CriticalModuleAlert` para módulos críticos con >5 TODOs.

### Componente 4: Excellence_Standard (Quality Gate)

Sistema que orquesta todas las verificaciones (Type_Check, Lint_Check, Cargo_Build, Cargo_Test) en una sola invocación, con timeout total de 1800 segundos, bloqueando integración si cualquier verificación falla.

```mermaid
graph TB
    subgraph "Excellence_Standard (Quality Gate)"
        ES[ExcellenceStandard::new<br/>config: ExcellenceConfig]
        GATE[run_quality_gate<br/>-> ExcellenceReport]

        subgraph "Verificaciones por tipo de servicio"
            RUST_CHECKS[Rust Services<br/>Cargo_Build + Cargo_Test]
            TS_CHECKS[TypeScript Services<br/>Type_Check + Lint_Check + Vitest]
            PY_CHECKS[Python Services<br/>Pytest]
        end

        ES --> RUST_CHECKS
        ES --> TS_CHECKS
        ES --> PY_CHECKS

        RUST_CHECKS -->|max 300s c/u| BV2[Build_Verifier]
        TS_CHECKS -->|max 300s c/u| TC2[tsc + eslint + vitest]
        PY_CHECKS -->|max 300s| PY2[pytest runner]

        BV2 --> RESULTS
        TC2 --> RESULTS
        PY2 --> RESULTS
    end

    subgraph "ExcellenceReport"
        CHECKS[checks: Vec CheckResult]
        SUMMARY[summary: total, passed, failed]
        BLOCKED[blocked: bool]
        DURATION[total_duration_secs: f64]
        TIMEOUT_REACHED[timeout_reached: bool]
    end

    subgraph "CheckResult"
        SVC[service_name: String]
        CHK_TYPE[check_type: CheckType]
        STATUS2[status: CheckStatus]
        DUR[duration_secs: f64]
        ERR2[errors: Vec String]
    end

    GATE -->|genera| ExcellenceReport
    RESULTS --> ExcellenceReport

    GATE -->|timeout 1800s| KILL[detener y marcar<br/>TIMEOUT no finalizadas]

    style ES fill:#9C27B0,color:#fff
    style GATE fill:#4CAF50,color:#fff
    style KILL fill:#f44336,color:#fff
```

**Interfaz principal**:

```rust
/// Resultado de una verificación individual del quality gate
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckResult {
    pub service_name: String,
    pub check_type: CheckType,
    pub status: CheckStatus,
    pub duration_secs: f64,
    pub errors: Vec<String>,
}

/// Reporte del Excellence_Standard
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExcellenceReport {
    pub checks: Vec<CheckResult>,
    pub summary: ExcellenceSummary,
    pub blocked: bool,
    pub total_duration_secs: f64,
    pub timeout_reached: bool,
    pub timestamp: DateTime<Utc>,
}

/// Resumen del quality gate
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExcellenceSummary {
    pub total_checks: usize,
    pub passed: usize,
    pub failed: usize,  // incluye TIMEOUT
}

/// Configuración del quality gate
#[derive(Debug, Clone)]
pub struct ExcellenceConfig {
    pub services: Vec<ServiceSpec>,
    pub max_time_per_check_secs: u64,   // 300
    pub max_total_time_secs: u64,        // 1800
}
```

### Componente 5: Meta-Orchestrator Integration

El `Meta-Orchestrator` ya define el trait `OrchestratorPlugin` con métodos `plugin_name`, `plugin_type`, `initialize`, `execute`, `get_state`, `health_check`. El diseño integra este sistema en `rust-sidecar-core` y asegura que ningún orquestador individual se instancie fuera del `Meta-Orchestrator`.

```rust
// Trait existente en meta_orchestrator.rs — se reutiliza sin modificaciones
#[async_trait::async_trait]
pub trait OrchestratorPlugin: Send + Sync {
    fn plugin_name(&self) -> &str;
    fn plugin_type(&self) -> OrchestratorPluginType;
    async fn initialize(&mut self) -> MetaOrchestratorResult<()>;
    async fn execute(&self, action: &str, payload: serde_json::Value)
        -> MetaOrchestratorResult<serde_json::Value>;
    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value>;
    async fn health_check(&self) -> MetaOrchestratorResult<bool>;
}

// MetaOrchestrator central
pub struct MetaOrchestrator {
    plugins: Vec<Box<dyn OrchestratorPlugin>>,  // orden de registro = prioridad
}

impl MetaOrchestrator {
    pub fn new() -> Self { Self { plugins: Vec::new() } }

    pub fn register(&mut self, plugin: Box<dyn OrchestratorPlugin>) { ... }

    pub async fn dispatch(&self, request: &MetaOrchestratorRequest)
        -> MetaOrchestratorResult<MetaOrchestratorResponse>
    {
        // 1. Buscar primer plugin con plugin_type coincidente
        // 2. Si no hay match -> PluginNotFound
        // 3. Si hay match -> ejecutar y propagar error sin continuar
    }
}
```

**Integración en `rust-sidecar-core/src/main.rs`**:

```rust
// En la inicialización del servicio
let mut meta_orchestrator = MetaOrchestrator::new();
meta_orchestrator.register(Box::new(UserFlowPlugin::new(...)));
meta_orchestrator.register(Box::new(ExtraordinaryPlugin::new(...)));
meta_orchestrator.register(Box::new(AiPlugin::new(...)));
meta_orchestrator.register(Box::new(NuclearPlugin::new(...)));
meta_orchestrator.register(Box::new(BiologicalRecoveryPlugin::new(...)));
```

### Componente 6: Naming Convention Guide

Documento que define reglas estandarizadas para nombrar módulos, structs, funciones y archivos. Se implementa como un documento de referencia + reglas lint ejecutables.

**Reglas definidas**:

| Alcance                | Regla                    | Ejemplo                                      |
| ---------------------- | ------------------------ | -------------------------------------------- |
| Motores de predicción  | Sufijo `Predictor`       | `TimingPredictor`, `FatiguePredictor`        |
| Motores generales      | Sufijo `Engine`          | `IntelligenceEngine`, `MarketResearchEngine` |
| Constructores          | `new`                    | `PredictionEngine::new()`                    |
| Ejecución              | `execute`                | `engine.execute(...)`                        |
| Obtención              | `get_x`                  | `get_metrics()`                              |
| Actualización          | `set_x`                  | `set_thresholds()`                           |
| Eliminación            | `remove_x`               | `remove_plugin()`                            |
| Directorios de sidecar | `rust-{dominio}-sidecar` | `rust-media-sidecar`                         |
| Módulos Rust           | `snake_case`             | `co2_tracker`, `crypto_envelope`             |
| Archivos TypeScript    | `kebab-case`             | `device-rules.ts`, `carbon-log.ts`           |
| Archivos Python        | `snake_case`             | `inactive_rewards.py`                        |

**Implementación del lint**: Las reglas se codifican como reglas ESLint personalizadas para TypeScript y como un script de validación Rust para módulos Rust. El `Lint_Check` del `Excellence_Standard` ejecuta estas reglas y reporta violaciones con el nombre encontrado y el esperado.

## Data Models

### Modelo de Datos: Technical Debt Register

```mermaid
erDiagram
    DebtEntry ||--|| DebtType : has
    DebtEntry ||--|| DebtSeverity : has
    DebtEntry ||--|| Priority : has
    DebtEntry ||--|| DebtStatus : has
    DebtEntry ||--o| DateTime : "resolved_at"
    DebtEntry ||--o| String : "resolution_commit"

    DebtRegisterReport ||--|{ DebtEntry : contains
    DebtRegisterReport ||--|{ StrayFileEntry : contains
    DebtRegisterReport ||--|{ CriticalModuleAlert : contains
    DebtRegisterReport ||--|| DebtMetricsSummary : has

    StrayFileEntry ||--o| String : "deletion_commit"

    DebtEntry {
        string file_path PK
        u32 line_number
        DebtType marker_type
        string comment_text
        DebtSeverity severity
        Priority priority
        DebtStatus status
        DateTime first_seen
        DateTime resolved_at
        string resolution_commit
    }

    StrayFileEntry {
        string file_path PK
        string pattern_matched
        bool in_version_control
        string deletion_commit
    }

    CriticalModuleAlert {
        string module_name PK
        u32 todo_count
    }

    DebtMetricsSummary {
        u32 critical_count
        u32 high_count
        u32 medium_count
        u32 low_count
        u32 total_items
    }
```

### Modelo de Datos: Drift Detection

```mermaid
erDiagram
    DriftReport ||--|{ DriftItem : contains
    DriftReport ||--|{ DriftError : contains
    DriftReport ||--|| DriftSummary : has

    DriftItem ||--|| DriftType : has
    DriftItem ||--|| ResolutionAction : has
    DriftItem ||--o| String : "doc_location"
    DriftItem ||--o| String : "code_location"

    DriftItem {
        DriftType drift_type
        string doc_location
        string code_location
        string description
        ResolutionAction recommendation
    }

    DriftError {
        string source_path
        string error_message
    }

    DriftSummary {
        usize total_drifts
        map by_type
    }
```

### Modelo de Datos: Build Verification

```mermaid
erDiagram
    BuildReport ||--|{ BuildResult : contains
    BuildReport ||--|| BuildSummary : has

    BuildResult ||--|| CheckStatus : has
    BuildResult ||--|| CheckType : "implicit via ServiceSpec"

    ServiceSpec ||--|| CheckType : has

    BuildResult {
        string service_name
        CheckStatus status
        f64 duration_secs
        string command_executed
        string_array errors
        DateTime timestamp
    }

    ServiceSpec {
        string name
        string command
        PathBuf cwd
        u64 timeout_secs
        CheckType check_type
    }

    BuildSummary {
        usize total_services
        usize passed
        usize failed
        f64 total_duration_secs
    }
```

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

Las siguientes propiedades cubren la lógica de validación, escaneo, comparación y orquestación de los componentes del sistema. Las verificaciones de build/test externas (cargo build, npm test, pytest) se prueban como tests de integración con 1-3 ejemplos, no como propiedades, ya que su comportamiento no varía significativamente con el input.

### Property 1: Workspace member exhaustiveness

_For any_ set of sidecar directories that exist on disk, the workspace consolidation validator SHALL include all of them as members in the `Cargo.toml` root file and confirm each member references shared dependencies via `workspace = true`.

**Validates: Requirements 1.1, 1.6**

### Property 2: Dependency version unification

_For any_ pair of workspace members that declare the same shared dependency, the dependency resolver SHALL resolve both to the single version defined in `[workspace.dependencies]`, producing a dependency graph with exactly one version per shared dependency.

**Validates: Requirements 1.3, 1.4, 11.4, 11.5**

### Property 3: Deprecated modules removed and unimported

_For any_ deprecated module name (prediction_engine, domain_prediction_engines, multi_domain_prediction_engine, prediction_learning, prediction_metrics, prediction_orchestrator, prediction_optimizer, hybrid_rag, hybrid_rag_metrics, hybrid_rag_prompts, knowledge_ingester, knowledge_synthesizer, local_knowledge, universal_knowledge_graph), the removal validator SHALL confirm the source file does not exist and no import statement references it across the entire codebase.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

### Property 4: Fusion engine single source of truth

_For any_ fusion engine name (DPG, RDF, EPS, CAG, QuantumSimulator), the deduplication validator SHALL confirm the source file exists only in `rust-shared-modules/src/fusion/` and that no sidecar contains a duplicate source file with the same module name.

**Validates: Requirements 3.1, 3.3, 3.6**

### Property 5: Fusion engine import from shared modules

_For any_ sidecar source file that references a fusion engine type, the import validator SHALL confirm the file uses `use rust_shared_modules::fusion::` rather than a local module declaration.

**Validates: Requirements 3.2**

### Property 6: Canonical fusion engine feature completeness

_For any_ public function in the `rust-media-sidecar` fusion engine version, the canonical version in `rust-shared-modules` SHALL have a corresponding function with equivalent or broader capabilities, including Neumann boundary condition handling.

**Validates: Requirements 3.5**

### Property 7: Shared module import from all sidecars

_For any_ sidecar source file implementing CO2, cryptography, intelligence, knowledge, LLM, prediction, or web search functionality, the import validator SHALL confirm it uses `use rust_shared_modules::` instead of a local reimplementation.

**Validates: Requirements 4.2, 4.5**

### Property 8: Shared module import counting

_For any_ set of source files in a sidecar, the import counter SHALL return the correct number of `use rust_shared_modules` statements, grouped by sidecar name.

**Validates: Requirements 4.3**

### Property 9: Meta-Orchestrator dispatch by plugin_type

_For any_ `MetaOrchestratorRequest` with a `plugin_type` field, the dispatch function SHALL select the first registered plugin whose `plugin_type()` matches the request's `plugin_type`, and if no plugin matches, SHALL return a `PluginNotFound` error.

**Validates: Requirements 5.2, 5.5, 5.6**

### Property 10: Meta-Orchestrator error propagation

_For any_ plugin that returns an error during execution, the Meta-Orchestrator SHALL propagate the error to the caller and SHALL NOT invoke subsequent plugins.

**Validates: Requirements 5.7**

### Property 11: Orchestrator instantiation only via Meta-Orchestrator

_For any_ source file outside the `meta_orchestrator` module, the instantiation validator SHALL confirm no independent instantiation of `UserFlowPlugin`, `ExtraordinaryPlugin`, `AiPlugin`, `NuclearPlugin`, or `BiologicalRecoveryPlugin` exists, and each of the 5 plugins implements the `OrchestratorPlugin` trait.

**Validates: Requirements 5.1, 5.4**

### Property 12: Naming convention guide completeness

_For the_ naming convention guide document, the content validator SHALL confirm it defines the `Predictor` suffix for prediction engines, the `Engine` suffix for general engines, the `new`/`execute`/`get_x`/`set_x`/`remove_x` method names, and conventions for Rust modules, TypeScript files, Python files, and sidecar directories.

**Validates: Requirements 6.1, 6.2, 6.4**

### Property 13: Naming linter flags violations

_For any_ identifier (module name, function name, file name, directory name) that violates the naming convention guide, the naming linter SHALL emit a warning that includes the found name and the expected name.

**Validates: Requirements 6.3**

### Property 14: Build verifier runs all services and continues on failure

_For any_ list of service specifications, the build verifier SHALL invoke the build command for each service, and if a service fails or times out, SHALL report the service name, command, and errors, and SHALL continue verifying remaining services, producing a report with PASS/FAIL status and execution time per service.

**Validates: Requirements 1.5, 7.4, 7.5, 7.6**

### Property 15: Test execution serialization

_For any_ set of cargo test invocations that compile binaries, the test runner SHALL execute them serially with a single cargo process at a time, such that no two cargo test processes run concurrently.

**Validates: Requirements 8.5**

### Property 16: Test result reporting

_For any_ failed test result, the test report SHALL include the test name, the file where it is located, and the error message, and for any service the report SHALL include the total number of tests executed and the number of tests that passed.

**Validates: Requirements 8.6, 8.7**

### Property 17: Endpoint drift detection with classification

_For any_ pair of (documented endpoints from `server/README.md`, mounted routes from `server/index.ts` and `loader.ts`), the drift detector SHALL report endpoints present in code but not in docs as "documentación ausente", endpoints present in docs but not in code as "documentación obsoleta", and endpoints present in both but with different HTTP methods as "discrepancia de método".

**Validates: Requirements 9.1, 9.2, 9.3, 9.7**

### Property 18: Schema drift detection

_For any_ pair of (documented `devices_unified` schema, migration-applied schema from `supabase/migrations/`), the drift detector SHALL report columns that diverge in name, data type, or nullability.

**Validates: Requirements 9.4**

### Property 19: Service status drift detection

_For any_ service declared in `AGENTS.md` with a declared state, the drift detector SHALL verify the entrypoint file exists on disk, the port is declared, and report discrepancies as service status divergence.

**Validates: Requirements 9.5**

### Property 20: Drift detector error resilience

_For any_ source file that does not exist or cannot be parsed, the drift detector SHALL report the error for that source, omit it from comparison, and continue processing remaining sources.

**Validates: Requirements 9.8**

### Property 21: Debt marker scanning completeness

_For any_ source file content (Rust, TypeScript, Python), the debt scanner SHALL return all TODO, FIXME, HACK, and XXX markers with the file path, line number, marker type, and comment text, and SHALL return all `#[allow(unused)]` attributes with the file path and line number.

**Validates: Requirements 10.1, 10.2**

### Property 22: Stray file detection

_For any_ directory listing of the repository root, the stray file scanner SHALL return all files matching stray patterns (`.pdb`, `.exe`, `.log`, `test-*.txt`, `test-*.js`, `test-*.cjs`, `test-*.json`, `test-*.html`, `nul`) that are not registered in version control.

**Validates: Requirements 10.3, 12.1, 12.2**

### Property 23: Debt resolution tracking

_For any_ pair of (previous scan results, current scan results), the debt resolver SHALL mark items present in the previous scan but absent in the current scan as resolved, with the resolution date and commit hash.

**Validates: Requirements 10.4**

### Property 24: Priority classification by filename

_For any_ file path, the priority classifier SHALL assign CRÍTICA for `main.rs`, `central_nervous_system.rs`, `executor.rs`; ALTA for files with `security`, `crypto`, or `auth` in the name; MEDIA for other source files; BAJA for test or example files, and if a critical module has more than 5 TODOs, SHALL add it to the attention list.

**Validates: Requirements 10.5, 10.6**

### Property 25: Configuration consolidation validation

_For the_ repository root, the config validator SHALL confirm exactly one `.env.example` exists with no values, the documentation lists supported deployment environments with per-environment overrides, and canonical Dockerfiles are specified per service.

**Validates: Requirements 11.1, 11.2, 11.3**

### Property 26: Backup directory cleanup on build pass

_For any_ set of directories matching `landing-next_backup_*` in the repository root, when the `landing-next` build verifier passes, the cleanup function SHALL remove those directories, and the debt register SHALL create an entry for each deleted directory with its path and deletion commit reference.

**Validates: Requirements 12.3, 12.5**

### Property 27: Untested module detection

_For any_ sidecar source tree and its test files, the coverage analyzer SHALL map test functions to source modules and report the count of modules with at least one test and the count of modules without tests.

**Validates: Requirements 13.3, 13.4**

### Property 28: Critical module coverage classification

_For any_ critical module (auth, devices, payments, storage), the coverage classifier SHALL mark it as `sin-cobertura-critica` if it has no unit tests, and SHALL mark it as `cobertura-insuficiente` if it has tests but line coverage is below 80%.

**Validates: Requirements 13.2, 13.5, 13.6**

### Property 29: Single status document and archival by age

_For the_ `docs/` directory, the documentation validator SHALL confirm exactly one current-status document exists, and for any document with modification date exceeding 90 days, the archiver SHALL move it to `docs/archive/` with an ISO 8601 date prefix.

**Validates: Requirements 14.1, 14.3, 14.4**

### Property 30: Quality gate check invocation and blocking

_For any_ service in the monorepo, the quality gate SHALL invoke the applicable checks (Cargo_Build and Cargo_Test for Rust services, Type_Check and Lint_Check for TypeScript services, Pytest for Python services) with a maximum of 300 seconds per check, and if any check results in FAIL or TIMEOUT, the gate SHALL block integration.

**Validates: Requirements 15.1, 15.2**

### Property 31: Quality gate report and total timeout

_For any_ execution of the quality gate, the report SHALL include a consolidated summary with total checks, passed, and failed counts (TIMEOUT counted as failed), and if the total execution exceeds 1800 seconds, the gate SHALL stop and mark all unfinished checks as TIMEOUT.

**Validates: Requirements 15.3, 15.4, 15.5, 15.6**

## Error Handling

### Estrategia General

Cada componente del sistema sigue un patrón consistente de manejo de errores:

1. **Errores recuperables**: Se reportan y se continúa el procesamiento. Aplica a Build_Verifier (un servicio falla → continuar con el resto), Drift_Detector (una fuente no se puede parsear → omitir y continuar), y Technical_Debt_Register (un archivo no se puede leer → omitir y continuar).

2. **Errores fatales**: Se propagan al llamador inmediatamente. Aplica a Meta-Orchestrator (un plugin falla → propagar error sin continuar con el siguiente plugin).

3. **Timeouts**: Se marcan como `TIMEOUT` en el reporte, no como `FAIL`, para distinguir la causa. Aplica a Build_Verifier y Excellence_Standard.

### Errores por Componente

**Build_Verifier**:

- Servicio no compila: `CheckStatus::Fail` con los primeros 20 errores de compilación.
- Servicio excede timeout: `CheckStatus::Timeout` sin errores (el proceso se terminó forzosamente).
- Directorio del servicio no existe: `CheckStatus::Fail` con error "directory not found".
- Verificación completa: produce `BuildReport` con todos los resultados, sin detenerse en el primer fallo.

**Drift_Detector**:

- Archivo fuente no existe: añade `DriftError` al reporte, omite esa fuente, continúa con las restantes.
- Archivo no se puede parsear (sintaxis inválida): añade `DriftError`, continúa.
- Migración SQL no se puede parsear: añade `DriftError`, omite esa migración.
- Sin drifts detectados: produce `DriftReport` con `items: []` y `summary.total_drifts: 0`.

**Technical_Debt_Register**:

- Archivo no se puede leer (permisos): omite el archivo, continúa el escaneo.
- Escaneo anterior no disponible para diff: produce reporte sin items resueltos.
- Módulo crítico con >5 TODOs: añade `CriticalModuleAlert` al reporte.

**Meta-Orchestrator**:

- `PluginNotFound`: el `plugin_type` de la solicitud no coincide con ningún plugin registrado.
- `PluginExecutionFailed`: el plugin seleccionado retornó error durante `execute`. Se propaga sin invocar plugins siguientes.
- `InvalidRequest`: el payload no corresponde al action solicitado.

**Excellence_Standard**:

- Verificación individual FAIL o TIMEOUT: marca `blocked: true` en el reporte.
- Timeout total (1800s) excedido: detiene ejecución, marca checks no finalizados como TIMEOUT, `timeout_reached: true`.

## Testing Strategy

### Enfoque Dual: Unit Tests + Property-Based Tests

El testing combina tests unitarios (ejemplos específicos, edge cases, condiciones de error) con property-based tests (propiedades universales que deben cumplirse para todos los inputs válidos).

### Property-Based Testing

PBT es apropiado para este feature porque los componentes centrales — Drift_Detector, Technical_Debt_Register, Meta-Orchestrator dispatch, Build_Verifier logic, naming linter, priority classifier — son funciones puras o tienen comportamiento claro de input/output que varía significativamente con el input.

**Librería PBT para Rust**: `proptest` (ya listado en `rust-sidecar-core` dev-dependencies). Mínimo 100 iteraciones por test.

**Librería PBT para TypeScript**: `fast-check` (añadir como dev-dependency en `landing-next` o `server`). Mínimo 100 iteraciones por test.

**Tests PBT por componente**:

| Componente                   | Property #     | Test (Rust proptest)                                                 |
| ---------------------------- | -------------- | -------------------------------------------------------------------- |
| Workspace Validator          | 1, 2           | `proptest` con random subsets de sidecars y deps                     |
| Deprecated Module Validator  | 3              | `proptest` con random deprecated module names                        |
| Fusion Engine Dedup          | 4, 5, 6        | `proptest` con random fusion engine names                            |
| Shared Module Import Checker | 7, 8           | `proptest` con random source files y import statements               |
| Meta-Orchestrator            | 9, 10, 11      | `proptest` con random registration orders y request plugin_types     |
| Naming Linter                | 12, 13         | `proptest` con random identifiers                                    |
| Build Verifier               | 14             | `proptest` con random service lists y mock build results             |
| Test Runner                  | 15, 16         | `proptest` con random test result sets                               |
| Drift Detector               | 17, 18, 19, 20 | `proptest` con random endpoint sets, schema columns, service states  |
| Debt Register                | 21, 22, 23, 24 | `proptest` con random source content, directory listings, scan diffs |
| Config Validator             | 25             | `proptest` con random .env file configurations                       |
| Repo Cleanup                 | 26             | `proptest` con random backup directory sets                          |
| Coverage Analyzer            | 27, 28         | `proptest` con random module/test mappings                           |
| Doc Validator                | 29             | `proptest` con random document modification dates                    |
| Excellence Standard          | 30, 31         | `proptest` con random service/check configurations                   |

**Tag format**: Cada test PBT incluye un comentario `// Feature: code-excellence-consistency, Property {number}: {property_text}`.

### Unit Tests

Tests unitarios cubren ejemplos específicos y edge cases:

- **Workspace consolidation**: Test con el conjunto exacto de sidecars actuales del repo, verificando que el `Cargo.toml` resultante contiene los 9 miembros esperados.
- **Deprecated module removal**: Test con cada uno de los 16 módulos deprecated listados en el análisis, verificando que el validador los detecta correctamente.
- **Meta-Orchestrator dispatch**: Test con los 5 plugins específicos (UserFlow, Extraordinary, Ai, Nuclear, BiologicalRecovery), verificando que cada uno despacha correctamente.
- **Drift detector**: Test con un README.md de ejemplo y un loader.ts de ejemplo, verificando la clasificación de drifts.
- **Priority classifier**: Test con los nombres de archivo específicos del repo (`main.rs`, `central_nervous_system.rs`, `executor.rs`, `security_sentry.rs`, `crypto_envelope.rs`, `auth.rs`, archivos de test).

### Integration Tests

Tests de integración ejecutan herramientas externas una vez (no PBT):

| Verificación                  | Comando                       | Timeout | Iteraciones    |
| ----------------------------- | ----------------------------- | ------- | -------------- |
| Cargo build por servicio      | `cargo build` en cada sidecar | 600s    | 1 por servicio |
| npm build landing-next        | `npm run build`               | 300s    | 1              |
| tsc type-check server         | `tsc --noEmit`                | 120s    | 1              |
| Cargo test por sidecar        | `cargo test` en cada sidecar  | —       | 1 por servicio |
| Vitest raíz                   | `npm test`                    | —       | 1              |
| Vitest landing-next           | `npm test` en `landing-next`  | —       | 1              |
| Pytest device-agent           | `pytest` en `device-agent`    | —       | 1              |
| Cargo doc rust-shared-modules | `cargo doc`                   | —       | 1              |

### Smoke Tests

- Meta-Orchestrator integrado en `main.rs` de `rust-sidecar-core`.
- Commits de eliminación registran archivo y motivo.

### Cobertura

- **Mínimo 80%** para módulos críticos: auth, devices, payments, storage.
- Los reportes de cobertura se generan con `vitest --coverage` para TypeScript y `cargo tarpaulin` (o `cargo test` con coverage) para Rust.
- El `Excellence_Standard` reporta módulos sin-cobertura-critica y cobertura-insuficiente.

## Design Decisions and Rationales

### Decisión 1: `rust-sidecar` original se excluye del workspace objetivo

**Razón**: El `rust-sidecar` original tiene 306 archivos, está INACTIVO (timeout), y su reemplazo es `rust-sidecar-core`. Incluirlo como miembro del workspace generaría conflictos de compilación (símbolos duplicados, dependencias circulares con `rust-shared-modules` que extrae código de él).

**Alternativa considerada**: Incluirlo y refactorizar progresivamente. Rechazada por el riesgo de romper el workspace entero durante la refactorización.

### Decisión 2: Reutilizar DIANA como núcleo del Technical_Debt_Register

**Razón**: DIANA (`rust-shared-modules/src/diana/`) ya implementa `DebtScanner`, `DebtClassifier`, `DebtPrioritizer`, y `RemediationEngine` con capacidades de escaneo multi-lenguaje (Rust, TS, Python, SQL), clasificación de severidad y generación de parches. Reutilizarlo evita duplicar ~800 líneas de código de escaneo ya probado.

**Alternativa considerada**: Implementar un escáner desde cero. Rechazada por duplicación innecesaria.

### Decisión 3: Meta-Orchestrator se migra a `rust-sidecar-core`, no a `rust-shared-modules`

**Razón**: El `Meta-Orchestrator` orquesta plugins que dependen de módulos específicos del sidecar (nuclear, biological, AI). Moverlo a `rust-shared-modules` crearía dependencias circulares. El `rust-sidecar-core` es el punto de integración natural donde se instancian los 5 superpoderes y módulos core.

**Alternativa considerada**: Crear un crate `rust-orchestrator` separado. Rechazada por añadir complejidad innecesaria al workspace.

### Decisión 4: Fusion Engines canónicos en `rust-shared-modules`, no en `rust-sidecar`

**Razón**: `rust-shared-modules/src/fusion/` ya contiene `dpg_engine.rs`, `rdf_engine.rs`, `eps_engine.rs`, `cag_engine.rs`. El `rust-media-sidecar` ya los re-exporta via `pub use rust_shared_modules::fusion::`. Falta eliminar los duplicados en `rust-media-sidecar/src/modules/fusion/` y asegurar que `rust-sidecar` también los importe desde `rust-shared-modules`.

### Decisión 5: Drift_Detector se implementa como script CLI, no como servicio

**Razón**: El drift detection es una operación de análisis puntual, no un servicio en vivo. Se ejecuta on-demand o en CI. Implementarlo como un binario CLI (`rust-shared-modules/src/bin/drift-detector.rs` o un script TypeScript en `scripts/`) es más simple y mantiene la arquitectura limpia.

### Decisión 6: Excellence_Standard se implementa como script orchestration

**Razón**: El quality gate orquesta verificaciones existentes (cargo build, tsc, eslint, vitest, pytest). No necesita ser un servicio Rust; puede ser un script PowerShell/Bash o un script Node.js que invoca los comandos y recolecta resultados. Esto facilita su integración en CI/CD pipelines.

### Decisión 7: PBT con `proptest` para Rust y `fast-check` para TypeScript

**Razón**: `proptest` ya está en `rust-sidecar-core` dev-dependencies y es la librería PBT estándar para Rust. `fast-check` es la librería PBT estándar para TypeScript/JavaScript con buena integración con Vitest.
