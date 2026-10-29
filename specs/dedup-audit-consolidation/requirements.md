# Requirements Document

## Introduction

Auditoría exhaustiva de código duplicado en el monorepo ByeBut Remix y producción de un plan seguro de consolidación. El monorepo contiene un Rust Sidecar (Actix REST + Axum WS, puerto 8080), un Express backend (puerto 3002) y un Next.js frontend (puerto 3000). Se han identificado dos categorías de duplicación: (a) módulos Rust con funcionalidad solapada organizados en directorios distintos (`llm_integration/`, `knowledge/`, `autonomous/`, `modules/`), y (b) servicios Express con responsabilidades compartidas (`carbonCalculator`/`carbonService`/`carbonCredits`, `nftService`/`nftMarketplaceService`, `storageService`/`storageR2`, `redisCache`/`redisCheck`). El trabajo produce: un inventario documentado con evidencia de código real + un plan de fusión en fases con criterios de aceptación, sin romper ningún contrato existente (endpoints HTTP, JWT, schema Supabase).

## Glossary

- **Audit Tool**: El sistema que ejecuta el inventario y produce el plan de consolidación (este spec).
- **Canonical Module**: El módulo o archivo que sobrevivirá como fuente de verdad tras la consolidación; identificado por ser el que está en el path LIVE (importado por `lib.rs`, `mod.rs` raíz, o por una ruta montada en `server/index.ts`).
- **Shadow Module**: Módulo duplicado que no está en el path LIVE o está marcado `#[deprecated]`; candidato a eliminación o fusión en el Canonical.
- **Consolidation Plan**: Documento que lista cada cluster de duplicación, el Canonical elegido, los pasos de migración y los criterios de aceptación verificables.
- **Dead Cluster**: Par o grupo de módulos cuya funcionalidad es idéntica o está contenida en otro; ningún consumidor externo lo referencia directamente vía endpoint público ni JWT.
- **Live Path**: Un módulo cuya exportación aparece en `lib.rs` sin `#[deprecated]`, o cuyo servicio Express es importado por al menos una ruta montada en `server/routes/loader.ts` o `server/index.ts`.
- **Contract Invariant**: Firma de endpoint HTTP, firma de JWT, o columna de tabla Supabase que no puede cambiar sin migración coordinada.
- **Express Service**: Archivo TypeScript en `server/services/` que exporta funciones/clases consumidas por rutas Express.
- **Rust Sidecar**: El binario `byebut-sidecar` en `rust-sidecar/`, que expone REST en 8080 y WebSocket en 8080.

## Requirements

### Requirement 1: Inventario de clusters duplicados en Rust Sidecar

**User Story:** Como desarrollador del equipo ByeBut, quiero un inventario completo y verificado de todos los módulos Rust con funcionalidad solapada, para poder tomar decisiones de consolidación basadas en evidencia de código, no en suposiciones.

#### Acceptance Criteria

1. THE Audit Tool SHALL producir un inventario de clusters con al menos 4 clusters Rust identificados: `[LLM/RAG]`, `[Knowledge]`, `[Autonomous/Orchestrator]`, `[AB Testing]`.

2. WHEN se analiza cada cluster Rust, THE Audit Tool SHALL documentar para cada módulo: path relativo desde la raíz del repo, número de líneas, si aparece en `lib.rs` como re-export activo (no `#[deprecated]`), y si está declarado en `modules/mod.rs` sin marcador `#[deprecated]`.

3. THE Audit Tool SHALL identificar el Canonical Module de cada cluster basándose en la siguiente precedencia verificable: (1) re-export sin `#[deprecated]` en `lib.rs`, (2) declaración en `modules/mod.rs` sin marcador deprecated, (3) consumo directo por al menos un endpoint REST activo.

4. WHEN un módulo Rust contiene el comentario `// DEPRECATED` en sus primeras 5 líneas o está marcado con `#[deprecated]` en `mod.rs`, THE Audit Tool SHALL clasificarlo como Shadow Module con evidencia de línea exacta.

5. THE Audit Tool SHALL documentar las dependencias cruzadas entre Shadow y Canonical dentro de cada cluster (ej: `hybrid_rag.rs` importa `local_ai.rs` Y `llm_integration`), indicando el riesgo de rotura en la fusión.

6. IF un módulo Rust del cluster es importado por otro módulo fuera del cluster (consumidor externo), THEN THE Audit Tool SHALL marcar ese módulo como "External Consumer Lock" y excluirlo de eliminación directa hasta que se migre el consumidor.

### Requirement 2: Inventario de clusters duplicados en Express Backend

**User Story:** Como desarrollador del equipo ByeBut, quiero un inventario de los servicios Express con funcionalidad solapada, para consolidar sin romper las rutas HTTP ni los contratos de schema Supabase.

