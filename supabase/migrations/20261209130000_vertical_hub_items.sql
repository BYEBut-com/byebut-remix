-- Vertical Hub items — backend genérico para los verticales Tier-B
-- (TierBHubDashboard en landing-next). Una tabla con columna `vertical`
-- en vez de N tablas clonadas: mismo contrato, una sola policy set.
CREATE TABLE IF NOT EXISTS vertical_hub_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vertical TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT,
  status TEXT DEFAULT 'active',
  value NUMERIC,
  description TEXT,
  data JSONB DEFAULT '{}',
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vertical_hub_items_org_vertical
  ON vertical_hub_items(org_id, vertical);
CREATE INDEX IF NOT EXISTS idx_vertical_hub_items_created_at
  ON vertical_hub_items(created_at DESC);

ALTER TABLE vertical_hub_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their org vertical hub items" ON vertical_hub_items
  FOR SELECT TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can insert their org vertical hub items" ON vertical_hub_items
  FOR INSERT TO authenticated WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can update their org vertical hub items" ON vertical_hub_items
  FOR UPDATE TO authenticated
  USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ))
  WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can delete their org vertical hub items" ON vertical_hub_items
  FOR DELETE TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));
