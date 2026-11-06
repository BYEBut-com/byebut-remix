# Implementation Plan: Code Excellence & Consistency

## Overview

Este plan convierte el diseño de excelencia y consistencia del codebase en una serie de tareas de implementación incrementales. El codebase de ByeBut Remix es un monorepo fullstack (Next.js 16.3 + Express + múltiples sidecars Rust + Python device-agent) con problemas críticos de fragmentación: 8 sidecars Rust sin integración de workspace, 16 módulos deprecated aún importados, Fusion Engines duplicados, 19 orquestadores sin coordinación central, y `rust-shared-modules` sin uso desde los sidecars.

El plan se organiza en tres capas que reflejan el diseño:

1. **Capa de Consolidación Arquitectónica** (Tasks 1-5): Workspace de Cargo, eliminación de deprecated, deduplicación de Fusion Engines, integración de shared modules, Meta-Orchestrator.
2. **Capa de Verificación y Automatización** (Tasks 7-12): Build_Verifier, Drift_Detector, Technical_Debt_Register, Excellence_Standard, verificación de tests, estándares de cobertura.
3. **Capa de Estándares y Limpieza** (Tasks 14-17): Naming conventions, consolidación de configuración, limpieza del repositorio, consolidación de documentación.

Cada tarea referencia requisitos específicos del `requirements.md` y propiedades de correctness del `design.md`. Los tests property-based (marcados con `*`) usan `proptest` para Rust y `fast-check` para TypeScript, con mínimo 100 iteraciones por test.

## Tasks

- [ ] 1. Consolidar Workspace de Cargo
  - [ ] 1.1 Modificar Cargo.toml raíz para incluir todos los sidecars como miembros del workspace y eliminar la sección `exclude`
    - Editar `Cargo.toml` raíz: agregar `rust-sidecar-core`, `rust-media-sidecar`, `rust-autonomous-sidecar`, `rust-prediction-sidecar`, `rust-dev-core-gateway`, `rust-game-dev-sidecar` a la lista `members`
    - Eliminar la sección `exclude` completa del `Cargo.toml` raíz
    - Mantener miembros existentes (`rust-shared-modules`, `rust-intelligent-cache`, `crates/byebut-chain-node`, `ai_predictor`)
    - _Requirements: 1.1_

  - [ ] 1.2 Eliminar la declaración `[workspace]` independiente de `rust-sidecar-core/Cargo.toml`
    - Remover el bloque `[workspace]` de `rust-sidecar-core/Cargo.toml` que actualmente declara su propio workspace y bloquea la integración con el workspace raíz
    - Verificar que `rust-sidecar-core` compila como miembro del workspace raíz tras el cambio
    - _Requirements: 1.1_

  - [ ] 1.3 Centralizar dependencias compartidas en la sección `[workspace.dependencies]` del Cargo.toml raíz con una única versión por dependencia
    - Declarar en `[workspace.dependencies]`: tokio, serde, serde_json, chrono, uuid, tracing, tracing-subscriber, regex, walkdir, async-trait, actix-web, reqwest con versiones unificadas
    - Unificar Tokio a 1.42 (versión más reciente usada actualmente), serde a 1.0, actix-web a 4.9, reqwest a 0.12
    - _Requirements: 1.3, 11.4_

  - [ ] 1.4 Actualizar los `Cargo.toml` individuales de cada sidecar para referenciar dependencias compartidas con `workspace = true`
    - En cada sidecar (`rust-sidecar-core`, `rust-media-sidecar`, `rust-autonomous-sidecar`, `rust-prediction-sidecar`, `rust-dev-core-gateway`): reemplazar versiones explícitas de dependencias compartidas por `workspace = true`
    - Ejemplo: `tokio = { workspace = true }` en lugar de `tokio = "1.42"`
    - Verificar que `cargo build` desde la raíz del workspace completa con exit code 0
    - _Requirements: 1.6, 11.5_

  - [ ]* 1.5 Write property test for workspace member exhaustiveness
    - **Property 1: Workspace member exhaustiveness**
    - **Validates: Requirements 1.1, 1.6**
    - Usar `proptest` con subsets aleatorios de directorios de sidecar: para cualquier conjunto de sidecars que existan en disco, el validador confirma que todos aparecen como miembros en el `Cargo.toml` raíz y referencian dependencias compartidas via `workspace = true`
    - // Feature: code-excellence-consistency, Property 1: Workspace member exhaustiveness

  - [ ]* 1.6 Write property test for dependency version unification
    - **Property 2: Dependency version unification**
    - **Validates: Requirements 1.3, 1.4, 11.4, 11.5**
    - Usar `proptest` con pares aleatorios de miembros del workspace que declaran la misma dependencia: el resolvedor confirma que ambos resuelven a la versión única de `[workspace.dependencies]`
    - // Feature: code-excellence-consistency, Property 2: Dependency version unification

- [ ] 2. Eliminar Módulos Deprecated
  - [ ] 2.1 Eliminar los 7 módulos deprecated de predicción del código fuente
    - Eliminar archivos: `prediction_engine.rs`, `domain_prediction_engines.rs`, `multi_domain_prediction_engine.rs`, `prediction_learning.rs`, `prediction_metrics.rs`, `prediction_orchestrator.rs`, `prediction_optimizer.rs`
    - Remover sus declaraciones `pub mod` del `mod.rs` correspondiente (incluyendo los atributos `#[deprecated]`)
    - Verificar que `unified_prediction_engine` es la única implementación compilable
    - _Requirements: 2.1, 2.3_

  - [ ] 2.2 Eliminar los 6 módulos deprecated de conocimiento del código fuente
    - Eliminar archivos: `hybrid_rag.rs`, `hybrid_rag_metrics.rs`, `hybrid_rag_prompts.rs`, `knowledge_ingester.rs`, `knowledge_synthesizer.rs`, `local_knowledge.rs`
    - Remover sus declaraciones `pub mod` del `mod.rs` correspondiente (incluyendo los atributos `#[deprecated]`)
    - Verificar que `unified_knowledge_engine` es la única implementación compilable
    - _Requirements: 2.2, 2.3_

  - [ ] 2.3 Migrar todos los imports que referencian módulos deprecated hacia los módulos unificados correspondientes
    - Buscar imports de módulos eliminados con `grep` en todo el codebase
    - Reemplazar cada import hacia el módulo unificado correspondiente (`unified_prediction_engine` o `unified_knowledge_engine`)
    - Verificar que la compilación falla con un error que incluye el nombre del módulo unificado si un import deprecated permanece
    - Ejecutar las pruebas automatizadas existentes y confirmar que no introducen nuevos fallos
    - _Requirements: 2.4, 2.5, 2.6_

  - [ ]* 2.4 Write property test for deprecated modules removed and unimported
    - **Property 3: Deprecated modules removed and unimported**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4**
    - Usar `proptest` con nombres aleatorios de módulos deprecated: el validador confirma que el archivo fuente no existe y que ningún import statement lo referencia en todo el codebase
    - // Feature: code-excellence-consistency, Property 3: Deprecated modules removed and unimported

