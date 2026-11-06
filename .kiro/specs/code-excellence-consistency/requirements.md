# Requirements Document

## Introduction

Este documento define los requisitos para alcanzar consistencia extraordinaria y excelencia máxima en el codebase de ByeBut Remix, un monorepo fullstack (Next.js 16.3 + Express + múltiples sidecars Rust + Python device agent). Un análisis de coherencia reciente (2026-11-03) documentó problemas críticos: 8 sidecars Rust fragmentados sin integración de workspace, 19 orquestadores independientes sin coordinación central, 16 módulos marcados como deprecated pero aún importados, código duplicado entre sidecars, dependencias con versiones inconsistentes, convenciones de naming mezcladas, archivos stray en la raíz del repositorio y drift entre documentación y código.

El objetivo de este feature es establecer estándares de excelencia verificables, consolidar la arquitectura de microservicios, eliminar deuda técnica, garantizar que todos los servicios compilen y pasen sus pruebas, y crear mecanismos automatizados que detecten y prevengan la reincidencia de inconsistencias. Cada requisito está diseñado para ser medible y verificable mediante herramientas de build, test y análisis estático.

## Glossary

- **Monorepo_ByeBut**: Repositorio único que contiene múltiples servicios y paquetes: `landing-next` (Next.js), `server` (Express), múltiples sidecars Rust, `device-agent` (Python) y `rust-shared-modules`.
- **Sidecar**: Servicio Rust independiente que expone capacidades específicas al sistema mediante HTTP/WebSocket. Los sidecars activos son: `rust-sidecar-core` (8080), `rust-media-sidecar` (8083), `rust-autonomous-sidecar` (8084), `rust-prediction-sidecar` (8087), `rust-dev-core-gateway` (4040).
- **Workspace_Cargo**: Configuración de Cargo definida en el `Cargo.toml` raíz que agrupa múltiples crates Rust compartiendo dependencias y caché de compilación.
- **rust_shared_modules**: Crate compartido que centraliza funcionalidad común (CO2, criptografía, inteligencia, conocimiento, LLM, predicciones, web search) para ser reutilizado por todos los sidecars Rust.
- **Unified_Prediction_Engine**: Motor que consolida 8 módulos de predicción (`prediction_engine`, `domain_prediction_engines`, `prediction_learning`, `prediction_metrics`, `prediction_orchestrator`, `prediction_optimizer`, `multi_domain_prediction_engine`, `biological_prediction_engine`) en una sola interfaz canónica.
- **Unified_Knowledge_Engine**: Motor que consolida 5 módulos de conocimiento (`hybrid_rag`, `hybrid_rag_metrics`, `hybrid_rag_prompts`, `knowledge_ingester`, `knowledge_synthesizer`, `local_knowledge`) en una sola interfaz canónica.
- **Meta_Orchestrator**: Orquestador central que coordina múltiples plugins de orquestación (`UserFlowOrchestrator`, `ExtraordinaryOrchestrator`, `AIOrchestrator`, `NuclearOrchestrator`, `BiologicalRecoveryOrchestrator`) mediante el trait `OrchestratorPlugin`.
- **Fusion_Engines**: Conjunto de motores de generación procedimental (DPG, RDF, EPS, CAG, Quantum Simulator) que existen duplicados entre `rust-sidecar` y `rust-media-sidecar`.
- **Deprecated_Module**: Módulo marcado con el atributo `#[deprecated]` que no debe usarse en código nuevo y debe ser migrado a su reemplazo unificado.
- **Drift_Detector**: Sistema automatizado que compara documentación contra código vigente para detectar desvíos entre lo documentado y lo implementado.
- **Naming_Convention_Guide**: Documento que define reglas estandarizadas para nombrar módulos, structs, funciones y archivos en todo el Monorepo_ByeBut.
- **Build_Verifier**: Sistema que ejecuta los comandos de compilación de cada servicio y valida que terminen con código de salida 0.
- **Test_Suite**: Conjunto de pruebas automatizadas por servicio: Vitest para TypeScript/JavaScript, `cargo test` para Rust, `pytest` para Python.
- **Type_Check**: Verificación de tipos TypeScript ejecutada mediante `tsc --noEmit` con el `tsconfig` correspondiente.
- **Lint_Check**: Verificación de estilo y calidad de código ejecutada mediante ESLint con el configuración del proyecto.
- **Cargo_Build**: Compilación de código Rust ejecutada mediante `cargo build` en el directorio de cada sidecar o del workspace.
- **Cargo_Test**: Ejecución de pruebas Rust mediante `cargo test` en el directorio de cada sidecar o del workspace.
- **Technical_Debt_Register**: Inventario versionado que cataloga TODOs, FIXMEs, módulos deprecated, dead code y archivos stray con su estado y prioridad de resolución.
- **Excellence_Standard**: Conjunto de reglas de calidad (lint, type-check, build, test) que todo cambio debe cumplir antes de integrarse, verificadas de forma automatizada.

