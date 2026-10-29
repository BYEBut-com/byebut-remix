# Implementation Plan: Intelligence Feed POC with Deep Reasoning

## Overview

Sistema autónomo de inteligencia que agrega conocimiento de 5 fuentes tecnológicas heterogéneas, aplica 13 tipos de análisis (6 matemáticos, 5 de razonamiento profundo, 1 ético, 1 cross-source), valida insights mediante consenso de múltiples fuentes, detecta obsolescencia temporal, y toma decisiones automáticas basadas en umbrales configurables.

Implementación completa en Rust como CLI standalone dentro de `rust-sidecar/crates/intelligence-feed-poc/` con persistencia en Supabase Postgres, cache opcional en Redis, e integración con GitHub.

**Lenguaje:** Rust  
**Stack:** SQLx, Tokio, Rayon, feed-rs, reqwest, clap, anyhow, serde  
**Duración estimada:** 2 semanas POC  
**Líneas estimadas:** ~3500 LOC

## Tasks

- [x] 1. Setup project structure and database schema
  - Create Cargo workspace for `intelligence-feed-poc` crate
  - Define module structure: `agregacion/`, `analisis/`, `validacion/`, `decision/`, `integracion/`, `persistencia/`, `cache/`, `cli/`, `config/`
  - Create `schema.sql` with 5 tables: `insights`, `fuentes_feeds`, `decisiones_historicas`, `reportes_decision`, `validaciones_cruzadas`
  - Apply migration to Supabase using `supabase db push`
  - Configure RLS policies for service_role access
  - Set up connection pooling with SQLx PgPool
  - Create `.env.example` with all required environment variables
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6-11.14_

- [x] 2. Implement data models and configuration
  - [x] 2.1 Create Rust structs for all database models
    - Define `Insight`, `FuenteFeed`, `ReporteDecision`, `ValidacionCruzada`, `DecisionHistorica` structs with SQLx derives
    - Implement enums: `TipoFeed`, `EstadoValidacion`, `Decision`, `NivelConfianza`, `TipoSesgo`
    - Add serde derives for JSON serialization
    - _Requirements: 1.1, 1.2, 1.3, 11.1-11.5_

  - [ ]* 2.2 Write property test for data model round-trip consistency
    - **Property 2: JSON API parsing maneja variaciones de schema**
    - **Validates: Requirements 1.3**

  - [x] 2.3 Implement configuration loading from environment
    - Create `Configuracion` struct with all ENV variables
    - Implement `Umbrales` struct with 8 threshold values
    - Load keywords weights from ENV with defaults
    - Parse `FUENTES_POC` JSON array
    - Validate halflife decay configuration
    - _Requirements: 6.2-6.4, 7.2_

- [x] 3. Implement feed aggregation system
  - [x] 3.1 Create RSS parser using feed-rs
    - Implement `RssParser` that extracts título/resumen/url/fecha_publicacion from XML
    - Handle malformed RSS gracefully with warnings
    - _Requirements: 1.2_

  - [x] 3.2 Create JSON API parser for NVD CVE 2.0
    - Implement `JsonApiParser` with NVD CVE schema deserialization
    - Extract CVE fields: id, description, published_date, severity
    - Set User-Agent header for API compliance
    - _Requirements: 1.3_

  - [x] 3.3 Create HTML scraper with CSS selectors
    - Implement `HtmlScraper` using scraper crate
    - Apply configurable CSS selectors for changelog sections
    - Extract structured content from HTML
    - Handle partially malformed HTML
    - _Requirements: 1.4_

  - [ ]* 3.4 Write property tests for parsing resilience
    - **Property 1: Parsing preserva campos requeridos**
    - **Property 3: HTML scraping es resiliente a estructura**
    - **Validates: Requirements 1.2, 1.4**

  - [x] 3.5 Implement MotorRelevancia keyword scorer
    - Load keywords with weights from configuration
    - Tokenize título + resumen
    - Calculate weighted keyword matches
    - Apply frequency boost for term repetition
    - Normalize score to 0-100 range
    - Extract keywords using regex pattern `\b[A-Z]{2,}\b` with frequency > 2
    - _Requirements: 1.7, 1.8, 1.10_

  - [x] 3.6 Implement SistemaAgregacion orchestrator
    - Fetch active fuentes from database
    - Dispatch to appropriate parser based on tipo_feed
    - Filter already-processed content by URL uniqueness check
    - Calculate relevancia score for each item
    - Insert insights with puntaje >= 30 to database
    - Update fuentes_feeds.ultima_revision timestamp
    - Handle individual feed failures without aborting pipeline
    - _Requirements: 1.1, 1.5, 1.6, 1.9_

  - [ ]* 3.7 Write property test for pipeline fault tolerance
    - **Property 4: Errores de fetch no abortan pipeline**
    - **Validates: Requirements 1.5**

