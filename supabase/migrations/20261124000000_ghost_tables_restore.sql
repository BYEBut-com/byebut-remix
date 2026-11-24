-- ghost_tables_restore: 44 tablas referenciadas via .from() en server/
-- que NO tenian CREATE TABLE en las migraciones vigentes (audit
-- determinista 2026-11-24: 182 tablas en codigo vs 156 en migrations).
-- Fuentes del DDL:
--   * 29 tablas: git show 5d545c9f^ (la consolidacion phase3 las dejo
--     en .temp_disabled*/.temp_disable_july_aug — recuperadas de historia)
--   * 5 tablas: backups/phase3-consolidation-2026-11-13/migrations_root/
--   * 10 tablas: schemas zod de los servicios / call-sites (inferidas —
--     section "inferidas" al final; verificación pendiente vs prod)
-- Idempotente: IF NOT EXISTS + RLS service_role (convencion repo).
-- Pendiente: `supabase db push` para aplicar en el proyecto real.


-- account_members (fuente: 20260901000003_accounts_and_members.sql)
create table if not exists account_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Role within the account
  member_role TEXT NOT NULL CHECK (
    member_role IN (
      'owner', 'admin', 'parent', 'child', 
      'employee', 'manager', 'teacher', 'student', 
      'staff', 'public_user'
    )
  ),
  
  -- Member metadata
  display_name TEXT,
  age INTEGER CHECK (age >= 0 AND age <= 150),
  avatar_url TEXT,
  member_metadata JSONB DEFAULT '{}'::jsonb,
  -- Example: {"department": "Engineering", "grade": "5th", "permissions": ["view_reports"]}
  
  -- Status
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'removed')),
  invited_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  joined_at TIMESTAMPTZ,
  last_active_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  
  -- Constraints
  CONSTRAINT unique_user_per_account UNIQUE(account_id, user_id)
);
alter table public.account_members enable row level security;
drop policy if exists "service_role_all_account_members" on public.account_members;
create policy "service_role_all_account_members" on public.account_members for all to service_role using (true) with check (true);

-- accounts (fuente: 20260901000003_accounts_and_members.sql)
create table if not exists accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Account type and identity
  account_type TEXT NOT NULL CHECK (
    account_type IN ('individual', 'family', 'enterprise', 'school', 'government')
  ),
  account_name TEXT NOT NULL,
  account_avatar_url TEXT,
  
  -- Tenant-specific configuration
  tenant_data JSONB DEFAULT '{}'::jsonb,
  -- Example: {"max_devices": 10, "max_users": 5, "features": ["carbon", "nft"]}
  
  -- Widget layout configuration
  widget_layout JSONB DEFAULT '[]'::jsonb,
  -- Example: [{"id": "device-status", "position": [0,0], "size": "medium", "enabled": true}]
  
  -- Subscription & billing
  subscription_tier TEXT DEFAULT 'free' CHECK (
    subscription_tier IN ('free', 'basic', 'premium', 'enterprise')
  ),
  subscription_status TEXT DEFAULT 'active' CHECK (
    subscription_status IN ('active', 'cancelled', 'expired', 'trial')
  ),
  subscription_expires_at TIMESTAMPTZ,
  
  -- Audit fields
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  last_active_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  
  -- Constraints
  CONSTRAINT unique_account_name_per_owner UNIQUE(owner_id, account_name)
);
alter table public.accounts enable row level security;
drop policy if exists "service_role_all_accounts" on public.accounts;
create policy "service_role_all_accounts" on public.accounts for all to service_role using (true) with check (true);

-- audit_log (fuente: 20260802000002_consolidated_schema_part2.sql)
create table if not exists audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
    event_type VARCHAR(50) NOT NULL,
    event_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT,
    additional_metadata JSONB,
    success BOOLEAN NOT NULL,
    failure_reason TEXT
);
alter table public.audit_log enable row level security;
drop policy if exists "service_role_all_audit_log" on public.audit_log;
create policy "service_role_all_audit_log" on public.audit_log for all to service_role using (true) with check (true);

-- carbon_logs (fuente: 20260901000003_unified_dashboard_widgets_carbon.sql)
create table if not exists carbon_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL, -- Will reference accounts table (created in task 1.1)
    device_id TEXT NOT NULL REFERENCES devices_unified(device_id) ON DELETE CASCADE,
    member_id UUID, -- Will reference account_members table (created in task 1.1)
    
    -- Carbon metrics
    activity_type TEXT NOT NULL CHECK (
        activity_type IN (
            'screen_off', 
            'low_brightness', 
            'wifi_off', 
            'sleep_mode', 
            'cloud_sync_optimized', 
            'efficient_usage'
        )
    ),
    co2_saved_kg DECIMAL(10, 6) NOT NULL CHECK (co2_saved_kg >= 0),
    duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
    
    -- Context
    calculation_factors JSONB,
    -- Example: 
    -- {
    --   "base_factor": 0.05,
    --   "device_multiplier": 1.0,
    --   "time_multiplier": 1.2,
    --   "duration_hours": 2.5,
    --   "device_type": "computer",
    --   "time_of_day": "peak"
    -- }
    
    logged_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);