#### Acceptance Criteria

1. THE Audit Tool SHALL producir un inventario de los 4 clusters Express identificados: `[Carbon]`, `[NFT]`, `[Storage]`, `[Redis]`.

2. WHEN se analiza el cluster `[Carbon]`, THE Audit Tool SHALL distinguir las responsabilidades no solapadas entre `carbonCalculator.ts` (cálculo de kg CO₂ a partir de factores de dispositivo), `carbonService.ts` (verificación SHA-256 y elegibilidad NFT, con spec en `.kiro/specs/monetization-revenue-streams/design.md §2.4`), y `carbonCredits.ts` (integración con registros externos Verra/Gold Standard/ClimateTrade/Puro.earth).

3. WHEN se analiza el cluster `[NFT]`, THE Audit Tool SHALL documentar que `nftService.ts` sirve operaciones de gamificación (`nft_collection` table, eco_points) y `nftMarketplaceService.ts` sirve operaciones de marketplace de carbono (`carbon_nft_listings`, `carbon_nfts` tables), y que ambas son consumidas por rutas distintas montadas en `server/routes/loader.ts`.

4. WHEN se analiza el cluster `[Storage]`, THE Audit Tool SHALL documentar que `storageR2.ts` es el cliente de objeto (Cloudflare R2 / S3-compatible) y `storageService.ts` es la capa de abstracción de storage mode (local/cloud/hybrid con SQLite y Redis), y que cada archivo tiene consumidores distintos verificables por grep.

5. WHEN se analiza el cluster `[Redis]`, THE Audit Tool SHALL documentar que `redisCache.ts` es el servicio de caché genérico (TTL, get/set) y `redisCheck.ts` es el health check de conexión, y que son importados por archivos distintos verificados por grep.

6. IF un servicio Express es importado por más de un archivo de rutas, THEN THE Audit Tool SHALL listar todos los archivos importadores con sus paths, para evaluar el impacto de cualquier cambio de API pública.

7. THE Audit Tool SHALL identificar, para cada cluster Express, si existe duplicación de lógica (misma función con mismo propósito en dos archivos) o si es separación legítima de responsabilidades (complementariedad).

### Requirement 3: Clasificación de riesgo por cluster

**User Story:** Como líder técnico del proyecto, quiero que cada cluster de duplicación tenga una clasificación de riesgo documentada, para priorizar el orden seguro de consolidación.

#### Acceptance Criteria

1. THE Audit Tool SHALL asignar a cada cluster uno de tres niveles de riesgo: `HIGH` (toca Contract Invariants: endpoint público, JWT, tabla Supabase), `MEDIUM` (módulo interno con múltiples consumidores conocidos), o `LOW` (módulo sin consumidores externos o ya marcado deprecated).

2. WHEN el nivel de riesgo es `HIGH`, THE Audit Tool SHALL listar explícitamente los Contract Invariants en riesgo con path de archivo y número de línea de evidencia.

3. WHEN el nivel de riesgo es `MEDIUM`, THE Audit Tool SHALL listar todos los consumidores conocidos del módulo con evidencia de grep.

4. WHEN el nivel de riesgo es `LOW`, THE Audit Tool SHALL confirmar ausencia de consumidores activos mediante búsqueda en el árbol de imports del repo.

5. THE Audit Tool SHALL ordenar los clusters de consolidación de menor a mayor riesgo, con el orden de ejecución recomendado documentado.

### Requirement 4: Plan de fusión por fases

**User Story:** Como desarrollador que ejecutará la consolidación, quiero un plan de fusión paso a paso por cluster, para poder ejecutar cada fase de forma atómica, reversible y verificable.

#### Acceptance Criteria

1. THE Audit Tool SHALL producir un plan de fusión que organice la consolidación en fases ordenadas, donde cada fase corresponde a un cluster de riesgo equivalente y puede ejecutarse de forma independiente.

2. WHEN se especifica la consolidación de un cluster Rust, THE Audit Tool SHALL indicar: el Canonical Module destino, los pasos de migración de exports (qué re-exports de `lib.rs` se eliminan, cuáles se mantienen), el command de aceptación (`cargo check --bin byebut-sidecar`), y la estrategia de rollback (git revert del commit de consolidación).

3. WHEN se especifica la consolidación de un cluster Express, THE Audit Tool SHALL indicar: si la acción es "mantener separados con responsabilidades claras" o "fusionar en un único archivo", el archivo destino, las funciones a migrar, los tests que deben seguir pasando, y el command de aceptación (`npm run type-check && npm test -- <test-path>`).

