# Documento de Requisitos: Valoración Técnico-Financiera de ByeBut

## Introducción

Este documento de requisitos define la estructura, recolección de datos, metodologías de análisis y formatos de salida para una valoración técnico-financiera exhaustiva de la plataforma ByeBut. El sistema de valoración debe analizar la base de código existente, infraestructura y métricas de negocio para producir un reporte de valoración multicapa que incorpore enfoque de costo de reemplazo, valor estratégico, comparables de mercado y flujos de caja descontados, adaptado para SaaS en fase temprana en LatAm/mercados globales.

## Glosario

- **Sistema_de_Valoración**: Sistema automatizado de análisis e informes que ingiere métricas de código, datos de costo y contexto de negocio para producir salidas de valoración
- **Analizador_de_Código**: Módulo responsable de análisis estático de código, conteo de SLOC, medición de complejidad e identificación del stack de tecnologías
- **Calculadora_de_Costos**: Componente que calcula costos de reemplazo usando COCOMO II, Function Points y modelos de tiempo-material ajustados para desarrollo asistido por IA
- **Motor_de_Metodologías**: Módulo que aplica marcos de valoración (RCN, RCNLD, DCF, Berkus, Scorecard, múltiplos SaaS)
- **Generador_de_Reportes**: Componente que produce salidas estructuradas en markdown y hojas de cálculo con todos los resultados de valoración y supuestos
- **SLOC**: Líneas de Código Fuente (excluyendo vendor, node_modules, artefactos de compilación)
- **RCN**: Costo de Reemplazo Nuevo (costo para reconstruir desde cero)
- **RCNLD**: Costo de Reemplazo Nuevo Menos Depreciación (RCN ajustado por deuda técnica y obsolescencia)
- **DCF**: Valoración por Flujos de Caja Descontados
- **FP**: Function Points (estándar ISO/IEC 20926)
- **WACC**: Costo Promedio Ponderado del Capital
- **Deuda_Técnica**: Costo medido y estimado de remediación por problemas de calidad de código, patrones deprecados y documentación incompleta
- **Factor_de_Aceleración_IA**: Multiplicador que representa ganancia de productividad al usar asistentes de codificación basados en IA (rango: 1.2× a 6× según tipo de tarea)
- **Código_Fundador**: Código escrito directamente por el equipo fundador
- **Código_Asistido_IA**: Código generado con asistencia sustancial de herramientas de IA
- **Código_Scaffolding**: Boilerplate, templates y código starter generado

## Requisitos

### Requisito 1: Análisis Estático de la Base de Código

**Necesidad del Usuario:** Como analista de valoración, quiero métricas precisas de la base de código en todos los stacks de tecnología, para que pueda ingresar datos confiables en modelos de costo de reemplazo.

#### Criterios de Aceptación

1. CUANDO se invoca el Sistema_de_Valoración, EL Analizador_de_Código DEBE escanear la estructura de directorios del workspace excluyendo carpetas node_modules, vendor, build, dist, y .git
2. EL Analizador_de_Código DEBE contar SLOC para archivos TypeScript, JavaScript, Rust, Python, SQL y configuración por separado
3. EL Analizador_de_Código DEBE identificar y catalogar todas las dependencias de terceros desde package.json, Cargo.toml, requirements.txt y migraciones de supabase
4. CUANDO analiza archivos SQL, EL Analizador_de_Código DEBE contar migraciones activas en supabase/migrations/ y excluir archivos en migrations.DEPRECATED/
5. EL Analizador_de_Código DEBE computar métricas de complejidad ciclomática para módulos TypeScript, JavaScript, Rust y Python
6. EL Analizador_de_Código DEBE marcar archivos con más de 500 SLOC o complejidad ciclomática mayor a 20 como módulos de alta complejidad
7. EL Analizador_de_Código DEBE generar un inventario de tecnologías listando frameworks, librerías y patrones arquitectónicos principales detectados
8. EL Analizador_de_Código DEBE producir salida JSON estructurada con rutas de archivos, conteos de SLOC, etiquetas de lenguaje y puntuaciones de complejidad