alter table public.carbon_logs enable row level security;
drop policy if exists "service_role_all_carbon_logs" on public.carbon_logs;
create policy "service_role_all_carbon_logs" on public.carbon_logs for all to service_role using (true) with check (true);

-- carbon_savings_log (fuente: 20260904000001_carbon_tables.sql)
create table if not exists carbon_savings_log (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id         TEXT NOT NULL,                                    -- FK to devices_unified.device_id
  co2_grams_saved   NUMERIC(12,4) NOT NULL CHECK (co2_grams_saved >= 0),
  kWh_saved         NUMERIC(12,6) NOT NULL CHECK (kWh_saved >= 0),
  period_start      TIMESTAMPTZ NOT NULL,
  period_end        TIMESTAMPTZ NOT NULL,
  verification_hash TEXT NOT NULL UNIQUE,                             -- SHA-256 deterministic hash
  used_for_nft      BOOLEAN DEFAULT false,                            -- True when converted to NFT
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  
  -- Constraint: period must be ordered
  CONSTRAINT carbon_period_order CHECK (period_end > period_start)
);
alter table public.carbon_savings_log enable row level security;
drop policy if exists "service_role_all_carbon_savings_log" on public.carbon_savings_log;
create policy "service_role_all_carbon_savings_log" on public.carbon_savings_log for all to service_role using (true) with check (true);

-- child_devices (fuente: 20260802000001_consolidated_schema.sql)
create table if not exists child_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id TEXT NOT NULL UNIQUE,
    parent_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    child_name TEXT,
    device_name TEXT,
    os_type TEXT CHECK (os_type IN ('windows', 'macos', 'linux', 'android', 'ios')),
    public_key TEXT,
    last_heartbeat TIMESTAMP WITH TIME ZONE,
    enforcement_status TEXT DEFAULT 'pending' CHECK (enforcement_status IN ('pending', 'active', 'disabled', 'error')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
-- child_devices existe en prod como VIEW (no tabla): RLS/policies no aplican.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND c.relname = 'child_devices' AND c.relkind IN ('r','p')) THEN
    EXECUTE 'alter table public.child_devices enable row level security';
    EXECUTE 'drop policy if exists "service_role_all_child_devices" on public.child_devices';
    EXECUTE 'create policy "service_role_all_child_devices" on public.child_devices for all to service_role using (true) with check (true)';
  END IF;
END $$;

-- consents (fuente: 20260802000002_consolidated_schema_part2.sql)
create table if not exists consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    consent_type TEXT NOT NULL CHECK (consent_type IN ('terms', 'privacy', 'parental', 'marketing', 'data_processing')),
    consent_version TEXT NOT NULL,
    granted BOOLEAN NOT NULL,
    granted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT,
    metadata JSONB DEFAULT '{}',
    revoked_at TIMESTAMP WITH TIME ZONE,
    
    -- Verificación parental (COPPA compliance)
    parental_verification_method TEXT,
    parental_verification_status TEXT CHECK (parental_verification_status IN ('pending', 'verified', 'failed')),
    parental_verification_at TIMESTAMP WITH TIME ZONE
);
alter table public.consents enable row level security;
drop policy if exists "service_role_all_consents" on public.consents;
create policy "service_role_all_consents" on public.consents for all to service_role using (true) with check (true);

