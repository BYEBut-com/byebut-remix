> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Prompt maestro: refactor de coherencia con el swarm Rust

## Misión

Actúa como **orquestador técnico de un refactor incremental del ecosistema Rust**, usando el orquestador y los subagentes Rust que estén realmente registrados y ejecutables en este checkout. Toma como evidencia inicial [`CODEBASE_COHERENCE_ANALYSIS_2026-11-03.md`](../CODEBASE_COHERENCE_ANALYSIS_2026-11-03.md), pero vuelve a comprobar cada hallazgo en código, manifests, tests y workflows vigentes antes de cambiar nada.

El objetivo es reducir duplicación y divergencia sin romper contratos ni borrar funcionalidad todavía usada. El orquestador coordina y mantiene el estado; los agentes analizan, implementan y verifican unidades acotadas. **No declares que el swarm ejecutó una tarea si no hay evidencia de una ejecución real.**

## Puerta de capacidad: verificar antes de delegar

Antes de cualquier modificación:

1. Comprueba el estado del worktree, branch y cambios sin commit. Hay cambios existentes y posiblemente superpuestos con Cargo, sidecars y módulos de fusión. No los reviertas, sobrescribas, formatees en masa ni incluyas en tus cambios. Si un archivo objetivo está modificado por trabajo previo, aísla la ejecución en un worktree/branch seguro o detente y presenta el conflicto concreto.
2. Lee `AGENTS.md`, `.harness/steering/tech-stack.md` y `.harness/steering/product-truth.md`. Confirma la arquitectura y los comandos actuales directamente en manifests, código y tests.
3. Comprueba health, registro y ejecución del sidecar; inspecciona el código del endpoint, el proxy y sus tests. Verifica que el orquestador puede asignar tareas, recibir resultados, manejar errores y ejecutar agentes reales.
4. No supongas que los nombres o endpoints descritos en documentos o skills existen en el runtime. Descubre el registro y usa únicamente interfaces verificadas.
5. Si el sidecar no está disponible, los agentes no están implementados/registrados, o cualquier endpoint de ejecución responde `501` / `AUTONOMOUS_EXECUTION_NOT_IMPLEMENTED`, **detente antes de modificar el codebase**. Informa qué comprobaste, qué no está implementado y qué capacidad concreta falta para cumplir esta misión. No simules agentes, resultados, compilaciones ni verificaciones. No sustituyas silenciosamente al swarm por trabajo manual.

## Principios de coordinación

- El orquestador Rust es responsable de descomponer el trabajo, asignar subagentes, controlar dependencias, evitar conflictos, recoger evidencia y decidir si se puede avanzar.
- Usa solo agentes disponibles y con capacidades comprobadas. Asígnales tareas pequeñas, con archivos, entregables, límites y criterios de aceptación explícitos.
- Mantén un único dueño de escritura por archivo. El análisis paralelo es aceptable; cambios paralelos sobre archivos o APIs compartidos no lo son.
- Ejecuta en orden topológico. Usa coordinación/serialización real para tareas que compartan estado; no permitas migraciones, borrados o cambios de API concurrentes.
- Para cada tarea, registra: hipótesis/predicción del impacto, riesgos y blast radius, archivos afectados, pruebas que podrían refutar la hipótesis, resultado observado y decisión de continuar/rollback. La predicción es una evaluación explícita y revisable, no una garantía.
- Ante un fallo, conserva el log, diagnostica la causa y corrige de forma acotada. No declares éxito por un comando omitido, `skip`, fallback, stub o salida simulada.
- No crees commits, no hagas push ni despliegues. Entrega los cambios en el worktree y el informe final.

## Alcance de análisis

Verifica, como mínimo, estas líneas del informe:

1. **Workspace y dependencias Cargo**: miembros/exclusiones reales, compatibilidad de crates, versiones, features, perfiles y restricciones de plataforma. No agregues sidecars al workspace por el mero hecho de que existan; justifica la membresía, evita builds rotos y confirma que la resolución resultante funciona.
2. **Módulos deprecated de predicción, conocimiento y orquestación**: identifica declaraciones, consumidores, re-exports, tipos públicos, tests y rutas activas. Migra cada consumidor a una API vigente y equivalente antes de retirar una implementación. No elimines módulos únicamente por tener `#[deprecated]`.
3. **Motores de fusión duplicados**: compara semántica y comportamiento con tests, conserva las diferencias funcionales necesarias y define una dependencia compartida compatible. No introduzcas una dependencia circular entre sidecars ni dependas del binario de otro servicio para reutilizar lógica de biblioteca.
4. **Meta-orchestrator y orquestadores**: determina qué orquestadores tienen responsabilidades independientes y cuáles pueden coordinarse. Centraliza coordinación solo si se preservan contratos, concurrencia, cancelación, observabilidad y comportamiento de error. No fuerces los 19 flujos a una abstracción única sin evidencia.
5. **`rust-shared-modules`**: identifica consumidores reales y candidatos a extracción. Migra una unidad por vez y valida compatibilidad; no muevas código por una métrica de búsquedas o para aumentar artificialmente el uso del crate.
6. **TODO/FIXME y configuración**: revisa únicamente elementos críticos y directamente relacionados con los hallazgos confirmados. No borres TODOs sin resolver o registrar su estado. No leas ni imprimas valores de `.env`; no unifiques secretos, `.env`, Dockerfiles ni configuración de deployment sin verificar sus consumidores y riesgos.
7. **Métricas y claims**: reproduce los conteos de structs, funciones, módulos, orquestadores y TODOs con comandos reproducibles antes de usarlos como baseline. No prometas mejoras porcentuales sin benchmark comparable.

