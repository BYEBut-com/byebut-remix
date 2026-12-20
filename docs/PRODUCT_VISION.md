# ByeBut — Visión de producto

> **Actualizada: 2026-12-20.** Esta visión describe el propósito del sistema; no es un catálogo de dashboards ni una declaración de que todas sus capacidades ya estén completas. La implementación verificable y sus límites se mantienen en `docs/STATE.md`, `docs/PENDIENTES.md`, código y pruebas.

## 1. La visión

**ByeBut construye un sistema de desarrollo que aprende mientras convierte ideas en capacidades reales.**

La unidad central no es una app, un vertical, un endpoint ni un modelo. Es el ciclo completo que ayuda a una persona a:

1. capturar una idea y volverla una pregunta o hipótesis comprobable;
2. investigar el contexto relevante y consultar conocimiento acumulado;
3. descomponer el trabajo, asignar agentes y declarar permisos y alcance;
4. producir código, contenido, simulaciones u otros artefactos;
5. probarlos contra criterios explícitos;
6. reparar fallas con el resultado real de la verificación;
7. registrar procedencia, métricas y decisiones;
8. aprender de los resultados para mejorar la siguiente ejecución;
9. contrastar esa mejora contra una línea base y competidores, sin declarar victoria por intuición.

La ambición es cerrar este ciclo con cada vez menos trabajo perdido entre idea, ejecución y evidencia. El sistema todavía está en construcción: tener un agente, una ruta o una demo no demuestra por sí solo un ciclo completo ni autonomía confiable.

## 2. Qué lugar ocupan las apps y verticales

Familias, escuelas, empresas, agricultura, energía, medios, robótica, casino u otros dominios no son productos aislados que definan por separado la identidad de ByeBut. Son **contextos donde el sistema aplica, prueba y amplía sus capacidades**. Una capacidad reusable que nace en un contexto puede después servir a otros.

Las APIs, agentes, sidecars, simuladores y experiencias pueden ser útiles por sí mismos y eventualmente sostener ingresos. Eso es una vía de validación y continuidad, no el propósito que reemplaza al sistema de aprendizaje y desarrollo. No se debe optimizar la narrativa para “vender una vertical” si eso oculta el ciclo que las conecta.

La superficie pública puede presentar una experiencia sencilla y específica. La plataforma interna puede ser extensa. No se expone el IDE, el Swarm ni sus controles internos como producto público sin diseño, autorización y evidencia correspondientes.

## 3. Tres loops que deben converger

### A. Loop de creación

**Idea → investigación → plan → ejecución → pruebas → reparación → resultado utilizable.**

Un cambio cuenta como terminado cuando cumple su criterio de aceptación y se puede demostrar; no cuando un agente dice que terminó o cuando se generó un archivo.

### B. Loop de aprendizaje

**Resultado observado → procedencia → outcome → calibración → memoria recuperable → decisión futura mejor informada.**

El Predictor puede estimar y medir resultados donde haya datos. La batería canónica puede dar contexto a ejecuciones posteriores. Ninguno debe presentarse como una mejora automática si no hay outcomes verificables que la sustenten.

### C. Loop competitivo

**Prueba comparable → brecha medible → siguiente desafío → nueva prueba.**

La comparación busca descubrir qué sistema resuelve mejor cada clase de trabajo y en qué condiciones. No es una tabla de marcas basada en marketing ni una carrera por proclamar un ganador total.

El salto decisivo es que estos loops dejen de ser herramientas dispersas y formen un proceso observable: ejecución conectada, evaluación fresca, claims respaldados y memoria que realmente influye en la siguiente decisión.

## 4. Qué tenemos hoy — lectura acotada a evidencia

La actividad del 4 al 20 de diciembre amplió el trabajo desde identidad, enrutamiento y agentes hasta verificación, auto-reparación, operación multi-repo y métricas. El historial local contiene **214 commits no mergeados fechados en ese intervalo**; la cuenta incluye código, documentación, reportes y mantenimiento, no equivale a 214 features completas.

