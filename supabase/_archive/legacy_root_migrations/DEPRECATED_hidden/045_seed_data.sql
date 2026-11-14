-- 045_seed_data.sql
-- Seed data inicial para desarrollo y testing

-- Crear perfiles para usuarios existentes en auth.users
INSERT INTO profiles (id, email, display_name, full_name, user_type, timezone, language, is_active, created_at, updated_at)
SELECT 
    id,
    email,
    COALESCE(raw_user_meta_data->>'displayName', raw_user_meta_data->>'full_name', split_part(email, '@', 1)),
    COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'displayName', split_part(email, '@', 1)),
    COALESCE(raw_user_meta_data->>'user_type', 'family'),
    'UTC',
    'es',
    true,
    created_at,
    now()
FROM auth.users
WHERE NOT EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.users.id);

-- Comentarios en tablas
COMMENT ON TABLE profiles IS 'Perfiles de usuarios - datos extendidos de auth.users';
COMMENT ON TABLE devices IS 'Dispositivos registrados en el sistema';
COMMENT ON TABLE children IS 'Hijos/usuarios menores con control parental';
COMMENT ON TABLE organizations IS 'Organizaciones enterprise B2B/B2G';
COMMENT ON TABLE organization_members IS 'Miembros de organizaciones';
COMMENT ON TABLE organization_metrics IS 'Métricas ESG de organizaciones';
COMMENT ON TABLE esg_reports IS 'Reportes de sostenibilidad ESG';
COMMENT ON TABLE curfew_configs IS 'Configuraciones de horarios de restricción';
COMMENT ON TABLE xp_transactions IS 'Transacciones de puntos XP';
COMMENT ON TABLE device_groups IS 'Grupos de dispositivos';
COMMENT ON TABLE rules IS 'Reglas de enforcement';
