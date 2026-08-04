-- 034_create_organization_function.sql
-- Función para crear organización y asignar al usuario como owner automáticamente
-- Datos 100% reales – sin mocks – multi-tenant

CREATE OR REPLACE FUNCTION create_organization_with_owner(
  p_name TEXT,
  p_slug TEXT,
  p_plan_tier TEXT DEFAULT 'free',
  p_industry TEXT DEFAULT NULL,
  p_size INTEGER DEFAULT 0,
  p_country TEXT DEFAULT NULL,
  p_timezone TEXT DEFAULT 'America/Montevideo',
  p_settings JSONB DEFAULT '{}'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
BEGIN
  -- Validar que el slug no exista
  IF EXISTS (SELECT 1 FROM organizations WHERE slug = p_slug) THEN
    RAISE EXCEPTION 'Slug ya existe: %', p_slug;
  END IF;

  -- Crear organización
  INSERT INTO organizations (name, slug, plan_tier, industry, size, country, timezone, settings)
  VALUES (p_name, p_slug, p_plan_tier, p_industry, p_size, p_country, p_timezone, p_settings)
  RETURNING id INTO v_org_id;
  
  -- Agregar al usuario actual como owner
  INSERT INTO organization_members (org_id, user_id, role, accepted_at)
  VALUES (v_org_id, auth.uid(), 'owner', NOW());
  
  RETURN v_org_id;
END;
$$;

-- Grant execute a authenticated users
GRANT EXECUTE ON FUNCTION create_organization_with_owner TO authenticated;

COMMENT ON FUNCTION create_organization_with_owner IS 'Crea organización y asigna al usuario actual como owner';
