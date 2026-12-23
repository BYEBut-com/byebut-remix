# ✅ Spec de piloto: enjambre de escenarios y medición de misiones

> **Estado:** spec listo para evaluar; el piloto de impacto todavía no está implementado.
> **Corte de evidencia:** 2026-12-21, hora de Montevideo.
> **Propósito:** decidir con datos si explorar hipótesis y escenarios antes de ejecutar misiones mejora resultados lo suficiente como para justificar una integración.

## 1. Pregunta que se quiere responder

¿Un sistema que genere hipótesis alternativas, las explore en escenarios y las contraste con evidencia mejora la tasa de éxito, la calidad de aceptación o el tiempo de las misiones frente al flujo actual?

No se busca un “cerebro” que reemplace los motores existentes. Se busca probar una forma de componerlos y, si no mueve una métrica elegida de antemano, no generalizarla.

## 2. Lo que ya existe — y lo que no

| Componente | Evidencia actual | Límite |
|---|---|---|
| **Self-play medido v2** | `rust-prediction-sidecar/src/api/self_play.rs` lo apoda “AlphaZero”. Ejecuta probes reales, compara duración predicha con medida y alimenta aprendizaje. | No es una búsqueda general de hipótesis causales ni un AlphaGo completo. |
| **Combination Search / MCTS-lite** | `rust-prediction-sidecar/src/prediction_modules/combination_search.rs` hace replay walk-forward del historial para rankear subconjuntos de predictores. Exige al menos 30 records, 60% de folds ganados y 5% de mejora para ser elegible. | Es una búsqueda offline y de predictores; no crea ni ejecuta mundos físicos alternativos. |
| **UniverseSim** | `docs/UNIVERSE_SIM_SPEC.md`, `rust-prediction-sidecar/src/api/simulations.rs` y `rust-autonomous-sidecar/src/subagents/sim_scenario_agent.rs` implementan escenarios deterministas con ramas, semilla, diferencias, invariantes y reporte de outcome. | El dominio implementado es resiliencia de infraestructura; no hay modelo de tránsito, accidentes ni causalidad física general. |
| **Optimizador de SuperARITA** | `rust-superarita-sidecar/src/design.rs::optimize` combina el grid determinista con candidatos externos en `include_candidates`, y los rankea por factibilidad, autonomía, estabilidad, masa/costo. | Es un barrido de parámetros con scoring de dominio, no self-play ni un enjambre interno. |
| **Procedencia de datos en SuperARITA** | Sus respuestas de telemetría y evaluación declaran `measurement_sources`: física simulada, salud del stack medida en vivo, cobertura de cámara estimada desde configuración y sensores físicos no conectados. | El oráculo queda `unavailable` y sus métricas son `null` si faltan datos de calibración; p50/skew también son `null` sin muestras exitosas. No equivale a lecturas del robot ni a evidencia de rendimiento físico real. |
| **Cognitive Mesh** | `docs/COGNITIVE_MESH_ARCHITECTURE.md` propone descubrimiento cross-domain, síntesis y debate. La misión `cognitive-discovery-sweep` está registrada. Hay un `reports/improvements-latest.json` de schema `improvement-discovery/v1`, con 6 propuestas al último registro. | La misión no figura en la programación actual y no había una ejecución de ella activa al consultar. El documento es diseño, no prueba de impacto causal. |

### 2.1 El número de SuperARITA

El grid de `design.rs` tiene 7 dimensiones de 3 opciones, una de 2 y una de 3:

```text
3^7 × 2 × 3 = 13.122 configuraciones
```

La última dimensión corresponde a las suites de cámara. El comentario del código habla de “~4.4k” antes de multiplicar por esas 3 suites; el loop completo genera 13.122. La respuesta del optimizador reporta `evaluated`, por lo que el contador verificable debe salir de esa respuesta.