- [ ] 3. Deduplicar Fusion Engines
  - [ ] 3.1 Consolidar los Fusion Engines canónicos en `rust-shared-modules/src/fusion/`
    - Verificar que `rust-shared-modules/src/fusion/` contiene `dpg_engine.rs`, `rdf_engine.rs`, `eps_engine.rs`, `cag_engine.rs` y el Quantum Simulator
    - Incorporar las capacidades de boundary conditions (condiciones de Neumann) presentes en la versión de `rust-media-sidecar/src/modules/fusion/dpg_engine.rs` a la versión canónica de `rust-shared-modules`
    - Exponer los módulos como `pub mod` en `rust-shared-modules/src/fusion/mod.rs`
    - _Requirements: 3.1, 3.5_

  - [ ] 3.2 Eliminar los Fusion Engines duplicados de `rust-media-sidecar/src/modules/fusion/`
    - Eliminar los archivos duplicados (`dpg_engine.rs`, `rdf_engine.rs`, `eps_engine.rs`, `cag_engine.rs`) de `rust-media-sidecar/src/modules/fusion/`
    - Remover las declaraciones `mod` correspondientes del `mod.rs` de `rust-media-sidecar`
    - Confirmar que `rust-media-sidecar` ya re-exporta via `pub use rust_shared_modules::fusion::` (ampliar si falta)
    - _Requirements: 3.2, 3.3_

  - [ ] 3.3 Actualizar imports de Fusion Engines en todos los sidecars para usar `rust_shared_modules::fusion::`
    - Buscar imports de fusion engines locales en sidecars con `grep`
    - Reemplazar cada import local por `use rust_shared_modules::fusion::engine_name`
    - Verificar que el Build_Verifier detecta duplicados y falla la compilación indicando el archivo duplicado y el módulo canónico
    - _Requirements: 3.2, 3.4, 3.6_

  - [ ]* 3.4 Write property test for fusion engine single source of truth
    - **Property 4: Fusion engine single source of truth**
    - **Validates: Requirements 3.1, 3.3, 3.6**
    - Usar `proptest` con nombres aleatorios de fusion engines (DPG, RDF, EPS, CAG, QuantumSimulator): el validador confirma que el archivo fuente existe solo en `rust-shared-modules/src/fusion/` y que ningún sidecar contiene un duplicado
    - // Feature: code-excellence-consistency, Property 4: Fusion engine single source of truth

  - [ ]* 3.5 Write property test for fusion engine import from shared modules
    - **Property 5: Fusion engine import from shared modules**
    - **Validates: Requirements 3.2**
    - Usar `proptest` con archivos fuente aleatorios de sidecars que referencian tipos de fusion engines: el validador confirma que usan `use rust_shared_modules::fusion::` en lugar de una declaración de módulo local
    - // Feature: code-excellence-consistency, Property 5: Fusion engine import from shared modules

  - [ ]* 3.6 Write property test for canonical fusion engine feature completeness
    - **Property 6: Canonical fusion engine feature completeness**
    - **Validates: Requirements 3.5**
    - Usar `proptest` con funciones públicas aleatorias de la versión de `rust-media-sidecar`: el validador confirma que la versión canónica en `rust-shared-modules` tiene una función correspondiente con capacidades equivalentes o mayores, incluyendo manejo de condiciones de Neumann
    - // Feature: code-excellence-consistency, Property 6: Canonical fusion engine feature completeness

- [ ] 4. Integrar rust-shared-modules
  - [ ] 4.1 Exponer los módulos públicos de `rust-shared-modules` con documentación rustdoc en funciones públicas de entrada
    - Verificar que los módulos `co2`, `common`, `crypto`, `intelligence`, `knowledge`, `llm`, `prediction`, `web_search` son módulos `pub` del crate
    - Agregar documentación rustdoc (`///`) en todas las funciones públicas de entrada de cada módulo
    - Verificar que `cargo doc` completa con código de salida 0
    - Verificar que `cargo build` y `cargo test` en `rust-shared-modules` completan con exit code 0
    - _Requirements: 4.1, 4.4_

  - [ ] 4.2 Migrar funcionalidad duplicada de sidecars a `rust-shared-modules`
    - Identificar funcionalidad duplicada (CO2, criptografía, inteligencia, conocimiento, LLM, predicciones, web search) implementada localmente en 2 o más sidecars sin importar desde `rust-shared-modules`
    - Mover cada implementación duplicada a `rust-shared-modules` como módulo público
    - Eliminar la implementación local duplicada de los sidecars afectados
    - _Requirements: 4.5_

  - [ ] 4.3 Actualizar todos los sidecars para importar funcionalidad común desde `rust_shared_modules`
    - En cada sidecar: reemplazar implementaciones locales por `use rust_shared_modules::module_name`
    - Contar el número de instrucciones `use rust_shared_modules` por sidecar y incluir el resultado en un reporte (nombre del sidecar + conteo de imports)
    - Verificar que el objetivo es >0 imports por sidecar (actualmente `rust-sidecar` tiene 0)
    - _Requirements: 4.2, 4.3_

  - [ ]* 4.4 Write property test for shared module import from all sidecars
    - **Property 7: Shared module import from all sidecars**
    - **Validates: Requirements 4.2, 4.5**
    - Usar `proptest` con archivos fuente aleatorios de sidecars que implementan CO2, criptografía, inteligencia, conocimiento, LLM, predicción o web search: el validador confirma que usan `use rust_shared_modules::` en lugar de reimplementación local
    - // Feature: code-excellence-consistency, Property 7: Shared module import from all sidecars

  - [ ]* 4.5 Write property test for shared module import counting
    - **Property 8: Shared module import counting**
    - **Validates: Requirements 4.3**
    - Usar `proptest` con conjuntos aleatorios de archivos fuente en un sidecar: el contador retorna el número correcto de statements `use rust_shared_modules`, agrupados por nombre de sidecar
    - // Feature: code-excellence-consistency, Property 8: Shared module import counting