-- data_access_audit (fuente: 20260903000003_data_contracts_and_audit.sql)
create table if not exists data_access_audit (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id         UUID NOT NULL REFERENCES data_contracts(id) ON DELETE CASCADE,
  requester_org_id    UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  data_package_id     TEXT NOT NULL,
  accessed_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  rows_returned       INTEGER NOT NULL CHECK (rows_returned >= 0),
  request_metadata    JSONB DEFAULT '{}',     -- IP, user-agent, query params (sin PII)
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
alter table public.data_access_audit enable row level security;
drop policy if exists "service_role_all_data_access_audit" on public.data_access_audit;
create policy "service_role_all_data_access_audit" on public.data_access_audit for all to service_role using (true) with check (true);

-- data_consent_records (fuente: 20260903000001_data_consent_records.sql)
create table if not exists data_consent_records (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  consented_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  consent_version  TEXT NOT NULL,
  ip_address       TEXT NOT NULL,
  revoked_at       TIMESTAMPTZ        -- nullable; null means consent is active
);
alter table public.data_consent_records enable row level security;
drop policy if exists "service_role_all_data_consent_records" on public.data_consent_records;
create policy "service_role_all_data_consent_records" on public.data_consent_records for all to service_role using (true) with check (true);

-- data_contracts (fuente: 20260903000003_data_contracts_and_audit.sql)
create table if not exists data_contracts (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  partner_type        TEXT NOT NULL CHECK (partner_type IN ('b2b', 'research', 'insurance', 'gov')),
  status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'terminated')),
  dpa_signed_at       TIMESTAMPTZ,            -- NULL hasta que se firme el DPA
  contract_start      TIMESTAMPTZ NOT NULL,
  contract_end        TIMESTAMPTZ NOT NULL,
  terms               JSONB DEFAULT '{}',     -- Términos personalizados del contrato
  metadata            JSONB DEFAULT '{}',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  
  CONSTRAINT contract_dates_order CHECK (contract_end > contract_start),
  CONSTRAINT dpa_completion_check CHECK (
    -- Si status = 'active', entonces dpa_signed_at debe estar poblado
    (status IN ('active', 'suspended', 'terminated') AND dpa_signed_at IS NOT NULL)
    OR (status = 'pending' AND dpa_signed_at IS NULL)
  )
);
alter table public.data_contracts enable row level security;
drop policy if exists "service_role_all_data_contracts" on public.data_contracts;
create policy "service_role_all_data_contracts" on public.data_contracts for all to service_role using (true) with check (true);

-- deletion_requests (fuente: 20260802000002_consolidated_schema_part2.sql)
create table if not exists deletion_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    email TEXT NOT NULL,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'failed')),
    requested_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    scheduled_deletion_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB DEFAULT '{}'
);
alter table public.deletion_requests enable row level security;
drop policy if exists "service_role_all_deletion_requests" on public.deletion_requests;
create policy "service_role_all_deletion_requests" on public.deletion_requests for all to service_role using (true) with check (true);

-- device_commands (fuente: 20260801000001_device_commands_queue.sql)
create table if not exists device_commands (
    id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Dispositivo destino (referencia lógica, no FK con ON DELETE CASCADE
    -- para no perder el historial si se elimina el device)
    device_id    TEXT        NOT NULL,

    -- Tipo de comando (conjunto cerrado controlado por el backend)
    type         TEXT        NOT NULL
                 CHECK (type IN ('pause', 'resume', 'set_curfew', 'unlock')),

    -- Parámetros adicionales específicos del tipo (ej. curfew hours)
    params       JSONB       NOT NULL DEFAULT '{}',

    -- Estado del ciclo de vida
    status       TEXT        NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'delivered', 'acked', 'failed', 'expired')),

    -- Quién encoló el comando (padre autenticado)
    created_by   UUID        REFERENCES auth.users(id) ON DELETE SET NULL,

    -- Tiempos
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Cuándo el backend lo incluyó en la respuesta de un heartbeat
    delivered_at TIMESTAMPTZ,
    -- Cuándo el agente confirmó ejecución (exitosa o fallida)
    acked_at     TIMESTAMPTZ,
    -- TTL: si el agente no ackea antes de expires_at, pasa a 'expired'
    expires_at   TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '24 hours'),
    -- Detalle del error si status = 'failed'
    error        TEXT
);
alter table public.device_commands enable row level security;
drop policy if exists "service_role_all_device_commands" on public.device_commands;
create policy "service_role_all_device_commands" on public.device_commands for all to service_role using (true) with check (true);

-- device_unlock_tokens (fuente: 20260802000001_consolidated_schema.sql)
create table if not exists device_unlock_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID REFERENCES devices(id) ON DELETE CASCADE NOT NULL,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
alter table public.device_unlock_tokens enable row level security;
drop policy if exists "service_role_all_device_unlock_tokens" on public.device_unlock_tokens;
create policy "service_role_all_device_unlock_tokens" on public.device_unlock_tokens for all to service_role using (true) with check (true);

-- devices (fuente: 20260802000001_consolidated_schema.sql)
create table if not exists devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Identificación del dispositivo
    device_id VARCHAR(255) NOT NULL UNIQUE,
    device_name VARCHAR(100),
    name TEXT,
    device_type VARCHAR(50),
    status TEXT DEFAULT 'active',
    
    -- Relaciones (familia)
    owner_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    owner_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    child_id UUID REFERENCES children(id) ON DELETE SET NULL,
    
    -- Relaciones (corporativo)
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Seguridad y encriptación
    public_key TEXT,
    device_fingerprint TEXT,
    
    -- Metadata de conexión
    last_seen_at TIMESTAMP WITH TIME ZONE,
    ip_address INET,
    user_agent TEXT,
    
    -- Enforcement status
    enforcement_status TEXT DEFAULT 'pending' CHECK (enforcement_status IN ('pending', 'active', 'disabled', 'error')),
    enforcement_enabled BOOLEAN DEFAULT FALSE,
    last_enforcement_check TIMESTAMP WITH TIME ZONE,
    
    -- Timestamps
    registered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    is_active BOOLEAN DEFAULT TRUE,
    
    CONSTRAINT device_type_valid CHECK (device_type IN ('android', 'ios', 'web', 'desktop', 'windows', 'macos', 'linux'))
);
-- devices existe en prod como VIEW (no tabla): RLS/policies no aplican.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND c.relname = 'devices' AND c.relkind IN ('r','p')) THEN
    EXECUTE 'alter table public.devices enable row level security';
    EXECUTE 'drop policy if exists "service_role_all_devices" on public.devices';
    EXECUTE 'create policy "service_role_all_devices" on public.devices for all to service_role using (true) with check (true)';
  END IF;