## Requirements

### Requirement 1: Consolidación del Workspace de Cargo

**User Story:** Como arquitecto del Monorepo_ByeBut, quiero consolidar todos los sidecars Rust en un único Workspace_Cargo, de manera que las dependencias se gestionen de forma centralizada y se elimine la duplicación de código entre sidecars.

#### Acceptance Criteria

1. THE Workspace_Cargo SHALL incluir como miembros a `rust-sidecar-core`, `rust-media-sidecar`, `rust-autonomous-sidecar`, `rust-prediction-sidecar`, `rust-dev-core-gateway`, `rust-game-dev-sidecar`, `rust-intelligent-cache`, `rust-device-agent` y `rust-shared-modules` en el `Cargo.toml` raíz de forma exhaustiva y sin exclusiones.
2. WHEN se ejecute `cargo build` desde la raíz del Workspace_Cargo, THE Cargo_Build SHALL completarse con código de salida 0 para todos los miembros del workspace.
3. THE Workspace_Cargo SHALL declarar las dependencias compartidas (tokio, serde, serde_json, chrono, uuid, tracing, tracing-subscriber, regex, walkdir, async-trait) en la sección `[workspace.dependencies]` con una única versión por dependencia.
4. WHEN dos miembros del Workspace_Cargo declaren la misma dependencia, THE Cargo_Build SHALL resolver ambas a la versión unificada del workspace, de manera que el grafo de dependencias resultante contenga una única versión por dependencia compartida.
5. IF un sidecar declarado como miembro del Workspace_Cargo no compila, THEN THE Build_Verifier SHALL reportar el nombre del sidecar, el comando ejecutado y el mensaje de error de compilación específico.
6. THE miembros del Workspace_Cargo SHALL referenciar las dependencias compartidas desde la sección `[workspace.dependencies]` en lugar de declarar versiones propias en sus `Cargo.toml` individuales.

### Requirement 2: Eliminación de Módulos Deprecated

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero eliminar todos los Deprecated_Module que ya fueron reemplazados por motores unificados, de manera que no existan dos implementaciones de la misma funcionalidad y se reduzca la confusión sobre cuál módulo usar.

#### Acceptance Criteria

1. THE Unified_Prediction_Engine SHALL ser la única implementación compilable de las funcionalidades de `prediction_engine`, `domain_prediction_engines`, `multi_domain_prediction_engine`, `prediction_learning`, `prediction_metrics`, `prediction_orchestrator` y `prediction_optimizer`, de modo que ninguno de estos módulos pueda ser compilado ni importado.
2. THE Unified_Knowledge_Engine SHALL ser la única implementación compilable de las funcionalidades de `hybrid_rag`, `hybrid_rag_metrics`, `hybrid_rag_prompts`, `knowledge_ingester`, `knowledge_synthesizer` y `local_knowledge`, de modo que ninguno de estos módulos pueda ser compilado ni importado.
3. WHEN se realice una búsqueda del atributo `#[deprecated` en los archivos de módulos Rust del Monorepo_ByeBut, THE resultado SHALL ser cero coincidencias.
4. WHEN un módulo del Monorepo_ByeBut importe un Deprecated_Module, THE compilación SHALL fallar emitiendo un error que incluya el nombre del módulo unificado correspondiente como reemplazo.
5. IF un archivo del Monorepo_ByeBut importa un Deprecated_Module, THEN la migración SHALL actualizar dicho import hacia el módulo unificado correspondiente.
6. WHEN se complete la migración de los Deprecated_Modules, THE conjunto de pruebas automatizadas existentes del Monorepo_ByeBut SHALL pasar sin introducir nuevos fallos respecto a la ejecución previa a la migración.

