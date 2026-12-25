> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Plan de Implementación Paralela - IDE Excellence

**Fecha**: 2026-10-22
**Estrategia**: Implementación agresiva con feature flags
**Status**: 🟢 En progreso activo

## Separación Rust — prioridad previa al plan IDE

- Se preservan los listeners vivos: `8080` actualmente reporta `rust-sidecar-core`; Go conserva `8081` y WebSocket familiar `8082`.
- `rust-sidecar-core` queda aislado en `8090` para pruebas en sombra; no se autoriza el cutover.
- Mapa reservado: Media `8083`, Autonomous `8084`, Biological `8085`, Energy `8086`, Prediction `8087`, Blockchain `8088`, Knowledge `8089`.
- `8084` ya está ligado por un proceso local `rust-autonomous-sidecar`, pero no respondió a `GET /health`; se conserva el puerto y no se inicia una segunda instancia ni se termina el proceso.
- `GET /health` en `8080` identifica el servicio como Core, pero `/api/v1/media/templates` responde `404`; el proxy de medios apunta a su puerto dedicado `8083`, no al Core ni al Go backend.
- Media y Autonomous permanecen deshabilitados en los bridges porque sus implementaciones funcionales no están completas; el código fuente responde `501` en operaciones aún no implementadas.
- Docker Compose construye Media en `8083` y enruta allí el backend; las operaciones sin implementación conservan `501`. El candidato Core tiene perfil opt-in `rust-split-shadow`, publica solo `127.0.0.1:8090` y no reemplaza ni depende del listener `8080`.
- La paridad de rutas, auth y contratos del Core, así como la integración de sidecars, sigue pendiente de verificación.

### Matriz real de separación

| Dominio    | Puerto objetivo | Estado del código separado                                                                                                                                                                                                           | Condición antes de enrutar tráfico                                                                                          |
| ---------- | --------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Core       |   8090 (sombra) | CO2 savings/credit/batch/metrics/report, DRP read-only status y ESG handlers están conectados a los módulos reales y cubiertos por pruebas; datos ESG marcados como sintéticos. Smoke-test y rutas sin contrato live continúan `501` | Completar paridad de auth/rutas con 8080, aislar smoke-test de side effects y validar runtime/dependencias antes de cutover |
| Media      |            8083 | Contenedor Compose cableado; plantillas disponibles; generación/procesamiento devuelve `501`                                                                                                                                         | Implementar generadores y preservar contratos/auth del consumidor                                                           |
| Autonomous |            8084 | Registry expone 41 nombres con conteo coherente; ejecución devuelve `501`; listener local existente no devuelve HTTP                                                                                                                 | Integrar agentes reales, diagnosticar el listener existente y validar ejecución segura antes de habilitar el bridge         |
| Biological |            8085 | Módulo vive en el sidecar monolítico; no hay crate/servicio separado verificado                                                                                                                                                      | Extraer dependencias y handlers con contratos y pruebas                                                                     |
| Energy     |            8086 | Módulo core existe; no hay servicio/handlers separados verificados                                                                                                                                                                   | Extraer API y validar cálculos frente al contrato vigente                                                                   |
| Prediction |            8087 | Crate independiente con API propia; paridad con las APIs de predicción del monolito no verificada                                                                                                                                    | Comparar endpoints, persistencia, DTO, auth y feedback antes de habilitar el bridge                                         |
| Blockchain |            8088 | RPC vive en el sidecar monolítico; no hay crate/servicio separado verificado                                                                                                                                                         | Extraer API y validar auth, firmas y compatibilidad                                                                         |
| Knowledge  |            8089 | Synthesizer vive en el sidecar monolítico; no hay crate/servicio separado verificado                                                                                                                                                 | Extraer API y validar acceso a datos y límites de egreso                                                                    |

---

## Tareas en Paralelo

### 🔴 CRÍTICO: Arreglar Rust Sidecar