### Requisito 2: Clasificación de Atribución de Código

**Necesidad del Usuario:** Como analista de valoración, quiero clasificar el código por origen (fundador vs asistido por IA vs scaffolding), para que pueda evaluar con precisión la propiedad intelectual y el esfuerzo de desarrollo.

#### Criterios de Aceptación

1. CUANDO el Analizador_de_Código procesa un archivo, EL Sistema_de_Valoración DEBE aplicar heurísticas para estimar la proporción de Código_Fundador, Código_Asistido_IA y Código_Scaffolding
2. EL Sistema_de_Valoración DEBE usar metadatos de commits git, patrones de comentarios de código y análisis de estilo para inferir atribución de código
3. DÓNDE se proporcionan datos de atribución manual vía configuración, EL Sistema_de_Valoración DEBE reemplazar estimaciones heurísticas con porcentajes proporcionados
4. EL Sistema_de_Valoración DEBE documentar supuestos de atribución en la fase de requisitos y marcar clasificaciones de alta incertidumbre
5. CUANDO se completa la clasificación de atribución, EL Generador_de_Reportes DEBE incluir tabla de resumen mostrando SLOC por lenguaje y categoría de atribución

### Requisito 3: Estimación de Esfuerzo a Nivel de Módulo

**Necesidad del Usuario:** Como analista de valoración, quiero estimaciones de esfuerzo de reconstrucción para cada módulo principal, para que pueda computar costos de reemplazo de abajo hacia arriba.

#### Criterios de Aceptación

1. LA Calculadora_de_Costos DEBE identificar módulos: Landing_Next, Express_Backend, Rust_Sidecar, Python_Device_Agent, Supabase_Schema, Infrastructure_Config
2. CUANDO estima esfuerzo de reconstrucción, LA Calculadora_de_Costos DEBE aplicar COCOMO II con coeficientes Intermedios para proyectos en modo orgánico
3. LA Calculadora_de_Costos DEBE ajustar personas-mes de COCOMO II usando rangos de Factor_de_Aceleración_IA: componentes UI 3-6×, lógica backend 2-4×, programación de sistemas 1.2-2×, esquema de base de datos 2-3×
4. DÓNDE aplica metodología Function Points, LA Calculadora_de_Costos DEBE computar function points sin ajustar para endpoints API, pantallas UI, tablas de base de datos e integraciones externas
5. LA Calculadora_de_Costos DEBE convertir function points a personas-hora usando promedios de industria: 6-12 horas por FP para aplicaciones web con asistencia IA
6. LA Calculadora_de_Costos DEBE computar tanto tarifas de desarrollador LatAm (USD 45-70/hora cargado) como US/EU (USD 120-180/hora cargado) para comparación
7. CUANDO se completa la estimación de esfuerzo, LA Calculadora_de_Costos DEBE producir matriz de esfuerzo-módulo con estimaciones baja, media y alta para cada módulo

### Requisito 4: Cuantificación de Deuda Técnica

**Necesidad del Usuario:** Como analista de valoración, quiero costos de deuda técnica medidos, para que pueda aplicar ajustes de depreciación RCNLD.

#### Criterios de Aceptación

1. EL Analizador_de_Código DEBE ejecutar herramientas de análisis estático (ESLint, Clippy, Pylint o equivalentes) para detectar problemas de calidad de código
2. EL Analizador_de_Código DEBE contar: problemas críticos, uso de APIs deprecadas, cobertura de tests faltante, secciones de documentación incompleta
3. LA Calculadora_de_Costos DEBE estimar esfuerzo de remediación usando tasas de benchmark CAST: 1.6-2.1 personas-días por KLOC para deuda técnica moderada
4. CUANDO computa costo de Deuda_Técnica, LA Calculadora_de_Costos DEBE multiplicar días de remediación por tarifas de desarrollador cargadas
5. LA Calculadora_de_Costos DEBE clasificar Deuda_Técnica en categorías: crítica (bloquea producción), alta (impacta mantenibilidad), media (cosmética o menor)
6. EL Motor_de_Metodologías DEBE computar RCNLD como RCN menos costo de Deuda_Técnica menos depreciación por obsolescencia (10-30% según antigüedad de tecnología)
7. EL Generador_de_Reportes DEBE incluir registro de deuda técnica con conteos de problemas, estimaciones de remediación y clasificaciones de prioridad