- [x] 4. Checkpoint - Verify aggregation system
  - Run `cargo test` for aggregation modules
  - Manually execute `escanear-feeds` command
  - Verify insights are inserted into database with correct puntaje_relevancia
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Implement mathematical analysis modules
  - [x] 5.1 Implement CalculadoraROI
    - Extract costo_implementacion from metadata with default 1000 USD
    - Extract beneficio_estimado_mensual from metadata and multiply by 12
    - Calculate ROI percentage: `((beneficio - costo) / costo) * 100`
    - Calculate payback period: `costo / beneficio_mensual`
    - Return `ResultadoROI` struct
    - _Requirements: 2.2, 2.3, 2.4, 2.5_

  - [ ]* 5.2 Write property test for ROI calculation correctness
    - **Property 5: Cálculo ROI es matemáticamente correcto**
    - **Validates: Requirements 2.2, 2.3, 2.4**

  - [x] 5.3 Implement SimuladorMonteCarlo with rayon parallelism
    - Create 1000 parallel simulations using rayon
    - Sample normal distributions: costo (μ=estimate, σ=20%), beneficio (μ=estimate, σ=30%)
    - Calculate ROI for each simulation
    - Compute percentiles P10, P50, P90 by sorting results
    - Calculate success_rate as percentage where ROI > umbral
    - Log warning if success_rate < 0.50
    - _Requirements: 2.6, 2.7, 2.8, 2.9_
    - ✅ COMPLETED 2024 - Implementation: src/analisis/matematicos/simulador_montecarlo.rs

  - [ ]* 5.4 Write property test for MonteCarlo statistical validity
    - **Property 6: MonteCarlo produce distribución estadísticamente válida**
    - **Validates: Requirements 2.6, 2.7, 2.8**

  - [x] 5.5 Implement ModeloBayesiano with prior calculation
    - Query decisiones_historicas for same categoria to calculate prior
    - Use default prior 0.50 if no historical data
    - Calculate likelihood from puntaje_relevancia and monte_carlo_success_rate
    - Apply Bayes theorem: `posterior = (prior * likelihood) / evidence`
    - Calculate evidence: `prior * likelihood + (1-prior) * (1-likelihood)`
    - _Requirements: 2.10, 2.11, 2.12, 2.13_

  - [ ]* 5.6 Write property test for Bayes theorem correctness
    - **Property 7: Bayes theorem se aplica correctamente**
    - **Validates: Requirements 2.11, 2.12, 2.13**

  - [x] 5.7 Implement AnalizadorSensibilidad
    - Vary costo in range [-50%, +50%] with 10% steps
    - Vary beneficio in same range
    - Recalculate ROI for each variation point
    - Identify variable_critica by comparing absolute delta ROI
    - Generate sensitivity curves as Vec<(f64, f64)>
    - _Requirements: 2.14, 2.15, 2.16_

  - [ ]* 5.8 Write property test for sensitivity analysis
    - **Property 8: Análisis de sensibilidad identifica variable crítica**
    - **Validates: Requirements 2.14, 2.15, 2.16**

  - [x] 5.9 Implement MatrizDecision with weighted scoring
    - Evaluate 5 criteria: viabilidad_tecnica, roi_esperado, nivel_riesgo (inverted), tiempo_implementacion (inverted), alineacion_estrategica
    - Apply configured weights: viabilidad=0.25, roi=0.30, riesgo=0.20, tiempo=0.15, alineacion=0.10
    - Calculate weighted sum and normalize to 0-100 scale
    - _Requirements: 2.17, 2.18, 2.19_

  - [ ]* 5.10 Write property test for matriz scoring
    - **Property 9: Matriz decisión calcula promedio ponderado**
    - **Validates: Requirements 2.17, 2.18, 2.19**

  - [x] 5.11 Implement CalculadoraIntervalo with t-distribution
    - Calculate mean and standard deviation from samples
    - Apply t-distribution for 95% confidence intervals
    - Calculate intervals for: roi_porcentaje, probabilidad_exito, tiempo_implementacion_dias
    - Return confidence bounds: (ci_inferior, ci_superior)
    - _Requirements: 2.20_

  - [x] 5.12 Create parallelized orchestrator for mathematical analyses
    - Spawn 6 tokio tasks for parallel execution
    - Handle individual analysis failures without aborting pipeline
    - Log errors with stack traces using anyhow::Context
    - Return partial results with Option<T> for each analysis
    - Enforce timeout of 20 seconds for complete pipeline
    - _Requirements: 2.1, 2.21_

