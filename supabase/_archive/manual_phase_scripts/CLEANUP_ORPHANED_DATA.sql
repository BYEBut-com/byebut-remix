-- =============================================================================
-- CLEANUP ORPHANED DATA - Antes de ejecutar FK constraints
-- =============================================================================
-- Este script limpia datos huérfanos que causarán errores en FASE 3 (Foreign Keys)
-- =============================================================================

-- Buscar datos huérfanos en esg_scores
SELECT 'Orphaned esg_scores' as table_name, COUNT(*) as count
FROM esg_scores
WHERE organization_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en esg_scores
DELETE FROM esg_scores
WHERE organization_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL);

-- Buscar datos huérfanos en organization_metrics
SELECT 'Orphaned organization_metrics' as table_name, COUNT(*) as count
FROM organization_metrics
WHERE org_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en organization_metrics
DELETE FROM organization_metrics
WHERE org_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL);

-- Buscar datos huérfanos en devices
SELECT 'Orphaned devices (owner_id)' as table_name, COUNT(*) as count
FROM devices
WHERE owner_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en devices (owner_id)
DELETE FROM devices
WHERE owner_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Buscar datos huérfanos en devices (organization_id)
SELECT 'Orphaned devices (organization_id)' as table_name, COUNT(*) as count
FROM devices
WHERE organization_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL)
  AND organization_id IS NOT NULL;

-- Limpiar datos huérfanos en devices (organization_id)
DELETE FROM devices
WHERE organization_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL)
  AND organization_id IS NOT NULL;

-- Buscar datos huérfanos en children
SELECT 'Orphaned children' as table_name, COUNT(*) as count
FROM children
WHERE parent_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en children
DELETE FROM children
WHERE parent_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Buscar datos huérfanos en relay_sessions
SELECT 'Orphaned relay_sessions' as table_name, COUNT(*) as count
FROM relay_sessions
WHERE owner_user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en relay_sessions
DELETE FROM relay_sessions
WHERE owner_user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Buscar datos huérfanos en subscriptions
SELECT 'Orphaned subscriptions' as table_name, COUNT(*) as count
FROM subscriptions
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en subscriptions
DELETE FROM subscriptions
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Buscar datos huérfanos en curfew_configs (user_id)
SELECT 'Orphaned curfew_configs (user_id)' as table_name, COUNT(*) as count
FROM curfew_configs
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en curfew_configs (user_id)
DELETE FROM curfew_configs
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Buscar datos huérfanos en curfew_configs (device_id)
SELECT 'Orphaned curfew_configs (device_id)' as table_name, COUNT(*) as count
FROM curfew_configs
WHERE device_id NOT IN (SELECT id FROM devices WHERE id IS NOT NULL)
  AND device_id IS NOT NULL;

-- Limpiar datos huérfanos en curfew_configs (device_id)
DELETE FROM curfew_configs
WHERE device_id NOT IN (SELECT id FROM devices WHERE id IS NOT NULL)
  AND device_id IS NOT NULL;

-- Buscar datos huérfanos en rules (owner_id)
SELECT 'Orphaned rules (owner_id)' as table_name, COUNT(*) as count
FROM rules
WHERE owner_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en rules (owner_id)
DELETE FROM rules
WHERE owner_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Buscar datos huérfanos en rules (organization_id)
SELECT 'Orphaned rules (organization_id)' as table_name, COUNT(*) as count
FROM rules
WHERE organization_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL)
  AND organization_id IS NOT NULL;

-- Limpiar datos huérfanos en rules (organization_id)
DELETE FROM rules
WHERE organization_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL)
  AND organization_id IS NOT NULL;

-- Buscar datos huérfanos en organizations (owner_user_id)
SELECT 'Orphaned organizations (owner_user_id)' as table_name, COUNT(*) as count
FROM organizations
WHERE owner_user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL)
  AND owner_user_id IS NOT NULL;

-- Limpiar datos huérfanos en organizations (owner_user_id)
DELETE FROM organizations
WHERE owner_user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL)
  AND owner_user_id IS NOT NULL;

-- Buscar datos huérfanos en organizations (created_by)
SELECT 'Orphaned organizations (created_by)' as table_name, COUNT(*) as count
FROM organizations
WHERE created_by NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL)
  AND created_by IS NOT NULL;

