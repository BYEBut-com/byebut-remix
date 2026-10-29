-- Reconcile server subscription consumers with the already-deployed schema.
-- This does not activate a provider, grant a plan, or record revenue.

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID,
  billing_model TEXT NOT NULL DEFAULT 'freemium',
  plan_type TEXT NOT NULL DEFAULT 'free',
  billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  status TEXT NOT NULL DEFAULT 'trial',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  trial_start_date TIMESTAMPTZ,
  trial_end_date TIMESTAMPTZ,
  trial_ends_at TIMESTAMPTZ,
  current_period_ends_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  payment_provider TEXT,
  payment_method TEXT,
  external_subscription_id TEXT,
  external_customer_id TEXT,
  external_reference TEXT,
  mercado_pago_id TEXT,
  mp_payment_id TEXT,
  mp_preapproval_id TEXT,
  stripe_session_id TEXT,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  amount NUMERIC(12, 2),
  currency TEXT,
  payer_email TEXT,
  activated_at TIMESTAMPTZ,
  max_devices INTEGER NOT NULL DEFAULT 5,
  device_count INTEGER NOT NULL DEFAULT 0,
  country TEXT,
  auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
  performance_contract_id UUID,
  esg_certification_id UUID,
  data_subscription_id UUID,
  consulting_project_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS organization_id UUID,
  ADD COLUMN IF NOT EXISTS billing_model TEXT NOT NULL DEFAULT 'freemium',
  ADD COLUMN IF NOT EXISTS billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS trial_start_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_end_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS device_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS country TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS mercado_pago_id TEXT,
  ADD COLUMN IF NOT EXISTS mp_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS mp_preapproval_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_session_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS amount NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS currency TEXT,
  ADD COLUMN IF NOT EXISTS payer_email TEXT,
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS performance_contract_id UUID,
  ADD COLUMN IF NOT EXISTS esg_certification_id UUID,
  ADD COLUMN IF NOT EXISTS data_subscription_id UUID,
  ADD COLUMN IF NOT EXISTS consulting_project_id UUID,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS max_devices INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS external_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS external_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS external_reference TEXT,
  ADD COLUMN IF NOT EXISTS payment_provider TEXT,
  ADD COLUMN IF NOT EXISTS plan_type TEXT NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'trial',
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS current_period_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.subscriptions
  ALTER COLUMN user_id DROP NOT NULL;

DO $$
DECLARE
  constraint_record RECORD;
BEGIN
  FOR constraint_record IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.subscriptions'::regclass
      AND contype = 'c'
      AND (
        pg_get_constraintdef(oid) ILIKE '%plan_type%'
        OR pg_get_constraintdef(oid) ILIKE '%status%'
      )
  LOOP
    EXECUTE format(
      'ALTER TABLE public.subscriptions DROP CONSTRAINT %I',
      constraint_record.conname
    );
  END LOOP;
END
$$;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_plan_type_contract_check
    CHECK (plan_type IN (
      'free',
      'family',
      'family-monthly',
      'family-9.99',
      'family-14.99',
      'enterprise',
      'school',
      'performance',
      'esg',
      'data_analytics',
      'consulting',
      'trial-7',
      'trial-30'
    )),
  ADD CONSTRAINT subscriptions_status_contract_check
    CHECK (status IN (
      'active',
      'pending',
      'pending_cancellation',
      'cancelled',
      'canceled',
      'expired',
      'trial',
      'rejected',
      'past_due',
      'failed',
      'paused'
    ));

DO $$
BEGIN
  IF EXISTS (
    SELECT external_reference
    FROM public.subscriptions
    WHERE external_reference IS NOT NULL
    GROUP BY external_reference
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot create subscriptions external-reference uniqueness: duplicate values must be reconciled first';
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_external_reference_uidx
  ON public.subscriptions(external_reference);
CREATE INDEX IF NOT EXISTS subscriptions_status_period_idx
  ON public.subscriptions(status, current_period_ends_at);
CREATE INDEX IF NOT EXISTS subscriptions_trial_end_idx
  ON public.subscriptions(trial_end_date)
  WHERE trial_end_date IS NOT NULL;
CREATE INDEX IF NOT EXISTS subscriptions_payment_provider_reference_idx
  ON public.subscriptions(payment_provider, external_subscription_id)
  WHERE external_subscription_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.subscription_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  plan_from TEXT,
  plan_to TEXT,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.subscription_events
  ADD COLUMN IF NOT EXISTS plan_from TEXT,
  ADD COLUMN IF NOT EXISTS plan_to TEXT,
  ADD COLUMN IF NOT EXISTS reason TEXT,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
DECLARE
  constraint_record RECORD;
BEGIN
  FOR constraint_record IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.subscription_events'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%event_type%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.subscription_events DROP CONSTRAINT %I',
      constraint_record.conname
    );
  END LOOP;
END
$$;

ALTER TABLE public.subscription_events
  ADD CONSTRAINT subscription_events_event_type_contract_check
  CHECK (event_type IN (
    'created',
    'upgraded',
    'downgraded',
    'cancelled',
    'renewed',
    'trial_started',
    'trial_expiring',
    'reactivation'
  ));

CREATE INDEX IF NOT EXISTS idx_subscription_events_user_created
  ON public.subscription_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS subscription_events_subscription_created_idx
  ON public.subscription_events(subscription_id, created_at DESC);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own subscription" ON public.subscriptions;
DROP POLICY IF EXISTS subscriptions_owner_select ON public.subscriptions;
DROP POLICY IF EXISTS "Service role full access subscriptions" ON public.subscriptions;
DROP POLICY IF EXISTS subscriptions_service_role_all ON public.subscriptions;
CREATE POLICY subscriptions_owner_select
  ON public.subscriptions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);
CREATE POLICY subscriptions_service_role_all
  ON public.subscriptions
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Users can view their own subscription events"
  ON public.subscription_events;
DROP POLICY IF EXISTS "Users can insert their own subscription events"
  ON public.subscription_events;
DROP POLICY IF EXISTS "Users can update their own subscription events"
  ON public.subscription_events;
DROP POLICY IF EXISTS "Users can delete their own subscription events"
  ON public.subscription_events;
DROP POLICY IF EXISTS subscription_events_owner_select ON public.subscription_events;
DROP POLICY IF EXISTS "Service role has full access to subscription_events"
  ON public.subscription_events;
DROP POLICY IF EXISTS subscription_events_service_role_insert
  ON public.subscription_events;
CREATE POLICY subscription_events_owner_select
  ON public.subscription_events
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);
CREATE POLICY subscription_events_service_role_insert
  ON public.subscription_events
  FOR INSERT
  TO service_role
  WITH CHECK (TRUE);

REVOKE ALL ON public.subscriptions, public.subscription_events FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON public.subscriptions, public.subscription_events
  FROM authenticated;
GRANT SELECT ON public.subscriptions, public.subscription_events TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
GRANT SELECT, INSERT ON public.subscription_events TO service_role;

COMMENT ON TABLE public.subscriptions IS
  'Provider-linked subscription state. Unlinked provider checkouts do not grant account access; trusted server services write authorization and plan changes.';
COMMENT ON TABLE public.subscription_events IS
  'Append-only subscription lifecycle events written by trusted server services.';
