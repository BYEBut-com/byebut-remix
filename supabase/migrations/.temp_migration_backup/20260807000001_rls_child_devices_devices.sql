-- =============================================================================
-- MIGRACIÓN: RLS real para child_devices y devices
-- Fecha: 2026-08-07
-- Objetivo: mover el aislamiento tenant/parent al motor de DB, no solo a guards
-- de aplicación.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- child_devices
-- -----------------------------------------------------------------------------

ALTER TABLE public.child_devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parents can view own child devices" ON public.child_devices;
CREATE POLICY "Parents can view own child devices"
  ON public.child_devices
  FOR SELECT
  USING (parent_user_id = auth.uid());

DROP POLICY IF EXISTS "Parents can create own child devices" ON public.child_devices;
CREATE POLICY "Parents can create own child devices"
  ON public.child_devices
  FOR INSERT
  WITH CHECK (parent_user_id = auth.uid());

DROP POLICY IF EXISTS "Parents can update own child devices" ON public.child_devices;
CREATE POLICY "Parents can update own child devices"
  ON public.child_devices
  FOR UPDATE
  USING (parent_user_id = auth.uid())
  WITH CHECK (parent_user_id = auth.uid());

DROP POLICY IF EXISTS "Parents can delete own child devices" ON public.child_devices;
CREATE POLICY "Parents can delete own child devices"
  ON public.child_devices
  FOR DELETE
  USING (parent_user_id = auth.uid());

COMMENT ON TABLE public.child_devices IS
  'Child device registry. RLS restricts rows to the authenticated parent.';

-- -----------------------------------------------------------------------------
-- devices
-- -----------------------------------------------------------------------------

ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners and org members can view devices" ON public.devices;
CREATE POLICY "Owners and org members can view devices"
  ON public.devices
  FOR SELECT
  USING (
    owner_user_id = auth.uid()
    OR owner_id = auth.uid()
    OR (
      organization_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.organization_members om
        WHERE om.organization_id = public.devices.organization_id
          AND om.user_id = auth.uid()
          AND om.role IN ('owner', 'admin', 'member')
      )
    )
  );

DROP POLICY IF EXISTS "Owners and org admins can create devices" ON public.devices;
CREATE POLICY "Owners and org admins can create devices"
  ON public.devices
  FOR INSERT
  WITH CHECK (
    owner_user_id = auth.uid()
    OR owner_id = auth.uid()
    OR (
      organization_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.organization_members om
        WHERE om.organization_id = public.devices.organization_id
          AND om.user_id = auth.uid()
          AND om.role IN ('owner', 'admin')
      )
    )
  );

DROP POLICY IF EXISTS "Owners and org admins can update devices" ON public.devices;
CREATE POLICY "Owners and org admins can update devices"
  ON public.devices
  FOR UPDATE
  USING (
    owner_user_id = auth.uid()
    OR owner_id = auth.uid()
    OR (
      organization_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.organization_members om
        WHERE om.organization_id = public.devices.organization_id
          AND om.user_id = auth.uid()
          AND om.role IN ('owner', 'admin')
      )
    )
  )
  WITH CHECK (
    owner_user_id = auth.uid()
    OR owner_id = auth.uid()
    OR (
      organization_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.organization_members om
        WHERE om.organization_id = public.devices.organization_id
          AND om.user_id = auth.uid()
          AND om.role IN ('owner', 'admin')
      )
    )
  );

DROP POLICY IF EXISTS "Owners and org admins can delete devices" ON public.devices;
CREATE POLICY "Owners and org admins can delete devices"
  ON public.devices
  FOR DELETE
  USING (
    owner_user_id = auth.uid()
    OR owner_id = auth.uid()
    OR (
      organization_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.organization_members om
        WHERE om.organization_id = public.devices.organization_id
          AND om.user_id = auth.uid()
          AND om.role IN ('owner', 'admin')
      )
    )
  );

COMMENT ON TABLE public.devices IS
  'Family and enterprise devices. RLS restricts rows to the owning parent or organization members.';
