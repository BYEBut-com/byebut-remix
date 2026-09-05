# Requirements Document

## Introduction

Sistema de inteligencia automatizada con razonamiento profundo y validación cruzada de fuentes para el proyecto ByeBut. Este POC de 2 semanas implementa un sistema de agentes Rust que:

1. Agregan conocimiento de 5 feeds tecnológicos heterogéneos (RSS, JSON API, HTML scraping)
2. Validan insights comparando múltiples fuentes para detectar consenso y contradicciones
3. Detectan obsolescencia temporal mediante registro de fechas y aplicación de decay factors
4. Aplican 13 tipos de análisis (6 matemáticos, 5 de razonamiento profundo, 1 ético, 1 cross-source)
5. Toman decisiones automáticas basadas en umbrales configurables incluyendo consenso y vigencia temporal

El sistema opera completamente en Rust como CLI, sin dependencias de LLMs externos, con persistencia en Supabase Postgres y capacidad de operar degradadamente sin Redis.

## Glossary

- **Sistema_Agregacion**: Módulo Rust que fetch y parsea feeds de 5 fuentes tecnológicas cada 6 horas
- **Motor_Relevancia**: Componente que calcula puntaje 0-100 basado en keywords y contexto proyecto
- **Calculadora_ROI**: Analizador que computa costo/beneficio/porcentaje ROI/payback period
- **Simulador_MonteCarlo**: Motor que ejecuta 1000 simulaciones con distribuciones probabilísticas
- **Modelo_Bayesiano**: Sistema que actualiza probabilidades usando prior/likelihood/posterior
- **Analizador_Sensibilidad**: Componente que varía inputs ±50% para identificar variables críticas
- **Matriz_Decision**: Evaluador que pondera 5 criterios (viabilidad, ROI, riesgo, tiempo, alineación)
- **Calculadora_Intervalo**: Motor que computa intervalos de confianza 95% para métricas clave
- **Motor_Analogias**: Sistema que busca casos históricos similares usando distancia semántica
- **Cuestionador_Socratico**: Generador de 4-6 preguntas críticas para desafiar asunciones
- **Detector_Sesgos**: Analizador que identifica recency/confirmation/sunk cost bias
- **Analizador_MultiNicho**: Evaluador de 7 dimensiones (técnico, negocio, usuario, operaciones, seguridad, escalabilidad, mantenibilidad)
- **Motor_Metricas_Temporales**: Sistema que ajusta puntajes según precisión histórica de predicciones
- **Motor_Razonamiento_Etico**: Evaluador de 6 principios éticos con poder de veto
- **Validador_Fuentes_Cruzadas**: Sistema que busca confirmación/contradicción en otras 4 fuentes
- **Detector_Obsolescencia**: Componente que aplica decay temporal y busca versiones actualizadas
- **Motor_Decision**: Componente que evalúa umbrales y decide ejecutar/omitir/pedir_aprobacion
- **Cliente_GitHub**: Integración que auto-crea issues cuando decision = ejecutar_ahora
- **CLI_Intelligence**: Interfaz de línea de comandos con 7 subcomandos
- **Schema_Intelligence**: Esquema Postgres con 5 tablas (insights, fuentes_feeds, decisiones_historicas, reportes_decision, validaciones_cruzadas)
- **Timer_Systemd**: Servicio que ejecuta escaneo cada 6 horas
- **Tabla_Insights**: Almacena insights detectados con metadata y keywords
- **Tabla_Validaciones**: Guarda resultados de validación cruzada y estado temporal
- **Factor_Decay**: Multiplicador 0-1 que penaliza insights antiguos según categoría
- **Consenso_Score**: Porcentaje 0-100 de fuentes que confirman el insight

## Requirements

### Requirement 1

**User Story:** Como sistema autónomo, quiero agregar insights de 5 fuentes tecnológicas cada 6 horas, para mantener conocimiento actualizado sobre Supabase, Google AI, CVEs, MercadoPago y GitHub.

#### Acceptance Criteria

1.1. WHEN el Timer_Systemd dispara ejecución cada 6 horas, THE Sistema_Agregacion SHALL fetch contenido de las 5 fuentes configuradas en FUENTES_POC

1.2. WHERE el tipo_feed es RSS, THE Sistema_Agregacion SHALL parsear XML usando librería feed-rs y extraer título/resumen/url/fecha_publicacion

1.3. WHERE el tipo_feed es JsonAPI, THE Sistema_Agregacion SHALL hacer request HTTP con User-Agent válido y parsear response JSON según schema NVD CVE 2.0

1.4. WHERE el tipo_feed es HtmlScraping, THE Sistema_Agregacion SHALL fetch HTML, aplicar selector CSS para changelog sections, y extraer título/contenido/url

1.5. WHEN el fetch de una fuente falla con timeout o HTTP error, THE Sistema_Agregacion SHALL log warning con source/error/timestamp y continuar con siguiente fuente

1.6. THE Sistema_Agregacion SHALL actualizar fuentes_feeds.ultima_revision con CURRENT_TIMESTAMP después de fetch exitoso

1.7. WHEN se detecta contenido nuevo (url no existe en Tabla_Insights), THE Motor_Relevancia SHALL calcular puntaje 0-100 basado en match de keywords configuradas

1.8. THE Motor_Relevancia SHALL asignar peso keywords: "supabase"=15, "security"=20, "api"=10, "performance"=12, "auth"=18, "payment"=15, "cve"=25

1.9. WHERE el puntaje_relevancia >= 30, THE Sistema_Agregacion SHALL insertar row en intelligence.insights con todos los campos requeridos

1.10. THE Sistema_Agregacion SHALL extraer keywords usando regex pattern \b[A-Z]{2,}\b y frecuencia term > 2 occurrences

### Requirement 2

**User Story:** Como analista de decisiones, quiero que cada insight ejecute 6 análisis matemáticos en paralelo, para obtener evaluación cuantitativa rigurosa en menos de 20 segundos.

