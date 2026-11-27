-- ============================================================================
-- MIGRATION: Missing pool tables (best-effort schema versioning)
-- ============================================================================
-- Contexto: el backend Express usa el pool `pg` (DATABASE_URL → Postgres
-- directo, bypasea PostgREST) para ~27 tablas productivas que NUNCA tuvieron
-- CREATE TABLE versionado en supabase/migrations. Prod las tiene creadas a
-- mano o por scripts one-off (server/scripts/createAiMlTablesIndividually.ts,
-- configureDatabaseBackups.ts, etc.), por eso "funciona" en prod pero un
-- deploy fresco (Supabase nuevo) explota: 20261120000001_studio_gallery.sql
-- hace ALTER sobre generated_apps que no existe, y las policies RLS de
-- 20261115/16 referencian prediction_markets/market_bets/audit_events/
-- error_patterns/learning_feedback que tampoco existen.
--
-- IMPORTANTE — BEST-EFFORT:
--   * Todas las sentencias son CREATE TABLE IF NOT EXISTS: en prod son
--     no-op y NUNCA pisan el esquema real. En deploy fresco crean un esquema
--     razonable inferido de los INSERT/SELECT reales del código.
--   * Las columnas se inferieron de server/routes/{studio,generator,
--     sustainability,biological_healing}.ts y server/services/{appSecrets,
--     predictionMarket,autoLearning,blockchainAudit}Service.ts.
--   * prod puede diferir (tipos text vs uuid, columnas extra, CHECKs).
--     Nombres de columnas usados por el código están cubiertos; si prod
--     tiene NOT NULLs extra, revisar manualmente.
--   * Este archivo corre ANTES de 20261115000001 (advisor RLS) y de
--     20261120000001 (studio_gallery ALTER generated_apps) a propósito.
-- ============================================================================

-- ─── Studio / App Generator ────────────────────────────────────────────────
-- Usada por: server/routes/studio.ts (INSERT + gallery), generator.ts
-- (SELECT/DELETE), services/{appSecretsService,livePreview,previewService}.ts
-- Columnas del INSERT real (studio.ts ~L616): id, user_id, app_name, template,
-- description, status, generated_files, manifest, is_public,
-- gallery_description, domain, published_at, generated_at, created_at.
-- is_public/gallery_description/domain/published_at también los agrega
-- 20261120000001_studio_gallery.sql con IF NOT EXISTS (no duplican).
CREATE TABLE IF NOT EXISTS public.generated_apps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  app_name TEXT NOT NULL,
  template TEXT,
  description TEXT,
  region TEXT,
  features JSONB,
  customization JSONB,
  status TEXT NOT NULL DEFAULT 'generated',
  generated_files JSONB,
  manifest JSONB,
  is_public BOOLEAN NOT NULL DEFAULT false,
  gallery_description TEXT,
  domain TEXT,
  published_at TIMESTAMPTZ,
  generated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_generated_apps_user ON public.generated_apps(user_id);
CREATE INDEX IF NOT EXISTS idx_generated_apps_status ON public.generated_apps(status);

-- Secretos cifrados de apps generadas (appSecretsService.ts).
-- Valores NUNCA en claro: secret_value_encrypted + secret_value_nonce.
CREATE TABLE IF NOT EXISTS public.app_secrets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id UUID NOT NULL REFERENCES public.generated_apps(id) ON DELETE CASCADE,
  secret_key TEXT NOT NULL,
  secret_value_encrypted TEXT NOT NULL,
  secret_value_nonce TEXT NOT NULL,
  secret_type TEXT NOT NULL DEFAULT 'generic',
  provider TEXT,
  description TEXT,
  rotation_interval_days INTEGER NOT NULL DEFAULT 90,
  last_rotated_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (app_id, secret_key)
);
CREATE INDEX IF NOT EXISTS idx_app_secrets_app ON public.app_secrets(app_id);