- [x] 6. Checkpoint - Verify mathematical analyses
  - Run property-based tests for all 6 mathematical modules
  - Execute `auto-decidir` command on test insight
  - Verify all analyses complete in < 20 seconds
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Implement deep reasoning analysis modules
  - [x] 7.1 Implement MotorAnalogias with cosine similarity
    - Calculate TF-IDF vector embedding from insight keywords
    - Query historical insights from database
    - Compute cosine similarity with each historical insight
    - Filter results with similarity >= 0.30
    - Rank by weighted score: 0.7 * similitud + 0.3 * recency
    - Take top 3 analogies
    - Join with decisiones_historicas to extract roi_real, leccion_aprendida
    - Calculate factor_ajuste: 0.80 if roi_real < 0.50 * roi_estimado, else 1.0
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [ ]* 7.2 Write property test for analogy search
    - **Property 10: Búsqueda de analogías usa similitud correcta**
    - **Property 11: Penalty se aplica a estimaciones pesimistas**
    - **Validates: Requirements 3.1, 3.2, 3.4**

  - [x] 7.3 Implement CuestionadorSocratico with templates
    - Load question templates per categoria
    - Generate minimum 4 questions: asunciones críticas, dependencias técnicas, market timing, riesgos ocultos
    - Auto-respond using heuristics from metadata
    - Assign nivel_confianza (bajo/medio/alto) based on evidence availability
    - Recommend Decision::PedirAprobacion if any respuesta has nivel_confianza = bajo
    - _Requirements: 3.6, 3.7, 3.8, 3.9_

  - [ ]* 7.4 Write property test for Socratic questioning
    - **Property 12: Cuestionador Socrático genera mínimo 4 preguntas**
    - **Validates: Requirements 3.6**

  - [x] 7.5 Implement DetectorSesgos for 3 bias types
    - Detect recency bias: compare fecha_deteccion with historical temporal distribution
    - Detect confirmation bias: check if keywords match tech stack in AGENTS.md
    - Detect sunk cost bias: search metadata for references to previous projects/investments
    - Apply penalty 0.85 to final score if >= 2 biases detected
    - _Requirements: 3.10, 3.11, 3.12, 3.13_
    - ✅ COMPLETED 2026-09-XX - Implementation: src/analisis/razonamiento/detector_sesgos.rs with 16 unit tests

  - [x] 7.6 Implement AnalizadorMultiNicho with 7 dimensions
    - Evaluate 7 dimensions (0-10 scale): complejidad_tecnica, impacto_negocio, experiencia_usuario, carga_operacional, superficie_ataque_seguridad, capacidad_escalamiento, deuda_mantenimiento
    - Use default score 5.0 (neutral) when metadata lacks information
    - Calculate weighted average with configurable weights from ENV
    - _Requirements: 3.14, 3.15, 3.16_

  - [x] 7.7 Implement MotorMetricasTemporales with RMSE
    - Query decisiones_historicas filtered by categoria
    - Calculate RMSE of ROI predictions: sqrt(sum((estimado - real)^2) / n)
    - Calculate precision: 1.0 - rmse
    - Apply boost factor 1.15 if precision > 0.80
    - Apply penalty factor 0.85 if precision < 0.50
    - Store metrics in reportes_decision.precision_temporal as JSONB
    - _Requirements: 3.17, 3.18, 3.19, 3.20_

