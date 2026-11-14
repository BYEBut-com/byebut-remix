-- =====================================================
-- ÍNDICES FALTANTES PARA CLAVES FORÁNEAS
-- Optimización de rendimiento según Database Advisors de Supabase
-- =====================================================

-- Índices para claves foráneas sin índice en 001_initial_schema.sql
create index audit_log_device_id_idx on audit_log(device_id);

-- Índices para claves foráneas sin índice en 003_simulator_tables.sql
create index family_messages_recipient_id_idx on family_messages(recipient_id);

-- Índices para claves foráneas sin índice en 004_main_tables.sql
create index organizations_created_by_idx on organizations(created_by);

-- Índices para claves foráneas sin índice en 005_additional_tables.sql
create index invitations_invited_by_idx on invitations(invited_by);
create index device_groups_parent_id_idx on device_groups(parent_id);