- [x] Corregir errores Rust de tests/targets desactualizados y validar con `cargo check --tests` — 2026-10-22
- [x] Verificar que el sidecar inicie correctamente
- [x] Compilar el binario predictor de Game Dev SDK (`cargo check --bin predict_game_dev_sdk`) — 2026-10-22
- [ ] Probar una ejecución segura de `/api/v1/subagents/execute` — el endpoint puede mutar el workspace; no invocar sin un modo read-only/fixture aislado verificable

### 🟡 FASE 1: Fundamentos (En paralelo con Rust)

- [x] Feature flags creados
- [x] SidebarGroup component
- [x] SemanticSidebar integrado en IDEDashboard
- [x] Sistema de colores semántico
- [x] Tipar los modos ViewMode y SidebarMode sin cambiar el comportamiento — 2026-10-22
- [x] Command palette: navegación ↑↓, selección visual, Enter ejecuta y Escape cierra — 2026-10-22

### 🟢 FASE 2: Predictive UX (En paralelo)

- [ ] CodeAnalysisAgent hook en Monaco
- [ ] Inline hints component
- [ ] Smart hover decorations
- [ ] Terminal command prediction
- [ ] Relevance-based panel ordering

### 🔵 FASE 3: Workflow Orchestration (En paralelo)

- [x] Definir 5 workflows predefinidos
- [x] Workflow execution UI component
- [x] WorkflowExecution montado en el panel lateral y conectado a WorkflowAgent con confirmación explícita; las respuestas se identifican como orientación genérica, sin ejecución de etapas
- [x] Builder de workflows personalizados, guardados localmente en el navegador
- [x] Analytics de workflows: historial local acotado a 100 ejecuciones y latencias/contadores del endpoint real de métricas

### 🟣 FASE 4: Intelligence Deepening (En paralelo)

- [x] Metrics dashboard component
- [x] MetricsDashboard montado en el panel lateral, con datos reales del orquestador y estado de error explícito
- [ ] MetaLearningEngine integration
- [ ] User style learning hook
- [ ] Pattern detection system
- [ ] Feedback loop implementation

### 🟠 FASE 5: Voice & Accessibility (En paralelo)

- [x] Voice command registry
- [x] VoiceCommandRegistry integrado en IDEDashboard
- [x] Voice workflow triggers para análisis genérico, con wake phrase y confirmación explícita
- [x] Voice feedback visual; micrófono iniciado solo por acción del usuario y audio no almacenado por ByeBut
- [ ] Keyboard shortcuts system
- [ ] Accessibility audit

---

## Estado Actual