#### Acceptance Criteria

2.1. WHEN se invoca CLI_Intelligence con subcomando "auto-decidir <insight_id>", THE Sistema SHALL iniciar ejecución paralela de 6 analizadores matemáticos usando tokio::spawn

2.2. THE Calculadora_ROI SHALL extraer costos estimados de metadata.costo_implementacion o usar default 1000 USD

2.3. THE Calculadora_ROI SHALL extraer beneficios de metadata.beneficio_estimado_mensual multiplicado por 12 meses

2.4. THE Calculadora_ROI SHALL calcular ROI porcentaje como ((beneficio - costo) / costo) * 100

2.5. THE Calculadora_ROI SHALL calcular payback period como costo / beneficio_mensual en meses

2.6. THE Simulador_MonteCarlo SHALL ejecutar 1000 iteraciones con distribuciones normales para costo (μ=estimate, σ=20%) y beneficio (μ=estimate, σ=30%)

2.7. THE Simulador_MonteCarlo SHALL calcular percentiles P10/P50/P90 de distribución ROI resultante

2.8. THE Simulador_MonteCarlo SHALL computar success_rate como porcentaje de simulaciones donde ROI > AUTO_EXEC_ROI_MINIMO

2.9. IF success_rate < 0.50, THEN THE Simulador_MonteCarlo SHALL log warning "Alta volatilidad detectada" con detalles percentiles

2.10. THE Modelo_Bayesiano SHALL usar prior probability de 0.50 para insights sin historial en categoria

2.11. WHEN existen decisiones_historicas para misma categoria, THE Modelo_Bayesiano SHALL calcular prior como tasa_exito_historica

2.12. THE Modelo_Bayesiano SHALL calcular likelihood basado en puntaje_relevancia normalizado y monte_carlo_success_rate

2.13. THE Modelo_Bayesiano SHALL computar posterior probability como (prior * likelihood) / evidence usando Bayes theorem

2.14. THE Analizador_Sensibilidad SHALL variar costo en rango [-50%, +50%] con step 10% y recalcular ROI para cada punto

2.15. THE Analizador_Sensibilidad SHALL variar beneficio en rango [-50%, +50%] con step 10% y recalcular ROI para cada punto

2.16. THE Analizador_Sensibilidad SHALL identificar variable_critica como aquella con mayor delta ROI absoluto

2.17. THE Matriz_Decision SHALL evaluar 5 criterios: viabilidad_tecnica (0-10), roi_esperado (0-10), nivel_riesgo (0-10 invertido), tiempo_implementacion (0-10 invertido), alineacion_estrategica (0-10)

2.18. THE Matriz_Decision SHALL aplicar pesos: viabilidad=0.25, roi=0.30, riesgo=0.20, tiempo=0.15, alineacion=0.10

2.19. THE Matriz_Decision SHALL calcular puntaje_matriz como suma ponderada normalizada a escala 0-100

2.20. THE Calculadora_Intervalo SHALL computar intervalos confianza 95% para métricas: roi_porcentaje, probabilidad_exito, tiempo_implementacion_dias usando t-distribution

2.21. WHEN cualquier analizador matemático falla con error, THE Sistema SHALL log error con stack trace y retornar score 0.0 para ese análisis sin abortar pipeline

### Requirement 3

**User Story:** Como sistema de razonamiento, quiero aplicar 5 análisis profundos que simulen pensamiento humano experto, para detectar patrones históricos, sesgos y riesgos no obvios.

#### Acceptance Criteria

3.1. THE Motor_Analogias SHALL buscar en Tabla_Insights casos con distancia coseno < 0.30 en vector embedding de keywords

3.2. THE Motor_Analogias SHALL rankear top 3 analogías por similitud semántica y recency (peso temporal 0.7 similitud + 0.3 recency)

3.3. WHEN encuentra decision_historica para analogía, THE Motor_Analogias SHALL extraer leccion_aprendida y ratio roi_real/roi_estimado

3.4. IF roi_real fue < 50% de roi_estimado en analogía, THEN THE Motor_Analogias SHALL aplicar penalty factor 0.80 a estimación actual

3.5. THE Motor_Analogias SHALL serializar resultado como JSONB con fields: analogias (array), factor_ajuste, lecciones

3.6. THE Cuestionador_Socratico SHALL generar mínimo 4 preguntas usando templates por categoría (e.g. "¿Qué asunciones críticas deben cumplirse para lograr el ROI estimado?")

3.7. THE Cuestionador_Socratico SHALL auto-responder preguntas usando heurísticas: buscar asunciones en metadata, identificar dependencies técnicas, evaluar market timing

3.8. THE Cuestionador_Socratico SHALL asignar nivel_confianza a cada respuesta (bajo/medio/alto) según evidencia disponible

3.9. IF alguna pregunta recibe respuesta con nivel_confianza = bajo, THEN THE Cuestionador_Socratico SHALL recomendar Decision::PedirAprobacion

3.10. THE Detector_Sesgos SHALL analizar recency bias comparando fecha_deteccion con distribución temporal histórica de insights exitosos

3.11. THE Detector_Sesgos SHALL detectar confirmation bias buscando keywords que coincidan con tech stack actual del proyecto en AGENTS.md

3.12. THE Detector_Sesgos SHALL identificar sunk cost bias cuando metadata contiene referencias a proyectos previos o inversiones existentes

3.13. WHERE detecta >= 2 sesgos significativos, THE Detector_Sesgos SHALL aplicar penalty 0.85 a puntaje final

3.14. THE Analizador_MultiNicho SHALL evaluar 7 dimensiones con escala 0-10: complejidad_tecnica, impacto_negocio, experiencia_usuario, carga_operacional, superficie_ataque_seguridad, capacidad_escalamiento, deuda_mantenimiento

3.15. WHEN metadata no contiene info para una dimensión, THE Analizador_MultiNicho SHALL usar score default 5.0 (neutral)

3.16. THE Analizador_MultiNicho SHALL calcular score agregado como promedio ponderado con pesos configurables via ENV vars