### Requisito 5: Análisis de Costos de Infraestructura y Operación

**Necesidad del Usuario:** Como analista de valoración, quiero costos históricos y proyectados de infraestructura, para que pueda evaluar capital invertido y apalancamiento operativo.

#### Criterios de Aceptación

1. EL Sistema_de_Valoración DEBE ingerir datos de costo real desde archivos .env, dashboards de Railway, facturación de Supabase, logs de uso de Vercel
2. DÓNDE datos de costo real no están disponibles, LA Calculadora_de_Costos DEBE estimar usando precios estándar de infraestructura SaaS para Postgres, Redis, hosting, CDN y servicios API
3. LA Calculadora_de_Costos DEBE computar costos mensuales de infraestructura para entornos desarrollo, staging y producción por separado
4. LA Calculadora_de_Costos DEBE proyectar costos de escalamiento de infraestructura a escala 10×, 100×, y 1000× usuarios usando capas de precios de proveedores
5. CUANDO computa capital total invertido, EL Sistema_de_Valoración DEBE sumar: costos de labor de desarrollo, gasto en infraestructura, costos de APIs de terceros, suscripciones de herramientas
6. EL Generador_de_Reportes DEBE producir resumen de capital invertido y tabla de proyección de costos de infraestructura para horizonte de 1, 2 y 5 años

### Requisito 6: Valoración de Activos de Propiedad Intelectual

**Necesidad del Usuario:** Como analista de valoración, quiero primas de valoración específicas de IP aplicadas a algoritmos propios y activos de datos, para que sea capturado valor estratégico.

#### Criterios de Aceptación

1. EL Motor_de_Metodologías DEBE identificar activos propios: agentes Rust Swarm (Curfew, Sentiment, CO2, Security, Learning, Relay), wrapper de encriptación DPAPI, esquemas de telemetría de dispositivos
2. DÓNDE el código propietario demuestra novedad y defensibilidad, EL Motor_de_Metodologías DEBE aplicar prima de IP de 15-40% sobre RCN para esos módulos
3. EL Motor_de_Metodologías DEBE evaluar potencial de patentes y protección por secreto comercial para activos de IP marcados
4. EL Generador_de_Reportes DEBE documentar activos de IP en sección separada con justificación para aplicación de prima
5. CUANDO se aplica prima de IP, EL Motor_de_Metodologías DEBE divulgar supuestos sobre foso competitivo y replicabilidad por terceros

### Requisito 7: Aplicación de Comparables de Mercado y Múltiplos SaaS

**Necesidad del Usuario:** Como analista de valoración, quiero múltiplos de valoración SaaS actuales aplicados a métricas de ByeBut, para que se establezcan cotas de valoración basadas en mercado.

#### Criterios de Aceptación

1. EL Motor_de_Metodologías DEBE recuperar múltiplos de valoración SaaS 2026 para empresas SaaS en fase temprana, crecimiento y maduras
2. EL Motor_de_Metodologías DEBE aplicar múltiplos de ARR (0.5-15× según tasa de crecimiento y rentabilidad) a ARR proyectado de ByeBut
3. DÓNDE ByeBut es pre-ingresos, EL Motor_de_Metodologías DEBE aplicar valoración ajustada por pipeline usando probabilidad ponderada de conversión de clientes
4. EL Motor_de_Metodologías DEBE aplicar comparables de verticales control parental, EdTech y seguridad familiar SaaS
5. EL Motor_de_Metodologías DEBE ajustar múltiplos por descuento de riesgo de mercado LatAm (20-40% relativo a comparables US)
6. EL Generador_de_Reportes DEBE producir tabla de comparables con pares seleccionados, múltiplos y rango de valoración de ByeBut bajo cada escenario de comparable