### Requirement 3: Resolución de Código Duplicado de Fusion Engines

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero establecer una única fuente de verdad para los Fusion_Engines, de manera que los fixes se propaguen a todos los sidecars y se elimine el mantenimiento doble del mismo código.

#### Acceptance Criteria

1. THE rust_shared_modules SHALL contener la única implementación fuente de los Fusion_Engines (DPG, RDF, EPS, CAG, Quantum Simulator) presente en el Monorepo_ByeBut.
2. WHEN un sidecar incluya un Fusion_Engine entre sus dependencias, THE sidecar SHALL importar el motor desde `rust_shared_modules` mediante dependencia de compilación en lugar de mantener una copia local en su árbol de código fuente.
3. THE Build_Verifier SHALL confirmar que ningún sidecar contiene un módulo de Fusion_Engine duplicado con el mismo nombre de módulo que el de `rust_shared_modules`.
4. WHEN el código de un Fusion_Engine se modifique en `rust_shared_modules`, THE cambio SHALL estar disponible para todos los sidecars que lo importan tras la recompilación del sidecar, sin que existan copias de código fuente locales en el árbol de código del sidecar.
5. THE Fusion_Engine canónico SHALL incorporar todas las capacidades de manejo de boundary conditions (condiciones de Neumann) presentes en la versión de `rust-media-sidecar`, de manera que ninguna capacidad de la versión de `rust-media-sidecar` esté ausente en la versión canónica.
6. IF el Build_Verifier detecta un archivo de Fusion_Engine duplicado en un sidecar, THEN THE Build_Verifier SHALL fallar la compilación e indicar el archivo duplicado y el módulo canónico correspondiente en `rust_shared_modules`.

### Requirement 4: Integración de rust-shared_modules

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero que todos los sidecars utilicen `rust_shared_modules` para la funcionalidad común, de manera que se aplique el principio DRY y se reduzca la duplicación de código entre servicios.

#### Acceptance Criteria

1. THE rust_shared_modules SHALL exponer los módulos de CO2, criptografía, inteligencia, conocimiento, LLM, predicciones y web search como módulos públicos del crate, cada uno con documentación rustdoc en sus funciones públicas de entrada, de manera que `cargo doc` complete con código de salida 0.
2. WHEN un sidecar implemente funcionalidad correspondiente a alguno de los módulos listados en `rust_shared_modules` (CO2, criptografía, inteligencia, conocimiento, LLM, predicciones o web search), THE sidecar SHALL importar esa funcionalidad desde `rust_shared_modules` mediante `use rust_shared_modules` en lugar de reimplementarla.
3. THE Build_Verifier SHALL contar el número de instrucciones `use rust_shared_modules` en cada sidecar y reportar el resultado por sidecar en un reporte que incluya, como mínimo, el nombre del sidecar y el conteo de imports correspondiente.
4. THE rust_shared_modules SHALL compilar con `cargo build` con código de salida 0 y todas sus pruebas con `cargo test` con código de salida 0.
5. IF una funcionalidad correspondiente a los módulos listados se identifica implementada de forma duplicada en dos o más sidecars (sin importar desde `rust_shared_modules`), THEN esa funcionalidad SHALL ser migrada a `rust_shared_modules` antes de aceptar nuevas features que la dependan, verificable cuando los sidecars afectados importan la funcionalidad desde `rust_shared_modules` y la implementación local duplicada es eliminada.

### Requirement 5: Consolidación de Orquestadores bajo Meta-Orchestrator

**User Story:** Como arquitecto del Monorepo_ByeBut, quiero consolidar los 19 orquestadores independientes bajo el Meta_Orchestrator, de manera que exista un único punto de coordinación central y se reduzcan las race conditions entre orquestadores.

