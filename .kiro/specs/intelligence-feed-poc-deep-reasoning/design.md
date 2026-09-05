# Design Document: Intelligence Feed POC with Deep Reasoning

## Overview

Sistema autónomo de inteligencia que agrega conocimiento de 5 fuentes tecnológicas heterogéneas, aplica 13 tipos de análisis (6 matemáticos, 5 de razonamiento profundo, 1 ético, 1 cross-source), valida insights mediante consenso de múltiples fuentes, detecta obsolescencia temporal, y toma decisiones automáticas basadas en umbrales configurables.

El sistema está implementado completamente en Rust como CLI standalone dentro del workspace rust-sidecar, con persistencia en Supabase Postgres, cache opcional en Redis, e integración con GitHub para auto-crear issues.

## Architecture

### High-Level System Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Timer Systemd (cada 6h)                      │
└────────────────────────────┬────────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      Sistema de Agregación                           │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌───────┐│
│  │RSS Parser│  │JSON API  │  │  HTML    │  │ Relevancia│  │Insert ││
│  │(feed-rs) │  │(NVD CVE) │  │Scraping  │  │  Scorer   │  │  DB   ││
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘  └───────┘│
└────────────────────────────┬────────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Pipeline de Análisis (Paralelo)                   │
│                                                                       │
│  ┌──────────────────── Análisis Matemáticos ────────────────────┐  │
│  │ 1. Calculadora_ROI      2. Simulador_MonteCarlo             │  │
│  │ 3. Modelo_Bayesiano     4. Analizador_Sensibilidad          │  │
│  │ 5. Matriz_Decision      6. Calculadora_Intervalo             │  │
│  └───────────────────────────────────────────────────────────────┘  │
│                                                                       │
│  ┌──────────────── Análisis Razonamiento Profundo ──────────────┐  │
│  │ 7. Motor_Analogias      8. Cuestionador_Socratico            │  │
│  │ 9. Detector_Sesgos      10. Analizador_MultiNicho            │  │
│  │ 11. Motor_Metricas_Temporales                                │  │
│  └───────────────────────────────────────────────────────────────┘  │
│                                                                       │
│  ┌────────────────── Análisis Ético y Validación ───────────────┐  │
│  │ 12. Motor_Razonamiento_Etico (puede vetar)                   │  │
│  │ 13. Validador_Fuentes_Cruzadas + Detector_Obsolescencia      │  │
│  └───────────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         Motor de Decisión                            │
│  ┌───────────────────────────────────────────────────────────────┐ │
│  │ Evalúa 8 umbrales: ROI, Éxito, MonteCarlo, Puntaje,          │ │
│  │                    Costo, Ético, Consenso, Decay             │ │
│  │                                                                │ │
│  │ Decisiones: EjecutarAhora | PedirAprobacion | Omitir         │ │
│  └───────────────────────────────────────────────────────────────┘ │
└────────────────────────────┬────────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                       Cliente GitHub (Opcional)                      │
│  Auto-crea issue cuando Decision = EjecutarAhora                    │
│  Labels: intelligence, auto-generated, categoria, priority          │
└─────────────────────────────────────────────────────────────────────┘
```

### Component Architecture

```
rust-sidecar/
└── crates/
    └── intelligence-feed-poc/
        ├── src/
        │   ├── main.rs                    # CLI entry point, clap commands
        │   ├── lib.rs                     # Re-exports públicos
        │   ├── agregacion/
        │   │   ├── mod.rs
        │   │   ├── sistema_agregacion.rs  # Orchestrator de feeds
        │   │   ├── parsers/
        │   │   │   ├── rss_parser.rs      # feed-rs wrapper
        │   │   │   ├── json_api_parser.rs # NVD CVE schema
        │   │   │   └── html_scraper.rs    # CSS selector extraction
        │   │   └── motor_relevancia.rs    # Keyword matching scorer
        │   ├── analisis/
        │   │   ├── mod.rs
        │   │   ├── matematicos/
        │   │   │   ├── calculadora_roi.rs
        │   │   │   ├── simulador_montecarlo.rs  # rayon parallelism
        │   │   │   ├── modelo_bayesiano.rs
        │   │   │   ├── analizador_sensibilidad.rs
        │   │   │   ├── matriz_decision.rs
        │   │   │   └── calculadora_intervalo.rs
        │   │   ├── razonamiento/
        │   │   │   ├── motor_analogias.rs
        │   │   │   ├── cuestionador_socratico.rs
        │   │   │   ├── detector_sesgos.rs
        │   │   │   ├── analizador_multinicho.rs
        │   │   │   └── motor_metricas_temporales.rs
        │   │   └── etico/
        │   │       └── motor_razonamiento_etico.rs
        │   ├── validacion/
        │   │   ├── mod.rs
        │   │   ├── validador_fuentes_cruzadas.rs  # TF-IDF similarity
        │   │   └── detector_obsolescencia.rs      # Exponential decay
        │   ├── decision/
        │   │   ├── mod.rs
        │   │   └── motor_decision.rs              # Threshold evaluator
        │   ├── integracion/
        │   │   ├── mod.rs
        │   │   └── cliente_github.rs              # REST API v3
        │   ├── persistencia/
        │   │   ├── mod.rs
        │   │   ├── schema.sql                     # Migrations
        │   │   ├── models.rs                      # SQLx structs
        │   │   └── repositorio.rs                 # DB queries
        │   ├── cache/
        │   │   ├── mod.rs
        │   │   └── redis_cache.rs                 # Optional caching
        │   ├── cli/
        │   │   ├── mod.rs
        │   │   ├── comandos.rs                    # 7 subcommands
        │   │   └── formato.rs                     # ASCII tables, colors
        │   └── config/
        │       ├── mod.rs
        │       ├── configuracion.rs               # ENV loading
        │       └── umbrales.rs                    # Threshold defaults
        ├── tests/
        │   ├── unit/
        │   │   ├── test_calculadora_roi.rs
        │   │   ├── test_montecarlo.rs
        │   │   ├── test_bayesiano.rs
        │   │   └── ... (uno por módulo)
        │   └── integration/
        │       └── test_pipeline_completo.rs
        ├── Cargo.toml
        └── README_POC.md
