ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS mp_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS amount NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS currency VARCHAR(3),
  ADD COLUMN IF NOT EXISTS payer_email TEXT,
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;

ALTER TABLE public.subscriptions
  DROP CONSTRAINT IF EXISTS status_valid;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT status_valid
  CHECK (status IN (
    'trial',
    'active',
    'cancelled',
    'canceled',
    'expired',
    'pending',
    'paused',
    'failed',
    'past_due'
  ));