- [ ] 5. Consolidar Meta-Orchestrator
  - [ ] 5.1 Migrar el Meta-Orchestrator y el trait `OrchestratorPlugin` a `rust-sidecar-core`
    - Copiar `meta_orchestrator.rs` desde `rust-sidecar/src/modules/` a `rust-sidecar-core/src/modules/`
    - Ajustar imports y rutas de módulos referenciados (plugins dependen de módulos específicos del sidecar)
    - Verificar que el trait `OrchestratorPlugin` con métodos `plugin_name`, `plugin_type`, `initialize`, `execute`, `get_state`, `health_check` se preserva sin modificaciones
    - _Requirements: 5.1_

  - [ ] 5.2 Implementar el trait `OrchestratorPlugin` para los 5 orquestadores: `UserFlowPlugin`, `ExtraordinaryPlugin`, `AiPlugin`, `NuclearPlugin`, `BiologicalRecoveryPlugin`
    - Implementar cada plugin como struct que implemente `OrchestratorPlugin` con su `plugin_type` correspondiente (`UserFlow`, `Extraordinary`, `Ai`, `Nuclear`, `BiologicalRecovery`)
    - Cada plugin debe delegar al orquestador individual que reemplaza, manteniendo la funcionalidad existente
    - Verificar que los orquestadores individuales no se instancian de forma independiente fuera del `Meta-Orchestrator`
    - _Requirements: 5.1, 5.4_

  - [ ] 5.3 Integrar el Meta-Orchestrator en el `main.rs` de `rust-sidecar-core` como orquestador central
    - Instanciar `MetaOrchestrator::new()` durante la inicialización del servicio
    - Registrar los 5 plugins en orden determinístico: `UserFlowPlugin`, `ExtraordinaryPlugin`, `AiPlugin`, `NuclearPlugin`, `BiologicalRecoveryPlugin`
    - Implementar el dispatch: buscar el primer plugin con `plugin_type` coincidente, retornar `PluginNotFound` si no hay match, propagar error sin continuar al siguiente plugin si la ejecución falla
    - _Requirements: 5.2, 5.3, 5.5, 5.6, 5.7_

  - [ ]* 5.4 Write property test for Meta-Orchestrator dispatch by plugin_type
    - **Property 9: Meta-Orchestrator dispatch by plugin_type**
    - **Validates: Requirements 5.2, 5.5, 5.6**
    - Usar `proptest` con órdenes de registro aleatorios y `plugin_type` de request aleatorios: el dispatch selecciona el primer plugin registrado cuyo `plugin_type()` coincide, y si ninguno coincide, retorna `PluginNotFound`
    - // Feature: code-excellence-consistency, Property 9: Meta-Orchestrator dispatch by plugin_type

  - [ ]* 5.5 Write property test for Meta-Orchestrator error propagation
    - **Property 10: Meta-Orchestrator error propagation**
    - **Validates: Requirements 5.7**
    - Usar `proptest` con plugins que retornan error: el Meta-Orchestrator propaga el error al llamador y no invoca plugins subsecuentes
    - // Feature: code-excellence-consistency, Property 10: Meta-Orchestrator error propagation

  - [ ]* 5.6 Write property test for orchestrator instantiation only via Meta-Orchestrator
    - **Property 11: Orchestrator instantiation only via Meta-Orchestrator**
    - **Validates: Requirements 5.1, 5.4**
    - Usar `proptest` con archivos fuente aleatorios fuera del módulo `meta_orchestrator`: el validador confirma que no existe instanciación independiente de `UserFlowPlugin`, `ExtraordinaryPlugin`, `AiPlugin`, `NuclearPlugin` o `BiologicalRecoveryPlugin`, y que cada plugin implementa el trait `OrchestratorPlugin`
    - // Feature: code-excellence-consistency, Property 11: Orchestrator instantiation only via Meta-Orchestrator

- [ ] 6. Checkpoint - Capa de Consolidación Arquitectónica completa
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 7. Implementar Build_Verifier
  - [ ] 7.1 Definir los tipos de datos del Build_Verifier en `rust-shared-modules` o `rust-sidecar-core`
    - Definir `CheckType` (enum: `CargoBuild`, `NpmBuild`, `TscTypeCheck`, `Pytest`, `Vitest`)
    - Definir `ServiceSpec` (name, command, cwd, timeout_secs, check_type)
    - Definir `BuildResult` (service_name, status, duration_secs, command_executed, errors, timestamp)
    - Definir `CheckStatus` (enum: `Pass`, `Fail`, `Timeout` con `#[serde(rename_all = "UPPERCASE")]`)
    - Definir `BuildReport` (results, total_services, passed, failed, total_duration_secs, timestamp)
    - Definir `VerifierConfig` (services, max_errors_per_service=20, continue_on_failure=true)
    - _Requirements: 7.4, 7.5, 7.6_

  - [ ] 7.2 Implementar la ejecución de builds con timeouts por servicio
    - Implementar `execute_build(service: &ServiceSpec) -> BuildResult` que ejecuta el comando con timeout (600s Rust, 300s npm, 120s tsc)
    - Si el servicio excede el timeout, retornar `CheckStatus::Timeout` sin errores
    - Si el directorio del servicio no existe, retornar `CheckStatus::Fail` con error "directory not found"
    - _Requirements: 7.1, 7.2, 7.3_

  - [ ] 7.3 Implementar la recolección de errores y el reporte consolidado
    - En `execute_build`: recolectar los primeros 20 errores de compilación disponibles
    - Implementar `run_all(config: &VerifierConfig) -> BuildReport` que ejecuta cada servicio, continúa ante fallos, y produce un reporte con estado PASS/FAIL/TIMEOUT y tiempo de ejecución por servicio
    - El reporte debe listar cada servicio con su estado y tiempo en segundos
    - _Requirements: 7.5, 7.6_

  - [ ]* 7.4 Write property test for build verifier runs all services and continues on failure
    - **Property 14: Build verifier runs all services and continues on failure**
    - **Validates: Requirements 1.5, 7.4, 7.5, 7.6**
    - Usar `proptest` con listas aleatorias de ServiceSpec y resultados mock: el build verifier invoca el comando para cada servicio, y si uno falla o excede timeout, reporta nombre/comando/errores y continúa con los restantes, produciendo un reporte con PASS/FAIL y tiempo por servicio
    - // Feature: code-excellence-consistency, Property 14: Build verifier runs all services and continues on failure