| Capacidad                                       | Evidencia actual                                                                                                                             | Estado honesto                                                                                                                     |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Orquestar agentes y workflows                   | Sidecar autónomo, contratos, workflows, BrowserAgent, CLI/ACP y ejecución en varios workspaces (`docs/STATE.md`; `rust-autonomous-sidecar/`) | Hay componentes conectados y ejecuciones probadas; no toda tarea ni todo agente tiene cobertura equivalente.                       |
| Controlar quién escribe y qué puede tocar       | Nervio, credenciales verificables de agentes, scopes, políticas, `write_paths`, GitAgent y precondiciones hash read-before-write             | Controles existentes con rutas de verificación; no significan que cualquier tarea se pueda ejecutar sin supervisión.               |
| Verificar y reparar cambios                     | Verificador de imports y TypeScript, errores estructurados hacia reparación, métricas de verificación y loops verify→repair                  | Base real y pruebas registradas; falta demostrar tasa sostenida de éxito y cero regresiones en una suite representativa.           |
| Aprender de outcomes y seleccionar herramientas | Routing LLM por tarea, feedback/outcomes, Predictor, calibración y batería RAG                                                               | Infraestructura existente; el valor incremental por ejecución y la mejora frente a una línea base todavía deben medirse por tarea. |
| Mantener la operación viva                      | Health checks, auto-remediación, blue-green, reintentos de bind en la flota reportados en `docs/STATE.md`                                    | Se registran despliegues y checks; disponibilidad y MTTR requieren series temporales, no una captura aislada.                      |
| Trabajar en dominios diversos                   | Media, video, investigación, agricultura, mercado de datos, simulación matemática y Superarita                                               | Capacidades de profundidad desigual. Un simulador no equivale a hardware físico; un endpoint no prueba un producto completo.       |
| Comparar resultados de forma reproducible       | ByeBut Bench tiene suites de APIs/HTTP, scorecards y metodología pública descrita en `docs/BENCH_PRODUCT_SPEC.md`                            | Sirve para targets compatibles; no compara por sí solo todo el ciclo de desarrollo de agentes.                                     |

### Lo que todavía no se puede afirmar

- Que ByeBut ya supera a Microsoft, Google, OpenAI, Anthropic, Cursor o Devin como sistema general.
- Que el Swarm resuelva autónomamente cualquier repositorio o cierre siempre el ciclo sin intervención.
- Que exista una métrica única, fresca y comparable de velocidad, calidad, coste y esfuerzo humano para todo el trabajo del 4 al 20.
- Que resultados de simulaciones, demos, reportes históricos o endpoints presentes sean evidencia de uso sostenido en clientes o producción.

El repositorio también documenta límites abiertos; entre ellos, cobertura desigual de pruebas y agentes, fallos de schedulers, conectores que dependen de credenciales, medición incompleta de costes y tareas de dominio aún en CRUD o modo de simulación. El estado vigente debe leerse en `docs/PENDIENTES.md` y verificarse contra el runtime cuando el claim dependa de él.

## 5. Escalera de competencia: el “Mortal Kombat” de desarrollo

La escalera es un **plan de medición progresivo**, no una afirmación de que los niveles ya se ganaron. Se avanza solo con resultados reproducibles:

| Nivel                     | Desafío                                                                                   | Evidencia para pasar                                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 1. Resolver               | Completar una tarea pequeña y delimitada                                                  | Artefacto correcto y criterio de aceptación aprobado.                                                               |
| 2. Modificar un repo      | Navegar contexto y cambiar varios archivos coherentemente                                 | Build/typecheck/test pertinentes, diff revisable y sin archivos fuera de alcance.                                   |
| 3. Verificarse            | Detectar errores reales del propio cambio y repararlos                                    | Falla reproducible antes; verificación verde después; ningún éxito fabricado.                                       |
| 4. Mantener el loop       | Planificar, ejecutar, probar, reparar y devolver evidencia con intervención humana medida | Repetición en tareas variadas, con reintentos, fallos y escalaciones reportados.                                    |
| 5. Aprender               | Usar historial/outcomes para mejorar una decisión futura                                  | Comparación con baseline sin memoria, muestra suficiente y mejora que persiste fuera de la tarea de entrenamiento.  |
| 6. Coordinar agentes      | Dividir trabajo y combinar propuestas/verificación sin conflictos                         | Calidad final, tiempo total y carga humana mejores que el mejor agente individual bajo el mismo presupuesto.        |
| 7. Escalar y sostenerse   | Repetir el proceso en repos y dominios distintos                                          | Resultados por dominio, fiabilidad operativa y coste total medidos; fallos y límites publicados.                    |
| 8. Mejorarse como sistema | Elegir y verificar cambios en su propio proceso de desarrollo                             | Cambios reversibles, gates independientes, evidencia antes/después y aprobación humana en acciones de alto impacto. |

### Cómo jugar la escalera

Cada “combate” debe fijar versión del competidor, tarea, repositorio/fixture, presupuesto de tiempo y herramientas, modelo disponible, intentos y reglas de red. Hay que registrar como mínimo:

- tasa de aceptación correcta y severidad de defectos escapados;
- tiempo hasta primer resultado válido y tiempo total hasta aceptación;
- número de intentos/reparaciones y minutos de supervisión humana;
- pruebas pertinentes aprobadas, cambios fuera de alcance y regresiones;
- coste medible (tokens/llamadas/infra) y fallos de disponibilidad, si hay datos;
- procedencia, versión, método y muestras de cada métrica.

Los niveles pueden tener ganadores distintos. Un sistema puede vencer en latencia y perder en calidad, coste, privacidad o necesidad de intervención. Se comparan distribuciones y casos repetidos, no una sola corrida.

## 6. Matriz de adversarios y referentes

Estos son **referentes para construir pruebas**, no resultados de una auditoría comparativa reciente ni una afirmación de equivalencia de capacidades. El producto y la versión exactos se fijan en cada benchmark.

| Arena                               | Referentes a desafiar                                                           | Pregunta que medimos                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Asistencia de código en editor      | Microsoft/GitHub Copilot, Cursor                                                | ¿Quién comprende mejor el repo, hace el cambio mínimo y pasa las mismas pruebas?                             |
| Agente de código que ejecuta tareas | OpenAI Codex, Claude Code, Devin                                                | ¿Quién completa más tareas reales con menor tiempo, menos correcciones humanas y menos regresiones?          |
| Modelos y herramientas generales    | Google Gemini, OpenAI, Anthropic y otros disponibles                            | ¿Qué modelo es más adecuado por tipo de tarea, calidad, demora, coste y restricciones?                       |
| Orquestación de agentes             | Frameworks y servicios multiagente vigentes que se seleccionen para cada prueba | ¿La coordinación mejora el resultado frente al mejor agente individual o solo agrega latencia y complejidad? |
| Infraestructura de medición         | Benchmarks públicos y suites reproducibles                                      | ¿Las puntuaciones tienen metodología transparente, ground truth apropiado y resultados repetibles?           |

“Microsoft”, “Google”, “OpenAI”, “Anthropic”, “Cursor” y “Devin” delimitan una primera lista de referentes; no son una lista exhaustiva ni versiones congeladas. La siguiente versión debe registrar los productos concretos, fechas, condiciones, fuentes públicas y resultados del ensayo.

## 7. Principios de producto y de prueba

1. **El usuario conduce; el sistema amplifica.** El sistema entiende, ejecuta y aprende dentro del alcance autorizado; no reemplaza la dirección humana.
2. **Demostrar antes de declarar.** Separar claramente idea, prototipo, simulación, test local, integración, despliegue y operación sostenida.
3. **Comparar la tarea completa.** No enfrentar solo modelos cuando el objetivo real incluye contexto, edición, shell, tests, reparación, historial y supervisión.
4. **No optimizar una sola cifra.** Velocidad sin corrección, autonomía sin control o volumen sin valor empeoran el sistema.
5. **Aprendizaje con trazabilidad.** Cada outcome útil declara fuente, método, fecha y limitaciones. El predictor asesora; las reglas deterministas y los gates conservan autoridad en permisos, datos, pagos y operaciones críticas.
6. **Memoria recuperable, no decorativa.** Un aprendizaje cuenta cuando una ejecución posterior lo recupera y puede mostrar un efecto medible.
7. **Privacidad y seguridad desde el diseño.** Datos y credenciales solo se usan para la tarea autorizada; secretos y datos sensibles no se convierten en ejemplos de entrenamiento.
8. **Iterar con cortes pequeños.** Probar hipótesis, conservar evidencia, revertir con seguridad y priorizar el cuello de botella medido.
9. **La UI pública traduce la tecnología.** No obliga al usuario promedio a entender sidecars, agentes, endpoints o jerga interna para beneficiarse del trabajo.
10. **Los productos B2B son resultados posibles del sistema.** Se validan por utilidad, adopción, soporte y economía reales; no se inventan clientes ni tracción.

## 8. Próxima frontera

La prioridad estratégica no es sumar otra lista de herramientas. Es **unificar y medir el loop de desarrollo**:

1. Definir un conjunto de tareas representativas y repetibles que cubra edición, depuración, investigación y cambios multiarchivo.
2. Establecer un baseline por tarea y capturar tiempo, calidad, reparación, supervisión y costes con procedencia.
3. Conectar outcomes de ejecución con predictor y memoria, y verificar que cambian decisiones futuras.
4. Ejecutar la misma batería contra referentes concretos y publicar una matriz por dimensión, no un ranking agregado engañoso.
5. Usar las brechas para elegir el próximo “combate”, conservar el control humano y repetir.

El criterio de avance no es cuántos agentes, endpoints o productos se agregan. Es cuánto más capaz, confiable, medible y útil se vuelve el sistema completo, ciclo tras ciclo.