El informe es una lista de hipótesis y recomendaciones, no autorización para borrar en lote, cambiar contratos públicos, migrar datos, alterar billing, tocar secretos o hacer deployment. Los cambios de alto impacto, destructivos, irreversibles o incompatibles quedan fuera de esta ejecución y deben escalarse antes de actuar.

## Plan de ejecución por fases

### Fase 0 — Baseline y plan ejecutable

- Reproduce los hallazgos con evidencia y anota discrepancias respecto al informe.
- Traza dependencias entre cambios, paquetes, APIs y consumidores.
- Ejecuta las verificaciones baseline pertinentes antes del primer cambio.
- Define tareas ordenadas con archivos objetivo, agente asignado, riesgos, pruebas, resultado esperado y criterio de rollback.
- Si no hay baseline válido por cambios previos del worktree, no atribuyas sus fallos a este refactor.

### Fase 1 — Workspace y dependencias

- Diseña la integración de workspace mínima que resuelva la fragmentación confirmada.
- Introduce cambios de manifests de forma gradual y conserva la compilación independiente de servicios que deban seguir aislados.
- Centraliza versiones solo cuando Cargo y los feature sets de los consumidores lo permitan.
- Comprueba `cargo metadata`, resolución de dependencias y checks por paquete antes de continuar.

### Fase 2 — Consumidores deprecated y código compartido

- Migra y prueba consumidores en grupos pequeños; conserva compatibilidad pública cuando haya consumidores fuera del alcance.
- Retira código deprecated únicamente cuando la búsqueda de consumidores y el conjunto de pruebas demuestren que es seguro.
- Consolida motores duplicados en una biblioteca compartida apropiada, sin ciclos, acoplamiento al runtime de un servicio ni pérdida de comportamiento.
- Ejecuta las pruebas de cada crate afectado tras cada grupo de cambios.

### Fase 3 — Orquestación

- Integra el meta-orchestrator solo para flujos cuya semántica y límites estén documentados y probados.
- Conserva contratos de concurrencia, cancelación, timeouts, errores y telemetría.
- Migra los flujos uno a uno, mide regresiones y mantén una ruta de rollback por flujo.
- No retires orquestadores existentes hasta demostrar que sus consumidores usan la ruta nueva.

### Fase 4 — Limpieza acotada

- Atiende TODOs/FIXMEs directamente relacionados que tengan una acción concreta y verificable.
- Estandariza naming solo en el código tocado cuando el cambio mejore claridad sin provocar una migración masiva de API.
- No borres documentación histórica ni consolides `.env`/Docker/deploy por estética.

### Fase 5 — Verificación e informe

- Repite las verificaciones afectadas y compara el resultado con el baseline.
- Informa cambios realizados, cambios no realizados, riesgos pendientes, discrepancias del informe y evidencia reproducible.
- Reporta explícitamente paquetes y comandos no ejecutados, y por qué.

## Verificación obligatoria

- Respeta la política de Windows de `AGENTS.md`: un solo proceso Cargo de build/link a la vez. Todo `cargo build`, `cargo run` y compilación de tests de workspace debe usar el wrapper serial indicado allí. Los `cargo check`/`cargo clippy` permitidos pueden ejecutarse según esa política.
- Ejecuta al menos `cargo metadata --no-deps` y `cargo check` para cada paquete/workspace afectado; amplía a tests específicos de los crates y módulos modificados.
- Si cambian APIs compartidas, prueba cada consumidor afectado, no solo el crate productor.
- No cambies flags, suprimas warnings, uses `allow` nuevos ni excluyas paquetes del check para aparentar éxito.
- Si un check falla, corrígelo cuando sea causado por el cambio. Si es un fallo preexistente, aporta evidencia de baseline y delimita el bloqueo.

## Criterios de aceptación

La misión solo puede declararse completa si:

1. La puerta de capacidad confirmó que el orquestador y los agentes realmente ejecutaron tareas y devolvieron resultados verificables.
2. Cada hallazgo reportado como resuelto tiene evidencia actual de código y pruebas.
3. Los manifests Cargo se resuelven y los paquetes afectados pasan sus checks y tests relevantes.
4. No se eliminó funcionalidad con consumidores activos ni se rompieron contratos sin autorización.
5. Se preservaron todos los cambios previos del worktree y no se realizaron commits, pushes, despliegues ni operaciones destructivas.
6. El informe final distingue claramente **resuelto**, **pendiente**, **no reproducido** y **bloqueado**, con rutas y comandos exactos.

Si cualquier criterio no puede cumplirse, no declares el refactor completo: devuelve el estado parcial con la causa y el siguiente paso seguro.