- [x] 8. Implement ethical analysis module
  - [x] 8.1 Implement MotorRazonamientoEtico with 6 principles
    - Evaluate privacidad_datos (0-10): assign <= 7.0 if processes personal data
    - Evaluate transparencia_algoritmica (0-10): assign <= 6.0 if automated decisions on users
    - Evaluate equidad_acceso (0-10): assign <= 6.0 if requires expensive hardware/subscriptions
    - Evaluate seguridad_usuarios (0-10): assign <= 7.0 if keywords contain API/AUTH/TOKEN/CREDENTIAL
    - Evaluate sostenibilidad_ambiental (0-10): assign <= 6.0 if energy consumption increase > 20%
    - Evaluate bienestar_digital (0-10): assign <= 7.0 if relates to screen time/notifications/engagement
    - Calculate puntaje_etico as arithmetic mean of 6 principles
    - Mark veto = true if puntaje_etico < AUTO_EXEC_ETICO_MIN
    - Generate advertencias for each principle with score <= 7.0
    - Generate violaciones if puntaje_etico < threshold
    - _Requirements: 4.1-4.11_

  - [ ]* 8.2 Write property test for ethical veto enforcement
    - Test that puntaje_etico < threshold forces Decision::Omitir
    - Validate all 6 principles are evaluated
    - **Validates: Requirements 4.8, 4.9, 4.10**

- [x] 9. Implement cross-source validation and obsolescence detection
  - [x] 9.1 Implement ValidadorFuentesCruzadas
    - Identify fuente_original of insight
    - Query 4 other active fuentes from database
    - Log warning if < 5 total fuentes available
    - Fetch recent content (últimas 48 horas) from each alternative fuente
    - Calculate TF-IDF cosine similarity between insight.titulo and each article
    - Classify as fuente_confirmatoria if similitud >= 0.70
    - Classify as fuente_contradictoria if similitud >= 0.40 AND contains opposite keywords
    - Calculate consenso_score: (num_confirmatorias / num_validadas) * 100
    - Determine estado_validacion: controversial if < 50, confirmado if >= 70, no_validado otherwise
    - Record fecha_primera_mencion as MIN(fecha_publicacion) from confirmatory sources
    - Record fecha_ultima_actualizacion as MAX(fecha_publicacion) from confirmatory sources
    - Insert ValidacionCruzada row to database
    - Log explanations for contradicciones with diff of conflicting claims
    - _Requirements: 5.1-5.15_

  - [ ]* 9.2 Write property test for consensus calculation
    - Test consenso_score formula is correct
    - Validate estado_validacion thresholds
    - **Validates: Requirements 5.8, 5.10, 5.11, 5.12**

  - [x] 9.3 Implement DetectorObsolescencia with exponential decay
    - Calculate edad_dias: CURRENT_DATE - fecha_primera_mencion
    - Determine halflife based on categoria: CVE=7, API=90, research=365, default=180
    - Calculate factor_decay: 0.5^(edad_dias / halflife)
    - Store factor_decay in validaciones_cruzadas
    - Mark estado_validacion = 'desactualizado' if factor_decay < 0.30
    - _Requirements: 6.1-6.7_

  - [x] 9.4 Implement re-validation batch processor
    - Iterate all insights with estado != 'obsoleto'
    - Calculate edad_dias since last validation
    - Search for updated version in original sources if edad > 7 days
    - Create new insight if similarity >= 0.80 with newer content found
    - Mark original as estado_validacion = 'obsoleto' and set insight_reemplazo_id
    - Update validaciones_cruzadas.actualizado_en timestamp
    - _Requirements: 6.8-6.12_

  - [ ]* 9.5 Write property test for decay calculation
    - Verify exponential decay formula
    - Test halflife configuration per categoria
    - **Validates: Requirements 6.2-6.5**

