-- Manufacturing Hub items table
CREATE TABLE IF NOT EXISTS manufacturing_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  data JSONB DEFAULT '{}',
  status TEXT DEFAULT 'active',
  revenue DECIMAL(10,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_manufacturing_items_org_id ON manufacturing_items(org_id);
CREATE INDEX IF NOT EXISTS idx_manufacturing_items_created_at ON manufacturing_items(created_at DESC);

ALTER TABLE manufacturing_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their org items" ON manufacturing_items
  FOR SELECT TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can insert their org items" ON manufacturing_items
  FOR INSERT TO authenticated WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can update their org items" ON manufacturing_items
  FOR UPDATE TO authenticated
  USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ))
  WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can delete their org items" ON manufacturing_items
  FOR DELETE TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));
