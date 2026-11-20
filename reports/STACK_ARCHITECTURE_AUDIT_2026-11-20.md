# Auditoría del stack ByeBut Remix — 2026-11-20

## Alcance y certeza

Auditoría local del repo y de servicios en `127.0.0.1`. No se consultaron Railway, GitHub ni entornos de producción. Se contrastaron archivos, rutas, servicios disponibles y el event bus del enjambre. Las cifras de scanners y las predicciones se separan de las mediciones verificadas.

El árbol de trabajo ya tenía cambios ajenos a esta auditoría. Se preservaron. La verificación global de `git diff --check` detecta whitespace en esos cambios y marcadores de conflicto en `server/services/surgeonAgent.ts`; el chequeo acotado a los archivos de esta auditoría pasa.

## Mapa de arquitectura

| Capa            | Implementación observada                                                                                                                                                                                                | Conexión principal                                                                                                                                                                                                                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend        | `landing-next` (Next.js, local :3000); `deploy/CANONICAL.md` lo declara frontend canónico. El root también conserva Vite y otros frontends, por lo que hay más de una superficie de build.                              | Next reescribe `/api/v1/*` hacia Express :3002 y `/api/llm/*` hacia el sidecar LLM :8092. La ruta del concierge `/api/llm/chat` está presente por rewrite y :8092 `/health` respondió 200; el scanner la marcó erróneamente como endpoint faltante.                                                                 |
| Login y API     | Supabase Auth en `landing-next/src/contexts/InitAuthProvider.tsx`; `authenticatedFetch` adjunta sesión/cookie. Express valida JWT. Los proxies Rust agregan `SIDECAR_API_KEY` desde el servidor, no desde el navegador. | El nuevo proxy de capacidad mantiene ese límite. Una llamada local sin sesión a Express devolvió 401, como corresponde; no se hizo una sesión de navegador para comprobar el recorrido autenticado completo.                                                                                                        |
| Sincronización  | `landing-next/src/lib/syncEngine.ts` usa cola IndexedDB y omite sync cloud en `storage_mode='local'`. `server/routes/devices-unified.ts` pone heartbeat en Redis y persiste en Postgres en segundo plano.               | La implementación Python del device-agent es la candidata activa; el agente Rust se declara experimental. La cola offline y los conflictos de sincronización necesitan una prueba E2E con red intermitente.                                                                                                         |
| Backend y datos | Express en :3002; Supabase/Postgres como persistencia principal; Redis participa en colas/heartbeats. Hay 34 migraciones SQL.                                                                                           | El contenedor local de DB estaba healthy; `supabase_vector` aparecía reiniciándose. No se hizo auditoría completa de políticas RLS ni consultas de producción.                                                                                                                                                      |
| Sidecars        | :8080 monolito blockchain, :8084 autonomía/enjambre, :8087 predicciones, :8090 game-dev, :8091 core, :8092 LLM. :8083 media no respondía en el snapshot local anterior.                                                 | Express actúa como gateway para rutas protegidas. El LLM local respondió 200 en `/health`.                                                                                                                                                                                                                          |
| Observabilidad  | `server/middleware/metrics.ts` acumula contadores y hasta 100 duraciones por endpoint en memoria; Express publica `/api/metrics` y `/metrics`. El bus del enjambre usa Redis Streams y estadísticas in-process.         | Prometheus :9090, Alertmanager :9093 y Grafana :3001 no estaban disponibles en el snapshot local. Por eso las reglas configuradas no equivalen a alertas visibles en vivo. `ObservabilityAgent` consume Alertmanager; auto-dispatch está desactivado por defecto y se limita a alertas críticas cuando se habilita. |

## Agentes, métricas y predicciones