### Requisito 8: Proyección de Flujos de Caja Descontados (DCF)

**Necesidad del Usuario:** Como analista de valoración, quiero modelo DCF a 5 años con análisis de sensibilidad, para que estimaciones de valor intrínseco reflejen escenarios de crecimiento.

#### Criterios de Aceptación

1. EL Motor_de_Metodologías DEBE construir proyección de flujos de caja a 5 años usando supuestos de entrada: tasa de adquisición de clientes, ARPU, tasa de churn, margen bruto, crecimiento de opex
2. EL Motor_de_Metodologías DEBE computar flujo de caja libre para cada año como: ingresos menos costo de bienes vendidos menos gastos operativos menos gastos de capital
3. CUANDO descuenta flujos de caja, EL Motor_de_Metodologías DEBE aplicar WACC en rango 35-55% para SaaS en fase temprana en LatAm
4. EL Motor_de_Metodologías DEBE computar valor terminal usando método de perpetuidad (tasa de crecimiento 2-4%) o método de múltiplo de salida (3-8× ingresos)
5. EL Motor_de_Metodologías DEBE ejecutar análisis de sensibilidad variando WACC (±10 puntos porcentuales), crecimiento de ingresos (±30%), y múltiplo terminal (±2×)
6. EL Generador_de_Reportes DEBE producir tabla de modelo DCF con proyecciones anuales, cálculo de NPV y matriz de sensibilidad
7. DÓNDE los supuestos DCF tienen alta incertidumbre, EL Motor_de_Metodologías DEBE marcar valoración como indicativa y recomendar rangos basados en escenarios

### Requisito 9: Aplicación del Método de Capital Venture (Berkus/Scorecard)

**Necesidad del Usuario:** Como analista de valoración, quiero marcos de valoración de capital venture en fase temprana aplicados, para que valoración pre-ingresos sea benchmarkeada contra heurísticas de inversionistas.

#### Criterios de Aceptación

1. EL Motor_de_Metodologías DEBE aplicar Método Berkus puntuando cinco factores: idea sólida (0-500K), prototipo (0-500K), equipo de gestión de calidad (0-500K), relaciones estratégicas (0-500K), lanzamiento de producto/ventas (0-500K)
2. EL Motor_de_Metodologías DEBE aplicar Método Scorecard con ponderaciones: equipo de gestión (30%), tamaño de oportunidad (25%), producto/tecnología (15%), ambiente competitivo (10%), marketing/ventas (10%), necesidad de inversión adicional (5%), otro (5%)
3. CUANDO aplica Método Scorecard, EL Motor_de_Metodologías DEBE usar mediana pre-dinero regional (USD 2-5M para SaaS seed-stage LatAm) como baseline
4. EL Motor_de_Metodologías DEBE ajustar baseline de scorecard usando puntuación comparativa en cada factor ponderado
5. EL Generador_de_Reportes DEBE producir resúmenes de valoración Berkus y Scorecard con justificaciones factor por factor

### Requisito 10: Valor Estratégico y Sinergias de Adquisidor

**Necesidad del Usuario:** Como analista de valoración, quiero escenarios de prima estratégica modelados, para que valor de adquisición para compradores estratégicos sea estimado.

#### Criterios de Aceptación