END $$;

-- esg_certificates (fuente: 20260927000002_esg_certificates_table.sql)
create table if not exists esg_certificates (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  co2_claimed_g NUMERIC NOT NULL CONSTRAINT co2_positive CHECK (co2_claimed_g >= 0),
  co2_claimed_kg NUMERIC GENERATED ALWAYS AS (co2_claimed_g / 1000.0) STORED,
  region TEXT NOT NULL,
  period TEXT NOT NULL,
  merkle_proof TEXT NOT NULL UNIQUE,
  issued_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  valid_until TIMESTAMP WITH TIME ZONE NOT NULL,
  data_sources JSONB DEFAULT '{}',
  records_sampled INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
alter table public.esg_certificates enable row level security;
drop policy if exists "service_role_all_esg_certificates" on public.esg_certificates;
create policy "service_role_all_esg_certificates" on public.esg_certificates for all to service_role using (true) with check (true);

-- esg_reports (fuente: 20260728000004_esg_reports.sql)
create table if not exists esg_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  total_co2_kg DECIMAL(10,2) DEFAULT 0,
  carbon_credits_generated DECIMAL(10,2) DEFAULT 0,
  report_json JSONB DEFAULT '{}',
  generated_at TIMESTAMPTZ DEFAULT NOW()
);
alter table public.esg_reports enable row level security;
drop policy if exists "service_role_all_esg_reports" on public.esg_reports;
create policy "service_role_all_esg_reports" on public.esg_reports for all to service_role using (true) with check (true);

-- invoices (fuente: 20261003000001_create_invoices_table.sql)
create table if not exists invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    payment_id TEXT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    generated_at TIMESTAMP WITH TIME ZONE,
    pdf_url TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT status_valid CHECK (status IN ('pending', 'generated', 'failed'))
);
alter table public.invoices enable row level security;
drop policy if exists "service_role_all_invoices" on public.invoices;
create policy "service_role_all_invoices" on public.invoices for all to service_role using (true) with check (true);

-- notification_preferences (fuente: 20260802000002_consolidated_schema_part2.sql)
create table if not exists notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    email_enabled BOOLEAN DEFAULT TRUE,
    push_enabled BOOLEAN DEFAULT TRUE,
    sms_enabled BOOLEAN DEFAULT FALSE,
    frequency TEXT DEFAULT 'realtime' CHECK (frequency IN ('realtime', 'daily_digest', 'weekly_digest', 'never')),
    quiet_hours_start TIME,
    quiet_hours_end TIME,
    categories JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
alter table public.notification_preferences enable row level security;
drop policy if exists "service_role_all_notification_preferences" on public.notification_preferences;
create policy "service_role_all_notification_preferences" on public.notification_preferences for all to service_role using (true) with check (true);

-- notifications (fuente: 20260802000002_consolidated_schema_part2.sql)
create table if not exists notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('email', 'push', 'sms', 'in_app')),
    channel TEXT NOT NULL,
    subject TEXT,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'delivered')),
    sent_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
alter table public.notifications enable row level security;
drop policy if exists "service_role_all_notifications" on public.notifications;
create policy "service_role_all_notifications" on public.notifications for all to service_role using (true) with check (true);

-- organization_members (fuente: 20260728000002_organization_members.sql)
create table if not exists organization_members (
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role org_role NOT NULL DEFAULT 'member',
  invited_at TIMESTAMPTZ DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  PRIMARY KEY (org_id, user_id)
);
alter table public.organization_members enable row level security;
drop policy if exists "service_role_all_organization_members" on public.organization_members;
create policy "service_role_all_organization_members" on public.organization_members for all to service_role using (true) with check (true);

-- organization_metrics (fuente: 20260728000003_organization_metrics.sql)
create table if not exists organization_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  co2_kg DECIMAL(10,2) DEFAULT 0,
  screen_time_hours DECIMAL(10,2) DEFAULT 0,
  burnout_risk_score DECIMAL(5,2) CHECK (burnout_risk_score BETWEEN 0 AND 100),
  focus_score DECIMAL(5,2) CHECK (focus_score BETWEEN 0 AND 100),
  active_devices INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(org_id, date)
);
alter table public.organization_metrics enable row level security;
drop policy if exists "service_role_all_organization_metrics" on public.organization_metrics;
create policy "service_role_all_organization_metrics" on public.organization_metrics for all to service_role using (true) with check (true);