-- ─── Prediction Markets (services/predictionMarketService.ts) ──────────────
-- Esquema inferido de PredictionMarketSchema / MarketBetSchema (zod) y los
-- INSERT/UPDATE reales. Solo tienen policies RLS (20261115/16), nunca DDL.
CREATE TABLE IF NOT EXISTS public.prediction_markets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'energy_source',
  current_odds DOUBLE PRECISION NOT NULL DEFAULT 0.5,
  volume_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',   -- active | resolved | cancelled
  resolution TEXT,                          -- yes | no | ambiguous
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_prediction_markets_status ON public.prediction_markets(status);

CREATE TABLE IF NOT EXISTS public.market_bets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id UUID NOT NULL REFERENCES public.prediction_markets(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  bet_type TEXT NOT NULL,                   -- yes | no
  amount_usd DOUBLE PRECISION NOT NULL,
  odds_at_bet DOUBLE PRECISION NOT NULL,
  potential_payout DOUBLE PRECISION NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT false,
  payout_amount DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_market_bets_market ON public.market_bets(market_id);
CREATE INDEX IF NOT EXISTS idx_market_bets_user ON public.market_bets(user_id);

-- ─── Blockchain Audit Trail (services/blockchainAuditService.ts) ───────────
-- actor_id/resource_id son TEXT (no uuid): el código pasa 'system' como actor.
CREATE TABLE IF NOT EXISTS public.audit_events (
  id UUID PRIMARY KEY,
  event_type TEXT NOT NULL,
  actor_id TEXT,
  resource_id TEXT,
  data_hash TEXT NOT NULL,
  zk_proof TEXT,
  merkle_root TEXT,
  chain_hash TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_events_resource ON public.audit_events(resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_actor ON public.audit_events(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_timestamp ON public.audit_events(timestamp);

CREATE TABLE IF NOT EXISTS public.merkle_roots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  root_hash TEXT NOT NULL,
  batch_size INTEGER NOT NULL,
  event_count INTEGER NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Auto-Learning (services/autoLearningService.ts) ───────────────────────
-- Columnas del INSERT real: error_type, severity, affected_modules
-- (text[] — el código usa `affected_modules && $2::text[]`), occurrence_count,
-- status, first_occurrence, last_occurrence, created_by; fixed_at lo usa el
-- query de MTTR. Tipos enum quedan TEXT a propósito (best-effort, prod puede
-- tener CHECKs distintos).
CREATE TABLE IF NOT EXISTS public.error_patterns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  error_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium',
  affected_modules TEXT[] NOT NULL DEFAULT '{}',
  occurrence_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open',      -- open | investigating | fixed | wontfix
  first_occurrence TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_occurrence TIMESTAMPTZ NOT NULL DEFAULT now(),
  fixed_at TIMESTAMPTZ,
  root_cause_hypothesis TEXT,
  suggested_fix TEXT,
  error_details JSONB,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_error_patterns_status ON public.error_patterns(status);

CREATE TABLE IF NOT EXISTS public.learning_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  error_pattern_id UUID NOT NULL REFERENCES public.error_patterns(id) ON DELETE CASCADE,
  feedback_type TEXT NOT NULL,              -- code_suggestion | parameter_adjustment | algorithm_change
  content TEXT NOT NULL,
  confidence_score DOUBLE PRECISION NOT NULL DEFAULT 0.5,
  validation_result TEXT NOT NULL DEFAULT 'pending', -- pending | validated | rejected
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_learning_feedback_pattern ON public.learning_feedback(error_pattern_id);

CREATE TABLE IF NOT EXISTS public.learning_loops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  triggered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  patterns_analyzed INTEGER NOT NULL DEFAULT 0,
  suggestions_generated INTEGER NOT NULL DEFAULT 0,
  fixes_applied INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Sustainability / ESG (server/routes/sustainability.ts) ───────────────
-- Columnas inferidas de los INSERT/SELECT reales del router.
CREATE TABLE IF NOT EXISTS public.esg_scope_classifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  region TEXT NOT NULL DEFAULT 'global',
  scope_1_direct_emissions DOUBLE PRECISION NOT NULL DEFAULT 0,
  scope_2_indirect_emissions DOUBLE PRECISION NOT NULL DEFAULT 0,
  scope_3_other_indirect DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_footprint_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
  scope_breakdown_percentage JSONB,
  verification_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, region, verification_date)
);

CREATE TABLE IF NOT EXISTS public.eco_hero_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  eco_hero_level INTEGER NOT NULL DEFAULT 0,
  total_xp DOUBLE PRECISION NOT NULL DEFAULT 0,
  xp_to_next_level DOUBLE PRECISION NOT NULL DEFAULT 1000,
  streak_days INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tablas catálogo de gamificación referenciadas por JOIN en /eco-hero.
-- No estaban en la lista de la auditoría pero sin ellas el endpoint sigue
-- roto en deploy fresco. Columnas mínimas (SELECT b.*/a.*/c.*).
CREATE TABLE IF NOT EXISTS public.eco_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  criteria JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.eco_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  criteria JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.eco_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  target_kg DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'InProgress',
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  badge_id UUID NOT NULL REFERENCES public.eco_badges(id) ON DELETE CASCADE,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, badge_id)
);
CREATE TABLE IF NOT EXISTS public.user_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  achievement_id UUID NOT NULL REFERENCES public.eco_achievements(id) ON DELETE CASCADE,
  achieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, achievement_id)
);
CREATE TABLE IF NOT EXISTS public.user_challenge_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  challenge_id UUID NOT NULL REFERENCES public.eco_challenges(id) ON DELETE CASCADE,
  current_progress_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, challenge_id)
);

