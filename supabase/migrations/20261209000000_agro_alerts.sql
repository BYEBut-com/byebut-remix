CREATE TABLE IF NOT EXISTS agro_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    field_id UUID REFERENCES agro_fields(id) ON DELETE SET NULL,
    kind TEXT NOT NULL CHECK (kind IN ('water_stress', 'frost_risk', 'price_spike', 'sensor_anomaly', 'sensor_stale', 'market_move')),
    severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
    title TEXT NOT NULL,
    detail TEXT NOT NULL,
    data JSONB DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
    dedupe_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    acknowledged_at TIMESTAMPTZ,
    acknowledged_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_agro_alerts_org_status ON agro_alerts(org_id, status);
CREATE INDEX IF NOT EXISTS idx_agro_alerts_org_created ON agro_alerts(org_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_agro_alerts_unique_open
    ON agro_alerts(org_id, dedupe_key)
    WHERE status = 'open';

ALTER TABLE agro_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "agro_alerts_select_policy" ON agro_alerts
    FOR SELECT
    USING (
        org_id IN (
            SELECT organization_id
            FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "agro_alerts_insert_policy" ON agro_alerts
    FOR INSERT
    WITH CHECK (
        org_id IN (
            SELECT organization_id
            FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "agro_alerts_update_policy" ON agro_alerts
    FOR UPDATE
    USING (
        org_id IN (
            SELECT organization_id
            FROM organization_members
            WHERE user_id = auth.uid()
        )
    )
    WITH CHECK (
        org_id IN (
            SELECT organization_id
            FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "agro_alerts_delete_policy" ON agro_alerts
    FOR DELETE
    USING (
        org_id IN (
            SELECT organization_id
            FROM organization_members
            WHERE user_id = auth.uid()
        )
    );