-- organizations (fuente: 20260728000001_organizations.sql)
create table if not exists organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'starter', 'enterprise')),
  industry TEXT,
  size INTEGER DEFAULT 0,
  country TEXT,
  timezone TEXT DEFAULT 'America/Montevideo',
  settings JSONB DEFAULT '{}',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
alter table public.organizations enable row level security;
drop policy if exists "service_role_all_organizations" on public.organizations;
create policy "service_role_all_organizations" on public.organizations for all to service_role using (true) with check (true);

-- payment_events (fuente: 20260730000001_payment_events_table.sql)
create table if not exists payment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id TEXT NOT NULL,
    payment_id TEXT,
    external_reference TEXT,
    status TEXT NOT NULL,
    amount DECIMAL(10,2),
    currency VARCHAR(3),
    topic TEXT NOT NULL,
    action TEXT,
    received_at TIMESTAMP WITH TIME ZONE NOT NULL,
    processed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
alter table public.payment_events enable row level security;
drop policy if exists "service_role_all_payment_events" on public.payment_events;
create policy "service_role_all_payment_events" on public.payment_events for all to service_role using (true) with check (true);

-- revenue_events (fuente: 20260902000001_revenue_events.sql)
create table if not exists revenue_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL CHECK (source IN (
    'subscription_family',
    'subscription_enterprise',
    'subscription_school',
    'nft_sale',
    'nft_marketplace_fee',
    'b2b_data_package',
    'carbon_credit',
    'white_label_license',
    'public_api_usage'
  )),
  amount_usd NUMERIC(12, 2) NOT NULL CHECK (amount_usd >= 0),
  amount_bye NUMERIC(18, 6) DEFAULT 0 CHECK (amount_bye >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  event_type TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
alter table public.revenue_events enable row level security;
drop policy if exists "service_role_all_revenue_events" on public.revenue_events;
create policy "service_role_all_revenue_events" on public.revenue_events for all to service_role using (true) with check (true);

-- smart_tv_devices (fuente: 20260824000001_smart_tv_ecosystem.sql)
create table if not exists public.smart_tv_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    device_name TEXT NOT NULL,
    brand TEXT NOT NULL DEFAULT 'Generic', -- Samsung, LG, Sony, AndroidTV, FireTV, AppleTV, Roku
    model TEXT,
    os_type TEXT NOT NULL DEFAULT 'WebPWA', -- Tizen, webOS, AndroidTV, FireOS, tvOS, RokuOS, WebPWA
    ip_address TEXT,
    mac_address TEXT,
    pairing_code TEXT,
    is_paired BOOLEAN DEFAULT false,
    status TEXT NOT NULL DEFAULT 'online', -- online, offline, locked, ambient, curfew
    daily_limit_minutes INTEGER NOT NULL DEFAULT 90,
    bedtime_start TEXT NOT NULL DEFAULT '21:00',
    bedtime_end TEXT NOT NULL DEFAULT '07:00',
    pin_hash TEXT,
    cloud_adapter_type TEXT, -- smartthings, thinq, google_home, direct_lan
    cloud_device_id TEXT,
    cloud_access_token TEXT,
    last_heartbeat TIMESTAMPTZ DEFAULT now(),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
-- smart_tv_devices existe en prod como VIEW (no tabla): RLS/policies no aplican.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND c.relname = 'smart_tv_devices' AND c.relkind IN ('r','p')) THEN
    EXECUTE 'alter table public.smart_tv_devices enable row level security';
    EXECUTE 'drop policy if exists "service_role_all_smart_tv_devices" on public.smart_tv_devices';
    EXECUTE 'create policy "service_role_all_smart_tv_devices" on public.smart_tv_devices for all to service_role using (true) with check (true)';
  END IF;
END $$;

-- staking_positions (fuente: 20260903000002_staking_positions.sql)
create table if not exists staking_positions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  staked_amount  NUMERIC(18,6) NOT NULL CHECK (staked_amount > 0),
  apy_decimal    NUMERIC(6,4) NOT NULL,
  started_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_reward_at TIMESTAMPTZ,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT staking_positions_min_period CHECK (
    last_reward_at IS NULL OR last_reward_at >= started_at + INTERVAL '30 days'
  )
);
alter table public.staking_positions enable row level security;
drop policy if exists "service_role_all_staking_positions" on public.staking_positions;
create policy "service_role_all_staking_positions" on public.staking_positions for all to service_role using (true) with check (true);