CREATE TABLE IF NOT EXISTS public.carbon_credit_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID,
  credit_type TEXT,
  quantity_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
  price_per_kg_usd DOUBLE PRECISION,
  total_price_usd DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'Active',   -- Active | ...
  listing_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  expiry_date TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_carbon_credit_listings_status ON public.carbon_credit_listings(status, expiry_date);

CREATE TABLE IF NOT EXISTS public.impact_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_id TEXT NOT NULL UNIQUE,
  token_type TEXT NOT NULL DEFAULT 'CarbonCreditToken',
  backing_co2_kg DOUBLE PRECISION NOT NULL,
  minted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  owner_id UUID,
  blockchain_address TEXT,
  current_value_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  staking_apy DOUBLE PRECISION NOT NULL DEFAULT 0,
  is_staked BOOLEAN NOT NULL DEFAULT false,
  staking_rewards DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.certifier_partnerships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partnership_id TEXT NOT NULL UNIQUE,
  certifier_name TEXT NOT NULL,
  certification_standards TEXT[] NOT NULL DEFAULT '{}',
  partnership_tier TEXT NOT NULL DEFAULT 'Bronze',
  verification_capacity_kg_per_month DOUBLE PRECISION,
  verification_fee_percent DOUBLE PRECISION,
  reputation_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  verified_credits_count DOUBLE PRECISION NOT NULL DEFAULT 0,
  partnership_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  partnership_status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.regulatory_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id TEXT NOT NULL UNIQUE,
  organization_id UUID,
  report_type TEXT NOT NULL DEFAULT 'GRI',
  start_date DATE,
  end_date DATE,
  period_type TEXT NOT NULL DEFAULT 'Annual',
  scope_1_emissions DOUBLE PRECISION NOT NULL DEFAULT 0,
  scope_2_emissions DOUBLE PRECISION NOT NULL DEFAULT 0,
  scope_3_emissions DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_footprint_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
  carbon_credits_held DOUBLE PRECISION NOT NULL DEFAULT 0,
  carbon_credits_issued DOUBLE PRECISION NOT NULL DEFAULT 0,
  esg_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  compliance_status TEXT,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  report_hash TEXT,
  signature TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Biological Healing / Auto-Recovery (routes/biological_healing.ts) ─────
-- prediction_cache: SELECT id, device_id, predictions, confidence,
-- created_at, updated_at WHERE device_id = $1.
CREATE TABLE IF NOT EXISTS public.prediction_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL,
  predictions JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_prediction_cache_device ON public.prediction_cache(device_id, created_at DESC);

