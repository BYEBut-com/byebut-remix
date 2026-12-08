CREATE TABLE IF NOT EXISTS public.revenue_conversion_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL CHECK (provider = 'mercadopago'),
  provider_payment_id TEXT NOT NULL UNIQUE,
  external_reference TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type = 'first_paid_conversion'),
  plan_id TEXT NOT NULL,
  billing_cycle TEXT CHECK (billing_cycle IN ('monthly', 'annual')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  currency VARCHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT revenue_conversion_events_reference_event_key
    UNIQUE (external_reference, event_type)
);

CREATE INDEX IF NOT EXISTS revenue_conversion_events_occurred_at_idx
  ON public.revenue_conversion_events (occurred_at DESC);

ALTER TABLE public.revenue_conversion_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.revenue_conversion_events FROM anon, authenticated;
GRANT ALL ON public.revenue_conversion_events TO service_role;