-- Limpiar datos huérfanos en organizations (created_by)
DELETE FROM organizations
WHERE created_by NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL)
  AND created_by IS NOT NULL;

-- Buscar datos huérfanos en organization_members
SELECT 'Orphaned organization_members (user_id)' as table_name, COUNT(*) as count
FROM organization_members
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en organization_members (user_id)
DELETE FROM organization_members
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Buscar datos huérfanos en organization_members (org_id)
SELECT 'Orphaned organization_members (org_id)' as table_name, COUNT(*) as count
FROM organization_members
WHERE org_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en organization_members (org_id)
DELETE FROM organization_members
WHERE org_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL);

-- Buscar datos huérfanos en alerts (device_id)
SELECT 'Orphaned alerts (device_id)' as table_name, COUNT(*) as count
FROM alerts
WHERE device_id NOT IN (SELECT id FROM devices WHERE id IS NOT NULL)
  AND device_id IS NOT NULL;

-- Limpiar datos huérfanos en alerts (device_id)
DELETE FROM alerts
WHERE device_id NOT IN (SELECT id FROM devices WHERE id IS NOT NULL)
  AND device_id IS NOT NULL;

-- Buscar datos huérfanos en alerts (organization_id)
SELECT 'Orphaned alerts (organization_id)' as table_name, COUNT(*) as count
FROM alerts
WHERE organization_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL)
  AND organization_id IS NOT NULL;

-- Limpiar datos huérfanos en alerts (organization_id)
DELETE FROM alerts
WHERE organization_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL)
  AND organization_id IS NOT NULL;

-- Buscar datos huérfanos en alerts (parent_id)
SELECT 'Orphaned alerts (parent_id)' as table_name, COUNT(*) as count
FROM alerts
WHERE parent_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL)
  AND parent_id IS NOT NULL;

-- Limpiar datos huérfanos en alerts (parent_id)
DELETE FROM alerts
WHERE parent_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL)
  AND parent_id IS NOT NULL;

-- Buscar datos huérfanos en xp_transactions
SELECT 'Orphaned xp_transactions' as table_name, COUNT(*) as count
FROM xp_transactions
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en xp_transactions
DELETE FROM xp_transactions
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Buscar datos huérfanos en family_challenges
SELECT 'Orphaned family_challenges' as table_name, COUNT(*) as count
FROM family_challenges
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en family_challenges
DELETE FROM family_challenges
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Buscar datos huérfanos en kid_habits
SELECT 'Orphaned kid_habits' as table_name, COUNT(*) as count
FROM kid_habits
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en kid_habits
DELETE FROM kid_habits
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Buscar datos huérfanos en notifications
SELECT 'Orphaned notifications' as table_name, COUNT(*) as count
FROM notifications
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en notifications
DELETE FROM notifications
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Buscar datos huérfanos en analytics_reports (created_by)
SELECT 'Orphaned analytics_reports (created_by)' as table_name, COUNT(*) as count
FROM analytics_reports
WHERE created_by NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL)
  AND created_by IS NOT NULL;

-- Limpiar datos huérfanos en analytics_reports (created_by)
DELETE FROM analytics_reports
WHERE created_by NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL)
  AND created_by IS NOT NULL;

-- Buscar datos huérfanos en analytics_reports (organization_id)
SELECT 'Orphaned analytics_reports (organization_id)' as table_name, COUNT(*) as count
FROM analytics_reports
WHERE organization_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL)
  AND organization_id IS NOT NULL;

-- Limpiar datos huérfanos en analytics_reports (organization_id)
DELETE FROM analytics_reports
WHERE organization_id NOT IN (SELECT id FROM organizations WHERE id IS NOT NULL)
  AND organization_id IS NOT NULL;

-- Buscar datos huérfanos en experiment_assignments
SELECT 'Orphaned experiment_assignments' as table_name, COUNT(*) as count
FROM experiment_assignments
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

-- Limpiar datos huérfanos en experiment_assignments
DELETE FROM experiment_assignments
WHERE user_id NOT IN (SELECT id FROM profiles WHERE id IS NOT NULL);

SELECT '✅ Cleanup completed' as status;