```

## Data Models

### Postgres Schema (intelligence schema)

```sql
-- Tabla principal de insights detectados
CREATE TABLE intelligence.insights (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fuente TEXT NOT NULL,
    titulo TEXT NOT NULL,
    resumen TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    categoria TEXT NOT NULL,
    puntaje_relevancia FLOAT NOT NULL CHECK (puntaje_relevancia >= 0 AND puntaje_relevancia <= 100),
    detectado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    keywords TEXT[] NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_insights_keywords ON intelligence.insights USING GIN(keywords);
CREATE INDEX idx_insights_puntaje ON intelligence.insights(puntaje_relevancia DESC);
CREATE INDEX idx_insights_detectado ON intelligence.insights(detectado_en DESC);

-- Configuración de fuentes de feeds
CREATE TABLE intelligence.fuentes_feeds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre TEXT NOT NULL UNIQUE,
    url TEXT NOT NULL,
    tipo_feed TEXT NOT NULL CHECK (tipo_feed IN ('rss', 'json_api', 'html_scraping')),
    ultima_revision TIMESTAMPTZ,
    intervalo_horas INT NOT NULL DEFAULT 6,
    activo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Decisiones históricas con resultados reales
CREATE TABLE intelligence.decisiones_historicas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    insight_original_id UUID REFERENCES intelligence.insights(id),
    decision_tomada TEXT NOT NULL,
    resultado_real TEXT,
    roi_estimado FLOAT,
    roi_real FLOAT,
    tiempo_estimado_dias FLOAT,
    tiempo_real_dias FLOAT,
    leccion_aprendida TEXT,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Reportes de decisión con todos los análisis
CREATE TABLE intelligence.reportes_decision (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    insight_id UUID NOT NULL REFERENCES intelligence.insights(id),
    
    -- Análisis matemáticos
    roi_porcentaje FLOAT,
    payback_period_meses FLOAT,
    monte_carlo_success_rate FLOAT,
    monte_carlo_percentiles JSONB,  -- {p10, p50, p90}
    probabilidad_exito FLOAT,
    bayesian_prior FLOAT,
    bayesian_posterior FLOAT,
    variable_critica TEXT,
    sensibilidad_costo JSONB,
    sensibilidad_beneficio JSONB,
    puntaje_matriz FLOAT,
    matriz_criterios JSONB,  -- {viabilidad, roi, riesgo, tiempo, alineacion}
    intervalos_confianza JSONB,  -- {roi_ci, exito_ci, tiempo_ci}
    
    -- Análisis razonamiento
    analogias JSONB,  -- [{titulo, similitud, leccion, factor_ajuste}]
    preguntas_socraticas JSONB,  -- [{pregunta, respuesta, nivel_confianza}]
    sesgos_detectados JSONB,  -- [{tipo, descripcion, penalty}]
    puntaje_multinicho FLOAT,
    dimensiones_nicho JSONB,  -- {tecnico, negocio, usuario, ops, seguridad, escala, mantenimiento}
    precision_temporal JSONB,  -- {rmse, bias, num_samples, boost_factor}
    
    -- Análisis ético
    puntaje_etico FLOAT CHECK (puntaje_etico >= 0 AND puntaje_etico <= 10),
    principios_eticos JSONB,  -- {privacidad, transparencia, equidad, seguridad, sostenibilidad, bienestar}
    violaciones_eticas TEXT[],
    advertencias_eticas TEXT[],
    
    -- Decisión final
    decision TEXT NOT NULL,  -- 'ejecutar_ahora' | 'pedir_aprobacion' | 'omitir'
    razon TEXT NOT NULL,
    puntaje_final FLOAT,
    requiere_revision_humana BOOLEAN NOT NULL,
    
    -- Metadata
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Validaciones cruzadas y obsolescencia
CREATE TABLE intelligence.validaciones_cruzadas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    insight_id UUID NOT NULL REFERENCES intelligence.insights(id),
    
    -- Cross-source validation
    fuentes_confirmatorias JSONB,  -- [{nombre, url, similitud, fecha}]
    fuentes_contradictorias JSONB,  -- [{nombre, url, similitud, fecha, explicacion}]
    consenso_score FLOAT NOT NULL CHECK (consenso_score >= 0 AND consenso_score <= 100),
    
    -- Temporal tracking
    fecha_primera_mencion DATE,
    fecha_ultima_actualizacion DATE,
    edad_dias INT,
    factor_decay FLOAT CHECK (factor_decay >= 0 AND factor_decay <= 1),
    
    -- Estado
    estado_validacion TEXT NOT NULL,  -- 'confirmado' | 'controversial' | 'no_validado' | 'desactualizado' | 'obsoleto'
    insight_reemplazo_id UUID REFERENCES intelligence.insights(id),
    
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_validaciones_edad ON intelligence.validaciones_cruzadas(edad_dias);
CREATE INDEX idx_validaciones_estado ON intelligence.validaciones_cruzadas(estado_validacion);
CREATE INDEX idx_validaciones_consenso ON intelligence.validaciones_cruzadas(consenso_score DESC);

-- Row Level Security
ALTER TABLE intelligence.insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE intelligence.fuentes_feeds ENABLE ROW LEVEL SECURITY;
ALTER TABLE intelligence.decisiones_historicas ENABLE ROW LEVEL SECURITY;
ALTER TABLE intelligence.reportes_decision ENABLE ROW LEVEL SECURITY;
ALTER TABLE intelligence.validaciones_cruzadas ENABLE ROW LEVEL SECURITY;

-- Policy: solo service_role accede
CREATE POLICY service_role_only ON intelligence.insights
    FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY service_role_only ON intelligence.fuentes_feeds
    FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY service_role_only ON intelligence.decisiones_historicas
    FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY service_role_only ON intelligence.reportes_decision
    FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY service_role_only ON intelligence.validaciones_cruzadas
    FOR ALL USING (auth.role() = 'service_role');
```

### Rust Data Structures

```rust
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;

// ============================================================================
// Core Models
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Insight {
    pub id: Uuid,
    pub fuente: String,
    pub titulo: String,
    pub resumen: String,
    pub url: String,
    pub categoria: String,
    pub puntaje_relevancia: f64,
    pub detectado_en: DateTime<Utc>,
    pub keywords: Vec<String>,
    pub metadata: serde_json::Value,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct FuenteFeed {
    pub id: Uuid,
    pub nombre: String,
    pub url: String,
    pub tipo_feed: TipoFeed,
    pub ultima_revision: Option<DateTime<Utc>>,
    pub intervalo_horas: i32,
    pub activo: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::Type)]
#[sqlx(type_name = "TEXT")]
pub enum TipoFeed {
    #[serde(rename = "rss")]
    RSS,
    #[serde(rename = "json_api")]
    JsonAPI,
    #[serde(rename = "html_scraping")]
    HtmlScraping,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ReporteDecision {
    pub id: Uuid,
    pub insight_id: Uuid,
    
    // Matemáticos
    pub roi_porcentaje: Option<f64>,
    pub payback_period_meses: Option<f64>,
    pub monte_carlo_success_rate: Option<f64>,
    pub monte_carlo_percentiles: Option<serde_json::Value>,
    pub probabilidad_exito: Option<f64>,
    pub bayesian_prior: Option<f64>,
    pub bayesian_posterior: Option<f64>,
    pub variable_critica: Option<String>,
    pub sensibilidad_costo: Option<serde_json::Value>,
    pub sensibilidad_beneficio: Option<serde_json::Value>,
    pub puntaje_matriz: Option<f64>,
    pub matriz_criterios: Option<serde_json::Value>,
    pub intervalos_confianza: Option<serde_json::Value>,
    
    // Razonamiento
    pub analogias: Option<serde_json::Value>,
    pub preguntas_socraticas: Option<serde_json::Value>,
    pub sesgos_detectados: Option<serde_json::Value>,
    pub puntaje_multinicho: Option<f64>,
    pub dimensiones_nicho: Option<serde_json::Value>,
    pub precision_temporal: Option<serde_json::Value>,
    
    // Ético
    pub puntaje_etico: Option<f64>,
    pub principios_eticos: Option<serde_json::Value>,
    pub violaciones_eticas: Option<Vec<String>>,
    pub advertencias_eticas: Option<Vec<String>>,
    
    // Decisión
    pub decision: String,
    pub razon: String,
    pub puntaje_final: Option<f64>,
    pub requiere_revision_humana: bool,
    
    pub metadata: serde_json::Value,
    pub creado_en: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ValidacionCruzada {
    pub id: Uuid,
    pub insight_id: Uuid,
    pub fuentes_confirmatorias: Option<serde_json::Value>,
    pub fuentes_contradictorias: Option<serde_json::Value>,
    pub consenso_score: f64,
    pub fecha_primera_mencion: Option<NaiveDate>,
    pub fecha_ultima_actualizacion: Option<NaiveDate>,
    pub edad_dias: Option<i32>,
    pub factor_decay: Option<f64>,
    pub estado_validacion: EstadoValidacion,
    pub insight_reemplazo_id: Option<Uuid>,
    pub creado_en: DateTime<Utc>,
    pub actualizado_en: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::Type)]
#[sqlx(type_name = "TEXT")]
pub enum EstadoValidacion {
    #[serde(rename = "confirmado")]
    Confirmado,
    #[serde(rename = "controversial")]
    Controversial,
    #[serde(rename = "no_validado")]
    NoValidado,
    #[serde(rename = "desactualizado")]
    Desactualizado,
    #[serde(rename = "obsoleto")]
    Obsoleto,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Decision {
    #[serde(rename = "ejecutar_ahora")]
    EjecutarAhora,
    #[serde(rename = "pedir_aprobacion")]
    PedirAprobacion,
    #[serde(rename = "omitir")]
    Omitir,
}

// ============================================================================
// Analysis Result Structures
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoROI {
    pub costo_implementacion: f64,
    pub beneficio_anual: f64,
    pub roi_porcentaje: f64,
    pub payback_period_meses: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoMonteCarlo {
    pub num_simulaciones: usize,
    pub success_rate: f64,
    pub percentil_10: f64,
    pub percentil_50: f64,
    pub percentil_90: f64,
    pub advertencias: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoBayesiano {
    pub prior: f64,
    pub likelihood: f64,
    pub posterior: f64,
    pub evidence: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoSensibilidad {
    pub variable_critica: String,
    pub delta_roi_max: f64,
    pub sensibilidad_costo: Vec<(f64, f64)>,  // (variacion_porcentaje, roi_resultante)
    pub sensibilidad_beneficio: Vec<(f64, f64)>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoMatriz {
    pub puntaje_matriz: f64,
    pub viabilidad_tecnica: f64,
    pub roi_esperado: f64,
    pub nivel_riesgo: f64,
    pub tiempo_implementacion: f64,
    pub alineacion_estrategica: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoIntervalos {
    pub roi_ci_inferior: f64,
    pub roi_ci_superior: f64,
    pub exito_ci_inferior: f64,
    pub exito_ci_superior: f64,
    pub tiempo_ci_inferior: f64,
    pub tiempo_ci_superior: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Analogia {
    pub titulo: String,
    pub similitud: f64,
    pub roi_estimado: Option<f64>,
    pub roi_real: Option<f64>,
    pub leccion: Option<String>,
    pub factor_ajuste: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreguntaSocratica {
    pub pregunta: String,
    pub respuesta: String,
    pub nivel_confianza: NivelConfianza,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum NivelConfianza {
    #[serde(rename = "bajo")]
    Bajo,
    #[serde(rename = "medio")]
    Medio,
    #[serde(rename = "alto")]
    Alto,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Sesgo {
    pub tipo: TipoSesgo,
    pub descripcion: String,
    pub penalty: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TipoSesgo {
    #[serde(rename = "recency")]
    Recency,
    #[serde(rename = "confirmation")]
    Confirmation,
    #[serde(rename = "sunk_cost")]
    SunkCost,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResultadoEtico {
    pub puntaje_etico: f64,
    pub privacidad_datos: f64,
    pub transparencia_algoritmica: f64,
    pub equidad_acceso: f64,
    pub seguridad_usuarios: f64,
    pub sostenibilidad_ambiental: f64,
    pub bienestar_digital: f64,
    pub violaciones: Vec<String>,
    pub advertencias: Vec<String>,
    pub veto: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FuenteValidacion {
    pub nombre: String,
    pub url: String,
    pub similitud: f64,
    pub fecha_publicacion: NaiveDate,
    pub explicacion_contradiccion: Option<String>,
}
```

## Component Interfaces

### 1. Sistema de Agregación

```rust
pub struct SistemaAgregacion {
    fuentes: Vec<FuenteFeed>,
    motor_relevancia: MotorRelevancia,
    db: Arc<PgPool>,
    http_client: reqwest::Client,
}

impl SistemaAgregacion {
    /// Escanea todas las fuentes activas y persiste insights nuevos con puntaje >= umbral
    pub async fn escanear_feeds(&self) -> Result<Vec<Insight>, Error> {
        // 1. Fetch fuentes activas de BD
        // 2. Para cada fuente, dispatch a parser apropiado
        // 3. Filtrar contenido ya procesado (URL existe)
        // 4. Calcular puntaje relevancia
        // 5. Insertar insights con puntaje >= 30
        // 6. Actualizar fuentes_feeds.ultima_revision
    }
    
    async fn parsear_fuente(&self, fuente: &FuenteFeed) -> Result<Vec<ContenidoRaw>, Error> {
        match fuente.tipo_feed {
            TipoFeed::RSS => self.parsear_rss(&fuente.url).await,
            TipoFeed::JsonAPI => self.parsear_json_api(&fuente.url).await,
            TipoFeed::HtmlScraping => self.parsear_html(&fuente.url).await,
        }
    }
}

pub struct MotorRelevancia {
    keywords_pesos: HashMap<String, f64>,
}

impl MotorRelevancia {
    /// Calcula puntaje 0-100 basado en match de keywords ponderadas
    pub fn calcular_puntaje(&self, contenido: &ContenidoRaw) -> f64 {
        // 1. Tokenizar título + resumen
        // 2. Match contra keywords con pesos
        // 3. Sumar pesos normalizados
        // 4. Aplicar boost por frecuencia term
        // 5. Cap a 100
    }
    
    /// Extrae keywords usando regex de términos técnicos (2+ letras mayúsculas)
    pub fn extraer_keywords(&self, texto: &str) -> Vec<String> {
        // Regex: \b[A-Z]{2,}\b con frecuencia > 2
    }
}
```

### 2. Análisis Matemáticos

```rust
pub struct CalculadoraROI;

impl CalculadoraROI {
    /// Calcula ROI porcentaje y payback period
    pub fn calcular(&self, insight: &Insight) -> Result<ResultadoROI, Error> {
        let costo = self.extraer_costo(&insight.metadata)?;
        let beneficio_mensual = self.extraer_beneficio_mensual(&insight.metadata)?;
        let beneficio_anual = beneficio_mensual * 12.0;
        
        let roi_porcentaje = ((beneficio_anual - costo) / costo) * 100.0;
        let payback_period = costo / beneficio_mensual;
        
        Ok(ResultadoROI {
            costo_implementacion: costo,
            beneficio_anual,
            roi_porcentaje,
            payback_period_meses: payback_period,
        })
    }
}

pub struct SimuladorMonteCarlo {
    num_simulaciones: usize,
    rng: StdRng,
}

impl SimuladorMonteCarlo {
    /// Ejecuta N simulaciones con distribuciones normales para costo/beneficio
    pub fn simular(&mut self, resultado_roi: &ResultadoROI, umbral_roi: f64) -> ResultadoMonteCarlo {
        use rayon::prelude::*;
        
        let simulaciones: Vec<f64> = (0..self.num_simulaciones)
            .into_par_iter()
            .map(|_| {
                let costo_sim = self.sample_normal(resultado_roi.costo_implementacion, 0.20);
                let beneficio_sim = self.sample_normal(resultado_roi.beneficio_anual, 0.30);
                ((beneficio_sim - costo_sim) / costo_sim) * 100.0
            })
            .collect();
        
        // Calcular percentiles y success rate
        let mut sorted = simulaciones.clone();
        sorted.sort_by(|a, b| a.partial_cmp(b).unwrap());
        
        let p10 = sorted[(self.num_simulaciones as f64 * 0.10) as usize];
        let p50 = sorted[(self.num_simulaciones as f64 * 0.50) as usize];
        let p90 = sorted[(self.num_simulaciones as f64 * 0.90) as usize];
        
        let exitos = simulaciones.iter().filter(|&&roi| roi > umbral_roi).count();
        let success_rate = exitos as f64 / self.num_simulaciones as f64;
        
        ResultadoMonteCarlo { /* ... */ }
    }
}

pub struct ModeloBayesiano {
    db: Arc<PgPool>,
}

impl ModeloBayesiano {
    /// Calcula probabilidad posterior usando Bayes theorem
    pub async fn calcular_posterior(
        &self,
        insight: &Insight,
        puntaje_relevancia: f64,
        monte_carlo_success: f64,
    ) -> Result<ResultadoBayesiano, Error> {
        // 1. Query decisiones_historicas para categoria
        let prior = self.calcular_prior(&insight.categoria).await?;
        
        // 2. Calcular likelihood basado en relevancia + monte carlo
        let likelihood = (puntaje_relevancia / 100.0) * monte_carlo_success;
        
        // 3. Aplicar Bayes theorem
        let evidence = prior * likelihood + (1.0 - prior) * (1.0 - likelihood);
        let posterior = (prior * likelihood) / evidence;
        
        Ok(ResultadoBayesiano { prior, likelihood, posterior, evidence })
    }
}

pub struct AnalizadorSensibilidad;

impl AnalizadorSensibilidad {
    /// Varía costo y beneficio en rango [-50%, +50%] con step 10%
    pub fn analizar(&self, resultado_roi: &ResultadoROI) -> ResultadoSensibilidad {
        let mut sens_costo = vec![];
        let mut sens_beneficio = vec![];
        let mut max_delta = 0.0;
        let mut variable_critica = "costo";
        
        for var in -5..=5 {
            let variacion = var as f64 * 0.10;
            
            // Sensitivity al costo
            let costo_ajustado = resultado_roi.costo_implementacion * (1.0 + variacion);
            let roi_costo = ((resultado_roi.beneficio_anual - costo_ajustado) / costo_ajustado) * 100.0;
            sens_costo.push((variacion, roi_costo));
            
            // Sensitivity al beneficio
            let beneficio_ajustado = resultado_roi.beneficio_anual * (1.0 + variacion);
            let roi_beneficio = ((beneficio_ajustado - resultado_roi.costo_implementacion) 
                / resultado_roi.costo_implementacion) * 100.0;
            sens_beneficio.push((variacion, roi_beneficio));
        }
        
        // Identificar variable crítica (mayor delta ROI absoluto)
        let delta_costo = (sens_costo.last().unwrap().1 - sens_costo.first().unwrap().1).abs();
        let delta_beneficio = (sens_beneficio.last().unwrap().1 - sens_beneficio.first().unwrap().1).abs();
        
        if delta_beneficio > delta_costo {
            max_delta = delta_beneficio;
            variable_critica = "beneficio";
        } else {
            max_delta = delta_costo;
        }
        
        ResultadoSensibilidad { /* ... */ }
    }
}

pub struct MatrizDecision {
    pesos: PesosMatriz,
}

impl MatrizDecision {
    /// Evalúa 5 criterios con pesos configurables
    pub fn evaluar(&self, insight: &Insight, resultado_roi: &ResultadoROI) -> ResultadoMatriz {
        let viabilidad = self.evaluar_viabilidad_tecnica(&insight.metadata);
        let roi_score = self.normalizar_roi(resultado_roi.roi_porcentaje);
        let riesgo_inv = 10.0 - self.evaluar_nivel_riesgo(&insight.metadata);  // Invertido
        let tiempo_inv = 10.0 - self.evaluar_tiempo(&insight.metadata);  // Invertido
        let alineacion = self.evaluar_alineacion_estrategica(&insight.categoria);
        
        let puntaje_ponderado = 
            viabilidad * self.pesos.viabilidad +
            roi_score * self.pesos.roi +
            riesgo_inv * self.pesos.riesgo +
            tiempo_inv * self.pesos.tiempo +
            alineacion * self.pesos.alineacion;
        
        let puntaje_matriz = (puntaje_ponderado / 10.0) * 100.0;  // Normalizar a 0-100
        
        ResultadoMatriz { /* ... */ }
    }
}

pub struct CalculadoraIntervalo;

impl CalculadoraIntervalo {
    /// Calcula intervalos de confianza 95% usando t-distribution
    pub fn calcular_intervalos(&self, muestras: &[f64]) -> (f64, f64) {
        let n = muestras.len() as f64;
        let mean = muestras.iter().sum::<f64>() / n;
        let std_dev = (muestras.iter()
            .map(|x| (x - mean).powi(2))
            .sum::<f64>() / (n - 1.0))
            .sqrt();
        
        let t_value = self.t_distribution(n - 1.0, 0.025);  // 95% CI
        let margin = t_value * (std_dev / n.sqrt());
        
        (mean - margin, mean + margin)
    }
}
```

### 3. Análisis de Razonamiento Profundo

```rust
pub struct MotorAnalogias {
    db: Arc<PgPool>,
}

impl MotorAnalogias {
    /// Busca top 3 insights históricos similares usando cosine similarity
    pub async fn buscar_analogias(&self, insight: &Insight) -> Result<Vec<Analogia>, Error> {
        // 1. Calcular vector embedding de keywords del insight
        let vector_actual = self.vectorizar_keywords(&insight.keywords);
        
        // 2. Query insights históricos
        // 3. Calcular cosine similarity con cada uno
        // 4. Filtrar similitud >= 0.30
        // 5. Rankear por (0.7 * similitud + 0.3 * recency)
        // 6. Tomar top 3
        // 7. Join con decisiones_historicas para obtener ROI real
        // 8. Calcular factor_ajuste basado en desviación ROI
        
        Ok(analogias)
    }
    
    fn calcular_factor_ajuste(&self, roi_estimado: f64, roi_real: f64) -> f64 {
        if roi_real < roi_estimado * 0.50 {
            0.80  // Aplicar penalty
        } else {
            1.0
        }
    }
}

pub struct CuestionadorSocratico {
    templates: HashMap<String, Vec<String>>,
}

impl CuestionadorSocratico {
    /// Genera mínimo 4 preguntas críticas y auto-responde con heurísticas
    pub fn cuestionar(&self, insight: &Insight, metadata: &serde_json::Value) -> Vec<PreguntaSocratica> {
        let templates = self.templates.get(&insight.categoria).unwrap_or(&self.templates["default"]);
        
        let mut preguntas = vec![];
        
        // Pregunta 1: Asunciones críticas
        preguntas.push(self.generar_pregunta_asunciones(insight, metadata));
        
        // Pregunta 2: Dependencias técnicas
        preguntas.push(self.generar_pregunta_dependencias(insight, metadata));
        
        // Pregunta 3: Market timing
        preguntas.push(self.generar_pregunta_timing(insight, metadata));
        
        // Pregunta 4: Riesgos ocultos
        preguntas.push(self.generar_pregunta_riesgos(insight, metadata));
        
        preguntas
    }
    
    fn auto_responder(&self, pregunta: &str, insight: &Insight) -> (String, NivelConfianza) {
        // Heurísticas basadas en metadata disponible
        // Retorna respuesta + nivel confianza
    }
}

pub struct DetectorSesgos;

impl DetectorSesgos {
    /// Detecta recency, confirmation y sunk cost bias
    pub fn detectar(&self, insight: &Insight, historico: &[Insight]) -> Vec<Sesgo> {
        let mut sesgos = vec![];
        
        // Recency bias: comparar fecha con distribución histórica
        if self.es_recency_bias(&insight.detectado_en, historico) {
            sesgos.push(Sesgo {
                tipo: TipoSesgo::Recency,
                descripcion: "Insight reciente puede sesgar evaluación".to_string(),
                penalty: 0.85,
            });
        }
        
        // Confirmation bias: keywords coinciden con tech stack
        if self.es_confirmation_bias(&insight.keywords) {
            sesgos.push(Sesgo {
                tipo: TipoSesgo::Confirmation,
                descripcion: "Keywords coinciden con stack actual".to_string(),
                penalty: 0.90,
            });
        }
        
        // Sunk cost bias: referencias a proyectos previos
        if self.es_sunk_cost_bias(&insight.metadata) {
            sesgos.push(Sesgo {
                tipo: TipoSesgo::SunkCost,
                descripcion: "Referencias a inversiones existentes".to_string(),
                penalty: 0.85,
            });
        }
        
        sesgos
    }
}

pub struct AnalizadorMultiNicho;

impl AnalizadorMultiNicho {
    /// Evalúa 7 dimensiones con pesos configurables
    pub fn evaluar(&self, insight: &Insight) -> (f64, serde_json::Value) {
        let mut dimensiones = HashMap::new();
        
        dimensiones.insert("complejidad_tecnica", self.evaluar_complejidad(&insight.metadata));
        dimensiones.insert("impacto_negocio", self.evaluar_impacto_negocio(&insight.categoria));
        dimensiones.insert("experiencia_usuario", self.evaluar_ux(&insight.metadata));
        dimensiones.insert("carga_operacional", self.evaluar_ops(&insight.metadata));
        dimensiones.insert("superficie_ataque", self.evaluar_seguridad(&insight.keywords));
        dimensiones.insert("capacidad_escalamiento", self.evaluar_escala(&insight.metadata));
        dimensiones.insert("deuda_mantenimiento", self.evaluar_mantenibilidad(&insight.metadata));
        
        let puntaje_agregado = dimensiones.values().sum::<f64>() / dimensiones.len() as f64;
        
        (puntaje_agregado, serde_json::to_value(dimensiones).unwrap())
    }
}

pub struct MotorMetricasTemporales {
    db: Arc<PgPool>,
}

impl MotorMetricasTemporales {
    /// Calcula precision histórica (RMSE) y aplica boost/penalty
    pub async fn calcular_precision(&self, categoria: &str) -> Result<(f64, f64), Error> {
        let historico = self.query_decisiones_historicas(categoria).await?;
        
        if historico.is_empty() {
            return Ok((0.5, 1.0));  // Sin datos, neutral
        }
        
        let rmse = self.calcular_rmse(&historico);
        let precision = 1.0 - rmse;  // Normalizar
        
        let boost_factor = if precision > 0.80 {
            1.15
        } else if precision < 0.50 {
            0.85
        } else {
            1.0
        };
        
        Ok((precision, boost_factor))
    }
    
    fn calcular_rmse(&self, historico: &[(f64, f64)]) -> f64 {
        let sum_squared_error: f64 = historico.iter()
            .map(|(estimado, real)| (estimado - real).powi(2))
            .sum();
        
        (sum_squared_error / historico.len() as f64).sqrt()
    }
}
```

### 4. Análisis Ético

```rust
pub struct MotorRazonamientoEtico {
    umbral_minimo: f64,
}

impl MotorRazonamientoEtico {
    /// Evalúa 6 principios éticos con poder de veto
    pub fn evaluar(&self, insight: &Insight) -> ResultadoEtico {
        let mut principios = HashMap::new();
        let mut violaciones = vec![];
        let mut advertencias = vec![];
        
        // Principio 1: Privacidad de datos
        let privacidad = self.evaluar_privacidad(&insight.metadata, &insight.keywords);
        if privacidad <= 7.0 && insight.metadata.get("procesa_datos_personales").is_some() {
            advertencias.push("Requiere DPA compliance check".to_string());
        }
        principios.insert("privacidad_datos", privacidad);
        
        // Principio 2: Transparencia algorítmica
        let transparencia = self.evaluar_transparencia(&insight.metadata);
        if transparencia <= 6.0 {
            advertencias.push("Requiere explicabilidad".to_string());
        }
        principios.insert("transparencia_algoritmica", transparencia);
        
        // Principio 3: Equidad de acceso
        let equidad = self.evaluar_equidad(&insight.metadata);
        if equidad <= 6.0 {
            advertencias.push("Barrera económica detectada".to_string());
        }
        principios.insert("equidad_acceso", equidad);
        
        // Principio 4: Seguridad de usuarios
        let seguridad = self.evaluar_seguridad_usuarios(&insight.keywords);
        principios.insert("seguridad_usuarios", seguridad);
        
        // Principio 5: Sostenibilidad ambiental
        let sostenibilidad = self.evaluar_sostenibilidad(&insight.metadata);
        principios.insert("sostenibilidad_ambiental", sostenibilidad);
        
        // Principio 6: Bienestar digital
        let bienestar = self.evaluar_bienestar_digital(&insight.keywords);
        principios.insert("bienestar_digital", bienestar);
        
        let puntaje_etico: f64 = principios.values().sum::<f64>() / principios.len() as f64;
        
        let veto = if puntaje_etico < self.umbral_minimo {
            violaciones.push(format!("Puntaje ético {} < umbral {}", puntaje_etico, self.umbral_minimo));
            true
        } else {
            false
        };
        
        ResultadoEtico {
            puntaje_etico,
            privacidad_datos: principios["privacidad_datos"],
            transparencia_algoritmica: principios["transparencia_algoritmica"],
            equidad_acceso: principios["equidad_acceso"],
            seguridad_usuarios: principios["seguridad_usuarios"],
            sostenibilidad_ambiental: principios["sostenibilidad_ambiental"],
            bienestar_digital: principios["bienestar_digital"],
            violaciones,
            advertencias,
            veto,
        }
    }
    
    fn evaluar_privacidad(&self, metadata: &serde_json::Value, keywords: &[String]) -> f64 {
        // Lógica: si procesa datos personales, reducir score
        if metadata.get("procesa_datos_personales").is_some() {
            return 7.0;
        }
        10.0
    }
    
    fn evaluar_seguridad_usuarios(&self, keywords: &[String]) -> f64 {
        // Detectar keywords de ataque: api, auth, token, credential
        let attack_keywords = ["API", "AUTH", "TOKEN", "CREDENTIAL"];
        let contiene_attack = keywords.iter()
            .any(|k| attack_keywords.contains(&k.to_uppercase().as_str()));
        
        if contiene_attack {
            7.0
        } else {
            10.0
        }
    }
}
```

### 5. Validación Cruzada

```rust
pub struct ValidadorFuentesCruzadas {
    db: Arc<PgPool>,
    http_client: reqwest::Client,
}

impl ValidadorFuentesCruzadas {
    /// Busca confirmación/contradicción en otras 4 fuentes
    pub async fn validar(&self, insight: &Insight) -> Result<ValidacionCruzada, Error> {
        // 1. Identificar fuente original
        let fuente_original = &insight.fuente;
        
        // 2. Query otras fuentes activas
        let otras_fuentes = self.obtener_otras_fuentes(fuente_original).await?;
        
        if otras_fuentes.len() < 4 {
            warn!("Validación cruzada limitada: solo {} fuentes disponibles", otras_fuentes.len() + 1);
        }
        
        // 3. Fetch contenido reciente (últimas 48h) de cada fuente
        let contenidos = self.fetch_contenido_reciente(&otras_fuentes).await?;
        
        // 4. Calcular similitud TF-IDF con insight original
        let mut confirmatorias = vec![];
        let mut contradictorias = vec![];
        
        for (fuente, articulos) in contenidos {
            for articulo in articulos {
                let similitud = self.calcular_similitud_tfidf(&insight.titulo, &articulo.titulo);
                
                if similitud >= 0.70 {
                    confirmatorias.push(FuenteValidacion {
                        nombre: fuente.nombre.clone(),
                        url: articulo.url.clone(),
                        similitud,
                        fecha_publicacion: articulo.fecha,
                        explicacion_contradiccion: None,
                    });
                } else if similitud >= 0.40 && self.contiene_keywords_opuestos(&articulo.contenido) {
                    contradictorias.push(FuenteValidacion {
                        nombre: fuente.nombre.clone(),
                        url: articulo.url.clone(),
                        similitud,
                        fecha_publicacion: articulo.fecha,
                        explicacion_contradiccion: Some("Keywords contradictorios detectados".to_string()),
                    });
                }
            }
        }
        
        // 5. Calcular consenso_score
        let num_validadas = otras_fuentes.len();
        let consenso_score = (confirmatorias.len() as f64 / num_validadas as f64) * 100.0;
        
        // 6. Determinar estado
        let estado_validacion = if consenso_score < 50.0 {
            EstadoValidacion::Controversial
        } else if consenso_score >= 70.0 {
            EstadoValidacion::Confirmado
        } else {
            EstadoValidacion::NoValidado
        };
        
        // 7. Calcular fechas primera mención y última actualización
        let fecha_primera = confirmatorias.iter()
            .map(|f| f.fecha_publicacion)
            .min();
        let fecha_ultima = confirmatorias.iter()
            .map(|f| f.fecha_publicacion)
            .max();
        
        Ok(ValidacionCruzada {
            id: Uuid::new_v4(),
            insight_id: insight.id,
            fuentes_confirmatorias: Some(serde_json::to_value(&confirmatorias)?),
            fuentes_contradictorias: Some(serde_json::to_value(&contradictorias)?),
            consenso_score,
            fecha_primera_mencion: fecha_primera,
            fecha_ultima_actualizacion: fecha_ultima,
            edad_dias: None,  // Se calcula después
            factor_decay: None,
            estado_validacion,
            insight_reemplazo_id: None,
            creado_en: Utc::now(),
            actualizado_en: Utc::now(),
        })
    }
    
    fn calcular_similitud_tfidf(&self, texto1: &str, texto2: &str) -> f64 {
        // Implementación TF-IDF cosine similarity
        // 1. Tokenizar ambos textos
        // 2. Calcular TF-IDF vectors
        // 3. Cosine similarity
        0.75  // Placeholder
    }
}

pub struct DetectorObsolescencia {
    db: Arc<PgPool>,
    halflife_config: HalflifeConfig,
}

impl DetectorObsolescencia {
    /// Calcula factor_decay usando exponential decay
    pub fn calcular_decay(&self, insight: &Insight, validacion: &ValidacionCruzada) -> f64 {
        let fecha_referencia = validacion.fecha_primera_mencion
            .unwrap_or(insight.detectado_en.date_naive());
        
        let edad_dias = (Utc::now().date_naive() - fecha_referencia).num_days() as f64;
        
        // Determinar halflife según categoría
        let halflife = if insight.categoria == "cve" || insight.fuente.contains("nvd") {
            self.halflife_config.cve
        } else if insight.categoria.contains("api") {
            self.halflife_config.api
        } else if insight.keywords.contains(&"paper".to_string()) 
                  || insight.keywords.contains(&"study".to_string()) {
            self.halflife_config.research
        } else {
            self.halflife_config.default
        };
        
        // Exponential decay: 0.5^(edad / halflife)
        0.5_f64.powf(edad_dias / halflife)
    }
    
    /// Re-valida todos los insights y detecta obsoletos
    pub async fn re_validar_todos(&self) -> Result<usize, Error> {
        let insights = self.db.fetch_insights_no_obsoletos().await?;
        let mut num_obsoletos = 0;
        
        for insight in insights {
            let validacion = self.db.fetch_validacion(&insight.id).await?;
            
            if let Some(val) = validacion {
                let edad_dias = self.calcular_edad_dias(&val);
                
                // Buscar versión actualizada si edad > 7 días
                if edad_dias > 7 {
                    if let Some(nuevo_insight) = self.buscar_version_actualizada(&insight).await? {
                        // Marcar original como obsoleto
                        self.db.marcar_obsoleto(&insight.id, nuevo_insight.id).await?;
                        num_obsoletos += 1;
                    }
                }
            }
        }
        
        Ok(num_obsoletos)
    }
}
```

### 6. Motor de Decisión

```rust
pub struct MotorDecision {
    umbrales: Umbrales,
}

#[derive(Debug, Clone)]
pub struct Umbrales {
    pub roi_minimo: f64,
    pub exito_minimo: f64,
    pub montecarlo_min: f64,
    pub puntaje_min: f64,
    pub costo_max: f64,
    pub etico_min: f64,
    pub consenso_min: f64,
    pub decay_min: f64,
}

impl MotorDecision {
    /// Evalúa todos los umbrales y decide ejecutar/pedir_aprobacion/omitir
    pub fn decidir(
        &self,
        reporte: &ReporteDecisionParcial,
        validacion: &ValidacionCruzada,
    ) -> (Decision, String, f64) {
        let mut razones = vec![];
        let mut debe_omitir = false;
        let mut debe_pedir_aprobacion = false;
        
        // Veto ético (prioridad máxima)
        if let Some(puntaje_etico) = reporte.puntaje_etico {
            if puntaje_etico < self.umbrales.etico_min {
                debe_omitir = true;
                razones.push(format!("Veto ético: puntaje {} < umbral {}", 
                    puntaje_etico, self.umbrales.etico_min));
            }
        }
        
        // Consenso controversial (veto)
        if validacion.consenso_score < 50.0 {
            debe_omitir = true;
            razones.push(format!("Insight controversial: consenso {}%", validacion.consenso_score));
        }
        
        // Estado obsoleto (veto)
        if matches!(validacion.estado_validacion, EstadoValidacion::Obsoleto) {
            debe_omitir = true;
            razones.push("Insight obsoleto".to_string());
        }
        
        // Evaluación de umbrales (solicitar aprobación si fallan)
        if let Some(roi) = reporte.roi_porcentaje {
            if roi < self.umbrales.roi_minimo {
                debe_pedir_aprobacion = true;
                razones.push(format!("ROI {} < umbral {}", roi, self.umbrales.roi_minimo));
            }
        }
        
        if let Some(exito) = reporte.probabilidad_exito {
            if exito < self.umbrales.exito_minimo {
                debe_pedir_aprobacion = true;
                razones.push(format!("Probabilidad éxito {} < umbral {}", 
                    exito, self.umbrales.exito_minimo));
            }
        }
        
        if let Some(mc_rate) = reporte.monte_carlo_success_rate {
            if mc_rate < self.umbrales.montecarlo_min {
                debe_pedir_aprobacion = true;
                razones.push(format!("MonteCarlo success {} < umbral {}", 
                    mc_rate, self.umbrales.montecarlo_min));
            }
        }
        
        if validacion.consenso_score < self.umbrales.consenso_min {
            debe_pedir_aprobacion = true;
            razones.push(format!("Consenso {}% < umbral {}%", 
                validacion.consenso_score, self.umbrales.consenso_min));
        }
        
        if let Some(decay) = validacion.factor_decay {
            if decay < self.umbrales.decay_min {
                debe_pedir_aprobacion = true;
                razones.push(format!("Decay factor {} < umbral {}", 
                    decay, self.umbrales.decay_min));
            }
        }
        
        // Calcular puntaje final (promedio ponderado)
        let puntaje_final = self.calcular_puntaje_final(reporte, validacion);
        
        // Decisión final
        let decision = if debe_omitir {
            Decision::Omitir
        } else if debe_pedir_aprobacion {
            Decision::PedirAprobacion
        } else {
            Decision::EjecutarAhora
        };
        
        let razon_final = if razones.is_empty() {
            format!("Todos los umbrales cumplidos (puntaje final: {:.2})", puntaje_final)
        } else {
            razones.join("; ")
        };
        
        (decision, razon_final, puntaje_final)
    }
    
    fn calcular_puntaje_final(&self, reporte: &ReporteDecisionParcial, validacion: &ValidacionCruzada) -> f64 {
        let roi_norm = reporte.roi_porcentaje.unwrap_or(0.0) / 100.0;
        let exito = reporte.probabilidad_exito.unwrap_or(0.0);
        let mc = reporte.monte_carlo_success_rate.unwrap_or(0.0);
        let matriz = reporte.puntaje_matriz.unwrap_or(0.0) / 100.0;
        let etico = reporte.puntaje_etico.unwrap_or(0.0) / 10.0;
        let consenso = validacion.consenso_score / 100.0;
        let decay = validacion.factor_decay.unwrap_or(1.0);
        
        (roi_norm * 0.20 + exito * 0.20 + mc * 0.15 + matriz * 0.15 + 
         etico * 0.15 + consenso * 0.10 + decay * 0.05) * 100.0
    }
}
```

### 7. CLI Interface

```rust
#[derive(Parser)]
#[command(name = "intelligence-feed-poc")]
#[command(about = "Sistema de inteligencia con razonamiento profundo", long_about = None)]
struct Cli {
    #[command(subcommand)]
    comando: Comando,
}

#[derive(Subcommand)]
enum Comando {
    /// Escanea todas las fuentes activas y detecta nuevos insights
    EscanearFeeds,
    
    /// Lista insights detectados ordenados por puntaje
    ListarInsights {
        #[arg(long, default_value = "puntaje")]
        sort: String,
    },
    
    /// Muestra reporte detallado de un insight
    Reporte {
        insight_id: Uuid,
    },
    
    /// Ejecuta validación cruzada de fuentes
    ValidarCruzado {
        insight_id: Uuid,
    },
    
    /// Ejecuta pipeline completo de análisis y toma decisión
    AutoDecidir {
        insight_id: Uuid,
    },
    
    /// Re-valida todos los insights y detecta obsoletos
    ReValidarTodos,
    
    /// Calcula y muestra métricas de precisión del POC
    MetricasPrecision,
}

pub async fn ejecutar_comando(cli: Cli, ctx: &AppContext) -> Result<(), Error> {
    match cli.comando {
        Comando::EscanearFeeds => {
            info!("🔍 Escaneando feeds...");
            let insights = ctx.sistema_agregacion.escanear_feeds().await?;
            println!("✅ Detectados {} insights nuevos", insights.len());
        },
        
        Comando::AutoDecidir { insight_id } => {
            info!("🤖 Ejecutando pipeline de decisión para insight {}", insight_id);
            
            let inicio = std::time::Instant::now();
            
            // Ejecutar 13 análisis en paralelo
            let (matematicos, razonamiento, etico, validacion) = tokio::join!(
                ctx.ejecutar_analisis_matematicos(&insight_id),
                ctx.ejecutar_analisis_razonamiento(&insight_id),
                ctx.ejecutar_analisis_etico(&insight_id),
                ctx.ejecutar_validacion_cruzada(&insight_id),
            );
            
            // Motor de decisión
            let (decision, razon, puntaje) = ctx.motor_decision.decidir(
                &matematicos?, &razonamiento?, &etico?, &validacion?,
            );
            
            let duracion = inicio.elapsed();
            
            // Mostrar resultado
            imprimir_decision(&decision, &razon, puntaje, duracion);
            
            // Auto-crear issue si ejecutar_ahora
            if matches!(decision, Decision::EjecutarAhora) {
                if let Some(ref github) = ctx.cliente_github {
                    let issue_url = github.crear_issue(&insight_id).await?;
                    println!("📝 Issue creado: {}", issue_url);
                }
            }
        },
        
        _ => { /* Otros comandos */ }
    }
    
    Ok(())
}
```

## Configuration

### Environment Variables

```bash
# Database
DATABASE_URL="postgresql://postgres:[PASSWORD]@db.xxx.supabase.co:5432/postgres"
SUPABASE_SERVICE_ROLE_KEY="eyJhbGc..."

# Redis (opcional)
REDIS_URL="redis://default:[PASSWORD]@redis.railway.app:6379"

# GitHub Integration (opcional)
GITHUB_TOKEN="ghp_xxxx..."
GITHUB_REPO="byebut/ByeBut-Remix"

# Umbrales de decisión
AUTO_EXEC_ROI_MINIMO=200.0           # Porcentaje
AUTO_EXEC_EXITO_MINIMO=0.70          # 0-1
AUTO_EXEC_MONTECARLO_MIN=0.50        # 0-1
AUTO_EXEC_PUNTAJE_MIN=60.0           # 0-100
AUTO_EXEC_COSTO_MAX=5000.0           # USD
AUTO_EXEC_ETICO_MIN=6.0              # 0-10
AUTO_EXEC_CONSENSO_MIN=70.0          # Porcentaje
AUTO_EXEC_DECAY_MIN=0.50             # 0-1

# Decay halflife (días)
DECAY_HALFLIFE_CVE=7.0
DECAY_HALFLIFE_API=90.0
DECAY_HALFLIFE_RESEARCH=365.0
DECAY_HALFLIFE_DEFAULT=180.0

# Keywords relevancia (pesos)
KEYWORD_SUPABASE=15
KEYWORD_SECURITY=20
KEYWORD_API=10
KEYWORD_PERFORMANCE=12
KEYWORD_AUTH=18
KEYWORD_PAYMENT=15
KEYWORD_CVE=25

# Fuentes POC
FUENTES_POC='[
  {
    "nombre": "Supabase Blog RSS",
    "url": "https://supabase.com/blog/rss.xml",
    "tipo_feed": "rss"
  },
  {
    "nombre": "Google AI Blog RSS",
    "url": "https://ai.googleblog.com/feeds/posts/default",
    "tipo_feed": "rss"
  },
  {
    "nombre": "NVD CVE API",
    "url": "https://services.nvd.nist.gov/rest/json/cves/2.0",
    "tipo_feed": "json_api"
  },
  {
    "nombre": "MercadoPago Changelog",
    "url": "https://www.mercadopago.com.ar/developers/en/docs/changelog",
    "tipo_feed": "html_scraping"
  },
  {
    "nombre": "GitHub Changelog",
    "url": "https://github.blog/changelog/",
    "tipo_feed": "html_scraping"
  }
]'
```

## Error Handling

El sistema implementa error handling en capas:

1. **Graceful Degradation**: Sistema continúa operando sin Redis o si feeds individuales fallan
2. **Retry Logic**: 3 reintentos con exponential backoff para HTTP 5xx y database connections
3. **Fail Fast**: Validación de ENV vars críticas al inicio
4. **Error Tracing**: Todos los errores se capturan con `anyhow::Context` y se loggean con stack trace
5. **Partial Success**: Si un análisis falla, retorna score 0.0 sin abortar pipeline completo

```rust
use anyhow::{Context, Result};

pub async fn ejecutar_pipeline(insight_id: Uuid) -> Result<ReporteDecision> {
    let insight = db.fetch_insight(&insight_id).await
        .context("Error al fetch insight desde DB")?;
    
    // Análisis matemáticos en paralelo
    let (roi_result, mc_result, bayes_result, sens_result, matriz_result, interval_result) = 
        tokio::join!(
            calcular_roi(&insight).map_err(|e| {
                error!("Error en Calculadora ROI: {:?}", e);
                Ok::<_, Error>(ResultadoROI::default())
            }),
            // ... resto de análisis con error handling similar
        );
    
    // Construir reporte con valores parciales
    Ok(ReporteDecision {
        roi_porcentaje: roi_result.ok().map(|r| r.roi_porcentaje),
        // ... resto de campos
    })
}
```

## Performance Considerations

### Paralelismo

- **Análisis matemáticos**: 6 tasks paralelas con `tokio::spawn`
- **MonteCarlo**: 1000 simulaciones con `rayon` parallel iterators
- **Validación cruzada**: Fetch de 4 fuentes concurrentemente con `tokio::join!`

### Database Optimization

- **Connection pooling**: SQLx pool con min=2, max=10 connections
- **Prepared statements**: Queries repetitivos pre-compilados
- **Batch operations**: Re-validación usa batch updates
- **Índices estratégicos**: GIN en keywords[], btree en puntaje/edad/estado

### Caching Strategy

```rust
// Redis cache opcional para validaciones_cruzadas
pub async fn fetch_validacion_cached(&self, insight_id: Uuid) -> Result<ValidacionCruzada> {
    if let Some(ref redis) = self.redis {
        let cache_key = format!("validacion:{}", insight_id);
        if let Ok(cached) = redis.get::<_, String>(&cache_key).await {
            return Ok(serde_json::from_str(&cached)?);
        }
    }
    
    let validacion = self.db.fetch_validacion(insight_id).await?;
    
    if let Some(ref redis) = self.redis {
        let cache_key = format!("validacion:{}", insight_id);
        let _ = redis.set_ex(&cache_key, serde_json::to_string(&validacion)?, 6 * 3600).await;
    }
    
    Ok(validacion)
}
```

## Security

### Authentication & Authorization

- **Database**: RLS policies restringen acceso a service_role only
- **GitHub API**: Token almacenado en ENV, nunca hardcodeado
- **Secrets**: `.env` en `.gitignore`, template en `.env.example`

### Input Validation

- **URLs**: Validación de schema HTTP/HTTPS
- **SQL**: Queries parametrizados con SQLx
- **JSON**: Validación de schema con serde typesafe deserialization

### Least Privilege

- **Systemd service**: Ejecuta como user `intelligence-agent` (non-root)
- **Database user**: Rol con permisos mínimos necesarios

## Deployment

### Systemd Timer

```ini
# /etc/systemd/system/intelligence-feed-poc.timer
[Unit]
Description=Intelligence Feed POC Scanner
Requires=intelligence-feed-poc.service

[Timer]
OnCalendar=*-*-* 00,06,12,18:00:00
Persistent=true

[Install]
WantedBy=timers.target
```

```ini
# /etc/systemd/system/intelligence-feed-poc.service
[Unit]
Description=Intelligence Feed POC Service
After=network.target

[Service]
Type=oneshot
User=intelligence-agent
EnvironmentFile=/etc/intelligence-feed-poc/.env
ExecStart=/usr/local/bin/intelligence-feed-poc escanear-feeds
StandardOutput=journal
StandardError=journal
SyslogIdentifier=intelligence-feed-poc

[Install]
WantedBy=multi-user.target
```

Activación:
```bash
sudo systemctl enable intelligence-feed-poc.timer
sudo systemctl start intelligence-feed-poc.timer
sudo systemctl status intelligence-feed-poc.timer
```

## Correctness Properties

*Una propiedad es una característica o comportamiento que debe cumplirse en todas las ejecuciones válidas del sistema — esencialmente, una declaración formal sobre lo que el sistema debe hacer. Las propiedades sirven como el puente entre especificaciones legibles por humanos y garantías de correctitud verificables por máquina.*

### Property 1: Parsing preserva campos requeridos

*Para cualquier* feed RSS válido, el parser SHALL extraer título, resumen, url y fecha_publicacion sin pérdida de información

**Validates: Requirements 1.2**

### Property 2: JSON API parsing maneja variaciones de schema

*Para cualquier* respuesta JSON API que cumpla NVD CVE 2.0 schema, el parser SHALL extraer campos requeridos independientemente de campos opcionales presentes

**Validates: Requirements 1.3**

### Property 3: HTML scraping es resiliente a estructura

*Para cualquier* documento HTML que contenga el selector CSS configurado, el scraper SHALL extraer contenido incluso si el HTML está parcialmente malformado

**Validates: Requirements 1.4**

### Property 4: Errores de fetch no abortan pipeline

*Para cualquier* combinación de fuentes donde N fuentes fallan (timeout/HTTP error), el sistema SHALL procesar las 5-N fuentes restantes y loggear warnings sin abortar

**Validates: Requirements 1.5**

### Property 5: Cálculo ROI es matemáticamente correcto

*Para cualquier* par de valores (costo, beneficio_anual) válidos, la fórmula ROI SHALL retornar ((beneficio - costo) / costo) * 100 con precisión numérica estándar

**Validates: Requirements 2.2, 2.3, 2.4**

### Property 6: MonteCarlo produce distribución estadísticamente válida

*Para cualquier* insight con costo/beneficio estimados, las 1000 simulaciones SHALL producir percentiles donde P10 < P50 < P90 y success_rate es el porcentaje de simulaciones donde ROI > umbral

**Validates: Requirements 2.6, 2.7, 2.8**

### Property 7: Bayes theorem se aplica correctamente

*Para cualquier* combinación de prior/likelihood válidos (0-1), el posterior SHALL ser igual a (prior * likelihood) / evidence donde evidence = prior * likelihood + (1-prior) * (1-likelihood)

**Validates: Requirements 2.11, 2.12, 2.13**

### Property 8: Análisis de sensibilidad identifica variable crítica

*Para cualquier* insight con costo/beneficio base, la variable con mayor delta ROI absoluto en el rango [-50%, +50%] SHALL ser identificada como variable_critica

**Validates: Requirements 2.14, 2.15, 2.16**

### Property 9: Matriz decisión calcula promedio ponderado

*Para cualquier* conjunto de 5 criterios (0-10) con pesos configurados, el puntaje_matriz SHALL ser la suma ponderada normalizada a escala 0-100

**Validates: Requirements 2.17, 2.18, 2.19**

### Property 10: Búsqueda de analogías usa similitud correcta

*Para cualquier* insight con keywords K, los top 3 insights históricos retornados SHALL tener cosine similarity >= 0.30 y estar rankeados por (0.7 * similitud + 0.3 * recency)

**Validates: Requirements 3.1, 3.2**

### Property 11: Penalty se aplica a estimaciones pesimistas

*Para cualquier* analogía donde roi_real < 0.50 * roi_estimado, el factor_ajuste aplicado SHALL ser 0.80

**Validates: Requirements 3.4**

### Property 12: Cuestionador Socrático genera mínimo 4 preguntas

*Para cualquier* insight independientemente de categoría, el sistema SHALL generar al menos 4 preguntas con nivel_confianza asignado (bajo/medio/alto)

**Validates: Requirements 3.6, 3.7, 3.8**

### Property 13: Detección de sesgos aplica penalties consistentes

*Para cualquier* insight que exhiba >= 2 sesgos significativos (recency/confirmation/sunk_cost), el sistema SHALL aplicar penalty 0.85 al puntaje final

**Validates: Requirements 3.13**

### Property 14: Evaluación ética es determinística

*Para cualquier* insight con metadata M y keywords K, el puntaje_etico SHALL ser el promedio aritmético de los 6 principios evaluados, produciendo el mismo resultado en evaluaciones repetidas

**Validates: Requirements 4.8**

### Property 15: Veto ético es absoluto

*Para cualquier* insight donde puntaje_etico < umbral configurado, la decisión SHALL ser Omitir independientemente de todos los demás scores

**Validates: Requirements 4.9, 4.10**

### Property 16: Consenso se calcula como porcentaje de confirmación

*Para cualquier* validación cruzada con N fuentes validadas y C fuentes confirmatorias, consenso_score SHALL ser (C / N) * 100

**Validates: Requirements 5.8**

### Property 17: Clasificación de estado es determinística

*Para cualquier* consenso_score S, el estado_validacion SHALL ser: Controversial si S < 50, NoValidado si 50 <= S < 70, Confirmado si S >= 70

**Validates: Requirements 5.10, 5.11, 5.12**

### Property 18: Decay exponencial es matemáticamente correcto

*Para cualquier* insight con edad_dias D y halflife H, factor_decay SHALL ser 0.5^(D / H)

**Validates: Requirements 6.5**

### Property 19: Obsolescencia fuerza omisión

*Para cualquier* insight con estado_validacion = Obsoleto, la decisión SHALL ser Omitir independientemente de otros scores

**Validates: Requirements 6.13, 7.12**

### Property 20: Decisión evalúa todos los umbrales

*Para cualquier* reporte con scores S y validación V, la decisión SHALL comparar cada score contra su umbral configurado y clasificar como EjecutarAhora solo si todos >= umbrales Y puntaje_etico >= min Y consenso >= min Y decay >= min

**Validates: Requirements 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.9, 7.11, 7.13**

### Property 21: Puntaje final es promedio ponderado

*Para cualquier* conjunto de scores normalizados, puntaje_final SHALL ser (roi*0.20 + exito*0.20 + mc*0.15 + matriz*0.15 + etico*0.15 + consenso*0.10 + decay*0.05) * 100

**Validates: Requirements 7.14**

### Property 22: Degradación sin Redis es transparente

*Para cualquier* operación cuando REDIS_URL no está presente, el sistema SHALL ejecutar la operación sin cache y loggear info "Operating without Redis" sin errores

**Validates: Requirements 12.1**

### Property 23: Fallo de fuente no aborta batch

*Para cualquier* conjunto de 5 fuentes donde F fuentes fallan, el sistema SHALL procesar las (5-F) fuentes restantes y retornar sus insights sin abortar el pipeline completo

**Validates: Requirements 12.2**

### Property 24: Errores individuales no propagan

*Para cualquier* análisis de los 13 que genere exception, el sistema SHALL capturar el error, loggear stack trace, retornar score 0.0 para ese módulo, y continuar con los 12 análisis restantes

**Validates: Requirements 12.5**

### Property 25: Audit trail es completo

*Para cualquier* decisión tomada, el sistema SHALL guardar: razon textual, scores de los 13 análisis, fuentes consultadas, consenso, decay, timestamps, permitiendo reproducir la decisión

**Validates: Requirements 13.1, 13.4, 13.5, 13.6**

## Testing Strategy

### Unit Tests (Property-Based + Examples)

Cada uno de los 13 módulos de análisis tendrá:
- **Property tests** (100+ iterations): Validar propiedades universales con inputs generados aleatoriamente
- **Example tests**: Casos específicos conocidos con valores esperados

Ejemplo para Calculadora ROI:

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use quickcheck::{Arbitrary, Gen, QuickCheck};
    
    #[test]
    fn property_roi_formula_correctness() {
        fn prop(costo: f64, beneficio_anual: f64) -> bool {
            if costo <= 0.0 || beneficio_anual < 0.0 {
                return true;  // Skip invalid inputs
            }
            
            let calculadora = CalculadoraROI;
            let mut insight = Insight::default();
            insight.metadata = serde_json::json!({
                "costo_implementacion": costo,
                "beneficio_estimado_mensual": beneficio_anual / 12.0
            });
            
            let resultado = calculadora.calcular(&insight).unwrap();
            
            // Verify ROI formula
            let expected_roi = ((beneficio_anual - costo) / costo) * 100.0;
            let expected_payback = costo / (beneficio_anual / 12.0);
            
            (resultado.roi_porcentaje - expected_roi).abs() < 0.01 &&
            (resultado.payback_period_meses - expected_payback).abs() < 0.01
        }
        
        QuickCheck::new().tests(100).quickcheck(prop as fn(f64, f64) -> bool);
    }
    
    #[test]
    fn example_roi_known_values() {
        let calculadora = CalculadoraROI;
        let mut insight = Insight::default();
        insight.metadata = serde_json::json!({
            "costo_implementacion": 1000.0,
            "beneficio_estimado_mensual": 200.0
        });
        
        let resultado = calculadora.calcular(&insight).unwrap();
        
        assert_eq!(resultado.roi_porcentaje, 140.0);  // (2400-1000)/1000*100
        assert_eq!(resultado.payback_period_meses, 5.0);  // 1000/200
    }
}
```

### Integration Tests

Pipeline end-to-end con datos mock:

```rust
#[tokio::test]
async fn integration_pipeline_completo() {
    // Setup: Insertar insight mock en DB test
    let db_pool = setup_test_db().await;
    let insight = insert_mock_insight(&db_pool).await;
    
    // Execute: Correr auto-decidir completo
    let ctx = AppContext::new_test(db_pool).await;
    let resultado = ctx.auto_decidir(insight.id).await.unwrap();
    
    // Verify: Reporte creado con todos los campos
    assert!(resultado.roi_porcentaje.is_some());
    assert!(resultado.monte_carlo_success_rate.is_some());
    assert!(resultado.puntaje_etico.is_some());
    assert!(resultado.decision == "ejecutar_ahora" || 
            resultado.decision == "pedir_aprobacion" || 
            resultado.decision == "omitir");
}
```

### Performance Tests

```rust
#[tokio::test]
async fn performance_analisis_completo_under_20s() {
    let ctx = AppContext::new_test(setup_test_db().await).await;
    let insight = insert_mock_insight(&ctx.db).await;
    
    let inicio = std::time::Instant::now();
    let _ = ctx.auto_decidir(insight.id).await.unwrap();
    let duracion = inicio.elapsed();
    
    assert!(duracion.as_secs() < 20, "Análisis tomó {:?}, excede 20s", duracion);
}
```

## Success Metrics (POC)

El POC será exitoso si después de 14 días de operación continua:

1. **Detección**: >= 10 insights detectados con puntaje_relevancia >= 30
2. **Performance**: Tiempo promedio análisis completo < 20 segundos
3. **Validación Cruzada**: >= 80% de insights con consenso >= 70% de >= 2 fuentes
4. **Obsolescencia**: >= 1 insight obsoleto detectado y reemplazado
5. **Consenso**: Consenso promedio >= 60% across all validated insights
6. **Accionabilidad**: >= 1 insight con ROI > 200% Y consenso > 70% Y decisión = EjecutarAhora

Estas métricas se calcularán con el subcomando `metricas-precision` y se guardarán en `README_POC_METRICS.md`.

## Future Enhancements (Post-POC)

Si el POC cumple los success metrics:

1. **Escalar fuentes**: 5 → 20 feeds tecnológicos
2. **Dashboard web**: Axum REST API + React frontend para visualizar insights/decisiones
3. **LLM integration**: Opcional para análisis de razonamiento profundo con fallback a heurísticas
4. **Notifications**: Slack/Email cuando decisión = EjecutarAhora
5. **A/B Testing**: Experimentar con diferentes umbrales y medir precision ROI real
6. **Feedback loop**: Capturar resultado_real de decisiones implementadas para calibrar modelo

---

*Este diseño implementa un sistema de inteligencia autónomo end-to-end en Rust, con 13 tipos de análisis rigurosos, validación cruzada de fuentes, detección de obsolescencia temporal, y toma de decisiones basada en 8 umbrales configurables incluyendo consenso y vigencia. El sistema está diseñado para operar automáticamente vía systemd timer y auto-crear issues en GitHub cuando la confianza es alta.*