3.17. THE Motor_Metricas_Temporales SHALL calcular precision_historica como RMSE de predicciones ROI previas en misma categoria

3.18. WHERE precision_historica > 0.80, THE Motor_Metricas_Temporales SHALL aplicar boost factor 1.15 a confidence score

3.19. WHERE precision_historica < 0.50, THE Motor_Metricas_Temporales SHALL aplicar penalty factor 0.85 a confidence score

3.20. THE Motor_Metricas_Temporales SHALL guardar métricas en reportes_decision.precision_temporal como JSONB con fields: rmse, bias, num_samples

### Requirement 4

**User Story:** Como stakeholder ético, quiero que el sistema evalúe 6 principios éticos y vete automáticamente decisiones con score < 6.0, para prevenir daños no intencionados.

#### Acceptance Criteria

4.1. THE Motor_Razonamiento_Etico SHALL evaluar 6 principios: privacidad_datos (0-10), transparencia_algoritmica (0-10), equidad_acceso (0-10), seguridad_usuarios (0-10), sostenibilidad_ambiental (0-10), bienestar_digital (0-10)

4.2. WHEN insight implica procesamiento datos personales, THE Motor_Razonamiento_Etico SHALL asignar privacidad_datos <= 7.0 y agregar advertencia "Requiere DPA compliance check"

4.3. WHEN insight implica decisiones automatizadas sobre usuarios, THE Motor_Razonamiento_Etico SHALL asignar transparencia_algoritmica <= 6.0 y agregar advertencia "Requiere explicabilidad"

4.4. WHEN insight requiere hardware/suscripciones costosas, THE Motor_Razonamiento_Etico SHALL asignar equidad_acceso <= 6.0 y agregar advertencia "Barrera económica detectada"

4.5. WHEN insight introduce nuevos attack vectors (keywords: "api", "auth", "token", "credential"), THE Motor_Razonamiento_Etico SHALL asignar seguridad_usuarios <= 7.0

4.6. WHEN insight incrementa consumo energético estimado > 20%, THE Motor_Razonamiento_Etico SHALL asignar sostenibilidad_ambiental <= 6.0

4.7. WHEN insight relacionado con screen time/notifications/engagement hooks, THE Motor_Razonamiento_Etico SHALL asignar bienestar_digital <= 7.0

4.8. THE Motor_Razonamiento_Etico SHALL calcular puntaje_etico como promedio aritmético de los 6 principios

4.9. IF puntaje_etico < AUTO_EXEC_ETICO_MIN, THEN THE Motor_Razonamiento_Etico SHALL clasificar como violacion_critica y retornar veto = true

4.10. WHEN veto = true, THE Motor_Decision SHALL forzar Decision::Omitir independientemente de otros scores

4.11. THE Motor_Razonamiento_Etico SHALL serializar resultado en reportes_decision.puntaje_etico, violaciones_eticas (array), advertencias_eticas (array)

### Requirement 5

**User Story:** Como sistema de validación cruzada, quiero buscar el mismo insight en otras 4 fuentes y calcular consenso_score, para no confiar en una sola fuente.

#### Acceptance Criteria

5.1. WHEN se invoca CLI_Intelligence con subcomando "validar-cruzado <insight_id>", THE Validador_Fuentes_Cruzadas SHALL leer fuente original del insight

5.2. THE Validador_Fuentes_Cruzadas SHALL identificar otras 4 fuentes activas diferentes a la original en tabla fuentes_feeds

5.3. WHEN el número de fuentes activas < 5 total, THE Validador_Fuentes_Cruzadas SHALL log warning "Validación cruzada limitada: solo N fuentes disponibles"

5.4. THE Validador_Fuentes_Cruzadas SHALL fetch contenido reciente (últimas 48 horas) de cada fuente alternativa

5.5. THE Validador_Fuentes_Cruzadas SHALL calcular similitud semántica entre insight.titulo y cada artículo de fuentes alternativas usando TF-IDF cosine similarity

5.6. WHERE similitud >= 0.70, THE Validador_Fuentes_Cruzadas SHALL clasificar como fuente_confirmatoria

5.7. WHERE similitud >= 0.40 AND < 0.70 AND contiene keywords opuestos (e.g. "not recommended" vs "recommended"), THE Validador_Fuentes_Cruzadas SHALL clasificar como fuente_contradictoria

5.8. THE Validador_Fuentes_Cruzadas SHALL calcular consenso_score como (num_confirmatorias / num_fuentes_validadas) * 100

5.9. THE Validador_Fuentes_Cruzadas SHALL insertar row en intelligence.validaciones_cruzadas con fuentes_confirmatorias (JSONB array), fuentes_contradictorias (JSONB array), consenso_score

5.10. WHERE consenso_score < 50, THE Validador_Fuentes_Cruzadas SHALL marcar estado_validacion = 'controversial'

5.11. WHERE consenso_score >= 70, THE Validador_Fuentes_Cruzadas SHALL marcar estado_validacion = 'confirmado'

5.12. WHERE consenso_score entre 50-69, THE Validador_Fuentes_Cruzadas SHALL marcar estado_validacion = 'no_validado'

5.13. THE Validador_Fuentes_Cruzadas SHALL registrar fecha_primera_mencion como MIN(fecha_publicacion) entre todas fuentes confirmatorias

5.14. THE Validador_Fuentes_Cruzadas SHALL registrar fecha_ultima_actualizacion como MAX(fecha_publicacion) entre todas fuentes confirmatorias

5.15. WHEN encuentra contradicciones, THE Validador_Fuentes_Cruzadas SHALL log explicación con diff de claims conflictivos

### Requirement 6

**User Story:** Como sistema de vigencia temporal, quiero aplicar decay factors según categoría de insight y detectar cuando quedan obsoletos, para no actuar sobre información desactualizada.

#### Acceptance Criteria