- [ ] 8. Implementar Drift_Detector
  - [ ] 8.1 Definir los tipos de datos del Drift_Detector
    - Definir `DriftType` (enum con tag serde): `DocumentationAbsent`, `DocumentationObsolete`, `MethodDiscrepancy`, `ColumnDivergence { column, expected_type, found_type }`, `ServiceStatusDivergence`, `PotentiallyObsolete { days_since_update }`
    - Definir `ResolutionAction` (enum): `UpdateDocumentation`, `UpdateCode`, `RemoveEndpoint`, `AddEndpoint`, `ArchiveDocument`, `Investigate`
    - Definir `DriftItem` (drift_type, doc_location, code_location, description, recommendation)
    - Definir `DriftReport` (items, errors, timestamp, summary)
    - Definir `DriftError` (source_path, error_message)
    - Definir `DriftSummary` (total_drifts, by_type: HashMap)
    - _Requirements: 9.1, 9.6, 9.8_

  - [ ] 8.2 Implementar el EndpointComparator (comparar `server/README.md` vs `server/index.ts` + `loader.ts`)
    - Parsear endpoints documentados en `server/README.md` (combinación método HTTP + ruta)
    - Parsear rutas montadas en `server/routes/loader.ts` (patrones `apiV1Router.use('/path', ...)` con regex)
    - Clasificar: "documentación ausente" (existe en código, no en docs), "documentación obsoleta" (existe en docs, no en código), "discrepancia de método" (existe en ambos pero con diferente método HTTP)
    - _Requirements: 9.1, 9.2, 9.3, 9.7_

  - [ ] 8.3 Implementar el SchemaComparator (comparar schema documentado vs `supabase/migrations/`)
    - Parsear la descripción de la tabla `devices_unified` en la documentación
    - Parsear las migraciones aplicadas en `supabase/migrations/` para reconstruir el schema vigente
    - Comparar columnas por nombre, tipo de dato y nullabilidad, reportando divergencias como `ColumnDivergence`
    - _Requirements: 9.4_

  - [ ] 8.4 Implementar el ServiceStatusComparator (comparar `AGENTS.md` vs estado en disco)
    - Parsear el estado de servicios declarado en `AGENTS.md` (presencia de entrypoints, binarios, puertos)
    - Verificar en disco: existencia de entrypoints (`main.rs`), binarios declarados, puertos declarados
    - Reportar discrepancias como `ServiceStatusDivergence`
    - _Requirements: 9.5_

  - [ ] 8.5 Implementar el DocAgeComparator (comparar fecha de modificación vs 90 días)
    - Comparar la fecha de última modificación de cada documento de estado contra la fecha actual
    - Reportar documentos que superan 90 días sin actualización como `PotentiallyObsolete { days_since_update }`
    - _Requirements: 9.5, 14.4_

  - [ ] 8.6 Ensamblar el DriftReport con manejo de errores resiliente
    - Si un archivo fuente no existe o no puede ser parseado: añadir `DriftError` al reporte, omitir esa fuente, continuar con las restantes
    - Producir `DriftReport` con `items`, `errors`, `summary` (total_drifts + by_type)
    - Implementar como binario CLI en `rust-shared-modules/src/bin/drift-detector.rs`
    - _Requirements: 9.6, 9.8_

  - [ ]* 8.7 Write property test for endpoint drift detection with classification
    - **Property 17: Endpoint drift detection with classification**
    - **Validates: Requirements 9.1, 9.2, 9.3, 9.7**
    - Usar `proptest` con pares aleatorios de (endpoints documentados, rutas montadas): el detector reporta "documentación ausente", "documentación obsoleta" y "discrepancia de método" correctamente
    - // Feature: code-excellence-consistency, Property 17: Endpoint drift detection with classification

  - [ ]* 8.8 Write property test for schema drift detection
    - **Property 18: Schema drift detection**
    - **Validates: Requirements 9.4**
    - Usar `proptest` con pares aleatorios de (schema documentado, schema de migraciones): el detector reporta columnas que divergen en nombre, tipo de dato o nullabilidad
    - // Feature: code-excellence-consistency, Property 18: Schema drift detection

  - [ ]* 8.9 Write property test for service status drift detection
    - **Property 19: Service status drift detection**
    - **Validates: Requirements 9.5**
    - Usar `proptest` con servicios aleatorios declarados en `AGENTS.md`: el detector verifica existencia de entrypoint, puerto declarado y reporta divergencias
    - // Feature: code-excellence-consistency, Property 19: Service status drift detection

  - [ ]* 8.10 Write property test for drift detector error resilience
    - **Property 20: Drift detector error resilience**
    - **Validates: Requirements 9.8**
    - Usar `proptest` con archivos fuente que no existen o no pueden parsearse: el detector reporta el error, omite esa fuente y continúa con las restantes
    - // Feature: code-excellence-consistency, Property 20: Drift detector error resilience