#### Acceptance Criteria

1. THE Meta_Orchestrator SHALL implementar el trait `OrchestratorPlugin` para los orquestadores `UserFlowOrchestrator`, `ExtraordinaryOrchestrator`, `AIOrchestrator`, `NuclearOrchestrator` y `BiologicalRecoveryOrchestrator`.
2. WHEN una solicitud de orquestación llegue al sistema, THE Meta_Orchestrator SHALL despachar la solicitud al plugin cuyo campo `plugin_type` coincida con el dominio de la solicitud.
3. THE Meta_Orchestrator SHALL estar integrado en el `main.rs` de `rust-sidecar-core` como orquestador central, instanciado y despachando solicitudes durante la inicialización del servicio.
4. THE Build_Verifier SHALL confirmar mediante búsqueda en el código fuente que los orquestadores individuales reemplazados (`UserFlowOrchestrator`, `ExtraordinaryOrchestrator`, `AIOrchestrator`, `NuclearOrchestrator`, `BiologicalRecoveryOrchestrator`) no se instancian de forma independiente fuera del Meta_Orchestrator.
5. WHEN dos plugins del Meta_Orchestrator manejen el mismo dominio, THE Meta_Orchestrator SHALL ejecutar el primer plugin registrado según el orden de registro determinístico.
6. IF ninguna coincidencia de `plugin_type` se encuentra para el dominio de la solicitud, THEN THE Meta_Orchestrator SHALL retornar un error indicando que no existe plugin para el dominio solicitado.
7. WHEN un plugin del Meta_Orchestrator falle durante la ejecución, THE Meta_Orchestrator SHALL propagar el error al llamador sin continuar con el siguiente plugin.

### Requirement 6: Estandarización de Naming Conventions

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero estandarizar las convenciones de naming en todo el código, de manera que la base de código sea legible, consistente y escalable.

#### Acceptance Criteria

1. THE Naming_Convention_Guide SHALL definir que los motores de predicción usen el sufijo `Predictor` y los motores generales usen el sufijo `Engine`.
2. THE Naming_Convention_Guide SHALL definir los nombres estándar para constructores (`new`), ejecución (`execute`), obtención (`get_x`), actualización (`set_x`) y eliminación (`remove_x`).
3. WHEN un módulo Rust, archivo TypeScript, archivo Python o nombre de directorio de sidecar no cumpla con la Naming_Convention_Guide, THE Lint_Check SHALL emitir una advertencia que incluya el nombre encontrado y el nombre esperado para los tipos, funciones, archivos y directorios correspondientes.
4. THE Naming_Convention_Guide SHALL definir convenciones para módulos Rust, archivos TypeScript, archivos Python y nombres de directorios de sidecars, de manera que ningún alcance quede sin convención definida.

### Requirement 7: Verificación de Build en Todos los Servicios

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero que todos los servicios compilen correctamente, de manera que el estado de compilación sea verde en toda la línea de servicios.

#### Acceptance Criteria

1. WHEN el Build_Verifier ejecute `cargo build` en cada uno de los servicios Rust (`rust-sidecar-core`, `rust-media-sidecar`, `rust-autonomous-sidecar`, `rust-prediction-sidecar`, `rust-dev-core-gateway`, `rust-shared-modules`), THE comando SHALL terminar con código de salida 0 dentro de un tiempo máximo de 600 segundos por servicio.
2. WHEN el Build_Verifier ejecute `npm run build` en `landing-next`, THE comando SHALL terminar con código de salida 0 dentro de un tiempo máximo de 300 segundos.
3. WHEN el Build_Verifier ejecute `tsc --noEmit` en el directorio `server`, THE comando SHALL terminar con código de salida 0 dentro de un tiempo máximo de 120 segundos.
4. THE Build_Verifier SHALL ejecutarse para `landing-next`, `server`, `rust-sidecar-core`, `rust-media-sidecar`, `rust-autonomous-sidecar`, `rust-prediction-sidecar`, `rust-dev-core-gateway` y `rust-shared-modules` en una sola invocación.
5. IF un servicio falla al compilar o excede el tiempo máximo de ejecución, THEN THE Build_Verifier SHALL reportar el nombre del servicio, el comando ejecutado y los primeros 20 errores de compilación disponibles, y SHALL continuar verificando los servicios restantes.
6. THE Build_Verifier SHALL producir un reporte que liste cada servicio con su estado de build (PASS o FAIL) y el tiempo de ejecución expresado en segundos.