- [x] 10. Checkpoint - Verify validation system
  - Test ValidadorFuentesCruzadas with multiple sources
  - Verify DetectorObsolescencia calculates decay correctly
  - Execute re-validar-todos command
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Implement decision engine and GitHub integration
  - [x] 11.1 Implement MotorDecision with 8 threshold evaluation
    - Load umbrales from configuration: roi_minimo, exito_minimo, montecarlo_min, puntaje_min, costo_max, etico_min, consenso_min, decay_min
    - Check veto ético: if puntaje_etico < etico_min, force Decision::Omitir
    - Check consenso controversial: if consenso_score < 50, force Decision::Omitir
    - Check estado obsoleto: if estado_validacion = 'obsoleto', force Decision::Omitir
    - Evaluate ROI threshold: if roi_porcentaje < roi_minimo, classify as Decision::PedirAprobacion
    - Evaluate exito threshold: if probabilidad_exito < exito_minimo, classify as Decision::PedirAprobacion
    - Evaluate montecarlo threshold: if monte_carlo_success_rate < montecarlo_min, classify as Decision::PedirAprobacion
    - Evaluate puntaje threshold: if puntaje_matriz < puntaje_min, classify as Decision::PedirAprobacion
    - Evaluate costo threshold: if costo_implementacion > costo_max, classify as Decision::PedirAprobacion
    - Evaluate consenso threshold: if consenso_score < consenso_min, classify as Decision::PedirAprobacion
    - Evaluate decay threshold: if factor_decay < decay_min, classify as Decision::PedirAprobacion
    - Calculate puntaje_final: weighted average (roi*0.20 + exito*0.20 + mc*0.15 + matriz*0.15 + etico*0.15 + consenso*0.10 + decay*0.05)
    - Return Decision::EjecutarAhora if all thresholds passed
    - Set requiere_revision_humana = true for Decision::PedirAprobacion
    - Generate razon explaining which thresholds failed or confirming all passed
    - _Requirements: 7.1-7.16_

  - [ ]* 11.2 Write property test for threshold enforcement
    - Test all 8 thresholds trigger correct decisions
    - Verify veto conditions force Decision::Omitir
    - **Validates: Requirements 7.3-7.13**

  - [x] 11.3 Implement ClienteGitHub for issue creation
    - Validate GITHUB_TOKEN presence in ENV
    - Log warning and continue without error if token missing
    - Create issue using GitHub REST API v3 for configured GITHUB_REPO
    - Format issue title: "[Auto-Intelligence] {insight.titulo}"
    - Format issue body with: resumen, fuente, url, ROI, probabilidad_exito, consenso_score, fecha_deteccion, link to full report
    - Assign labels: "intelligence", "auto-generated", categoria (e.g. "security", "api", "performance")
    - Add "priority-high" label if categoria = 'cve'
    - Add comment with markdown table of 13 analysis scores
    - Retry up to 3 times with exponential backoff (1s, 2s, 4s) for HTTP 5xx errors
    - Do NOT retry for 401/403 authentication errors
    - Store issue URL in insights.metadata.github_issue_url
    - _Requirements: 8.1-8.11_

  - [ ]* 11.4 Write integration test for decision pipeline
    - Test complete pipeline from insight to GitHub issue creation
    - Validate Decision::EjecutarAhora triggers issue creation
    - **Validates: Requirements 8.1, 8.4-8.8**

- [x] 12. Implement CLI interface with 7 subcommands
  - [x] 12.1 Create clap CLI structure with subcommands
    - Define `Cli` struct with clap Parser derive
    - Define `Comando` enum with 7 variants: EscanearFeeds, ListarInsights, Reporte, ValidarCruzado, AutoDecidir, ReValidarTodos, MetricasPrecision
    - Add --help support for each subcommand with usage examples
    - _Requirements: 9.8_

  - [x] 12.2 Implement escanear-feeds command
    - Execute Sistema_Agregacion.escanear_feeds()
    - Display number of new insights detected
    - _Requirements: 9.1_

  - [x] 12.3 Implement listar-insights command
    - Query insights from database with ORDER BY puntaje_relevancia DESC
    - Format as ASCII table with columns: id, titulo, fuente, puntaje_relevancia, detectado_en
    - Support --sort flag for ordering options
    - Apply ANSI color coding: green for high scores, yellow for medium, normal for low
    - _Requirements: 9.2, 9.10_

  - [x] 12.4 Implement reporte command
    - Fetch insight + reporte_decision + validacion_cruzada by insight_id
    - Display detailed report with all 13 analysis results
    - Format as ASCII table with colored output
    - _Requirements: 9.3, 9.10_

  - [x] 12.5 Implement validar-cruzado command
    - Execute ValidadorFuentesCruzadas for insight_id
    - Display consenso_score, fuentes_confirmatorias, fuentes_contradictorias
    - Show explanations for any contradicciones found
    - _Requirements: 9.4_

  - [x] 12.6 Implement auto-decidir command
    - Execute complete pipeline: 13 analyses + validacion + decision
    - Measure execution time with std::time::Instant
    - Display decision, razon, puntaje_final
    - Trigger GitHub issue creation if Decision::EjecutarAhora
    - _Requirements: 9.5, 8.1_

  - [x] 12.7 Implement re-validar-todos command
    - Execute DetectorObsolescencia.re_validar_todos()
    - Display number of obsolete insights detected
    - _Requirements: 9.6_

  - [x] 12.8 Implement metricas-precision command
    - Query aggregate statistics: num_insights_total, num_auto_ejecutados, num_rechazados, consenso_promedio, num_obsoletos_detectados
    - Calculate precision_roi as RMSE from decisiones_historicas
    - Display formatted statistics table
    - _Requirements: 9.7_

  - [x] 12.9 Add error handling and exit codes
    - Return exit code 0 on success
    - Return non-zero exit code on errors
    - Display error messages to stderr
    - Validate DATABASE_URL at startup with fail-fast behavior
    - _Requirements: 9.9, 9.11_