- [ ] 9. Implementar Technical_Debt_Register
  - [ ] 9.1 Definir los tipos extendidos del Technical_Debt_Register
    - Definir `Priority` (enum: `Critica`, `Alta`, `Media`, `Baja` con `#[serde(rename_all = "UPPERCASE")]`)
    - Definir `DebtStatus` (enum: `Open`, `Resolved`)
    - Definir `DebtEntry` (file_path, line_number, marker_type, comment_text, severity, priority, status, first_seen, resolved_at, resolution_commit)
    - Definir `StrayFileEntry` (file_path, pattern_matched, in_version_control, deletion_commit)
    - Definir `CriticalModuleAlert` (module_name, todo_count)
    - Definir `DebtRegisterReport` (entries, stray_files, critical_alerts, summary, scan_timestamp)
    - Definir `RegisterConfig` (scan_extensions, stray_patterns, critical_module_names, high_priority_keywords, critical_todo_threshold=5)
    - _Requirements: 10.1, 10.3, 10.5_

  - [ ] 9.2 Implementar el StrayFileScanner (archivos stray en la raíz del repo)
    - Escanear el directorio raíz buscando archivos que coincidan con patrones: `*.pdb`, `*.exe`, `*.log`, `test-*.txt`, `test-*.js`, `test-*.cjs`, `test-*.json`, `test-*.html`, `nul`
    - Verificar si cada archivo está registrado en control de versiones (`git ls-files`)
    - Retornar `Vec<StrayFileEntry>` con file_path, pattern_matched, in_version_control
    - _Requirements: 10.3, 12.1, 12.2_

  - [ ] 9.3 Implementar el UnusedAttrScanner (`#[allow(unused)]` en código Rust)
    - Extender el `DebtScanner` de DIANA existente para detectar el atributo `#[allow(unused)]` en archivos `.rs`
    - Registrar la ruta del archivo y el número de línea para cada coincidencia
    - _Requirements: 10.2_

  - [ ] 9.4 Implementar el PriorityClassifier (clasificar prioridad por nombre de archivo)
    - Mapear nombres de archivo a niveles de prioridad: CRÍTICA para `main.rs`, `central_nervous_system.rs`, `executor.rs`; ALTA para archivos con `security`, `crypto` o `auth` en el nombre; MEDIA para otros archivos fuente; BAJA para tests o ejemplos
    - Si un módulo crítico tiene más de 5 TODOs, agregarlo a la lista de atención como `CriticalModuleAlert`
    - _Requirements: 10.5, 10.6_

  - [ ] 9.5 Implementar el DebtResolver (diff entre escaneos para marcar items resueltos)
    - Comparar dos escaneos consecutivos: items presentes en el escaneo anterior pero ausentes en el actual se marcan como `Resolved`
    - Registrar `resolved_at` (fecha de resolución) y `resolution_commit` (hash del commit)
    - _Requirements: 10.4_

  - [ ] 9.6 Implementar el CriticalModuleAlert (módulos críticos con más de 5 TODOs)
    - Tras el escaneo, agrupar TODOs por módulo crítico (`main.rs`, `central_nervous_system.rs`, `executor.rs`)
    - Si el conteo supera 5, agregar `CriticalModuleAlert { module_name, todo_count }` al reporte
    - _Requirements: 10.6_

  - [ ]* 9.7 Write property test for debt marker scanning completeness
    - **Property 21: Debt marker scanning completeness**
    - **Validates: Requirements 10.1, 10.2**
    - Usar `proptest` con contenido fuente aleatorio (Rust, TypeScript, Python): el escáner retorna todos los marcadores TODO, FIXME, HACK, XXX con file_path, line_number, marker_type y comment_text, y todos los `#[allow(unused)]` con file_path y line_number
    - // Feature: code-excellence-consistency, Property 21: Debt marker scanning completeness

  - [ ]* 9.8 Write property test for stray file detection
    - **Property 22: Stray file detection**
    - **Validates: Requirements 10.3, 12.1, 12.2**
    - Usar `proptest` con listings de directorio aleatorios: el escáner retorna todos los archivos que coinciden con patrones stray (`.pdb`, `.exe`, `.log`, `test-*.txt`, `test-*.js`, `test-*.cjs`, `test-*.json`, `test-*.html`, `nul`) que no están en control de versiones
    - // Feature: code-excellence-consistency, Property 22: Stray file detection

  - [ ]* 9.9 Write property test for debt resolution tracking
    - **Property 23: Debt resolution tracking**
    - **Validates: Requirements 10.4**
    - Usar `proptest` con pares aleatorios de (escaneo previo, escaneo actual): el resolver marca items presentes en el previo pero ausentes en el actual como resueltos, con fecha y commit hash
    - // Feature: code-excellence-consistency, Property 23: Debt resolution tracking

  - [ ]* 9.10 Write property test for priority classification by filename
    - **Property 24: Priority classification by filename**
    - **Validates: Requirements 10.5, 10.6**
    - Usar `proptest` con file paths aleatorios: el clasificador asigna CRÍTICA para `main.rs`/`central_nervous_system.rs`/`executor.rs`, ALTA para `security`/`crypto`/`auth`, MEDIA para otros, BAJA para tests; y si un módulo crítico tiene >5 TODOs, lo agrega a la lista de atención
    - // Feature: code-excellence-consistency, Property 24: Priority classification by filename

- [ ] 10. Implementar Excellence_Standard (Quality Gate)
  - [ ] 10.1 Definir los tipos de datos del Excellence_Standard
    - Definir `CheckResult` (service_name, check_type, status, duration_secs, errors)
    - Definir `ExcellenceReport` (checks, summary, blocked, total_duration_secs, timeout_reached, timestamp)
    - Definir `ExcellenceSummary` (total_checks, passed, failed — TIMEOUT cuenta como failed)
    - Definir `ExcellenceConfig` (services, max_time_per_check_secs=300, max_total_time_secs=1800)
    - _Requirements: 15.3, 15.4, 15.5_

  - [ ] 10.2 Implementar la orquestación de verificaciones por tipo de servicio
    - Para servicios Rust: ejecutar `Cargo_Build` + `Cargo_Test` (max 300s c/u)
    - Para servicios TypeScript: ejecutar `Type_Check` (tsc) + `Lint_Check` (eslint) + `Vitest` (max 300s c/u)
    - Para servicios Python: ejecutar `Pytest` (max 300s)
    - Cada verificación se aplica solo a servicios cuyo tipo admite esa verificación
    - _Requirements: 15.1_

  - [ ] 10.3 Implementar el timeout total de 1800 segundos con detención de checks no finalizados
    - Monitorear el tiempo total de ejecución; si excede 1800s, detener la ejecución
    - Marcar como `TIMEOUT` todas las verificaciones que no hayan finalizado
    - Establecer `timeout_reached: true` en el reporte
    - _Requirements: 15.4, 15.6_

  - [ ] 10.4 Implementar el reporte consolidado con blocking y resumen
    - Si cualquier verificación resulta en FAIL o TIMEOUT, establecer `blocked: true`
    - Producir reporte con resumen: total_checks, passed, failed (TIMEOUT cuenta como failed)
    - El Excellence_Standard se ejecuta desde una sola invocación de comando que cubre todos los servicios
    - _Requirements: 15.2, 15.3, 15.5_

  - [ ]* 10.5 Write property test for quality gate check invocation and blocking
    - **Property 30: Quality gate check invocation and blocking**
    - **Validates: Requirements 15.1, 15.2**
    - Usar `proptest` con configuraciones aleatorias de servicios/checks: el quality gate invoca las verificaciones aplicables (Cargo_Build+Cargo_Test para Rust, Type_Check+Lint_Check para TS, Pytest para Python) con max 300s por check, y si cualquier check resulta FAIL o TIMEOUT, bloquea la integración
    - // Feature: code-excellence-consistency, Property 30: Quality gate check invocation and blocking

  - [ ]* 10.6 Write property test for quality gate report and total timeout
    - **Property 31: Quality gate report and total timeout**
    - **Validates: Requirements 15.3, 15.4, 15.5, 15.6**
    - Usar `proptest` con ejecuciones aleatorias del quality gate: el reporte incluye resumen con total/passed/failed (TIMEOUT como failed), y si el total excede 1800s, el gate detiene y marca checks no finalizados como TIMEOUT
    - // Feature: code-excellence-consistency, Property 31: Quality gate report and total timeout