1. EL Motor_de_Metodologías DEBE identificar perfiles de posibles adquisidores: plataformas grandes de EdTech, incumbentes de control parental, OEMs de dispositivos, proveedores de telecomunicaciones
2. EL Motor_de_Metodologías DEBE estimar valor de sinergia: cross-sell de base de clientes, ahorros de integración de tecnología, aceleración de expansión de mercado, neutralización de amenaza competitiva
3. EL Motor_de_Metodologías DEBE aplicar prima estratégica de 20-100% sobre valoración DCF o RCN independiente dependiendo de ajuste del adquisidor
4. EL Generador_de_Reportes DEBE documentar escenarios de comprador estratégico con supuestos de sinergia y rango de valoración para cada perfil
5. DÓNDE supuestos de valor estratégico son especulativos, EL Motor_de_Metodologías DEBE claramente etiquetarlos como dependientes de escenario y no valoración baseline

### Requisito 11: Generación de Reporte de Salida

**Necesidad del Usuario:** Como analista de valoración, quiero reporte markdown exhaustivo y libro Excel con todas las metodologías y supuestos, para que pueda presentar hallazgos a stakeholders.

#### Criterios de Aceptación

1. EL Generador_de_Reportes DEBE producir archivo markdown (valuation_report.md) con resumen ejecutivo, descripciones de metodologías, tablas de datos y conclusiones de valoración
2. EL Generador_de_Reportes DEBE producir archivo de hojas de cálculo (valuation_workbook.xlsx) con solapas: Resumen Ejecutivo, Métricas de Código, Costos de Módulo, Deuda Técnica, Costos de Infraestructura, Activos de IP, Comparables de Mercado, Modelo DCF, Métodos VC, Escenarios Estratégicos
3. CUANDO genera el reporte, EL Generador_de_Reportes DEBE incluir log exhaustivo de supuestos documentando todos los parámetros de estimación, fuentes de datos y niveles de incertidumbre
4. EL Generador_de_Reportes DEBE producir visualizaciones: distribución de SLOC por lenguaje, desglose de costos por módulo, gráfico de rango de valoración entre metodologías
5. EL Generador_de_Reportes DEBE incluir tabla de sensibilidad mostrando cómo cambia valoración con supuestos clave (factor IA, tarifa de desarrollador, WACC, tasa de crecimiento)
6. EL Generador_de_Reportes DEBE marcar supuestos de alto riesgo y recomendar pasos de due diligence adicionales para audiencias de inversionista o adquisidor
7. CUANDO el reporte está completo, EL Sistema_de_Valoración DEBE producir rutas de archivos y resumen breve de rango de valoración (estimaciones baja, media, alta)

### Requisito 12: Validación y Aseguramiento de Calidad

**Necesidad del Usuario:** Como analista de valoración, quiero verificaciones de consistencia interna en todas las metodologías, para que reporte de valoración cumpla estándares profesionales de auditoría.

#### Criterios de Aceptación

1. EL Sistema_de_Valoración DEBE verificar cruzadamente que estimaciones de RCN se alineen dentro de ±30% en metodologías COCOMO II y Function Points
2. EL Sistema_de_Valoración DEBE verificar que RCNLD sea menor o igual a RCN
3. EL Sistema_de_Valoración DEBE validar que valor terminal de DCF sea razonable relativo a ingresos proyectados de Año 5 (típicamente múltiplo de 2-10×)
4. EL Sistema_de_Valoración DEBE asegurar que valoraciones de método VC (Berkus, Scorecard) caigan dentro de rangos de mercado observados para stage/sector comparable (USD 1-8M para SaaS seed LatAm)
5. EL Sistema_de_Valoración DEBE marcar cualquier metodología produciendo valoración outlier (>3× diferente de mediana de otros métodos) para revisión manual
6. CUANDO verificaciones de validación fallan, EL Generador_de_Reportes DEBE incluir sección de log de validación con inconsistencias marcadas y resoluciones recomendadas
7. EL Sistema_de_Valoración DEBE producir indicador de estado de validación: PASS (todas verificaciones pasaron), REVIEW (flags menores), FAIL (inconsistencias críticas detectadas)

### Requisito 13: Transparencia de Supuestos y Mecanismo de Actualización