6.1. THE Detector_Obsolescencia SHALL calcular edad_dias como CURRENT_DATE - validaciones_cruzadas.fecha_primera_mencion

6.2. WHERE insight.categoria = 'cve' OR insight.fuente = 'nvd_cve', THE Detector_Obsolescencia SHALL aplicar halflife = DECAY_HALFLIFE_CVE (default 7 días)

6.3. WHERE insight.categoria = 'api_change' OR insight.fuente contiene 'api', THE Detector_Obsolescencia SHALL aplicar halflife = DECAY_HALFLIFE_API (default 90 días)

6.4. WHERE insight.categoria = 'research' OR keywords contienen 'paper'/'study', THE Detector_Obsolescencia SHALL aplicar halflife = DECAY_HALFLIFE_RESEARCH (default 365 días)

6.5. THE Detector_Obsolescencia SHALL calcular factor_decay usando fórmula exponencial: 0.5^(edad_dias / halflife)

6.6. THE Detector_Obsolescencia SHALL guardar factor_decay en validaciones_cruzadas.factor_decay

6.7. WHERE factor_decay < 0.30, THE Detector_Obsolescencia SHALL marcar estado_validacion = 'desactualizado'

6.8. WHEN se ejecuta CLI_Intelligence con subcomando "re-validar-todos", THE Detector_Obsolescencia SHALL iterar todos insights con estado != 'obsoleto'

6.9. WHEN edad_dias > 7 desde última validación, THE Detector_Obsolescencia SHALL buscar versión actualizada del insight en fuentes originales

6.10. WHEN encuentra contenido nuevo con similitud >= 0.80 al original, THE Detector_Obsolescencia SHALL crear nuevo insight como reemplazo

6.11. THE Detector_Obsolescencia SHALL marcar insight original como estado_validacion = 'obsoleto' y setear insight_reemplazo_id con UUID del nuevo

6.12. THE Detector_Obsolescencia SHALL actualizar validaciones_cruzadas.actualizado_en con CURRENT_TIMESTAMP después de re-validación

6.13. WHERE estado_validacion = 'obsoleto', THE Motor_Decision SHALL forzar Decision::Omitir automáticamente

### Requirement 7

**User Story:** Como motor de decisión autónomo, quiero evaluar 8 umbrales configurables (incluyendo consenso y decay) y decidir ejecutar/omitir/pedir_aprobacion, para actuar solo cuando confianza es alta.

#### Acceptance Criteria

7.1. WHEN CLI_Intelligence ejecuta "auto-decidir <insight_id>", THE Motor_Decision SHALL esperar completion de todos los 13 análisis

7.2. THE Motor_Decision SHALL leer umbrales de ENV: AUTO_EXEC_ROI_MINIMO, AUTO_EXEC_EXITO_MINIMO, AUTO_EXEC_MONTECARLO_MIN, AUTO_EXEC_PUNTAJE_MIN, AUTO_EXEC_COSTO_MAX, AUTO_EXEC_ETICO_MIN, AUTO_EXEC_CONSENSO_MIN, AUTO_EXEC_DECAY_MIN

7.3. WHERE reportes_decision.roi_porcentaje < AUTO_EXEC_ROI_MINIMO, THE Motor_Decision SHALL clasificar como Decision::PedirAprobacion

7.4. WHERE reportes_decision.probabilidad_exito < AUTO_EXEC_EXITO_MINIMO, THE Motor_Decision SHALL clasificar como Decision::PedirAprobacion

7.5. WHERE reportes_decision.monte_carlo_success_rate < AUTO_EXEC_MONTECARLO_MIN, THE Motor_Decision SHALL clasificar como Decision::PedirAprobacion

7.6. WHERE reportes_decision.puntaje_matriz < AUTO_EXEC_PUNTAJE_MIN, THE Motor_Decision SHALL clasificar como Decision::PedirAprobacion

7.7. WHERE metadata.costo_implementacion > AUTO_EXEC_COSTO_MAX, THE Motor_Decision SHALL clasificar como Decision::PedirAprobacion

7.8. IF reportes_decision.puntaje_etico < AUTO_EXEC_ETICO_MIN, THEN THE Motor_Decision SHALL clasificar como Decision::Omitir con razon "Veto ético"

7.9. WHERE validaciones_cruzadas.consenso_score < AUTO_EXEC_CONSENSO_MIN, THE Motor_Decision SHALL clasificar como Decision::PedirAprobacion con razon "Consenso insuficiente"

7.10. IF validaciones_cruzadas.consenso_score < 50, THEN THE Motor_Decision SHALL clasificar como Decision::Omitir con razon "Insight controversial"

7.11. WHERE validaciones_cruzadas.factor_decay < AUTO_EXEC_DECAY_MIN, THE Motor_Decision SHALL clasificar como Decision::PedirAprobacion con razon "Información desactualizada"

7.12. WHERE validaciones_cruzadas.estado_validacion = 'obsoleto', THE Motor_Decision SHALL clasificar como Decision::Omitir con razon "Insight obsoleto"

7.13. WHEN todos los umbrales >= configurados AND puntaje_etico >= min AND consenso >= min AND decay >= min, THE Motor_Decision SHALL clasificar como Decision::EjecutarAhora

7.14. THE Motor_Decision SHALL calcular puntaje_final como promedio ponderado: (roi*0.20 + exito*0.20 + monte_carlo*0.15 + puntaje_matriz*0.15 + etico*0.15 + consenso*0.10 + decay*0.05)

7.15. THE Motor_Decision SHALL guardar decision, razon, puntaje_final, requiere_revision_humana en reportes_decision

7.16. WHERE decision = Decision::PedirAprobacion, THE Motor_Decision SHALL setear requiere_revision_humana = true

### Requirement 8

**User Story:** Como integrador GitHub, quiero auto-crear issue cuando decision = ejecutar_ahora, para que el equipo implemente el insight sin intervención manual.

#### Acceptance Criteria

8.1. WHEN Motor_Decision retorna Decision::EjecutarAhora, THE Cliente_GitHub SHALL validar presencia de GITHUB_TOKEN en ENV