- [x] 13. Implement caching and performance optimizations
  - [x] 13.1 Create Redis cache layer (optional)
    - Check REDIS_URL presence in ENV
    - Log info message if running without Redis
    - Implement cache for validaciones_cruzadas with TTL = 6 hours
    - Use cache-aside pattern: check cache first, fallback to DB, populate cache on miss
    - Operate normally if Redis unavailable (graceful degradation)
    - _Requirements: 10.6, 10.7, 12.1, 12.2_

  - [x] 13.2 Optimize database queries
    - Configure SQLx connection pool: min=2, max=10
    - Use prepared statements for repeated queries (insert insight, select by id, update validaciones)
    - Implement batch updates for re-validation
    - Avoid N+1 queries using SQL JOINs when fetching insights + validaciones + reportes
    - _Requirements: 10.5, 10.8, 10.10_

  - [ ]* 13.3 Write performance tests
    - Test complete pipeline executes in <= 20 seconds
    - Test MonteCarlo completes 1000 simulations in <= 5 seconds
    - Test ValidadorFuentesCruzadas completes in <= 10 seconds
    - **Validates: Requirements 10.1, 10.2, 10.3**

- [x] 14. Implement operational resilience features
  - [x] 14.1 Add graceful degradation without Redis
    - Start system successfully even without REDIS_URL
    - Log info message: "Operating without Redis - caching disabled"
    - Continue all operations with direct DB access
    - _Requirements: 12.1_

  - [x] 14.2 Implement feed failure tolerance
    - Continue processing remaining feeds if individual feeds fail
    - Log warnings for failed feeds without aborting pipeline
    - Mark fuentes_feeds.activo = false after 3 consecutive failures
    - Send notification via log error for disabled feeds
    - _Requirements: 12.2, 12.3_

  - [x] 14.3 Add comprehensive logging with tracing
    - Configure tracing-subscriber with INFO level by default
    - Support DEBUG level when RUST_LOG=debug
    - Capture all errors with anyhow::Context for stack traces
    - Record timestamp for each pipeline phase: inicio_analisis, fin_matematicos, fin_profundos, fin_etico, fin_validacion, decision_final
    - Store complete trace log in reportes_decision.metadata.trace_log as JSONB
    - _Requirements: 12.4, 12.5, 12.6, 12.7_

  - [x] 14.4 Implement retry logic for database
    - Retry Supabase connection failures 3 times with exponential backoff
    - Fail fast with clear error message if DATABASE_URL invalid
    - _Requirements: 12.8, 12.9_

  - [x] 14.5 Add graceful shutdown handling
    - Capture SIGTERM signal
    - Finish current analysis before exiting
    - Clean up resources properly
    - _Requirements: 12.10_

- [ ] 15. Implement audit and reproducibility features
  - [~] 15.1 Add decision reasoning to reportes
    - Store razon (TEXT) with natural language explanation
    - For Decision::Omitir, specify which threshold failed and by how much
    - For Decision::PedirAprobacion, list all failing thresholds
    - For Decision::EjecutarAhora, confirm all thresholds passed with margin
    - _Requirements: 13.1, 13.2_

  - [~] 15.2 Implement source tracking
    - Record all consulted sources in reportes_decision.metadata.fuentes_consultadas
    - Include timestamps for each source fetch
    - Track HTTP response codes and errors
    - _Requirements: 13.3_

  - [~] 15.3 Create reproducibility snapshots
    - Store all analysis inputs in reportes_decision.metadata.inputs_snapshot
    - Record configuration umbrales at decision time
    - Include environment context (Rust version, crate versions)
    - _Requirements: 13.4_

  - [~] 15.4 Implement decision comparison reports
    - Create función to compare two reportes_decision side-by-side
    - Highlight differences in scores and thresholds
    - Explain why same insight could produce different decisions over time
    - _Requirements: 13.5_