**Rust Sidecar Core**: El binario candidato se compiló con un `CARGO_TARGET_DIR` aislado y `GET /health` respondió `200` en `8090`; el proceso que ocupa `8080` no se modificó. El candidato arrancó con la base de datos inaccesible y reportó la dependencia Media no disponible. Esto verifica startup y liveness, no paridad de rutas ni auth; no hay autorización de cutover. `cargo check --lib` y `cargo check --tests` pasan tras alinear tests obsoletos con los módulos y firmas vigentes, y sustituir una llamada a un método eliminado del bin de predicciones por el método actual de `PredictionEngine`. Los tests focalizados de ServiceBridge (2) y `RealTimeOrchestrator` (4) pasaron. ESG unitario (35/35) y ESG integration (10/10) pasaron. Hybrid RAG integración pasó (16/16) al limitar el enlazado en serie; se añadió soporte léxico español para autolesión y el test crítico correspondiente pasa. Los property tests del motor Layer 1 pasaron (3/3). La prueba de ejecución de subagentes sigue pendiente por riesgo de mutar el workspace, no por compilación. El proceso local en `8084` sigue ligado al puerto y cierra la conexión HTTP sin responder.
**Game Dev SDK**: El binario `predict_game_dev_sdk` compila con `cargo check --bin predict_game_dev_sdk`. Esto verifica el predictor estratégico, no un SDK de producción: Unity/Unreal/Godot, FFI y generación de código continúan sin implementación verificada. El binario incluye proyecciones de ingresos y análisis competitivo definidos como valores estáticos; no se presentan como resultados de mercado validados.
**Media / Autonomous / Prediction**: `cargo check --tests` y pruebas focalizadas pasan para los sidecars evaluados. En Autonomous, `cargo-serial.ps1 test --manifest-path rust-autonomous-sidecar/Cargo.toml --bin rust-autonomous-sidecar` pasó (2/2); el registry anuncia exactamente 41 nombres y ambos endpoints de conteo se verifican. La ejecución devuelve `501 Not Implemented`, así que no se presenta como servicio de agentes operativo. Media también devuelve `501` para generación/procesamiento y aún no es servicio de producto.
**Despliegue**: `docker compose config --quiet` pasa tras corregir la indentación del healthcheck del backend. Dockerfiles y wiring Compose de Media/Core shadow están preparados; no se pudo ejecutar `docker build` porque el daemon Docker no está disponible.
**Express Backend**: ✅ `npm --prefix server run type-check` pasa; el proceso local en 3002 no respondió a `/health`.
**Next.js Frontend**: ✅ `npm --prefix landing-next run type-check` pasa. ✅ Pruebas IDE focalizadas: 11/11. ✅ ESLint focalizado en archivos de producción modificados. ✅ `npm --prefix landing-next run build` pasa; conserva advertencias preexistentes de `@metamask/sdk` (`@react-native-async-storage/async-storage`) y metadata de viewport en `/mobile`. La suite completa se ejecutó: 60 archivos pasaron, 3 fallaron y 2 se omitieron (424 tests pasaron, 15 fallaron, 8 se omitieron). Fallos existentes fuera de estos cambios: carga de locales/traducciones (`tests/i18n.test.ts`), mock React en `OptimizedThumbnail.test.tsx` y expectativas de respuesta/auth en `subscription-status-proxy.test.ts`.
**Feature Flags**: ✅ Las funciones pendientes de Predictive UX, MetaLearning, estilo, patrones, shortcuts y auditoría a11y quedan deshabilitadas hasta tener implementación verificable. Los flags de workflows, métricas de feedback y voz sí controlan las superficies implementadas.
**SemanticSidebar**: ✅ Integrado con contenido de panel visible; el explorador, búsqueda, Git, problemas, actividad y tareas de prueba recuperaron su área de contenido.
**WorkflowExecution**: ✅ Integrado. El panel solicita confirmación antes de enviar solo nombre, descripción y etapas a `WorkflowAgent`; no envía archivos ni ejecuta las etapas. El agente entrega recomendaciones generales, no análisis del repositorio.
**MetricsDashboard**: ✅ Integrado con métricas reales del orquestador y analítica local identificada como perteneciente al navegador actual.
**VoiceCommandRegistry**: ✅ Integrado con Web Speech API, wake phrase, navegación y análisis de workflow bajo confirmación; disponibilidad sujeta al navegador y a los permisos de micrófono.
**ContinuousLearningPanel**: ✅ Los valores hardcodeados y el fallback simulado fueron retirados. Solo presenta `/api/v1/predictions/metrics`; los otros cuatro loops se identifican como sin fuente conectada. La integración con MetaLearningEngine sigue pendiente.
**Keyboard shortcuts**: Ctrl/Cmd+S abre la revisión de guardado; Ctrl/Cmd+W solicita cierre sin descartar cambios; Undo/Redo/Select All actúan sobre Monaco. La lista completa de atajos y su auditoría siguen pendientes, por eso la tarea no se marca completa.

---

## Próxima Acción Inmediata

1. No ejecutar `/api/v1/subagents/execute` con tareas que puedan mutar el workspace; preservar el `8080` activo y no hacer cutover hasta cerrar la paridad del Core.
2. Completar Predictive UX y los loops de aprendizaje del IDE; no presentar heurísticas locales ni métricas de proceso como aprendizaje de producción.
3. Diagnosticar los 15 fallos preexistentes de la suite Next.js por separado; hacer inspección visual cuando el runtime local esté disponible.
4. Completar paridad de rutas, autenticación y DTO del Core; no ejecutar el smoke-test DRP actual ni hacer cutover mientras pueda mutar el listener `8080`.