### Requirement 8: Verificación de Tests en Todos los Servicios

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero que todos los servicios pasen sus Test_Suite, de manera que el comportamiento esté verificado en toda la línea de servicios.

#### Acceptance Criteria

1. WHEN se ejecute `cargo test` en cada sidecar del Workspace_Cargo, THE Cargo_Test SHALL terminar con código de salida 0.
2. WHEN se ejecute `npm test` en el directorio raíz, THE Vitest SHALL ejecutar el Test_Suite de TypeScript con código de salida 0.
3. WHEN se ejecute `npm test` en `landing-next`, THE Vitest SHALL ejecutar el Test_Suite del frontend con código de salida 0.
4. WHEN se ejecute `pytest` en el directorio `device-agent`, THE pytest SHALL ejecutar el Test_Suite de Python con código de salida 0.
5. WHEN se ejecuten pruebas Rust que compilen binarios, THE Cargo_Test SHALL ejecutarse de forma serializada con un solo proceso Cargo a la vez, de manera que no existan dos procesos de cargo test compilando simultáneamente.
6. IF una prueba falla, THEN el reporte del Build_Verifier SHALL incluir el nombre de la prueba, el archivo donde se encuentra y el mensaje de error.
7. THE Build_Verifier SHALL reportar el número total de pruebas ejecutadas y el número de pruebas exitosas por servicio.

### Requirement 9: Detección y Resolución de Drift entre Documentación y Código

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero detectar y resolver el drift entre la documentación y el código vigente, de manera que la documentación refleje con precisión el estado real del sistema.

#### Acceptance Criteria

1. THE Drift_Detector SHALL comparar los endpoints documentados en `server/README.md` contra las rutas montadas en `server/index.ts`, identificando cada endpoint por su combinación de método HTTP y ruta, y reportar las diferencias.
2. WHEN un endpoint exista en el código pero no en la documentación, THE Drift_Detector SHALL reportarlo como drift de tipo "documentación ausente".
3. WHEN un endpoint exista en la documentación pero no en el código, THE Drift_Detector SHALL reportarlo como drift de tipo "documentación obsoleta".
4. THE Drift_Detector SHALL comparar la tabla `devices_unified` descrita en la documentación contra las migraciones aplicadas en `supabase/migrations/` y reportar columnas divergentes comparando nombre de columna, tipo de dato y nullabilidad.
5. THE Drift_Detector SHALL comparar el estado de servicios declarado en `AGENTS.md` contra el estado verificado en disco (presencia de entrypoints, binarios, puertos declarados).
6. THE Drift_Detector SHALL producir un reporte estructurado que liste cada drift detectado con su tipo, ubicación en documentación, ubicación en código y recomendación de resolución indicando si se debe actualizar la documentación o el código.
7. WHEN un endpoint exista tanto en el código como en la documentación pero con diferente método HTTP, THE Drift_Detector SHALL reportarlo como drift de tipo "discrepancia de método".
8. IF un archivo fuente necesario para la comparación no existe o no puede ser parseado, THEN THE Drift_Detector SHALL reportar el error, omitir esa fuente y continuar con las fuentes restantes.

### Requirement 10: Inventario y Reducción de Deuda Técnica

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero inventariar y reducir la deuda técnica existente, de manera que el codebase sea mantenible y la velocidad de desarrollo mejora.

#### Acceptance Criteria