- [ ] 16. Create systemd timer for scheduled execution
  - [~] 16.1 Create systemd service and timer files
    - Write intelligence-feed-poc.service with oneshot type
    - Write intelligence-feed-poc.timer with 6-hour schedule (00, 06, 12, 18:00)
    - Configure EnvironmentFile pointing to /etc/intelligence-feed-poc/.env
    - Set User=intelligence-agent for least privilege
    - Configure journal logging with SyslogIdentifier
    - _Requirements: 1.1_

  - [~] 16.2 Write deployment documentation
    - Document systemd installation steps
    - Provide activation commands: enable, start, status
    - Include troubleshooting for common timer issues

- [~] 17. Checkpoint - Integration testing
  - Execute complete pipeline end-to-end with real feeds
  - Verify all 13 analyses produce valid results
  - Test GitHub issue creation with test repo
  - Validate database has complete audit trail
  - Test systemd timer execution
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 18. Create comprehensive documentation
  - [~] 18.1 Write README_POC.md for the crate
    - Document system architecture and design
    - List all 13 analysis modules with brief descriptions
    - Provide CLI command examples for all 7 subcommands
    - Include configuration guide for environment variables
    - Document FUENTES_POC JSON format
    - _Requirements: All_

  - [~] 18.2 Create operational runbook
    - Document how to add new feed sources
    - Explain how to tune threshold values
    - Provide troubleshooting steps for common errors
    - Include performance monitoring guidelines

  - [~] 18.3 Write testing guide
    - Document how to run unit tests, property tests, integration tests
    - Provide test data fixtures for local development
    - Include instructions for manual CLI testing

- [~] 19. Final checkpoint - Production readiness
  - Run complete test suite including property-based tests
  - Execute performance benchmarks and verify all < target times
  - Review all error handling paths for fail-safe behavior
  - Validate graceful degradation without Redis
  - Confirm all 13 analyses produce deterministic results
  - Test recovery from database connection failures
  - Verify systemd timer operates reliably for 48 hours
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional test sub-tasks that can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation of system components
- Property-based tests validate correctness properties from design document
- The system is designed for graceful degradation: operates without Redis, tolerates individual feed failures, handles analysis errors without aborting pipeline
- Complete execution timeline estimated at 2 weeks for POC implementation
- Focus on Rust idiomatic code: proper error handling with anyhow, async/await with tokio, parallelism with rayon, type-safe SQL with sqlx
- All timestamps use UTC timezone consistently
- Database schema uses UUID for primary keys and TEXT for enums to maintain compatibility with Supabase

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.3"] },
    { "id": 2, "tasks": ["2.2", "3.1", "3.2", "3.3", "3.5"] },
    { "id": 3, "tasks": ["3.4", "3.6"] },
    { "id": 4, "tasks": ["3.7", "5.1", "5.3", "5.5", "5.7", "5.9", "5.11"] },
    { "id": 5, "tasks": ["5.2", "5.4", "5.6", "5.8", "5.10", "5.12"] },
    { "id": 6, "tasks": ["7.1", "7.3", "7.5", "7.6", "7.7"] },
    { "id": 7, "tasks": ["7.2", "7.4", "8.1"] },
    { "id": 8, "tasks": ["8.2", "9.1", "9.3"] },
    { "id": 9, "tasks": ["9.2", "9.4", "9.5"] },
    { "id": 10, "tasks": ["11.1", "11.3"] },
    { "id": 11, "tasks": ["11.2", "11.4"] },
    { "id": 12, "tasks": ["12.1", "13.1", "14.1"] },
    {
      "id": 13,
      "tasks": [
        "12.2",
        "12.3",
        "12.4",
        "12.5",
        "12.6",
        "12.7",
        "12.8",
        "13.2",
        "14.2",
        "14.3",
        "14.4"
      ]
    },
    { "id": 14, "tasks": ["12.9", "13.3", "14.5", "15.1", "15.2", "15.3"] },
    { "id": 15, "tasks": ["15.4", "16.1"] },
    { "id": 16, "tasks": ["16.2", "18.1", "18.2"] },
    { "id": 17, "tasks": ["18.3"] }
  ]
}
```