4. THE Audit Tool SHALL especificar que la fusión del cluster `[Carbon]` se ejecuta manteniendo los tres archivos con responsabilidades separadas (calculadora, verificación, créditos externos), añadiendo únicamente un barrel export `carbon/index.ts` que re-exporte los tres, sin mover lógica.

5. THE Audit Tool SHALL especificar que la fusión del cluster `[NFT]` se ejecuta manteniendo ambos servicios (`nftService.ts` para gamificación, `nftMarketplaceService.ts` para marketplace) dado que operan sobre tablas Supabase distintas y tienen consumidores independientes.

6. THE Audit Tool SHALL especificar que la fusión del cluster `[Storage]` se ejecuta manteniendo ambos archivos dado que tienen responsabilidades complementarias, añadiendo documentación JSDoc que clarifique el contrato de cada uno para evitar confusión futura.

7. THE Audit Tool SHALL especificar que la fusión del cluster `[Redis]` se ejecuta manteniendo ambos archivos dado que tienen responsabilidades distintas (caché vs health check), sin cambios de código.

8. WHEN la consolidación Rust de un cluster incluye Shadow Modules con el marcador `#[deprecated]` ya presente en `lib.rs`, THE Audit Tool SHALL especificar que se puede eliminar el archivo del Shadow Module en una fase posterior tras verificar cero usos directos fuera del Canonical, usando el command `grep -r "use.*<module_name>" rust-sidecar/src/ --include="*.rs"`.

9. THE Audit Tool SHALL incluir para cada fase un criterio de aceptación binario: el cambio pasa o falla, sin ambigüedad.

### Requirement 5: Preservación de Contract Invariants

**User Story:** Como arquitecto del sistema, quiero que el plan de consolidación garantice explícitamente la no-rotura de los contratos existentes, para poder ejecutar la consolidación sin coordinación de breaking changes con consumidores externos.

#### Acceptance Criteria

1. THE Audit Tool SHALL verificar y documentar que ningún endpoint HTTP montado en `server/routes/loader.ts` cambia su path, method, ni schema de request/response como resultado de la consolidación.

2. THE Audit Tool SHALL verificar y documentar que ninguna firma de JWT (`DEVICE_JWT_SECRET`, `JWT_SECRET`) cambia como resultado de la consolidación.

3. THE Audit Tool SHALL verificar y documentar que ninguna tabla Supabase ni columna referenciada en los servicios consolidados cambia su nombre, tipo, o política RLS como resultado de la consolidación.

4. WHEN la consolidación de un cluster Rust elimina un archivo con `#[deprecated]`, THE Audit Tool SHALL verificar que el re-export correspondiente en `lib.rs` también usa `#[deprecated]` y que no hay consumidor en `main.rs`, `api/`, ni en ninguna ruta WebSocket que lo use directamente.

5. THE Audit Tool SHALL especificar que todos los re-exports en `lib.rs` que exponen tipos públicos del Canonical Module se mantienen inalterados en firma durante la consolidación, para preservar compatibilidad con cualquier consumidor externo del crate.

### Requirement 6: Criterios de aceptación globales y commands de verificación

**User Story:** Como ingeniero de QA, quiero un conjunto de comandos de verificación que pueda ejecutar tras cada fase de consolidación, para confirmar que el sistema sigue operativo sin intervención manual extensa.

#### Acceptance Criteria

1. THE Audit Tool SHALL especificar el siguiente conjunto de commands de verificación para la capa Rust, en orden de ejecución: (1) `& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" check --bin byebut-sidecar` desde `rust-sidecar/`, (2) `& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" test --lib` desde `rust-sidecar/` limitado a tests unitarios del módulo consolidado.

2. THE Audit Tool SHALL especificar el siguiente conjunto de commands de verificación para la capa Express, en orden de ejecución: (1) `npm run type-check` desde `server/`, (2) `npm run lint` desde `server/`, (3) `npm test -- --run <path-al-test-del-cluster>` desde `server/`.

3. WHEN se ejecuta el command de verificación Rust y retorna errores de compilación, THE Audit Tool SHALL especificar que la fase debe revertirse con `git revert HEAD` antes de continuar con la siguiente fase.

4. WHEN se ejecuta el command de verificación Express y `npm run type-check` falla, THE Audit Tool SHALL especificar que ninguna fase posterior debe iniciarse hasta que el error sea corregido.

5. THE Audit Tool SHALL incluir un smoke test de endpoint para el cluster `[Carbon]` Express: `curl -X GET http://localhost:3002/api/v1/carbon/credits` debe retornar HTTP 200 o 401 (no 500), verificando que la consolidación no rompió el servicio.

6. THE Audit Tool SHALL especificar que la consolidación global se considera completa WHEN todos los commands de verificación de todas las fases retornan exit code 0, y el endpoint smoke test de cada cluster afectado retorna HTTP 2xx o 401.