-- verifiable_credentials (fuente: 20260922000002_verifiable_credentials.sql)
create table if not exists verifiable_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vc_id TEXT NOT NULL UNIQUE, -- URN UUID format
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  vc_type TEXT NOT NULL, -- 'CarbonCredit', 'ESGCertificate', 'CarbonSavings', etc.
  credential_json JSONB NOT NULL, -- Full W3C VC in JSON format
  issuer_did TEXT NOT NULL, -- DID of the issuer (did:web:byebut.com)
  issuance_date TIMESTAMPTZ NOT NULL,
  expiration_date TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active', -- 'active', 'revoked', 'expired'
  revocation_reason TEXT,
  revocation_date TIMESTAMPTZ,
  merkle_root TEXT, -- Link to CO2 Tracker Merkle certificate
  certificate_id TEXT, -- Link to ESG audit certificate
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
alter table public.verifiable_credentials enable row level security;
drop policy if exists "service_role_all_verifiable_credentials" on public.verifiable_credentials;
create policy "service_role_all_verifiable_credentials" on public.verifiable_credentials for all to service_role using (true) with check (true);

-- webauthn_passkeys (fuente: 20260922000001_webauthn_passkeys.sql)
create table if not exists webauthn_passkeys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  credential_id TEXT NOT NULL UNIQUE,
  public_key TEXT NOT NULL,
  counter BIGINT DEFAULT 0,
  device_name TEXT,
  transports TEXT[], -- 'internal', 'usb', 'nfc', 'ble', 'hybrid'
  backup_eligible BOOLEAN DEFAULT false,
  backup_state BOOLEAN DEFAULT false,
  aaguid TEXT, -- Authenticator Attestation GUID
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);
alter table public.webauthn_passkeys enable row level security;
drop policy if exists "service_role_all_webauthn_passkeys" on public.webauthn_passkeys;
create policy "service_role_all_webauthn_passkeys" on public.webauthn_passkeys for all to service_role using (true) with check (true);

-- wellness_score_weights (fuente: 20260905000001_wellness_score_weights.sql)
create table if not exists wellness_score_weights (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  screen_time             NUMERIC(6,4) NOT NULL DEFAULT 0.35 CHECK (screen_time >= 0 AND screen_time <= 1),
  curfew                  NUMERIC(6,4) NOT NULL DEFAULT 0.30 CHECK (curfew >= 0 AND curfew <= 1),
  app_diversity           NUMERIC(6,4) NOT NULL DEFAULT 0.20 CHECK (app_diversity >= 0 AND app_diversity <= 1),
  co2_reduction           NUMERIC(6,4) NOT NULL DEFAULT 0.15 CHECK (co2_reduction >= 0 AND co2_reduction <= 1),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT wellness_weights_sum_check CHECK (
    ABS((screen_time + curfew + app_diversity + co2_reduction) - 1.0) < 0.001
  )
);
alter table public.wellness_score_weights enable row level security;
drop policy if exists "service_role_all_wellness_score_weights" on public.wellness_score_weights;
create policy "service_role_all_wellness_score_weights" on public.wellness_score_weights for all to service_role using (true) with check (true);


-- ─── Tablas inferidas desde schemas zod / call-sites (sin DDL en historia) ───

-- data_analytics_subscriptions (server/services/dataAnalyticsService.ts zod)
create table if not exists public.data_analytics_subscriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null,
  organization_id uuid,
  service_type text not null check (service_type in ('analytics','benchmarking','insights','api')),
  monthly_fee_usd numeric not null default 0,
  api_calls_included integer not null default 0,
  api_calls_used integer not null default 0,
  overage_per_call_usd numeric not null default 0,
  status text not null default 'pending' check (status in ('pending','active','suspended','cancelled')),
  subscription_start timestamptz not null default now(),
  subscription_end timestamptz,
  auto_renew boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.data_analytics_subscriptions enable row level security;
drop policy if exists "service_role_all_data_analytics_subscriptions" on public.data_analytics_subscriptions;
create policy "service_role_all_data_analytics_subscriptions" on public.data_analytics_subscriptions for all to service_role using (true) with check (true);