- [ ] 11. Implementar Verificación de Tests
  - [ ] 11.1 Implementar el test runner serializado para `cargo test` (un proceso Cargo a la vez)
    - Implementar un runner que ejecute `cargo test` en cada sidecar del workspace de forma serializada
    - Asegurar que no existan dos procesos de `cargo test` compilando simultáneamente (usar mutex o lock file)
    - _Requirements: 8.1, 8.5_

  - [ ] 11.2 Implementar el reporte de resultados de tests
    - Para cada prueba fallida: incluir nombre de la prueba, archivo donde se encuentra y mensaje de error
    - Reportar el número total de pruebas ejecutadas y el número de pruebas exitosas por servicio
    - Integrar con Vitest (`npm test` en raíz y en `landing-next`) y pytest (`device-agent`)
    - _Requirements: 8.2, 8.3, 8.4, 8.6, 8.7_

  - [ ]* 11.3 Write property test for test execution serialization
    - **Property 15: Test execution serialization**
    - **Validates: Requirements 8.5**
    - Usar `proptest` con conjuntos aleatorios de invocaciones de cargo test: el runner las ejecuta serialmente con un solo proceso cargo a la vez, sin dos procesos concurrentes
    - // Feature: code-excellence-consistency, Property 15: Test execution serialization

  - [ ]* 11.4 Write property test for test result reporting
    - **Property 16: Test result reporting**
    - **Validates: Requirements 8.6, 8.7**
    - Usar `proptest` con resultados de test aleatorios: para cualquier test fallido, el reporte incluye nombre, archivo y error; para cualquier servicio, incluye total de tests ejecutados y tests exitosos
    - // Feature: code-excellence-consistency, Property 16: Test result reporting

- [ ] 12. Implementar Estándares de Cobertura de Pruebas
  - [ ] 12.1 Implementar el coverage analyzer para mapear tests a módulos fuente Rust
    - Escanear el árbol de código fuente de cada sidecar y sus archivos de test
    - Mapear funciones de test a módulos fuente (por convención de naming: `mod_name` ↔ `mod_name_tests` o `tests/mod_name`)
    - Reportar el número de módulos con al menos una prueba y el número de módulos sin pruebas
    - Para TypeScript: ejecutar Vitest con coverage y reportar el porcentaje de cobertura de líneas por archivo
    - _Requirements: 13.1, 13.3, 13.4_

  - [ ] 12.2 Implementar la clasificación de módulos críticos para cobertura
    - Definir módulos críticos: auth, devices, payments, storage
    - Documentar la cobertura mínima del 80% para módulos críticos en el Naming Convention Guide
    - Si un módulo crítico no tiene pruebas unitarias, marcarlo como `sin-cobertura-critica`
    - Si un módulo crítico tiene pruebas pero cobertura de líneas <80%, marcarlo como `cobertura-insuficiente`
    - _Requirements: 13.2, 13.5, 13.6_

  - [ ]* 12.3 Write property test for untested module detection
    - **Property 27: Untested module detection**
    - **Validates: Requirements 13.3, 13.4**
    - Usar `proptest` con árboles fuente aleatorios y sus archivos de test: el coverage analyzer mapea tests a módulos y reporta el conteo de módulos con al menos un test y el conteo de módulos sin tests
    - // Feature: code-excellence-consistency, Property 27: Untested module detection

  - [ ]* 12.4 Write property test for critical module coverage classification
    - **Property 28: Critical module coverage classification**
    - **Validates: Requirements 13.2, 13.5, 13.6**
    - Usar `proptest` con módulos críticos aleatorios (auth, devices, payments, storage): el clasificador marca `sin-cobertura-critica` si no tiene tests, y `cobertura-insuficiente` si tiene tests pero cobertura <80%
    - // Feature: code-excellence-consistency, Property 28: Critical module coverage classification

- [ ] 13. Checkpoint - Capa de Verificación y Automatización completa
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 14. Establecer Naming Conventions
  - [ ] 14.1 Crear el documento Naming Convention Guide con reglas completas
    - Definir sufijo `Predictor` para motores de predicción y sufijo `Engine` para motores generales
    - Definir nombres estándar: `new` (constructores), `execute` (ejecución), `get_x` (obtención), `set_x` (actualización), `remove_x` (eliminación)
    - Definir convenciones para módulos Rust (`snake_case`), archivos TypeScript (`kebab-case`), archivos Python (`snake_case`), directorios de sidecar (`rust-{dominio}-sidecar`)
    - Documentar la cobertura mínima del 80% para módulos críticos (auth, devices, payments, storage)
    - _Requirements: 6.1, 6.2, 6.4, 13.2_

  - [ ] 14.2 Implementar reglas ESLint personalizadas para TypeScript
    - Crear reglas ESLint que validen: sufijo `Predictor`/`Engine`, métodos `new`/`execute`/`get_x`/`set_x`/`remove_x`, archivos en `kebab-case`
    - Cuando un identificador viole la guía, emitir advertencia con el nombre encontrado y el nombre esperado
    - _Requirements: 6.3_

  - [ ] 14.3 Implementar script de validación Rust para naming de módulos
    - Crear un script (en `scripts/` o binario Rust) que valide naming de módulos Rust: `snake_case` para módulos, sufijos `Predictor`/`Engine` según tipo
    - Cuando un módulo viole la guía, emitir advertencia con el nombre encontrado y el esperado
    - Integrar con el `Lint_Check` del Excellence_Standard
    - _Requirements: 6.3, 6.4_

  - [ ]* 14.4 Write property test for naming convention guide completeness
    - **Property 12: Naming convention guide completeness**
    - **Validates: Requirements 6.1, 6.2, 6.4**
    - Usar `proptest` con contenido aleatorio del documento: el validador confirma que define sufijo `Predictor` para motores de predicción, sufijo `Engine` para motores generales, métodos `new`/`execute`/`get_x`/`set_x`/`remove_x`, y convenciones para Rust/TS/Python/directorios
    - // Feature: code-excellence-consistency, Property 12: Naming convention guide completeness

  - [ ]* 14.5 Write property test for naming linter flags violations
    - **Property 13: Naming linter flags violations**
    - **Validates: Requirements 6.3**
    - Usar `proptest` con identificadores aleatorios (nombres de módulo, función, archivo, directorio) que violan la guía: el linter emite una advertencia con el nombre encontrado y el nombre esperado
    - // Feature: code-excellence-consistency, Property 13: Naming linter flags violations

