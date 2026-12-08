-- Authenticated clients must not be able to fabricate proof-of-play records.
-- Trusted server-side writers use the service_role, which bypasses RLS.
DROP POLICY IF EXISTS "Device agent can insert impressions" ON public.ad_impressions;

CREATE OR REPLACE FUNCTION public.attest_ad_impression(impression_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    tx_hash TEXT;
BEGIN
    SELECT encode(
        digest(
            id::text || campaign_id::text || creative_id::text ||
            device_id::text || started_at::text || ended_at::text ||
            watch_time_seconds::text || watts_consumed::text || co2_grams::text
        ),
        'hex'
    ) INTO tx_hash
    FROM public.ad_impressions
    WHERE id = impression_id;

    UPDATE public.ad_impressions
    SET blockchain_tx_hash = tx_hash,
        verified_at = NOW()
    WHERE id = impression_id;

    RETURN tx_hash;
END;
$$;

REVOKE ALL ON FUNCTION public.attest_ad_impression(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attest_ad_impression(UUID) TO service_role;