-- consulting_projects (server/services/consultingService.ts zod)
create table if not exists public.consulting_projects (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null,
  organization_id uuid,
  project_type text not null check (project_type in ('implementation','optimization','esg','training','retainer')),
  agreed_fee_usd numeric not null default 0,
  estimated_hours numeric not null default 0,
  hourly_rate_usd numeric not null default 0,
  hours_delivered numeric not null default 0,
  hours_remaining numeric not null default 0,
  status text not null default 'pending' check (status in ('pending','in_progress','completed','on_hold','cancelled')),
  start_date date,
  end_date date,
  completion_date date,
  invoice_id uuid,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.consulting_projects enable row level security;
drop policy if exists "service_role_all_consulting_projects" on public.consulting_projects;
create policy "service_role_all_consulting_projects" on public.consulting_projects for all to service_role using (true) with check (true);

-- performance_based_contracts (server/services/performanceBillingService.ts zod)
create table if not exists public.performance_based_contracts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null,
  organization_id uuid,
  segment text not null check (segment in ('casino','government','retail')),
  setup_fee_usd numeric not null default 0,
  monthly_base_usd numeric not null default 0,
  per_unit_usd numeric not null default 0,
  unit_type text not null check (unit_type in ('kwh','ton_co2')),
  baseline_value numeric,
  current_value numeric,
  minimum_savings_pct numeric not null default 0,
  status text not null default 'pending' check (status in ('pending','active','suspended','completed','cancelled')),
  contract_start timestamptz not null default now(),
  contract_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.performance_based_contracts enable row level security;
drop policy if exists "service_role_all_performance_based_contracts" on public.performance_based_contracts;
create policy "service_role_all_performance_based_contracts" on public.performance_based_contracts for all to service_role using (true) with check (true);

-- performance_measurements (mismo servicio zod)
create table if not exists public.performance_measurements (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.performance_based_contracts(id) on delete cascade,
  measurement_date date not null,
  measurement_value numeric not null,
  baseline_value numeric not null,
  savings_value numeric not null,
  calculated_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now()
);
alter table public.performance_measurements enable row level security;
drop policy if exists "service_role_all_performance_measurements" on public.performance_measurements;
create policy "service_role_all_performance_measurements" on public.performance_measurements for all to service_role using (true) with check (true);

-- esg_certifications (server/services/esgCertificationService.ts zod — distinta de esg_certificates)
create table if not exists public.esg_certifications (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null,
  organization_id uuid,
  certification_type text not null check (certification_type in ('basic','premium','enterprise')),
  certification_fee_usd numeric not null default 0,
  annual_savings_usd numeric not null default 0,
  revenue_share_pct numeric not null default 0,
  revenue_share_usd numeric not null default 0,
  issue_date date not null,
  expiry_date date not null,
  status text not null default 'pending' check (status in ('pending','active','suspended','expired','revoked')),
  certificate_url text,
  audit_report_url text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.esg_certifications enable row level security;
drop policy if exists "service_role_all_esg_certifications" on public.esg_certifications;
create policy "service_role_all_esg_certifications" on public.esg_certifications for all to service_role using (true) with check (true);

-- enforcement_schedules (server/routes/schedules.ts insert/select)
create table if not exists public.enforcement_schedules (
  id uuid primary key default gen_random_uuid(),
  child_device_id uuid not null,
  name text not null,
  schedule_type text,
  start_time text,
  end_time text,
  days_of_week jsonb,
  enforcement_action text,
  timezone text default 'America/Argentina/Buenos_Aires',
  exceptions jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.enforcement_schedules enable row level security;
drop policy if exists "service_role_all_enforcement_schedules" on public.enforcement_schedules;
create policy "service_role_all_enforcement_schedules" on public.enforcement_schedules for all to service_role using (true) with check (true);

-- cron_execution_logs (server/cron/supabase-production-tasks.ts)
create table if not exists public.cron_execution_logs (
  id uuid primary key default gen_random_uuid(),
  cron_job_name text not null,
  execution_date timestamptz not null default now(),
  status text,
  details jsonb,
  created_at timestamptz not null default now()
);
alter table public.cron_execution_logs enable row level security;
drop policy if exists "service_role_all_cron_execution_logs" on public.cron_execution_logs;
create policy "service_role_all_cron_execution_logs" on public.cron_execution_logs for all to service_role using (true) with check (true);

-- service_health (server/cron/supabase-production-tasks.ts)
create table if not exists public.service_health (
  id uuid primary key default gen_random_uuid(),
  service_name text not null,
  status text not null,
  last_check timestamptz not null default now(),
  metadata jsonb,
  created_at timestamptz not null default now()
);
alter table public.service_health enable row level security;
drop policy if exists "service_role_all_service_health" on public.service_health;
create policy "service_role_all_service_health" on public.service_health for all to service_role using (true) with check (true);

-- system_errors (server/scripts/geoRoutingCronJob.ts)
create table if not exists public.system_errors (
  id uuid primary key default gen_random_uuid(),
  error_type text,
  error_message text,
  stack_trace text,
  created_at timestamptz not null default now()
);
alter table public.system_errors enable row level security;
drop policy if exists "service_role_all_system_errors" on public.system_errors;
create policy "service_role_all_system_errors" on public.system_errors for all to service_role using (true) with check (true);

-- _temp_execution (sonda de server/scripts/applyPgCronMigrations.ts — solo .select limit 1)
create table if not exists public._temp_execution (
  id bigint generated always as identity primary key,
  note text
);
alter table public._temp_execution enable row level security;
drop policy if exists "service_role_all__temp_execution" on public._temp_execution;
create policy "service_role_all__temp_execution" on public._temp_execution for all to service_role using (true) with check (true);

-- ─── phase3 migrations_root (respaldos consolidados 2026-11-13) ───

-- carbon_credits (fuente: carbon_engine_schema.sql)
create table if not exists carbon_credits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    credit_id VARCHAR(255) UNIQUE NOT NULL,
    organization_id UUID NOT NULL,
    
    -- Carbon metrics
    co2_grams DECIMAL(10,2) NOT NULL,
    co2_tonnes DECIMAL(10,6) NOT NULL,
    energy_saved_kwh DECIMAL(10,2) NOT NULL,
    
    -- Credit lifecycle
    status VARCHAR(50) NOT NULL DEFAULT 'active', -- 'active', 'used', 'expired', 'revoked'
    issued_at TIMESTAMP NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP NOT NULL DEFAULT (NOW() + INTERVAL '1 year'),
    used_at TIMESTAMP,
    
    -- Certification
    certification_id VARCHAR(255),
    certification_level VARCHAR(50), -- 'basic', 'pro', 'enterprise'
    
    -- Verification data
    verification_data JSONB DEFAULT '{}',
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
alter table public.carbon_credits enable row level security;
drop policy if exists "service_role_all_carbon_credits" on public.carbon_credits;
create policy "service_role_all_carbon_credits" on public.carbon_credits for all to service_role using (true) with check (true);

-- dpa_providers (fuente: create_dpa_providers.sql)
create table if not exists dpa_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    provider_type TEXT NOT NULL CHECK (provider_type IN ('database', 'payment', 'email', 'storage', 'cdn', 'analytics')),
    dpa_signed_at TIMESTAMP WITH TIME ZONE,
    dpa_expires_at TIMESTAMP WITH TIME ZONE,
    dpa_version TEXT,
    dpa_document_url TEXT,
    status TEXT NOT NULL DEFAULT 'unsigned' CHECK (status IN ('signed', 'expired', 'unsigned', 'pending_renewal')),
    contact_email TEXT,
    contact_name TEXT,
    last_reviewed_at TIMESTAMP WITH TIME ZONE,
    next_review_date TIMESTAMP WITH TIME ZONE,
    compliance_notes TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
alter table public.dpa_providers enable row level security;
drop policy if exists "service_role_all_dpa_providers" on public.dpa_providers;
create policy "service_role_all_dpa_providers" on public.dpa_providers for all to service_role using (true) with check (true);

-- failover_events (fuente: create_geo_routing_tables.sql)
create table if not exists failover_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_region TEXT NOT NULL,
  to_region TEXT NOT NULL,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('manual', 'automatic', 'health_check')),
  reason TEXT NOT NULL,
  triggered_by TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('initiated', 'success', 'failed')),
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE,
  metadata JSONB
);
alter table public.failover_events enable row level security;
drop policy if exists "service_role_all_failover_events" on public.failover_events;
create policy "service_role_all_failover_events" on public.failover_events for all to service_role using (true) with check (true);