El dato de **0,13 segundos** mencionado en la conversación no quedó corroborado por una medición reproducible en este corte; el código consultado no instrumenta explícitamente ese wall-time. No debe convertirse en claim de performance todavía.

## 3. Lectura cuantitativa del estado actual

Snapshot local de `.agents/data/async_tasks.json`:

- Retiene hasta **200** registros de tareas asíncronas.
- De esos, **48** tienen `agent_name=MissionDeductor`; su resultado anidado permite atribuir **46** a nombre de misión y deja **2** sin atribución.
- Estados de esos 48: **22 completadas**, **25 fallidas**, **1 cancelada**.
- Éxito entre intentos no cancelados: `22 / (22 + 25) = 46,8%`.
- Intervalo Wilson aproximado al 95% para esa proporción: **33,3%–60,8%**. La incertidumbre es grande y las misiones no son homogéneas.
- Duración de las 47 tareas completadas o fallidas, calculada como `completed_at - created_at`: **p50 34,1 s** (mediana), **p90 905,8 s** (nearest-rank: observación `ceil(0,9 × n)`). El p90 refleja una cola larga, no el tiempo típico de todas las misiones.

Muestras por misión que se repitió en esa ventana:

| Misión | n | Completadas / fallidas | Éxito entre no canceladas |
|---|---:|---:|---:|
| `dashboard-theming-spec-2026-12-19` | 5 | 0 / 5 | 0% |
| `higiene-huerfanos` | 4 | 1 / 3 | 25% |
| `perf-blockers-analysis` | 3 | 3 / 0 | 100% |
| `security-surface-audit` | 3 | 3 / 0 | 100% |

Estos tamaños son demasiado chicos para declarar que una misión es buena o mala; sirven para mostrar por qué hay que segmentar por nombre, versión y tipo de trabajo. No sumar misiones distintas en una sola cifra sin mostrar `n`.

En la lista viva de las últimas 50 tareas había **0 en ejecución**, **43 completadas** y **7 fallidas**. Es una mezcla de agentes y schedulers, no una tasa de éxito de misiones. El status del sidecar tampoco demuestra que una misión recurrente esté programada.

El endpoint de simulación se probó en modo no persistente (`consult_ensemble=false`, `live_health=true`, semilla 42): devolvió las cuatro ramas `healthy`, `partition`, `saturation` y `node_loss`, con **58/42/1/60 eventos entregados** respectivamente y **0/2/0/0 violaciones**. Esto verifica que el simulador produce resultados diferenciados en ese run; no son datos de accidentes reales ni evidencia causal.

### Instrumentación existente que se debe reutilizar

- El registro de tareas preserva el estado terminal y el resultado de `MissionDeductor`, pero su retención está acotada a 200 registros.
- Las respuestas de misión contienen nombre, `success`, `duration_ms`, resultados por step y `acceptance_review`.
- `server/routes/metrics.ts` ya tiene emisión/consulta UMS sobre Redis. Sin embargo, la tarea Nervio abierta para “medición universal” incluye `server/services/universalMetrics.ts` y tests que no existen en disco al corte; no equivale a un pipeline probado de métricas por misión.
- El cron de misiones existe, pero `cognitive-discovery-sweep` no está en la programación configurada. Un artefacto de descubrimiento reciente no significa que la misión esté ejecutándose de forma periódica.

## 4. Hipótesis de arquitectura: enjambre dentro del enjambre

La propuesta a probar es una composición de niveles, no un único agente:

1. **Enjambre exterior — descubrir y formular:** agentes con perspectivas distintas proponen mecanismos, variables relevantes y explicaciones alternativas. Cada propuesta conserva su evidencia y sus supuestos.
2. **Enjambres interiores — explorar ramas:** para cada hipótesis, grupos acotados generan escenarios y rangos de parámetros; sus ramas quedan separadas y reproducibles.
3. **Evaluador determinista — medir y filtrar:** el simulador ejecuta las ramas con seed fija; reglas y métricas deterministas comprueban restricciones, factibilidad y resultados. El LLM puede proponer, pero no certificar un invariante.
4. **Verificador adversarial — cuestionar:** intenta refutar el mecanismo propuesto, busca variables omitidas y señala cuándo solo hay correlación.
5. **Aprendizaje con outcome observado:** solo la rama que se ejecuta en la realidad recibe outcome observado. Las otras permanecen como contrafactuales simulados; no se entrenan como si fueran hechos.