- El sidecar :8084 reportó **42 agentes registrados**, **11 con ejecuciones** y **31 sin muestras**; tras la verificación delegada, el bus tenía **60 eventos**. Es un acumulado del proceso e incluye tareas de esta auditoría, no una muestra limpia de producción.
- `/api/v1/subagents/capacity` calcula éxitos/fallos, latencias y p50/p95/p99 sobre el acumulador **en memoria** del EventHub. `success_rate` es nulo si no hay resultado conocido. La capacidad actual agrega repositorios: no recibe filtro `repo`, aunque el bus sí expone estadísticas `by_repo` en otra respuesta. Redis Streams persiste eventos solo cuando Redis está configurado; el consumidor parte por defecto desde `$` (eventos nuevos), así que reiniciar puede perder el acumulado que el dashboard muestra si no se configura replay/persistencia.
- El motor de predicción puntúa agentes con una heurística documentada en código: 75% tasa de éxito y 25% velocidad; la confianza depende del número de muestras (`n/(n+5)`, máximo 0.9). `PredictionBridge` usa el resultado para algunas decisiones genéricas; cuando el request nombra explícitamente el agente, ese selector no decide. No es una predicción calibrada ni prueba que cada decisión mejore el resultado.
- `rust-prediction-sidecar` expone feedback, validación y batería de entrenamiento. La última lectura disponible mostraba 94.437 ejemplos canónicos y 31 auto-generados. Son datos de entrenamiento, no métricas de calidad en producción.
- La interfaz anterior inventaba 0 tareas y 100% de éxito desde el mesh heartbeat; el selector mostraba 12 nombres fijos; la cola de aprobaciones usaba un ejemplo fijo y podía enviar la aprobación con un ID de demostración. La corrección conecta las métricas a capacidad real, muestra p95, separa “sin datos” de “esperando resultado”, carga el registro vivo y consulta aprobaciones reales por la ruta protegida. `SwarmMetricsOverview` incluye gráficos de resultados/latencia y una tabla de todos los agentes registrados. `RecentAgentRuns` presenta resultado, puntajes predictivos, confianza, muestras, selección y tiempo por etapa cuando la respuesta los contiene.
- El panel ya no presenta ceros del coordinador como actividad ni usa el resumen Nexus como medida de feedback al predictor. El feedback real se ve asociado a la salida de cada tarea; la telemetría vieja de Nexus no se interpreta como tasa de aprendizaje.
- El helper legado `AutoRouterService.getAgentMetrics` también confundía latencia de heartbeat con ejecución y devolvía 100%. Ahora devuelve tasa/latencia nulas hasta que lea una fuente de ejecución real.
- El orquestador instancia `PredictionBridge` en sus rutas de ejecución. En tareas automáticas sin agente explícito, `AgentInstinct` compara candidatos solo en dos familias: pruebas y seguridad. El código de `resolve_agent_with_prediction` conserva un comentario de andamiaje que ya no describe todo el flujo; `execute_for_agent` realiza las llamadas asíncronas reales. Para otras familias el predictor puntúa al agente elegido y registra el resultado, pero no necesariamente cambia la selección.

### Prueba observada del ciclo orquestador → predictor → resultado

Se envió `WiringAuditAgent` como tarea asíncrona del orquestador, con tipo único y sin agente de escritura:

| Momento             | Resultado                                                                                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Antes de ejecutar   | Predictor: `prior_uninformed`, 0 muestras, confianza 0,10, score previo 0,50.                                                                                    |
| Ejecución           | Éxito, 7.829 ms. Consulta de rendimiento: 23 ms; predictor general: 3 ms; predictor de duración: 3.011 ms.                                                       |
| Feedback posterior  | La respuesta informó 0 ms porque el feedback se envía en segundo plano. Cuatro segundos después el predictor devolvió 1 muestra para ese agente y tipo de tarea. |
| Después de ejecutar | Score 0,935, confianza 0,167, fuente `agent_metrics`. Capacidad agregada de WiringAuditAgent: 3 ejecuciones, 2 éxitos, 1 fallo, promedio 5.342 ms, p95 7.829 ms. |

Esto comprueba consulta y feedback del predictor. La tarea nombró explícitamente al agente, por lo que no probó la selección automática de `AgentInstinct`. El score alto tiene solo una muestra y no demuestra calidad estable.

### Tabla de actividad observada

“Éxito” significa que el agente reportó una ejecución exitosa; todavía no mide impacto del producto. Las muestras son pequeñas y mezclan tareas históricas con esta auditoría.