**Necesidad del Usuario:** Como analista de valoración, quiero todos los supuestos documentados y fácilmente actualizables, para que la valoración pueda ser refrescada conforme nuevos datos se hacen disponibles.

#### Criterios de Aceptación

1. EL Sistema_de_Valoración DEBE leer configuración desde archivo valuation_config.yaml conteniendo: tarifas de desarrollador, factores de aceleración IA, rango WACC, supuestos de crecimiento, tasas de deuda técnica
2. CUANDO parámetro de configuración es actualizado, EL Sistema_de_Valoración DEBE re-ejecutar todos cálculos afectados sin requerir cambios de código
3. EL Generador_de_Reportes DEBE incluir sección dedicada de Supuestos listando cada parámetro configurable, su valor actual, fuente de datos y nivel de confianza (alto/medio/bajo)
4. EL Sistema_de_Valoración DEBE versionar archivos de configuración y vincular cada reporte a su versión específica de configuración para auditabilidad
5. DÓNDE supuestos están basados en benchmarks de industria, EL Generador_de_Reportes DEBE citar fuentes (ej: "manual COCOMO II 2000", "múltiplos SaaS Gartner 2026", "benchmark deuda técnica CAST")

### Requisito 14: Ingesta Incremental de Datos

**Necesidad del Usuario:** Como analista de valoración, quiero progresivamente refinar estimaciones conforme datos reales se hacen disponibles, para que la valoración evolucione desde supuestos iniciales a precisión impulsada por datos.

#### Criterios de Aceptación

1. EL Sistema_de_Valoración DEBE aceptar sobrescrituras manuales para: horas reales invertidas, gasto real en infraestructura, pipeline de clientes confirmado, contratos firmados
2. CUANDO datos reales se proporcionan, EL Sistema_de_Valoración DEBE reemplazar estimaciones basadas en supuestos con actuals y re-marcar metodologías afectadas
3. EL Sistema_de_Valoración DEBE mantener pista de auditoría mostrando cuáles estimaciones fueron basadas en supuestos y cuáles fueron reemplazadas con actuals
4. EL Generador_de_Reportes DEBE resaltar en el reporte cuáles secciones usan datos reales versus estimaciones
5. DÓNDE datos críticos aún están faltando, EL Generador_de_Reportes DEBE incluir sección "Brechas de Datos" recomendando métricas específicas a recolectar para refinamiento de valoración

### Requisito 15: Soporte Multi-Moneda y Localización

**Necesidad del Usuario:** Como analista de valoración, quiero salidas de valoración en múltiples monedas con ajustes regionales, para que reporte sea utilizable para stakeholders en LatAm, US y EU.

#### Criterios de Aceptación

1. EL Sistema_de_Valoración DEBE aceptar parámetro de moneda base (USD, EUR, UYU) y producir todos valores monetarios en moneda seleccionada
2. LA Calculadora_de_Costos DEBE aplicar tablas de tarifa de desarrollador regional: LatAm (UYU 1800-2800/hora o USD 45-70/hora), US/EU (USD 120-180/hora o EUR 110-165/hora)
3. EL Motor_de_Metodologías DEBE aplicar ajustes de riesgo regional: descuento LatAm 20-40%, US baseline, descuento EU 10-20%
4. CUANDO genera modelos DCF, EL Motor_de_Metodologías DEBE ajustar WACC por prima de riesgo de país usando datos de spread de bonos soberanos
5. EL Generador_de_Reportes DEBE incluir supuestos de tipo de cambio y fecha de snapshot de tasa en sección de Supuestos

---

**Estado del Documento:** Requisitos completos para Fase 2 (Generación Silenciosa de Requisitos)  
**Fase Siguiente:** Diseño (Silencioso) — definirá arquitectura de sistema, flujos de datos y especificaciones de implementación  
**Validación:** Todos los requisitos siguen patrones EARS y reglas de calidad INCOSE