La conexión ya visible en SuperARITA —grid determinista más candidatos del swarm— es un precedente pequeño de los niveles 1 y 3. No demuestra todavía que haya un swarm anidado ni que esa combinación mejore el resultado.

Presupuesto obligatorio del piloto: máximo de ramas, pasos, tiempo y costo definidos antes de correr; early-stop cuando el ranking sea estable o el valor esperado de otra exploración sea bajo. Reportar por separado trabajo calculado, candidatos factibles, candidatos verificados y propuestas rechazadas.

## 5. Caso de la esquina: vocabulario de evidencia

El ejemplo de accidentes sirve para diseñar el razonamiento, no como dominio implementado ni como dataset disponible.

| Nivel | Qué permite afirmar |
|---|---|
| **Observado** | Hubo `N` accidentes en esa ubicación y ventana temporal, de una fuente y frescura declaradas. |
| **Tasa comparable** | Accidentes por exposición —por ejemplo, por cantidad de cruces vehiculares—, no solo el conteo bruto. |
| **Hipótesis de mecanismo** | Visibilidad, pendiente, prioridad, sentido de circulación, iluminación o frenado podrían contribuir; cada variable necesita datos y definición. |
| **Simulado** | Bajo un modelo y supuestos declarados, cambiar visibilidad o geometría altera el resultado calculado. Esto es un what-if del modelo, no una observación del mundo. |
| **Causalmente respaldado** | El mecanismo resiste un diseño empírico apropiado: intervención autorizada o análisis observacional con controles, exposición y supuestos explícitos. |

Sin exposición, ubicación/tiempo consistentes, factores de confusión y outcome verificado, una concentración de accidentes no identifica por sí sola la causa. No se debe recomendar infraestructura vial real basándose solo en el simulador de software.

## 6. Diseño del experimento de valor

### Fase A — Baseline (hecha para este spec)

Congelar el snapshot de registros, reglas de inclusión y fórmulas. Separar misión, versión, tipo de tarea, resultado de acceptance, retries, steps fallidos/skipped y duración. No reescribir los estados históricos.

### Fase B — Piloto técnico (siguiente)

- Usar el dominio ya implementado de resiliencia de sidecars y misiones de bajo riesgo; no extender todavía a tráfico ni a acciones físicas.
- Comparar **control** (pipeline actual) con **tratamiento** (formulación de hipótesis + ramas acotadas + verificador + mismo pipeline de ejecución).
- Usar misiones elegibles y comparables, mismas reglas de aceptación y ventana de carga registrada. Preferir asignación aleatoria/alternada predeclarada cuando el trabajo sea seguro; si se usan históricos o la selección no es aleatoria, reportar asociación, no efecto causal.
- Inicialmente 30 ejecuciones por brazo pueden validar instrumentación y factibilidad; ese tamaño es exploratorio y no prueba un uplift pequeño.
- Mantener branch no ejecutada como simulada. Solo comparar predicción con observación cuando exista un outcome real y trazable.

### Fase C — Confirmación

Definir con el dueño de producto el **mínimo efecto que movería la aguja** antes de mirar resultados. Con la tasa histórica provisional de 46,8%, detectar una mejora de 10 puntos porcentuales con potencia del 80% y alfa bilateral del 5% requiere aproximadamente **391 observaciones por brazo**; para 20 puntos, aproximadamente **96 por brazo**. Son aproximaciones de dos proporciones y deben recalcularse con una baseline más estable, estratos y cancelaciones bien definidas.