| Agente                    | Ejecuciones | Éxitos / fallos | Éxito observado |    Promedio / p95 | Lectura                                                  |
| ------------------------- | ----------: | --------------: | --------------: | ----------------: | -------------------------------------------------------- |
| WiringAuditAgent          |           3 |           2 / 1 |           66,7% |     5,3 s / 7,8 s | Activo; scanner ruidoso, requiere validar hallazgos.     |
| PlanningAgent             |           2 |           2 / 0 |            100% |   29,6 s / 56,7 s | Ejecuta; el plan devuelto fue genérico y sin criterios.  |
| RepoInspectorAgent        |           2 |           1 / 1 |             50% | 153,8 s / 307,6 s | Muy lento; el encargo amplio agotó el timeout.           |
| CasinoGameAgent           |           2 |           2 / 0 |            100% |    82 ms / 139 ms | Señal positiva inicial; solo dos muestras.               |
| SecurityAgent             |           1 |           1 / 0 |            100% |     38 ms / 38 ms | Una muestra; insuficiente para calificar.                |
| UnitTestAgent             |           2 |           2 / 0 |            100% |   34,4 s / 59,8 s | Una muestra nueva: prueba del panel, 5/5, 8,8 s.         |
| EnvMeshAgent              |           1 |           1 / 0 |            100% |     1,2 s / 1,2 s | Una muestra.                                             |
| DocFreshnessAgent         |           1 |           1 / 0 |            100% |   48,3 s / 48,3 s | Una muestra.                                             |
| PredictionValidationAgent |           1 |           1 / 0 |            100% | 137,5 s / 137,5 s | Una muestra; lenta.                                      |
| SecurityTestAgent         |           1 |           0 / 1 |              0% |   12,2 s / 12,2 s | Un fallo; falta inspeccionar la causa antes de corregir. |
| GuardianBriefingAgent     |           1 |           1 / 0 |            100% |     4,7 s / 4,7 s | Una muestra.                                             |

**Sin ejecuciones registradas (31):** AccessibilityTestAgent, AutoDiscoveryAgent, AutoRepairAgent, ChronosAgent, CodeAnalysisAgent, CodeGenerationAgent, CompilerFixAgent, ContextAgent, ContextBrokerAgent, CreativityAgent, DebtTrackerAgent, DocumentationAgent, E2ETestAgent, InsightsAgent, IntegrationTestAgent, MarketAgent, MigrationValidatorAgent, NexusAgent, ObservabilityAgent, OutputTransformerAgent, PatchAgent, PerformanceTestAgent, PredictionsAgent, SemanticReviewAgent, ServiceGuardianAgent, TechnologyAgent, TestExecutionAgent, WarningCleanerAgent, WebSearchAgent y WorkspaceWriterAgent.

## Hallazgos priorizados

### P0 — corregidos en esta iteración

1. **Dashboard con datos fabricados.** Se añadió `GET /api/v1/autonomous-rust/capacity`, proxy autenticado a :8084. La UI ya no calcula éxito desde nodos activos y presenta gráficos de barras con colores.
2. **Catálogo de agentes desactualizado.** `AgentTasksPanel` consulta `/api/v1/autonomous-rust/list`; los agentes directos corresponden al registro actual.
3. **Muestras ausentes parecían éxito.** Tasas y latencias aceptan `null`; se muestra estado sin muestras o sin outcome. Se incluye p95 y el alcance global del bus queda visible.
4. **Helper legado engañoso.** AutoRouter dejó de traducir heartbeat a latencia de ejecución y éxito perfecto.
5. **Predicción no visible en la salida del agente.** La respuesta Rust ahora adjunta puntaje, confianza, muestras, modo de selección y duración estimada contra real; el dashboard ya los presenta. `cargo check` pasa, pero el proceso :8084 que está corriendo usa el binario anterior y debe reiniciarse para activar el contrato nuevo.

### P1 — cerrar los loops operativos

