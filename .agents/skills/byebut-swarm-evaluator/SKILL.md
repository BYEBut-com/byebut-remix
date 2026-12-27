---
name: byebut-swarm-evaluator
description: Evalúa agentes del enjambre ByeBut con ejecuciones, salidas y predicciones observables. Úsala para elegir agentes, verificar el ciclo predictivo o distinguir registro, actividad técnica e impacto; no para auditorías completas del stack.
last_sync: 2026-12-27
sync_status: current
version: 1.0.1
---

# Evaluador del Enjambre ByeBut

Mide qué hacen realmente los agentes y qué hacen los demás componentes con sus resultados. Para despachar tareas especializadas usa `byebut-excellence`; esta habilidad se centra en evaluación y evidencia. Responde en español.

## Evaluación

1. Verifica el servicio y su registro en vivo antes de invocar agentes. Consulta el código actual para descubrir capacidades, contratos y parámetros; no infieras habilidad por nombre, wrapper o documentación antigua.
2. Para cada agente, separa estado registrado, número de ejecuciones, resultados conocidos, éxitos/fallos, latencia, último evento, persistencia y repo. Usa métricas `p50/p95` solo con su tamaño de muestra. Sin muestras es “sin datos”; no es fallo ni éxito.
3. Elige el agente por encaje demostrado y diseña una tarea acotada con salida verificable. Para medir capacidad, prefiere solo lectura; etiqueta el repo y usa paths explícitos cuando corresponda. No lances varios agentes redundantes ni una reparación amplia para conseguir una primera muestra.
4. Si la tarea es asíncrona, conserva su `task_id`, consulta el resultado hasta completar y registra estado, duración, salida y errores. Un HTTP `202`, `success: true` o un mensaje redactado por el agente no prueba que su conclusión sea correcta: contrástala con código, endpoints o resultados de prueba.
5. Evalúa `predecir → decidir → ejecutar → feedback → volver a consultar`. Antes y después registra agente/tipo de tarea, score, confianza, cantidad y origen de muestras; observa que el feedback puede llegar después de la respuesta. Comprueba en código qué consumidor usa la predicción y si puede cambiar la asignación.
6. Lee la fórmula actual del predictor antes de interpretarla. Un score heurístico no es una probabilidad calibrada; una confianza alta con pocas muestras tampoco demuestra rendimiento. No atribuyas impacto comercial sin una medida del producto.

## Salida esperada

Usa una tabla con agente, tarea, muestras, éxito/fallo, latencia, resultado comprobado, fuente de predicción y límites. Separa:

- actividad medida;
- agentes registrados sin muestras;
- ejecuciones sin resultado conocido;
- impacto del producto que sí tenga medición independiente.

Recomienda ampliar, ajustar o fusionar agentes solo con tareas comparables, criterios de aceptación y evidencia suficiente. Si se requieren escrituras concurrentes, sigue `byebut-nervio`; no permitas que el predictor autorice cambios o despliegues por sí solo.

Antes de reiniciar el sidecar, inspecciona si EventHub y las tareas viven en memoria, si Redis está configurado y desde qué ID consume el stream. Preserva/reproduce los eventos antes de atribuir una caída de métricas a los agentes.