1. THE Technical_Debt_Register SHALL catalogar todos los TODOs, FIXMEs, HACKs y XXXs presentes en archivos `.rs`, `.ts` y `.tsx` del Monorepo_ByeBut, registrando para cada uno la ruta del archivo, el número de línea, el tipo de marcador y el texto del comentario.
2. THE Technical_Debt_Register SHALL catalogar todos los archivos con el atributo `#[allow(unused)]` en el código Rust, registrando la ruta del archivo y el número de línea.
3. THE Technical_Debt_Register SHALL catalogar todos los archivos stray en la raíz del repositorio (archivos `.pdb`, `.exe`, archivos `.log`, archivos `test-*.txt`, archivos `test-*.js`, archivos `test-*.cjs`, archivos `test-*.json`, archivos `test-*.html`, archivo `nul`) que no estén registrados en el control de versiones.
4. WHEN un marcador de deuda técnica (TODO, FIXME, HACK, XXX) esté ausente en un escaneo posterior del Technical_Debt_Register, THE Technical_Debt_Register SHALL marcarlo como resuelto con la fecha de resolución y el hash del commit correspondiente.
5. THE Technical_Debt_Register SHALL asignar una prioridad a cada item según el nombre del archivo: CRÍTICA para módulos críticos (`main.rs`, `central_nervous_system.rs`, `executor.rs`), ALTA para archivos con `security`, `crypto` o `auth` en el nombre, MEDIA para otros archivos de código fuente, BAJA para archivos de test o ejemplo.
6. IF el número de TODOs en un módulo crítico (`main.rs`, `central_nervous_system.rs`, `executor.rs`) supera 5, THEN THE Technical_Debt_Register SHALL agregar el módulo a una lista de atención con el nombre del módulo y el conteo de TODOs.

### Requirement 11: Consolidación de Configuración

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero consolidar los archivos de configuración fragmentados, de manera que quede claro qué configuración usar en cada entorno y se reduzca la confusión operativa.

#### Acceptance Criteria

1. THE Monorepo_ByeBut SHALL mantener un único archivo `.env.example` como template canónico de variables de entorno requeridas sin valores.
2. THE documentación SHALL enumerar los entornos de despliegue soportados y, para cada uno, indicar qué variables del `.env.example` sobrescribir y en qué archivo colocarlas.
3. THE Monorepo_ByeBut SHALL documentar qué Dockerfile es canónico para cada servicio (`Dockerfile.backend` para Express, `Dockerfile.rust-sidecar` para sidecars Rust).
4. THE Build_Verifier SHALL verificar que las versiones de las dependencias compartidas (tokio, serde, actix-web, reqwest) son idénticas entre todos los miembros del Workspace_Cargo y emitir un resultado de aprobación cuando coincidan o de rechazo cuando difieran.
5. WHEN un miembro del Workspace_Cargo declare una versión de dependencia distinta a la versión definida en el Workspace_Cargo, THE Build_Verifier SHALL reportar la inconsistencia indicando la versión esperada y la versión encontrada.

### Requirement 12: Limpieza del Repositorio

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero eliminar los archivos stray y directorios de backup del repositorio, de manera que el árbol de directorios sea limpio y profesional.

#### Acceptance Criteria

1. THE Monorepo_ByeBut SHALL no contener archivos de build artifact (`.pdb`, `.exe`), logs sueltos (`.log`), ni archivos de test temporales (`test-*.txt`, `test-*.js`, `test-*.cjs`, `test-*.json`, `test-*.html`) en el directorio raíz de nivel superior.
2. THE Monorepo_ByeBut SHALL no contener el archivo `nul` (artefacto de Windows) en el directorio raíz de nivel superior.
3. WHEN el `landing-next` vigente pase su Build_Verifier, THE Monorepo_ByeBut SHALL eliminar los directorios de backup `landing-next_backup_*` del directorio raíz de nivel superior.
4. WHEN un archivo se elimine del repositorio, THE commit SHALL registrar el archivo eliminado y el motivo de la eliminación.
5. THE Technical_Debt_Register SHALL mantener una entrada por cada archivo stray eliminado, conteniendo la ruta del archivo y una referencia al commit de eliminación, para trazabilidad.

### Requirement 13: Estándares de Cobertura de Pruebas

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero establecer estándares de cobertura de pruebas, de manera que las funcionalidades críticas estén verificadas y los cambios no introduzcan regresiones.

#### Acceptance Criteria