- [ ] 15. Consolidar Configuración
  - [ ] 15.1 Consolidar un único `.env.example` canónico como template de variables de entorno requeridas sin valores
    - Crear o consolidar un único `.env.example` en la raíz del repo con todas las variables requeridas, sin valores
    - Eliminar archivos `.env` duplicados (`.env.example.staging`, `.env.railway`, `.env.railway.production`, `.env.staging`, `.env.test`) si la información está cubierta por el canónico
    - _Requirements: 11.1_

  - [ ] 15.2 Documentar los entornos de despliegue soportados y las variables a sobrescribir por entorno
    - Enumerar entornos soportados (development, staging, production)
    - Para cada entorno, indicar qué variables del `.env.example` sobrescribir y en qué archivo colocarlas
    - _Requirements: 11.2_

  - [ ] 15.3 Documentar los Dockerfiles canónicos por servicio
    - Especificar `Dockerfile.backend` para Express, `Dockerfile.rust-sidecar` para sidecars Rust
    - Eliminar o marcar como no-canónicos los Dockerfiles redundantes (`Dockerfile`, `Dockerfile.rust`, `Dockerfile.rust-sidecars`)
    - _Requirements: 11.3_

  - [ ]* 15.4 Write property test for configuration consolidation validation
    - **Property 25: Configuration consolidation validation**
    - **Validates: Requirements 11.1, 11.2, 11.3**
    - Usar `proptest` con configuraciones aleatorias de `.env`: el validador confirma que existe exactamente un `.env.example` sin valores, que la documentación lista entornos soportados con overrides por entorno, y que los Dockerfiles canónicos están especificados por servicio
    - // Feature: code-excellence-consistency, Property 25: Configuration consolidation validation

- [ ] 16. Limpiar Repositorio
  - [ ] 16.1 Eliminar archivos stray de la raíz del repositorio
    - Usar el StrayFileScanner para identificar archivos stray: `.pdb`, `.exe`, `.log`, `test-*.txt`, `test-*.js`, `test-*.cjs`, `test-*.json`, `test-*.html`, `nul`
    - Eliminar los archivos identificados que no estén en control de versiones
    - Registrar cada archivo eliminado en el Technical_Debt_Register con su ruta y referencia al commit de eliminación
    - El commit debe registrar el archivo eliminado y el motivo de la eliminación
    - _Requirements: 12.1, 12.2, 12.4, 12.5_

  - [ ] 16.2 Eliminar directorios `landing-next_backup_*` de la raíz tras build pass
    - Verificar que el Build_Verifier de `landing-next` pasa
    - Si pasa, eliminar todos los directorios que coincidan con el patrón `landing-next_backup_*` en la raíz
    - Crear una entrada en el Technical_Debt_Register por cada directorio eliminado con su ruta y commit de eliminación
    - _Requirements: 12.3, 12.5_

  - [ ]* 16.3 Write property test for backup directory cleanup on build pass
    - **Property 26: Backup directory cleanup on build pass**
    - **Validates: Requirements 12.3, 12.5**
    - Usar `proptest` con conjuntos aleatorios de directorios `landing-next_backup_*`: cuando el build verifier de `landing-next` pasa, la función de limpieza elimina esos directorios y el debt register crea una entrada por cada directorio eliminado con ruta y commit
    - // Feature: code-excellence-consistency, Property 26: Backup directory cleanup on build pass

- [ ] 17. Consolidar Documentación
  - [ ] 17.1 Crear un único documento de estado actual del proyecto que reemplace los múltiples archivos `PHASE_*`
    - Crear `docs/ESTADO_ACTUAL_PROYECTO.md` que registre, para cada servicio, su estado operativo y fecha de última verificación
    - Reemplazar los archivos `PHASE_*_IMPLEMENTATION_SUMMARY.md` y `PHASE_*_IMPLEMENTATION_COMPLETE.md` con el documento unificado
    - _Requirements: 14.1_

  - [ ] 17.2 Implementar el archivado de documentos con más de 90 días sin actualización
    - Comparar la fecha de última modificación de cada documento de estado contra la fecha actual
    - Si supera 90 días, moverlo a `docs/archive/` con un prefijo de fecha en formato ISO 8601 (AAAA-MM-DD)
    - Actualizar el documento de estado actual cuando el estado operativo de un servicio cambie, dentro de las 24 horas posteriores al cambio
    - _Requirements: 14.2, 14.3, 14.4_

  - [ ]* 17.3 Write property test for single status document and archival by age
    - **Property 29: Single status document and archival by age**
    - **Validates: Requirements 14.1, 14.3, 14.4**
    - Usar `proptest` con fechas de modificación aleatorias de documentos: el validador confirma que existe exactamente un documento de estado actual, y para cualquier documento con fecha >90 días, el archiver lo mueve a `docs/archive/` con prefijo ISO 8601
    - // Feature: code-excellence-consistency, Property 29: Single status document and archival by age

- [ ] 18. Checkpoint final - Excelencia y consistencia verificadas
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation after each architectural layer
- Property tests validate universal correctness properties using `proptest` (Rust) and `fast-check` (TypeScript) with minimum 100 iterations
- Unit tests validate specific examples and edge cases
- The design uses Rust for sidecars and verification tools, TypeScript for frontend/lint rules, and Python for device-agent — no pseudocode was used in the design, so no language selection was needed
- Integration tests execute external tools (cargo build, npm build, tsc, pytest) once per service, not as PBT
- DIANA engine in `rust-shared-modules/src/diana/` is reused as the scanning core for Technical_Debt_Register
- The `rust-sidecar` original (306 files, INACTIVO) is excluded from the workspace objective — its unique modules migrate to `rust-shared-modules` or `rust-sidecar-core`
- Fusion Engines canonical location is `rust-shared-modules/src/fusion/` — `rust-media-sidecar` already re-exports some via `pub use rust_shared_modules::fusion::`

## Task Dependency Graph

