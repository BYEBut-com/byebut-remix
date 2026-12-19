-- ============================================================================
-- MIGRATION: Dogfood Ads — motor de crecimiento programático (2026-12-18)
-- ============================================================================
-- Tablas del lado DEMANDA del ecosistema publicitario (ByeBut publicitándose
-- a sí mismo y aprendiendo de terceros). Separadas de marketing_campaigns/
-- marketing_queue que son feature para tenants.
--
-- Scope: interno ByeBut — sin org_id de tenant. Acceso solo service_role
-- (Express usa supabaseAdmin) + lectura admin vía rutas gated.
--
-- Tablas:
-- 1. growth_psych_profiles    — perfiles psicológicos/neuromarketing (seed)
-- 2. growth_campaigns         — campañas dogfooding/paid/partner/offline
-- 3. growth_variants          — variantes creativas ligadas a psych profile
-- 4. growth_qr_assets         — stickers/stands/canjes con short_code HMAC
-- 5. growth_attribution_events— append-only: todo toque y conversión
-- 6. growth_audit_log         — decisiones inmutables del motor
-- ============================================================================

-- 1. PSYCH PROFILES ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS growth_psych_profiles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code            TEXT UNIQUE NOT NULL,
  bias_type       TEXT NOT NULL CHECK (bias_type IN (
    'framing_loss','framing_gain','social_proof','anchoring',
    'zeigarnik','scarcity','authority','default_onboarding'
  )),
  cognitive_load  SMALLINT NOT NULL CHECK (cognitive_load BETWEEN 1 AND 5),
  max_words       SMALLINT NOT NULL,
  min_cooldown_h  INTEGER NOT NULL DEFAULT 24,
  max_weekly_hits SMALLINT NOT NULL DEFAULT 3,
  is_ethical_ok   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT now()
);

INSERT INTO growth_psych_profiles (code, bias_type, cognitive_load, max_words, min_cooldown_h, max_weekly_hits, is_ethical_ok) VALUES
  ('loss_aversion_co2',      'framing_loss',        3,  60, 24, 2, TRUE),
  ('zeigarnik_streak',       'zeigarnik',           2,  50, 24, 3, TRUE),
  ('social_proof_familias',  'social_proof',        2,  60, 48, 2, TRUE),
  ('anchoring_precio',       'anchoring',           2,  55, 24, 3, TRUE),
  ('scarcity_evento',        'scarcity',            2,  45, 12, 1, TRUE),
  ('framing_gain_ahorro',    'framing_gain',        2,  60, 24, 3, TRUE),
  ('authority_certificado',  'authority',           2,  55, 72, 2, TRUE),
  ('default_onboarding',     'default_onboarding',  1,  50, 24, 4, TRUE)
ON CONFLICT (code) DO NOTHING;

-- 2. CAMPAIGNS ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS growth_campaigns (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  origin          TEXT NOT NULL CHECK (origin IN ('dogfooding','paid','partner_barter','offline')),
  objective       TEXT NOT NULL CHECK (objective IN ('signup','activation','retention','referral')),
  budget_cents    BIGINT NOT NULL DEFAULT 0,
  holdout_pct     NUMERIC(5,2) NOT NULL DEFAULT 5.00 CHECK (holdout_pct BETWEEN 0 AND 100),
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','completed','archived')),
  ltv_usd         NUMERIC(10,2) NOT NULL DEFAULT 0,   -- LTV estimado para ROI de canje
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);