1. Levantar y comprobar Prometheus, Alertmanager y Grafana en el stack local; validar que targets scrapean y que una alerta de prueba llega a `ObservabilityAgent`. Criterio: target health y alerta visibles, auto-dispatch permanece apagado durante validación.
2. Alinear `/ready` con dependencias requeridas. Hoy Express readiness comprueba DB, así que “ready” no detecta sidecars degradados. Criterio: respuesta por dependencia y estado agregado coherente con los sidecars obligatorios.
3. Hacer persistente/recuperable el acumulador del EventHub antes de reiniciar :8084. Criterio: restart/replay de Redis Streams conserva conteos, percentiles y filtros por repo; un snapshot exportable permite validar los valores antes y después.
4. Completar el loop de feedback operativo: el panel ya no muestra métricas incompletas de Nexus ni botón de aprendizaje vacío; cada resultado y predicción se muestra con la tarea. Aún falta una fuente persistente dedicada para auditar predicción→resultado y calibración histórica desde el dashboard.
5. Probar login, refresh, logout, RLS, cola offline y reconciliación con dos dispositivos. No cambiar el esquema hasta tener resultados de la auditoría Supabase/RLS.

### P2 — reducir ambigüedad y hacer predicciones verificables

1. Añadir filtro por repo a métricas de capacidad para que un workspace no consuma historial mezclado; conservar vista global como opción explícita. Criterio: tests con dos repos y aislamiento exacto.
2. Revisar el informe de wiring por endpoints concretos. El scanner reporta 2.253 rutas Express, 1.964 “no llamadas”, 288 variables ausentes y 7.473 símbolos Rust huérfanos; son conteos estáticos, no evidencia individual de código muerto. El supuesto endpoint perdido `/api/llm/chat` es un falso positivo: está cubierto por rewrite y el upstream respondió.
3. Resolver la ambigüedad entre root Vite y `landing-next` canónico, y comprobar que workflows/builds generan el artefacto que consume el deploy. No hacer despliegues mientras Railway/GitHub estén fuera de alcance.
4. Registrar predicción, decisión, resultado y contexto de routing para evaluar precisión, calibración por tamaño de muestra y efecto sobre latencia/éxito. No permitir que el score heurístico se interprete como probabilidad.

### P3 — evolución autónoma con control

Mantener aprendizaje/recomendaciones en modo observación hasta medir calidad. Luego: sandbox reproducible → revisión humana para cambios de código/configuración → canary con rollback → ampliación por métricas. Criterio para cada etapa: mejora frente a baseline, regresión bajo umbral acordado y rollback comprobado. Ningún loop debe auto-publicar ni cambiar producción a partir de una predicción sin estas puertas.

## Contraste con el enjambre

Se enviaron encargos de solo lectura, etiquetados con repo y sin pipeline de reparación:

- **WiringAuditAgent** devolvió conteos grandes y un candidato missing endpoint. La verificación local encontró el rewrite de `/api/llm/chat` y upstream vivo: el hallazgo era un falso positivo. El resto de conteos requiere inspección por símbolo/ruta antes de usarse como deuda.
- **SecurityAgent** examinó únicamente `server/middleware/auth.ts`: reportó cero hallazgos SAST en ese alcance, pero Guardian no certificó cumplimiento. Esto no es una auditoría integral ni certificación de seguridad.
- **PlanningAgent**, con el mismo brief integral usado para esta revisión, devolvió tres pasos genéricos, sin criterios de aceptación ni evidencia; propuso WebSearchAgent para inspeccionar el repo. El predictor marcó confianza 0.1/riesgo medio aunque el plan indicó riesgo global 0. No se ejecutó el pipeline porque esa salida no justifica una acción.
- **GoalOrchestrator**, encargado de un plan de remediación de solo lectura, tardó 65,2 s y devolvió 3 pasos (RepoInspectorAgent, WebSearchAgent, InsightsAgent), todos sin criterios de aceptación ni dependencias. Declaró 3,5 horas estimadas y riesgo general 55/100, mientras su metadata daba riesgo bajo/confianza 0,72 y recomendaba continuar. No se ejecutó el pipeline: la salida no cumple el pedido de rutas concretas, evidencia ni criterios verificables.
- **RepoInspectorAgent** agotó su timeout de 180 segundos al recibir el encargo integral. No produjo hallazgos.
- **UnitTestAgent**, encargado solo de verificar el hook del panel (sin escritura), ejecutó `npx vitest run src/app/admin/internal/swarm-intelligence/page.test.tsx`: **5/5 pruebas**, 8,8 s. El predictor consultado después reportó 1 muestra para `UnitTestAgent/dashboard_verification`, score 0,926 y confianza 0,167. Son señales de rendimiento de esta tarea, no una probabilidad ni evidencia suficiente para calificar al agente.
- Esta ejecución dejó un hallazgo de despliegue local: el proceso vivo de `:8084` no incluyó `agent_performance_prediction` ni `agent_selection_mode` en su respuesta, aunque el código actualizado ya compila. El proceso sigue usando un binario anterior. No se reinició: al ser volátil el acumulador del EventHub y comenzar el consumidor desde eventos nuevos por defecto, podríamos perder las 60 observaciones actuales. Hace falta asegurar replay/persistencia antes del reinicio; luego quedará activo el contrato nuevo.

