-- Crear función exec_sql para ejecutar SQL arbitrario
-- Esta función permite ejecutar SQL desde el cliente Supabase JS

CREATE OR REPLACE FUNCTION exec_sql(sql TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  EXECUTE sql;
END;
$$;

-- Grant execute a authenticated users
GRANT EXECUTE ON FUNCTION exec_sql TO authenticated;
GRANT EXECUTE ON FUNCTION exec_sql TO service_role;

COMMENT ON FUNCTION exec_sql IS 'Función para ejecutar SQL arbitrario (usar con cuidado)';