Si no se alcanza el tamaño, reportar efecto estimado, intervalo de confianza y limitación; no convertir un piloto pequeño en claim de mejora.

## 7. Métricas que debe exponer cada misión

Todo porcentaje muestra numerador, denominador y ventana. Si el denominador es cero, devolver `null`/“sin muestra”, no 0%.

| Métrica | Fórmula / definición |
|---|---|
| Éxito terminal | `completed / (completed + failed)`; excluir canceladas e interrumpidas del denominador y mostrarlas aparte. |
| Tasa de fallo | `failed / (completed + failed)`. |
| Cancelación/interrupción | Conteo y porcentaje separados; no maquillarlos como éxitos ni fallas del agente. |
| Aceptación primera pasada | Misiones con todos los acceptance criteria verificados antes de reparación / misiones con review disponible. |
| Duración | p50 y p90 de `completed_at - created_at`; desglosar por estado y misión. |
| Retrabajo | Misiones con repair/retry / misiones terminales; mostrar número de rondas. |
| Dependencias | Steps skipped por falla upstream / steps declarados; conservar motivo y step de origen. |
| Cobertura de escenarios | Ramas simuladas, evaluadas, factibles, verificadas y con outcome real, cada una con su conteo. |
| Calibración predictiva | Brier para outcomes binarios; MAE/error normalizado para estimaciones numéricas, únicamente donde haya predicción y outcome real emparejados. |
| Coste de exploración | wall-time, ramas/estados evaluados y consumo disponible. Separar tiempo de simulación del tiempo real de ejecución. |

**Dimensiones de desglose:** `mission_name`, versión/hash de spec, `task_type`, agente, variante control/tratamiento, seed/modelo de escenario y periodo. No promediar dominios o escalas incompatibles.

## 8. Criterio de seguir, pausar o descartar

- **Seguir a una prueba confirmatoria:** los registros se atribuyen a misión y variante; los outcomes tienen evidencia; no se mezclan simulaciones con observaciones; el piloto no rompe límites de seguridad/costo; el efecto va en dirección útil.
- **Pausar y corregir instrumentación:** aparecen tareas sin atribución, acceptance no medido, resultados perdidos, cambios de versión sin marcar o ejecución desigual entre brazos.
- **Descartar la generalización:** el costo/latencia de la exploración supera el beneficio, el resultado no supera el mínimo efecto acordado, o la ventaja desaparece fuera de la muestra de ajuste.
- **No programar aún un sweep recurrente:** la misión `cognitive-discovery-sweep` ya existe pero no está programada; no habilitar una recurrencia hasta limitar llamadas externas, presupuesto, ownership del reporte y gates humanos.

## 9. Límites y no-objetivos

- No construir ahora un motor causal universal ni duplicar UniverseSim, Self-play o Combination Search.
- No llamar “causa” a una correlación, una opinión de agente o una diferencia entre ramas simuladas.
- No promover automáticamente oportunidades, cambiar portfolio, hacer deploy ni ejecutar acciones del mundo real.
- No agregar un nuevo dashboard antes de definir si el consumidor correcto es el UMS existente o el historial de misiones.
- No usar conteos globales de `MissionDeductor` como ranking de agentes: éxito, fallo, cancelación y complejidad deben segmentarse.

## 10. Criterio de aceptación de este spec

- Inventario distingue Self-play medido, Combination Search, UniverseSim, optimizador SuperARITA y Cognitive Mesh.
- Se documenta el cálculo reproducible de 13.122 candidatos y se marca que 0,13 s no quedó verificado.
- Se conserva la baseline con conteo, denominador, ventana y límites de retención.
- Se define una prueba control/tratamiento, métricas primarias/secundarias, guardrails y criterio estadístico.
- No se declara que el nuevo enfoque mejora misiones hasta medir outcomes comparables con intervalo y tamaño de muestra adecuados.
