-- ============================================================================
-- Migration: Intelligence Feed POC Schema
-- Date: 2026-09-09
-- Description: Sistema de inteligencia con razonamiento profundo
-- ============================================================================

-- Create schema
CREATE SCHEMA IF NOT EXISTS intelligence;

-- ============================================================================
-- Tabla 1: insights
-- ============================================================================
CREATE TABLE IF NOT EXISTS intelligence.insights (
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

CREATE INDEX IF NOT EXISTS idx_insights_keywords ON intelligence.insights USING GIN(keywords);
CREATE INDEX IF NOT EXISTS idx_insights_puntaje ON intelligence.insights(puntaje_relevancia DESC);
CREATE INDEX IF NOT EXISTS idx_insights_detectado ON intelligence.insights(detectado_en DESC);
CREATE INDEX IF NOT EXISTS idx_insights_fuente ON intelligence.insights(fuente);
CREATE INDEX IF NOT EXISTS idx_insights_categoria ON intelligence.insights(categoria);

-- ============================================================================
-- Tabla 2: fuentes_feeds
-- ============================================================================
CREATE TABLE IF NOT EXISTS intelligence.fuentes_feeds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre TEXT NOT NULL UNIQUE,
    url TEXT NOT NULL,
    tipo_feed TEXT NOT NULL CHECK (tipo_feed IN ('rss', 'json_api', 'html_scraping')),
    ultima_revision TIMESTAMPTZ,
    intervalo_horas INT NOT NULL DEFAULT 6,
    activo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_fuentes_activo ON intelligence.fuentes_feeds(activo);

-- ============================================================================
-- Tabla 3: decisiones_historicas
-- ============================================================================
CREATE TABLE IF NOT EXISTS intelligence.decisiones_historicas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    insight_original_id UUID REFERENCES intelligence.insights(id) ON DELETE CASCADE,
    decision_tomada TEXT NOT NULL,
    resultado_real TEXT,
    roi_estimado FLOAT,
    roi_real FLOAT,
    tiempo_estimado_dias FLOAT,
    tiempo_real_dias FLOAT,
    leccion_aprendida TEXT,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_decisiones_insight ON intelligence.decisiones_historicas(insight_original_id);

-- ============================================================================
-- Tabla 4: reportes_decision
-- ============================================================================
CREATE TABLE IF NOT EXISTS intelligence.reportes_decision (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    insight_id UUID NOT NULL REFERENCES intelligence.insights(id) ON DELETE CASCADE,
    
    -- Análisis matemáticos
    roi_porcentaje FLOAT,
    payback_period_meses FLOAT,
    monte_carlo_success_rate FLOAT,
    monte_carlo_percentiles JSONB,
    probabilidad_exito FLOAT,
    bayesian_prior FLOAT,
    bayesian_posterior FLOAT,
    variable_critica TEXT,
    sensibilidad_costo JSONB,
    sensibilidad_beneficio JSONB,
    puntaje_matriz FLOAT,
    matriz_criterios JSONB,
    intervalos_confianza JSONB,
    
    -- Análisis razonamiento
    analogias JSONB,
    preguntas_socraticas JSONB,
    sesgos_detectados JSONB,
    puntaje_multinicho FLOAT,
    dimensiones_nicho JSONB,
    precision_temporal JSONB,
    
    -- Análisis ético
    puntaje_etico FLOAT CHECK (puntaje_etico IS NULL OR (puntaje_etico >= 0 AND puntaje_etico <= 10)),
    principios_eticos JSONB,
    violaciones_eticas TEXT[],
    advertencias_eticas TEXT[],
    
    -- Decisión final
    decision TEXT NOT NULL,
    razon TEXT NOT NULL,
    puntaje_final FLOAT,
    requiere_revision_humana BOOLEAN NOT NULL,
    
    -- Metadata
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_reportes_insight ON intelligence.reportes_decision(insight_id);
CREATE INDEX IF NOT EXISTS idx_reportes_decision ON intelligence.reportes_decision(decision);
CREATE INDEX IF NOT EXISTS idx_reportes_revision ON intelligence.reportes_decision(requiere_revision_humana);
CREATE INDEX IF NOT EXISTS idx_reportes_creado ON intelligence.reportes_decision(creado_en DESC);

-- ============================================================================
-- Tabla 5: validaciones_cruzadas
-- ============================================================================
CREATE TABLE IF NOT EXISTS intelligence.validaciones_cruzadas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    insight_id UUID NOT NULL REFERENCES intelligence.insights(id) ON DELETE CASCADE,
    
    -- Cross-source validation
    fuentes_confirmatorias JSONB,
    fuentes_contradictorias JSONB,
    consenso_score FLOAT NOT NULL CHECK (consenso_score >= 0 AND consenso_score <= 100),
    
    -- Temporal tracking
    fecha_primera_mencion DATE,
    fecha_ultima_actualizacion DATE,
    edad_dias INT,
    factor_decay FLOAT CHECK (factor_decay IS NULL OR (factor_decay >= 0 AND factor_decay <= 1)),
    
    -- Estado
    estado_validacion TEXT NOT NULL,
    insight_reemplazo_id UUID REFERENCES intelligence.insights(id) ON DELETE SET NULL,
    
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_validaciones_insight ON intelligence.validaciones_cruzadas(insight_id);
CREATE INDEX IF NOT EXISTS idx_validaciones_edad ON intelligence.validaciones_cruzadas(edad_dias);
CREATE INDEX IF NOT EXISTS idx_validaciones_estado ON intelligence.validaciones_cruzadas(estado_validacion);
CREATE INDEX IF NOT EXISTS idx_validaciones_consenso ON intelligence.validaciones_cruzadas(consenso_score DESC);
CREATE INDEX IF NOT EXISTS idx_validaciones_decay ON intelligence.validaciones_cruzadas(factor_decay);

-- ============================================================================
-- RLS Policies
-- ============================================================================

ALTER TABLE intelligence.insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE intelligence.fuentes_feeds ENABLE ROW LEVEL SECURITY;
ALTER TABLE intelligence.decisiones_historicas ENABLE ROW LEVEL SECURITY;
ALTER TABLE intelligence.reportes_decision ENABLE ROW LEVEL SECURITY;
ALTER TABLE intelligence.validaciones_cruzadas ENABLE ROW LEVEL SECURITY;

CREATE POLICY service_role_only_insights ON intelligence.insights
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY service_role_only_fuentes ON intelligence.fuentes_feeds
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY service_role_only_decisiones ON intelligence.decisiones_historicas
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY service_role_only_reportes ON intelligence.reportes_decision
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY service_role_only_validaciones ON intelligence.validaciones_cruzadas
    FOR ALL USING (auth.role() = 'service_role');

-- ============================================================================
-- Seed Data
-- ============================================================================

INSERT INTO intelligence.fuentes_feeds (nombre, url, tipo_feed, intervalo_horas, activo)
VALUES
    ('Supabase Blog RSS', 'https://supabase.com/blog/rss.xml', 'rss', 6, true),
    ('Google AI Blog RSS', 'https://ai.googleblog.com/feeds/posts/default', 'rss', 6, true),
    ('NVD CVE API', 'https://services.nvd.nist.gov/rest/json/cves/2.0', 'json_api', 6, true),
    ('MercadoPago Changelog', 'https://www.mercadopago.com.ar/developers/en/docs/changelog', 'html_scraping', 6, true),
    ('GitHub Changelog', 'https://github.blog/changelog/', 'html_scraping', 6, true)
ON CONFLICT (nombre) DO NOTHING;

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON SCHEMA intelligence IS 'Schema para sistema de inteligencia con razonamiento profundo';
COMMENT ON TABLE intelligence.insights IS 'Insights detectados de feeds tecnológicos';
COMMENT ON TABLE intelligence.fuentes_feeds IS 'Configuración de fuentes RSS, JSON API y HTML';
COMMENT ON TABLE intelligence.decisiones_historicas IS 'Historial de decisiones con resultados reales';
COMMENT ON TABLE intelligence.reportes_decision IS 'Reportes con 13 análisis y decisión final';
COMMENT ON TABLE intelligence.validaciones_cruzadas IS 'Validaciones cross-source y obsolescencia';