8.2. IF GITHUB_TOKEN no está presente, THEN THE Cliente_GitHub SHALL log warning "GitHub integration disabled: GITHUB_TOKEN not set" y continuar sin error

8.3. WHERE GITHUB_TOKEN existe, THE Cliente_GitHub SHALL crear issue usando GitHub REST API v3 en repo configurado en GITHUB_REPO

8.4. THE Cliente_GitHub SHALL formatear issue title como "[Auto-Intelligence] {insight.titulo}"

8.5. THE Cliente_GitHub SHALL formatear issue body incluyendo: resumen insight, fuente original, url, ROI estimado, probabilidad éxito, consenso score, fecha detección, link a reporte completo

8.6. THE Cliente_GitHub SHALL asignar labels: "intelligence", "auto-generated", categoria del insight (e.g. "security", "api", "performance")

8.7. WHERE insight.categoria = 'cve', THE Cliente_GitHub SHALL agregar label "priority-high"

8.8. THE Cliente_GitHub SHALL agregar comment al issue con tabla markdown de los 13 análisis y sus scores

8.9. WHEN GitHub API retorna error 401/403, THE Cliente_GitHub SHALL log error "GitHub authentication failed" y NO reintentar

8.10. WHEN GitHub API retorna error 5xx, THE Cliente_GitHub SHALL reintentar hasta 3 veces con exponential backoff (1s, 2s, 4s)

8.11. THE Cliente_GitHub SHALL guardar issue URL en insights.metadata.github_issue_url

### Requirement 9

**User Story:** Como operador CLI, quiero 7 subcomandos para controlar el sistema, incluyendo validación cruzada y re-validación batch, para operar el POC manualmente o vía cron.

#### Acceptance Criteria

9.1. THE CLI_Intelligence SHALL soportar subcomando "escanear-feeds" que ejecuta Sistema_Agregacion para las 5 fuentes

9.2. THE CLI_Intelligence SHALL soportar subcomando "listar-insights --sort puntaje" que muestra tabla con columnas: id, titulo, fuente, puntaje_relevancia, detectado_en, ordenado por puntaje desc

9.3. THE CLI_Intelligence SHALL soportar subcomando "reporte <insight_id>" que muestra reporte detallado de 13 análisis en formato tabla ASCII

9.4. THE CLI_Intelligence SHALL soportar subcomando "validar-cruzado <insight_id>" que ejecuta Validador_Fuentes_Cruzadas y muestra consenso_score, fuentes confirmatorias, contradicciones

9.5. THE CLI_Intelligence SHALL soportar subcomando "auto-decidir <insight_id>" que ejecuta pipeline completo (13 análisis + validación + decisión) y muestra decision final con razon

9.6. THE CLI_Intelligence SHALL soportar subcomando "re-validar-todos" que itera insights con estado != 'obsoleto' y ejecuta Detector_Obsolescencia para cada uno

9.7. THE CLI_Intelligence SHALL soportar subcomando "metricas-precision" que calcula y muestra: num_insights_total, num_auto_ejecutados, num_rechazados, consenso_promedio, num_obsoletos_detectados, precision_roi (RMSE)

9.8. WHEN cualquier subcomando recibe --help flag, THE CLI_Intelligence SHALL mostrar usage detallado con ejemplos

9.9. WHEN cualquier subcomando falla con error, THE CLI_Intelligence SHALL retornar exit code != 0 y mostrar error message en stderr

9.10. THE CLI_Intelligence SHALL colorear output usando ansi colors: verde para success, amarillo para warnings, rojo para errors

9.11. WHERE subcomando requiere DATABASE_URL, THE CLI_Intelligence SHALL validar presencia en ENV al inicio y fallar fast con mensaje claro si falta

### Requirement 10

**User Story:** Como requisito de performance, quiero que el análisis completo de 13 módulos ejecute en menos de 20 segundos, Monte Carlo en menos de 5 segundos, y validación cruzada en menos de 10 segundos, para que el POC sea práctico.

#### Acceptance Criteria

10.1. WHEN CLI_Intelligence ejecuta "auto-decidir", THE Sistema SHALL completar todos los 13 análisis en <= 20 segundos medidos con std::time::Instant

10.2. THE Simulador_MonteCarlo SHALL completar 1000 simulaciones en <= 5 segundos usando paralelismo rayon

10.3. THE Validador_Fuentes_Cruzadas SHALL completar búsqueda en 4 fuentes en <= 10 segundos usando tokio async/await

10.4. WHERE algún análisis excede timeout configurado, THE Sistema SHALL log warning con nombre_modulo y tiempo_real

10.5. THE Sistema SHALL usar connection pool para Postgres con min_connections = 2, max_connections = 10

10.6. THE Sistema SHALL cachear resultados de validaciones_cruzadas en Redis con TTL = 6 horas si REDIS_URL está configurado

10.7. WHERE Redis no disponible, THE Sistema SHALL operar normalmente sin caché y log info "Running without Redis cache"

10.8. THE Sistema SHALL usar prepared statements para queries Postgres repetitivos (insert insight, select by id, update validaciones)

10.9. THE Sistema SHALL ejecutar análisis matemáticos en paralelo usando tokio::spawn con límite de 6 tasks concurrentes

10.10. THE Sistema SHALL evitar N+1 queries usando joins cuando fetch insights con validaciones_cruzadas y reportes_decision

### Requirement 11

**User Story:** Como requisito de persistencia, quiero 5 tablas en schema intelligence con índices optimizados y RLS policies, para almacenar insights, validaciones, reportes y decisiones históricas.

#### Acceptance Criteria

11.1. THE Schema_Intelligence SHALL contener tabla insights con columnas: id (UUID PK), fuente (TEXT), titulo (TEXT), resumen (TEXT), url (TEXT), categoria (TEXT), puntaje_relevancia (FLOAT), detectado_en (TIMESTAMPTZ), keywords (TEXT[]), metadata (JSONB)