-- 3. VARIANTS ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS growth_variants (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id     UUID NOT NULL REFERENCES growth_campaigns(id) ON DELETE CASCADE,
  psych_id        UUID REFERENCES growth_psych_profiles(id),
  channel         TEXT NOT NULL CHECK (channel IN (
    'internal','x','linkedin','instagram','youtube','email',
    'whatsapp','meta','offline_qr'
  )),
  hook_text       TEXT NOT NULL,
  body_text       TEXT NOT NULL DEFAULT '',
  cta_text        TEXT NOT NULL DEFAULT '',
  media_url       TEXT,
  source_ref      TEXT,             -- NULL = propia; id/URL si aprendió de ad_library
  weight_score    NUMERIC(6,4) NOT NULL DEFAULT 0.5000,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_growth_variants_campaign ON growth_variants(campaign_id) WHERE active;

-- 4. QR ASSETS ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS growth_qr_assets (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id       UUID NOT NULL REFERENCES growth_campaigns(id) ON DELETE CASCADE,
  variant_id        UUID REFERENCES growth_variants(id) ON DELETE SET NULL,
  short_code        TEXT UNIQUE NOT NULL,
  asset_type        TEXT NOT NULL,           -- sticker | stand | flyer | partner_barter | nfc
  partner_name      TEXT,
  barter_value_usd  NUMERIC(10,2) NOT NULL DEFAULT 0,
  location_hint     TEXT,
  hmac_signature    TEXT NOT NULL,
  expires_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_growth_qr_assets_campaign ON growth_qr_assets(campaign_id);

-- 5. ATTRIBUTION EVENTS (append-only) ──────────────────────────────────────

CREATE TABLE IF NOT EXISTS growth_attribution_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_ts        TIMESTAMPTZ NOT NULL DEFAULT now(),
  event_type      TEXT NOT NULL CHECK (event_type IN (
    'impression','click','qr_scan','opt_in','signup','activation',
    'retention_hit','referral','barter_redeem'
  )),
  campaign_id     UUID REFERENCES growth_campaigns(id) ON DELETE SET NULL,
  variant_id      UUID REFERENCES growth_variants(id) ON DELETE SET NULL,
  qr_asset_id     UUID REFERENCES growth_qr_assets(id) ON DELETE SET NULL,
  channel         TEXT NOT NULL,
  anon_user_hash  TEXT,                      -- hash local-first, sin PII
  is_holdout      BOOLEAN NOT NULL DEFAULT FALSE,
  utm_source      TEXT,
  utm_medium      TEXT,
  utm_campaign    TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_growth_attr_variant_type
  ON growth_attribution_events (variant_id, event_type, event_ts DESC);
CREATE INDEX IF NOT EXISTS idx_growth_attr_user_hash
  ON growth_attribution_events (anon_user_hash, event_ts DESC);
CREATE INDEX IF NOT EXISTS idx_growth_attr_campaign
  ON growth_attribution_events (campaign_id, event_type, event_ts DESC);

-- 6. AUDIT LOG ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS growth_audit_log (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ts              TIMESTAMPTZ NOT NULL DEFAULT now(),
  decision        TEXT NOT NULL,   -- select | dispatch | qr_mint | rule_reject | bandit_update
  campaign_id     UUID,
  variant_id      UUID,
  payload         JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_growth_audit_campaign ON growth_audit_log(campaign_id, ts DESC);

-- ─── RLS: solo service_role (Express usa supabaseAdmin) ───────────────────

ALTER TABLE growth_psych_profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE growth_campaigns           ENABLE ROW LEVEL SECURITY;
ALTER TABLE growth_variants            ENABLE ROW LEVEL SECURITY;
ALTER TABLE growth_qr_assets           ENABLE ROW LEVEL SECURITY;
ALTER TABLE growth_attribution_events  ENABLE ROW LEVEL SECURITY;
ALTER TABLE growth_audit_log           ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'growth_psych_profiles','growth_campaigns','growth_variants',
    'growth_qr_assets','growth_attribution_events','growth_audit_log'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY "service_role_full_access" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
      t
    );
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

COMMENT ON TABLE growth_attribution_events IS
  'Append-only. Todo toque (impression/click/qr_scan) y conversión (signup/activation/...) con anon_user_hash sin PII, is_holdout para incrementalidad y UTMs para comparabilidad cross-canal.';