-- regions (fuente: create_geo_routing_tables.sql)
create table if not exists regions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  cdn_endpoint TEXT NOT NULL,
  priority INTEGER NOT NULL CHECK (priority >= 1 AND priority <= 10),
  enabled BOOLEAN NOT NULL DEFAULT true,
  country TEXT NOT NULL,
  city TEXT NOT NULL,
  latitude DECIMAL(9, 6) NOT NULL,
  longitude DECIMAL(9, 6) NOT NULL,
  health_status TEXT NOT NULL DEFAULT 'healthy' CHECK (health_status IN ('healthy', 'degraded', 'down')),
  last_health_check TIMESTAMP WITH TIME ZONE,
  response_time_ms INTEGER,
  uptime_percentage DECIMAL(5, 2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
alter table public.regions enable row level security;
drop policy if exists "service_role_all_regions" on public.regions;
create policy "service_role_all_regions" on public.regions for all to service_role using (true) with check (true);

-- routing_decisions (fuente: create_geo_routing_tables.sql)
create table if not exists routing_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT,
  ip_address TEXT,
  user_country TEXT,
  user_city TEXT,
  user_latitude DECIMAL(9, 6),
  user_longitude DECIMAL(9, 6),
  selected_region_id TEXT NOT NULL REFERENCES regions(id),
  fallback_available BOOLEAN NOT NULL,
  estimated_latency_ms INTEGER,
  reason TEXT,
  actual_latency_ms INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
alter table public.routing_decisions enable row level security;
drop policy if exists "service_role_all_routing_decisions" on public.routing_decisions;
create policy "service_role_all_routing_decisions" on public.routing_decisions for all to service_role using (true) with check (true);