11.2. THE Schema_Intelligence SHALL contener tabla fuentes_feeds con columnas: id (UUID PK), nombre (TEXT UNIQUE), url (TEXT), tipo_feed (TEXT), ultima_revision (TIMESTAMPTZ), intervalo_horas (INT), activo (BOOLEAN)

11.3. THE Schema_Intelligence SHALL contener tabla decisiones_historicas con columnas: id (UUID PK), insight_original_id (UUID FK), decision_tomada (TEXT), resultado_real (TEXT), roi_estimado (FLOAT), roi_real (FLOAT), tiempo_estimado_dias (FLOAT), tiempo_real_dias (FLOAT), leccion_aprendida (TEXT), creado_en (TIMESTAMPTZ)

11.4. THE Schema_Intelligence SHALL contener tabla reportes_decision con 20+ columnas incluyendo: id (UUID PK), insight_id (UUID FK), roi_porcentaje, probabilidad_exito, monte_carlo_success_rate, monte_carlo_percentiles (JSONB), analogias (JSONB), preguntas_socraticas (JSONB), sesgos_detectados (JSONB), puntaje_etico, violaciones_eticas (JSONB), consenso_score, decision, razon, requiere_revision_humana, creado_en (TIMESTAMPTZ)

11.5. THE Schema_Intelligence SHALL contener tabla validaciones_cruzadas con columnas: id (UUID PK), insight_id (UUID FK), fuentes_confirmatorias (JSONB), fuentes_contradictorias (JSONB), consenso_score (FLOAT), fecha_primera_mencion (DATE), fecha_ultima_actualizacion (DATE), edad_dias (INT), factor_decay (FLOAT), estado_validacion (TEXT), insight_reemplazo_id (UUID FK nullable), creado_en (TIMESTAMPTZ), actualizado_en (TIMESTAMPTZ)

11.6. THE Schema_Intelligence SHALL crear índice btree en validaciones_cruzadas(edad_dias)

11.7. THE Schema_Intelligence SHALL crear índice btree en validaciones_cruzadas(estado_validacion)

11.8. THE Schema_Intelligence SHALL crear índice GIN en insights(keywords)

11.9. THE Schema_Intelligence SHALL crear índice btree en insights(puntaje_relevancia)

11.10. THE Schema_Intelligence SHALL crear índice btree en insights(detectado_en)

11.11. THE Schema_Intelligence SHALL habilitar Row Level Security en todas las tablas con policy: solo rol service_role puede acceder

11.12. THE Schema_Intelligence SHALL incluir constraint CHECK en reportes_decision.puntaje_etico >= 0 AND puntaje_etico <= 10

11.13. THE Schema_Intelligence SHALL incluir constraint CHECK en validaciones_cruzadas.consenso_score >= 0 AND consenso_score <= 100

11.14. THE Schema_Intelligence SHALL incluir constraint CHECK en validaciones_cruzadas.factor_decay >= 0 AND factor_decay <= 1

### Requirement 12

**User Story:** Como requisito de operabilidad, quiero que el sistema funcione degradadamente sin Redis, continúe si feeds fallan, y trace todas las decisiones con timestamps, para maximizar disponibilidad.

#### Acceptance Criteria

12.1. WHEN REDIS_URL no está presente en ENV, THE Sistema SHALL iniciar sin error y log info "Operating without Redis - caching disabled"

12.2. WHEN fetch de una fuente falla por timeout o HTTP error, THE Sistema_Agregacion SHALL continuar procesando fuentes restantes sin abortar

12.3. WHERE algún feed falla 3 veces consecutivas, THE Sistema SHALL marcar fuentes_feeds.activo = false y notificar via log error

12.4. THE Sistema SHALL usar tracing-subscriber con nivel INFO en modo normal y DEBUG cuando RUST_LOG=debug

12.5. WHEN cualquier análisis de los 13 genera exception, THE Sistema SHALL capturar error con anyhow::Context, log stack trace, retornar score 0.0 para ese módulo, y continuar pipeline

12.6. THE Sistema SHALL registrar timestamp en cada fase: inicio_analisis, fin_matematicos, fin_profundos, fin_etico, fin_validacion, decision_final

12.7. THE Sistema SHALL guardar trace completo en reportes_decision.metadata.trace_log como JSONB array de eventos

12.8. WHEN Supabase connection falla, THE Sistema SHALL reintentar 3 veces con exponential backoff antes de fallar

12.9. WHERE DATABASE_URL inválida, THE Sistema SHALL fallar fast al inicio con mensaje "Invalid DATABASE_URL" antes de procesar insights

12.10. THE Sistema SHALL implementar graceful shutdown capturando SIGTERM y finalizando análisis en curso antes de exit

### Requirement 13

**User Story:** Como requisito de auditoría, quiero que todas las decisiones guarden razon explícita, fuentes consultadas, scores de cada análisis, y permitan reproducir la decisión, para accountability.

#### Acceptance Criteria

13.1. THE reportes_decision SHALL guardar razon (TEXT) explicando por qué se tomó la decision con lenguaje natural

13.2. WHERE decision = Decision::Omitir, THE razon SHALL especificar umbral específico que falló y valor obtenido

13.3. WHERE decision = Decision::EjecutarAhora, THE razon SHALL listar todos los umbrales pasados con valores obtenidos

13.4. THE reportes_decision SHALL guardar scores individuales de cada uno de los 13 análisis en columnas separadas

13.5. THE validaciones_cruzadas SHALL guardar fuentes_confirmatorias como JSONB array con fields: nombre_fuente, url_articulo, similitud_score, fecha_publicacion

13.6. THE validaciones_cruzadas SHALL guardar fuentes_contradictorias como JSONB array con mismos fields + campo adicional: explicacion_contradiccion

13.7. WHEN se calcula factor_decay, THE Sistema SHALL guardar en metadata.decay_calculo los valores: edad_dias, halflife_usado, categoria