1. WHEN se ejecute el Test_Suite de TypeScript con coverage, THE Vitest SHALL reportar el porcentaje de cobertura de líneas por archivo.
2. THE Monorepo_ByeBut SHALL definir una cobertura mínima de líneas del 80% para módulos críticos (auth, devices, payments, storage) documentada en el Naming_Convention_Guide.
3. WHEN se ejecute `cargo test` en un sidecar, THE Cargo_Test SHALL ejecutar las pruebas unitarias de cada módulo y reportar cuántos módulos no tienen pruebas.
4. THE Build_Verifier SHALL reportar el número de módulos Rust con al menos una prueba unitaria y el número de módulos sin pruebas.
5. IF un módulo crítico (auth, devices, payments, storage) no tiene pruebas unitarias, THEN el reporte SHALL marcar el módulo como sin-cobertura-critica.
6. WHEN un módulo crítico (auth, devices, payments, storage) tenga pruebas unitarias pero su cobertura de líneas sea inferior al 80%, THEN el reporte SHALL marcar el módulo como cobertura-insuficiente.

### Requirement 14: Consolidación de Documentación

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero consolidar la documentación fragmentada, de manera que el estado actual del proyecto sea claro y único.

#### Acceptance Criteria

1. THE Monorepo_ByeBut SHALL mantener un único documento de estado actual del proyecto que registre, para cada servicio, su estado operativo y su fecha de última verificación, reemplazando a los múltiples archivos `PHASE_*_IMPLEMENTATION_SUMMARY.md` y `PHASE_*_IMPLEMENTATION_COMPLETE.md`.
2. WHEN el estado operativo de un servicio registrado en el documento cambie, THE Monorepo_ByeBut SHALL actualizar el documento de estado actual con la nueva fecha de verificación del servicio afectado dentro de las 24 horas posteriores al cambio.
3. IF un documento de estado supera 90 días sin actualización, THEN THE Monorepo_ByeBut SHALL moverlo al directorio `docs/archive/` con un prefijo de fecha en formato ISO 8601 (AAAA-MM-DD).
4. WHEN el Drift_Detector ejecute una verificación de documentación, THE Drift_Detector SHALL comparar la fecha de última modificación de cada documento de estado contra la fecha actual y reportar los documentos que superen 90 días sin actualización como "potencialmente obsoletos".

### Requirement 15: Estándar de Excelencia Automatizado

**User Story:** Como desarrollador del Monorepo_ByeBut, quiero un estándar de excelencia automatizado que verifique calidad en cada cambio, de manera que las inconsistencias se detecten antes de integrarse al código principal.

#### Acceptance Criteria

1. THE Excellence_Standard SHALL ejecutar Type_Check, Lint_Check, Cargo_Build y Cargo_Test como verificaciones obligatorias, aplicando cada verificación únicamente a los servicios del Monorepo_ByeBut cuyo tipo de servicio admita esa verificación, con un tiempo máximo de ejecución de 300 segundos por verificación individual.
2. WHEN una verificación del Excellence_Standard resulte en FAIL o TIMEOUT, THE cambio SHALL bloquearse de integrarse hasta que la verificación correspondiente pase.
3. WHEN el Excellence_Standard finalice la ejecución de las verificaciones, THE Excellence_Standard SHALL producir un reporte consolidado que liste el estado de cada verificación (PASS, FAIL o TIMEOUT) con su tiempo de ejecución expresado en segundos.
4. THE Excellence_Standard SHALL ejecutarse desde una sola invocación de comando que cubra todos los servicios del Monorepo_ByeBut, con un tiempo máximo total de ejecución de 1800 segundos.
5. WHEN el Excellence_Standard finalice la ejecución de las verificaciones, THE reporte SHALL incluir un resumen con el número total de verificaciones, el número de verificaciones exitosas y el número de verificaciones fallidas, contando TIMEOUT como fallida.
6. IF la invocación de comando del Excellence_Standard excede el tiempo máximo total de 1800 segundos, THE Excellence_Standard SHALL detener la ejecución y marcar como TIMEOUT todas las verificaciones que no hayan finalizado.