```mermaid
graph TB
    subgraph "Wave 0 — Foundation & Type Definitions"
        W0_1["1.1 Cargo.toml root<br/>workspace members"]
        W0_7["7.1 Build_Verifier types"]
        W0_8["8.1 Drift_Detector types"]
        W0_9["9.1 Tech_Debt_Register types"]
        W0_10["10.1 Excellence_Standard types"]
        W0_14["14.1 Naming Convention doc"]
        W0_15["15.1 .env.example canonical"]
        W0_17["17.1 Single status doc"]
    end

    subgraph "Wave 1 — First Implementation"
        W1_1a["1.2 Remove sidecar-core<br/>independent workspace"]
        W1_1b["1.3 workspace.dependencies"]
        W1_7["7.2 Build execution<br/>with timeouts"]
        W1_8["8.2 EndpointComparator"]
        W1_9["9.2 StrayFileScanner"]
        W1_10["10.2 Orchestration<br/>by service type"]
        W1_14a["14.2 ESLint rules"]
        W1_14b["14.3 Rust naming script"]
        W1_15a["15.2 Deployment envs"]
        W1_15b["15.3 Dockerfiles"]
        W1_17["17.2 Archive >90 days"]
    end

    subgraph "Wave 2 — Second Implementation"
        W2_1["1.4 Update individual<br/>Cargo.toml workspace=true"]
        W2_7["7.3 Error collection<br/>& report"]
        W2_8a["8.3 SchemaComparator"]
        W2_8b["8.4 ServiceStatusComparator"]
        W2_8c["8.5 DocAgeComparator"]
        W2_9a["9.3 UnusedAttrScanner"]
        W2_9b["9.4 PriorityClassifier"]
        W2_10["10.3 Total timeout 1800s"]
        W2_11["11.1 Serialized test runner"]
        W2_12["12.1 Coverage analyzer"]
        W2_16["16.1 Delete stray files"]
    end

    subgraph "Wave 3 — Integration & Consolidation"
        W3_2["2.1 Remove deprecated<br/>prediction modules"]
        W3_3["3.1 Fusion engines →<br/>rust-shared-modules"]
        W3_4["4.1 Expose shared modules<br/>with rustdoc"]
        W3_5["5.1 Migrate Meta-Orchestrator"]
        W3_8["8.6 Assemble DriftReport"]
        W3_9["9.5 DebtResolver"]
        W3_10["10.4 Report with blocking"]
        W3_11["11.2 Test result reporting"]
        W3_12["12.2 Critical module<br/>classification"]
        W3_16["16.2 Delete backup dirs"]
        W3_pbt["PBT: 1.5*, 1.6*, 7.4*,<br/>14.4*, 14.5*, 15.4*, 17.3*"]
    end

    subgraph "Wave 4 — Migration & PBT"
        W4_2["2.2 Remove deprecated<br/>knowledge modules"]
        W4_3["3.2 Remove fusion dupes<br/>from media-sidecar"]
        W4_4["4.2 Migrate duplicated<br/>functionality to shared"]
        W4_5["5.2 Implement 5 plugins"]
        W4_9["9.6 CriticalModuleAlert"]
        W4_pbt["PBT: 8.7*-8.10*, 9.7*-9.9*,<br/>10.5*, 10.6*, 11.3*, 11.4*,<br/>12.3*, 12.4*, 16.3*"]
    end

    subgraph "Wave 5 — Import Migration"
        W5_2["2.3 Migrate deprecated<br/>imports"]
        W5_3["3.3 Update fusion imports"]
        W5_5["5.3 Integrate in main.rs"]
        W5_pbt["PBT: 9.10*"]
    end

    subgraph "Wave 6 — Shared Module Imports"
        W6_4["4.3 Update sidecar imports<br/>for shared modules"]
        W6_pbt["PBT: 2.4*, 3.4*-3.6*,<br/>5.4*-5.6*"]
    end

    subgraph "Wave 7 — Final PBT"
        W7_pbt["PBT: 4.4*, 4.5*"]
    end

    W0_1 --> W1_1a
    W0_1 --> W1_1b
    W0_7 --> W1_7
    W0_8 --> W1_8
    W0_9 --> W1_9
    W0_10 --> W1_10
    W0_14 --> W1_14a
    W0_14 --> W1_14b
    W0_15 --> W1_15a
    W0_15 --> W1_15b
    W0_17 --> W1_17

    W1_1b --> W2_1
    W1_7 --> W2_7
    W1_8 --> W2_8a
    W1_8 --> W2_8b
    W1_8 --> W2_8c
    W1_9 --> W2_9a
    W1_9 --> W2_9b
    W1_10 --> W2_10
    W0_7 --> W2_11
    W0_7 --> W2_12
    W1_9 --> W2_16

    W2_1 --> W3_2
    W2_1 --> W3_3
    W2_1 --> W3_4
    W2_1 --> W3_5
    W1_8 --> W3_8
    W2_8a --> W3_8
    W2_8b --> W3_8
    W2_8c --> W3_8
    W1_9 --> W3_9
    W2_10 --> W3_10
    W2_11 --> W3_11
    W2_12 --> W3_12
    W2_16 --> W3_16

    W3_2 --> W4_2
    W3_3 --> W4_3
    W3_4 --> W4_4
    W3_5 --> W4_5
    W2_9b --> W4_9

    W4_2 --> W5_2
    W4_3 --> W5_3
    W4_5 --> W5_5

    W5_2 --> W6_4
    W4_4 --> W6_4

    W6_4 --> W7_pbt

    style W0_1 fill:#4CAF50,color:#fff
    style W2_1 fill:#2196F3,color:#fff
    style W3_2 fill:#FF9800,color:#fff
    style W3_5 fill:#FF9800,color:#fff
    style W3_10 fill:#9C27B0,color:#fff
    style W5_5 fill:#FF9800,color:#fff
    style W6_4 fill:#2196F3,color:#fff
```

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "7.1", "8.1", "9.1", "10.1", "14.1", "15.1", "17.1"] },
    {
      "id": 1,
      "tasks": ["1.2", "1.3", "7.2", "8.2", "9.2", "10.2", "14.2", "14.3", "15.2", "15.3", "17.2"]
    },
    {
      "id": 2,
      "tasks": ["1.4", "7.3", "8.3", "8.4", "8.5", "9.3", "9.4", "10.3", "11.1", "12.1", "16.1"]
    },
    {
      "id": 3,
      "tasks": [
        "2.1",
        "3.1",
        "4.1",
        "5.1",
        "8.6",
        "9.5",
        "10.4",
        "11.2",
        "12.2",
        "16.2",
        "1.5",
        "1.6",
        "7.4",
        "14.4",
        "14.5",
        "15.4",
        "17.3"
      ]
    },
    {
      "id": 4,
      "tasks": [
        "2.2",
        "3.2",
        "4.2",
        "5.2",
        "9.6",
        "16.3",
        "8.7",
        "8.8",
        "8.9",
        "8.10",
        "9.7",
        "9.8",
        "9.9",
        "10.5",
        "10.6",
        "11.3",
        "11.4",
        "12.3",
        "12.4"
      ]
    },
    { "id": 5, "tasks": ["2.3", "3.3", "5.3", "9.10"] },
    { "id": 6, "tasks": ["4.3", "2.4", "3.4", "3.5", "3.6", "5.4", "5.5", "5.6"] },
    { "id": 7, "tasks": ["4.4", "4.5"] }
  ]
}
```