13.8. THE decisiones_historicas SHALL permitir INSERT manual por humanos con campos: decision_tomada, resultado_real, roi_real, tiempo_real_dias, leccion_aprendida

13.9. WHEN existe decision_historica para un insight, THE Sistema SHALL usar esos valores para calibrar Modelo_Bayesiano en futuros insights similares

13.10. THE CLI_Intelligence subcomando "reporte" SHALL mostrar sección "Reproducibilidad" con ENV vars usadas, versión binario, timestamp análisis

### Requirement 14

**User Story:** Como operador del POC, quiero un systemd timer que ejecute escaneo cada 6 horas automáticamente, para que el sistema agregue conocimiento sin intervención manual.

#### Acceptance Criteria

14.1. THE Timer_Systemd SHALL estar definido en archivo intelligence-feed-poc.timer con OnCalendar=*-*-* 00,06,12,18:00:00

14.2. THE Timer_Systemd SHALL invocar service intelligence-feed-poc.service

14.3. THE intelligence-feed-poc.service SHALL ejecutar comando: /usr/local/bin/intelligence-feed-poc escanear-feeds

14.4. THE intelligence-feed-poc.service SHALL usar Environment variables cargadas desde /etc/intelligence-feed-poc/.env

14.5. THE intelligence-feed-poc.service SHALL usar User=intelligence-agent (non-root)

14.6. THE intelligence-feed-poc.service SHALL loggear stdout/stderr a journald con identifier=intelligence-feed-poc

14.7. WHEN service falla con exit code != 0, THE Timer_Systemd SHALL seguir programando próximas ejecuciones sin deshabilitarse

14.8. THE Timer_Systemd SHALL estar habilitado vía: systemctl enable intelligence-feed-poc.timer && systemctl start intelligence-feed-poc.timer

### Requirement 15

**User Story:** Como validador de éxito del POC, quiero métricas que demuestren: ≥10 insights detectados, análisis <20s, validación cruzada ≥80% con ≥2 fuentes, ≥1 obsoleto detectado, consenso promedio ≥60%, para confirmar viabilidad técnica.

#### Acceptance Criteria

15.1. WHEN se ejecuta CLI_Intelligence con "metricas-precision", THE Sistema SHALL contar insights en Tabla_Insights con detectado_en >= POC_START_DATE

15.2. THE Sistema SHALL calcular num_insights_total, num_auto_ejecutados (decision=ejecutar_ahora), num_rechazados (decision=omitir), num_pide_aprobacion

15.3. THE Sistema SHALL calcular consenso_promedio como AVG(validaciones_cruzadas.consenso_score) para insights con estado_validacion != 'no_validado'

15.4. THE Sistema SHALL contar num_obsoletos_detectados donde estado_validacion = 'obsoleto' AND insight_reemplazo_id IS NOT NULL

15.5. THE Sistema SHALL calcular precision_roi como RMSE entre roi_estimado y roi_real en decisiones_historicas donde resultado_real IS NOT NULL

15.6. WHERE num_insights_total < 10, THE Sistema SHALL retornar warning "POC incomplete: less than 10 insights detected"

15.7. WHERE consenso_promedio < 60, THE Sistema SHALL retornar warning "Low consensus: average {consenso_promedio}%"

15.8. THE Sistema SHALL calcular porcentaje_validacion_exitosa como (num_insights con consenso>=70) / num_insights_total * 100

15.9. WHERE porcentaje_validacion_exitosa < 80, THE Sistema SHALL retornar warning "Cross-validation success rate {porcentaje_validacion_exitosa}% below 80% target"

15.10. THE Sistema SHALL medir tiempo_promedio_analisis como AVG(tiempo_fin - tiempo_inicio) de reportes donde decision IS NOT NULL

15.11. WHERE tiempo_promedio_analisis > 20 seconds, THE Sistema SHALL retornar warning "Performance target missed: avg {tiempo_promedio_analisis}s"

15.12. THE CLI_Intelligence SHALL formatear métricas como tabla markdown y guardar snapshot en archivo README_POC_METRICS.md

### Requirement 16

**User Story:** Como desarrollador del POC, quiero que todo el código, variables, comments, logging, CLI output y docs estén en español, para consistencia con el proyecto ByeBut.

#### Acceptance Criteria

16.1. THE Sistema SHALL usar nombres de variables en español: puntaje_relevancia, fuentes_confirmatorias, edad_dias, factor_decay, consenso_score

16.2. THE Sistema SHALL usar nombres de funciones en español: calcular_roi, ejecutar_monte_carlo, buscar_analogias, detectar_sesgos

16.3. THE Sistema SHALL usar nombres de módulos en español: agregacion_feeds, razonamiento_etico, validador_fuentes

16.4. THE Sistema SHALL escribir log messages en español: "Escaneando feeds...", "Análisis completado", "Umbral ROI no alcanzado"

16.5. THE Sistema SHALL escribir CLI help text en español con ejemplos de uso

16.6. THE Sistema SHALL escribir error messages en español: "Error al conectar con base de datos", "Fuente no disponible"

16.7. THE Sistema SHALL nombrar columnas SQL en español según schema definido

16.8. THE Sistema SHALL escribir comments de código en español explicando lógica compleja

16.9. THE Sistema SHALL usar español en README, documentación, y markdown generados

16.10. THE Sistema SHALL mantener keywords de dominio en inglés cuando son términos técnicos universales: ROI, MonteCarlo, Bayesian, pero explicarlos en español en docs

### Requirement 17

**User Story:** Como integrador del proyecto ByeBut, quiero que el POC use el stack Rust existente (Axum, Tokio, SQLx, Serde) y se compile con el workspace actual, para reutilizar infraestructura.

#### Acceptance Criteria

17.1. THE Sistema SHALL estar implementado como nuevo crate en rust-sidecar/crates/intelligence-feed-poc

17.2. THE Sistema SHALL agregar entry en rust-sidecar/Cargo.toml workspace.members = ["crates/intelligence-feed-poc"]

