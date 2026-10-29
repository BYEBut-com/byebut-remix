-- Provider-neutral billing projection and append-only provider event history.
-- Native transaction facts are retained; amount_usd is populated only for USD charges.

ALTER TABLE public.billing_ledger
  ADD COLUMN IF NOT EXISTS amount_native NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS provider_subscription_id TEXT;

UPDATE public.billing_ledger
SET amount_native = amount_usd
WHERE amount_native IS NULL;

UPDATE public.billing_ledger
SET amount_usd = NULL
WHERE upper(currency) <> 'USD';

CREATE OR REPLACE FUNCTION public.normalize_billing_ledger_amounts()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.amount_native IS NULL THEN
    NEW.amount_native := NEW.amount_usd;
  END IF;

  IF NEW.amount_native IS NULL THEN
    RAISE EXCEPTION 'billing ledger requires a native provider amount';
  END IF;

  IF upper(NEW.currency) <> 'USD' THEN
    NEW.amount_usd := NULL;
  ELSIF NEW.amount_usd IS NULL THEN
    NEW.amount_usd := NEW.amount_native;
  ELSIF NEW.amount_usd <> NEW.amount_native THEN
    RAISE EXCEPTION 'USD billing amount must match the provider transaction amount';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS normalize_billing_ledger_amounts_trigger
  ON public.billing_ledger;
CREATE TRIGGER normalize_billing_ledger_amounts_trigger
  BEFORE INSERT OR UPDATE OF amount_native, amount_usd, currency
  ON public.billing_ledger
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_billing_ledger_amounts();

ALTER TABLE public.billing_ledger
  ALTER COLUMN amount_native SET NOT NULL,
  ALTER COLUMN amount_usd DROP NOT NULL,
  ALTER COLUMN billing_cycle DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'billing_ledger_usd_amount_matches_native'
      AND conrelid = 'public.billing_ledger'::regclass
  ) THEN
    ALTER TABLE public.billing_ledger
      ADD CONSTRAINT billing_ledger_usd_amount_matches_native
      CHECK (amount_usd IS NULL OR (upper(currency) = 'USD' AND amount_usd = amount_native));
  END IF;
END;
$$;

COMMENT ON TABLE public.billing_ledger IS
  'Current-state projection of provider-backed billing transactions. Immutable provider transitions are retained in billing_provider_events.';
COMMENT ON COLUMN public.billing_ledger.amount_native IS
  'Amount and currency returned by the payment provider for this transaction.';
COMMENT ON COLUMN public.billing_ledger.amount_usd IS
  'Verified USD transaction amount; NULL when the provider transaction was not charged in USD.';
COMMENT ON COLUMN public.billing_ledger.billing_cycle IS
  'Provider-confirmed recurring interval; NULL when the interval cannot be verified.';

CREATE TABLE IF NOT EXISTS public.billing_provider_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL CHECK (provider IN ('mercadopago', 'stripe', 'manual')),
  provider_event_id TEXT NOT NULL,
  provider_reference_id TEXT NOT NULL,
  provider_subscription_id TEXT,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'pending', 'approved', 'paid', 'active', 'rejected', 'refunded', 'cancelled', 'expired'
  )),
  amount_native NUMERIC(12, 2) NOT NULL CHECK (amount_native >= 0),
  currency TEXT NOT NULL CHECK (char_length(currency) = 3),
  occurred_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_event_id)
);

CREATE INDEX IF NOT EXISTS billing_provider_events_reference_idx
  ON public.billing_provider_events(provider, provider_reference_id, recorded_at DESC);

ALTER TABLE public.billing_provider_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS billing_provider_events_insert_service_role_only
  ON public.billing_provider_events;
CREATE POLICY billing_provider_events_insert_service_role_only
  ON public.billing_provider_events
  FOR INSERT
  TO service_role
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS billing_provider_events_select_admin_only
  ON public.billing_provider_events;
CREATE POLICY billing_provider_events_select_admin_only
  ON public.billing_provider_events
  FOR SELECT
  TO authenticated
  USING (((SELECT auth.jwt()) ->> 'role') = 'admin');

DROP POLICY IF EXISTS billing_provider_events_no_update
  ON public.billing_provider_events;
CREATE POLICY billing_provider_events_no_update
  ON public.billing_provider_events
  FOR UPDATE
  TO PUBLIC
  USING (FALSE);

DROP POLICY IF EXISTS billing_provider_events_no_delete
  ON public.billing_provider_events;
CREATE POLICY billing_provider_events_no_delete
  ON public.billing_provider_events
  FOR DELETE
  TO PUBLIC
  USING (FALSE);

REVOKE ALL ON public.billing_provider_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.billing_provider_events TO authenticated;
GRANT SELECT, INSERT ON public.billing_provider_events TO service_role;

COMMENT ON TABLE public.billing_provider_events IS
  'Append-only normalized history of provider billing events; unique provider event IDs make ingestion idempotent.';