-- recovery_policies: SELECT/INSERT con organization_id, name,
-- trigger_conditions, actions, enabled, priority, created_by.
CREATE TABLE IF NOT EXISTS public.recovery_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT,
  name TEXT NOT NULL,
  trigger_conditions JSONB NOT NULL DEFAULT '{}'::jsonb,
  actions JSONB NOT NULL DEFAULT '[]'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT true,
  priority INTEGER NOT NULL DEFAULT 0,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_recovery_policies_org ON public.recovery_policies(organization_id);

-- ─── Ops / AI-ML (server/scripts/*) ────────────────────────────────────────
-- Esquemas copiados de server/scripts/createAiMlTablesIndividually.ts y
-- configureDatabaseBackups.ts (la fuente que prod usó para crearlas a mano).
-- OJO user_preferences: YA existe en 20261122000001_missing_tables_runtime_
-- audit.sql con otro esquema → NO se recrea acá (IF NOT EXISTS la saltearía
-- igual, pero se omite explícito para no sugerir que este esquema es el bueno).
CREATE TABLE IF NOT EXISTS public.churn_predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  churn_probability NUMERIC(5,4) NOT NULL,
  risk_level TEXT NOT NULL,
  confidence NUMERIC(5,4) NOT NULL,
  factors JSONB NOT NULL DEFAULT '{}'::jsonb,
  predicted_churn_date TIMESTAMPTZ,
  recommended_actions TEXT[],
  model_version TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_churn_predictions_user ON public.churn_predictions(user_id);

CREATE TABLE IF NOT EXISTS public.user_segments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  characteristics JSONB NOT NULL DEFAULT '{}'::jsonb,
  behavior_patterns TEXT[],
  churn_risk NUMERIC(5,2),
  lifetime_value NUMERIC(10,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_segment_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  segment_id TEXT NOT NULL REFERENCES public.user_segments(id) ON DELETE CASCADE,
  confidence NUMERIC(5,4),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, segment_id)
);

CREATE TABLE IF NOT EXISTS public.recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  recommendation_type TEXT NOT NULL,
  items JSONB NOT NULL,
  confidence NUMERIC(5,4) NOT NULL,
  reasoning TEXT,
  shown_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  clicked_at TIMESTAMPTZ,
  converted_at TIMESTAMPTZ,
  dismissed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_recommendations_user ON public.recommendations(user_id);

CREATE TABLE IF NOT EXISTS public.ml_model_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id TEXT NOT NULL,
  model_name TEXT NOT NULL,
  model_type TEXT NOT NULL,
  version TEXT NOT NULL,
  accuracy NUMERIC(5,4),
  precision NUMERIC(5,4),
  recall NUMERIC(5,4),
  f1_score NUMERIC(5,4),
  training_data_size INTEGER,
  training_duration_ms INTEGER,
  features_used TEXT[],
  hyperparameters JSONB,
  trained_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deployed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'trained'
);

-- backup_tracking (server/scripts/configureDatabaseBackups.ts)
CREATE TABLE IF NOT EXISTS public.backup_tracking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  backup_size BIGINT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  retention_days INTEGER NOT NULL DEFAULT 30,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- RLS: el backend accede vía service role / pool pg; habilitamos RLS con
-- policy permisiva a service_role igual que el resto de tablas del repo.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'generated_apps','app_secrets','prediction_markets','market_bets',
    'audit_events','merkle_roots','error_patterns','learning_feedback',
    'learning_loops','esg_scope_classifications','eco_hero_profiles',
    'eco_badges','eco_achievements','eco_challenges','user_badges',
    'user_achievements','user_challenge_progress','carbon_credit_listings',
    'impact_tokens','certifier_partnerships','regulatory_reports',
    'prediction_cache','recovery_policies','churn_predictions',
    'user_segments','user_segment_memberships','recommendations',
    'ml_model_history','backup_tracking'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS service_role_all_%I ON public.%I', t, t);
    EXECUTE format(
      'CREATE POLICY service_role_all_%I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
      t, t
    );
  END LOOP;
END $$;