Conclusión: el enjambre aporta señales y telemetría real, pero sus planes no sustituyen el chequeo de rutas y datos. En esta ejecución el informe está basado en código y endpoints contrastados; los resultados de agentes se usan como evidencia adicional con su alcance y límites explícitos.

## Abrir el panel en la computadora

No requiere un ejecutable: es una página web servida localmente y se abre en el navegador. La ruta es `/admin/internal/swarm-intelligence` sobre el puerto del frontend local (normalmente `http://127.0.0.1:3000`). Se puede guardar como favorito o crear un acceso directo del navegador.

El repo tiene `npm run dev:all`, que valida que los datos locales apunten a loopback, y deja una terminal abierta para detener su supervisor con Ctrl+C. **Ese comando solo arranca el frontend, Express y el monolito Rust**; el dashboard del enjambre además necesita `rust-autonomous-sidecar :8084` y `rust-prediction-sidecar :8087`. El propio supervisor indica que Supabase Auth local no está configurado, así que cargar la página no garantiza una sesión de administrador ni acceso autenticado a sus métricas. Antes de ofrecer un acceso directo de “un clic” con datos, falta consolidar un arranque local que incluya esos servicios y una forma local de autenticación.

## Verificación de esta iteración

- `npm exec vitest run src/hooks/swarmCapacity.test.ts src/app/admin/internal/swarm-intelligence/page.test.tsx` en `landing-next`: **8/8 pasan**.
- `npx tsc --noEmit --pretty false` en `landing-next`: **bloqueado por un archivo fuera de esta iteración** — `src/app/orbita/page.tsx` importa `./OrbitaExperience`, pero ese módulo no existe en el árbol (`page.tsx` está sin seguimiento de Git). El typecheck no reportó errores en los archivos del panel.
- `npx tsc --noEmit --pretty false -p server/tsconfig.json`: **pasa**.
- `cargo check --manifest-path rust-autonomous-sidecar/Cargo.toml` (wrapper serial): **pasa**, con warnings preexistentes del workspace.
- `git diff --check` limitado a los archivos editados: **pasa**.
- `GET :8084/api/v1/subagents/capacity` con la clave local del sidecar: **42 agentes**, 11 con ejecuciones, 31 sin muestras y 60 eventos; no se imprimió ni expuso la clave.
- Revisión ejecutada por el enjambre: `UnitTestAgent` completó 5/5 pruebas en 8,8 s; consulta posterior al predictor: 1 muestra, score 0,926, confianza 0,167.
- Ciclo predictivo observado: 0 → 1 muestra después de una ejecución exitosa; la respuesta del agente tardó 7.829 ms y el feedback fue asíncrono.
- El panel visual está en `/admin/internal/swarm-intelligence`; requiere frontend local, sidecars :8084 y :8087, y una sesión autenticada de administrador.
- `GET http://127.0.0.1:3000/admin/internal/swarm-intelligence`: respondió **200** (43 KB); esto verifica que la ruta carga, no la autenticación ni las métricas protegidas.
- No se necesita un ejecutable. `npm run dev:all` inicia solo frontend/Express/monolito; hoy no inicia el orquestador ni el predictor y el entorno local no tiene Supabase Auth configurado.
- El proceso activo de :8084 no se reinició; por eso la prueba de agente usó la instrumentación existente y no pudo confirmar todavía la nueva metadata añadida al resultado en Rust.
- Express rechazó una llamada sin sesión (**401**); no se verificó el proxy con una sesión de navegador autenticada.
- No hubo build de producción ni deploy. Railway/GitHub y producción quedan sin verificar.
