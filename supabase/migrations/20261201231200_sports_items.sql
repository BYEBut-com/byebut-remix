-- Sports Hub items table
CREATE TABLE IF NOT EXISTS sports_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT DEFAULT 'activo' CHECK (status IN ('activo', 'pausado', 'finalizado')),
  engagement INTEGER DEFAULT 0,
  revenue DECIMAL(12,2) DEFAULT 0,
  data JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sports_items_org_id ON sports_items(org_id);
CREATE INDEX IF NOT EXISTS idx_sports_items_status ON sports_items(status);
CREATE INDEX IF NOT EXISTS idx_sports_items_created_at ON sports_items(created_at DESC);

ALTER TABLE sports_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their org items" ON sports_items
  FOR SELECT TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can insert their org items" ON sports_items
  FOR INSERT TO authenticated WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can update their org items" ON sports_items
  FOR UPDATE TO authenticated
  USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ))
  WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can delete their org items" ON sports_items
  FOR DELETE TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));