17.3. THE Sistema SHALL usar tokio runtime con features ["full"] para async/await

17.4. THE Sistema SHALL usar sqlx para queries Postgres con features ["runtime-tokio-rustls", "postgres", "chrono"]

17.5. THE Sistema SHALL usar serde y serde_json para serialización de JSONB

17.6. THE Sistema SHALL usar chrono para manejo de timestamps y cálculo de edad_dias

17.7. THE Sistema SHALL usar anyhow y thiserror para error handling consistente

17.8. THE Sistema SHALL usar tracing y tracing-subscriber para logging estructurado

17.9. THE Sistema SHALL usar reqwest con feature "rustls-tls" para HTTP requests a feeds

17.10. THE Sistema SHALL usar dotenv para cargar .env en desarrollo

17.11. THE Sistema SHALL reutilizar SUPABASE_SERVICE_ROLE_KEY y DATABASE_URL del .env existente

17.12. THE Sistema SHALL compilar sin warnings con cargo build --release

### Requirement 18

**User Story:** Como requisito de mantenibilidad, quiero tests unitarios para los 13 análisis y tests de integración para el pipeline completo, para prevenir regresiones.

#### Acceptance Criteria

18.1. THE Sistema SHALL incluir test unitario para Calculadora_ROI que valide cálculo correcto con inputs conocidos

18.2. THE Sistema SHALL incluir test unitario para Simulador_MonteCarlo que valide distribución de percentiles

18.3. THE Sistema SHALL incluir test unitario para Modelo_Bayesiano que valide actualización de probabilidades

18.4. THE Sistema SHALL incluir test unitario para Analizador_Sensibilidad que valide identificación de variable crítica

18.5. THE Sistema SHALL incluir test unitario para Matriz_Decision que valide cálculo de score ponderado

18.6. THE Sistema SHALL incluir test unitario para Motor_Analogias que valide búsqueda por similitud

18.7. THE Sistema SHALL incluir test unitario para Detector_Sesgos que valide detección de los 3 sesgos

18.8. THE Sistema SHALL incluir test unitario para Motor_Razonamiento_Etico que valide veto cuando score < 6.0

18.9. THE Sistema SHALL incluir test unitario para Validador_Fuentes_Cruzadas que valide cálculo de consenso_score

18.10. THE Sistema SHALL incluir test unitario para Detector_Obsolescencia que valide cálculo de factor_decay con diferentes halflifes

18.11. THE Sistema SHALL incluir test de integración end-to-end que: inserta insight mock, ejecuta auto-decidir, valida que reportes_decision se crea correctamente

18.12. THE Sistema SHALL usar #[cfg(test)] y #[tokio::test] para tests asíncronos

18.13. THE Sistema SHALL alcanzar cobertura mínima 70% medida con cargo-tidy o similar

### Requirement 19

**User Story:** Como requirement de documentación, quiero README_POC.md con setup instructions, arquitectura, ejemplos de uso, y métricas reales del POC, para facilitar handoff.

#### Acceptance Criteria

19.1. THE Sistema SHALL incluir archivo README_POC.md en crates/intelligence-feed-poc/

19.2. THE README_POC.md SHALL contener sección "Setup" con pasos: clonar repo, configurar .env, crear schema, compilar binario, habilitar timer

19.3. THE README_POC.md SHALL contener sección "Arquitectura" con diagrama ASCII de flujo: Feeds → Agregación → 13 Análisis → Validación Cruzada → Decisión → GitHub

19.4. THE README_POC.md SHALL contener sección "Análisis Implementados" listando los 13 módulos con descripción 1 línea cada uno

19.5. THE README_POC.md SHALL contener sección "Umbrales Configurables" con tabla de ENV vars y valores default

19.6. THE README_POC.md SHALL contener sección "Ejemplos de Uso" con comandos CLI y output esperado

19.7. THE README_POC.md SHALL contener sección "Métricas POC" que se auto-actualiza ejecutando: intelligence-feed-poc metricas-precision > README_POC_METRICS.md

19.8. THE README_POC.md SHALL contener sección "Top 5 Insights" con tabla: titulo, puntaje, ROI, consenso, decision

19.9. THE README_POC.md SHALL contener sección "Lecciones Aprendidas" documentando casos edge detectados durante POC

19.10. THE README_POC.md SHALL contener sección "Próximos Pasos" si POC es exitoso: escalar a 20 fuentes, dashboard Axum, LLM integration opcional

### Requirement 20

**User Story:** Como stakeholder del proyecto, quiero que el POC demuestre valor detectando al menos 1 insight accionable con ROI >200% y consenso >70% en 2 semanas, para justificar inversión en sistema completo.

#### Acceptance Criteria

20.1. WHERE se ejecuta POC durante 14 días continuos, THE Sistema SHALL haber detectado >= 1 insight con puntaje_relevancia >= 70

20.2. WHERE se ejecuta análisis completo en ese insight, THE Calculadora_ROI SHALL haber calculado roi_porcentaje >= 200

20.3. WHERE se ejecuta validación cruzada, THE Validador_Fuentes_Cruzadas SHALL haber encontrado consenso_score >= 70

20.4. WHERE ese insight pasa todos los umbrales, THE Motor_Decision SHALL clasificar como Decision::EjecutarAhora

20.5. WHERE decision = EjecutarAhora, THE Cliente_GitHub SHALL haber creado issue en repositorio ByeBut con label "auto-intelligence"

20.6. THE insight accionable SHALL estar documentado en README_POC.md sección "Success Story" con: titulo, fuente, ROI calculado, consenso, fuentes confirmatorias, decisión tomada

20.7. WHERE POC no detecta ningún insight con esos criterios en 2 semanas, THE Sistema SHALL log retrospectiva con razones: feeds incorrectos, umbrales muy altos, categorías no relevantes

20.8. THE retrospectiva SHALL incluir recomendaciones: ajustar umbrales, agregar feeds específicos, modificar keywords relevancia

