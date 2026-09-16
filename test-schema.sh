#!/bin/bash
# Schema validation tests (executed in Supabase terminal)

echo "=== SCHEMA INTEGRITY CHECKS ==="
echo ""
echo "[1] Verificando tabla devices_unified..."
psql $DATABASE_URL -c "
SELECT 
  column_name, 
  data_type, 
  is_nullable, 
  column_default
FROM information_schema.columns 
WHERE table_name = 'devices_unified'
ORDER BY ordinal_position
LIMIT 10;"

echo ""
echo "[2] Verificando constraintes y PKs..."
psql $DATABASE_URL -c "
SELECT 
  constraint_name, 
  constraint_type, 
  table_name
FROM information_schema.table_constraints
WHERE table_name = 'devices_unified';"

echo ""
echo "[3] Verificando RLS policies..."
psql $DATABASE_URL -c "
SELECT 
  schemaname, 
  tablename, 
  policyname, 
  permissive, 
  qual
FROM pg_policies
WHERE tablename = 'devices_unified';"

echo ""
echo "[4] Conteo de registros..."
psql $DATABASE_URL -c "
SELECT 
  COUNT(*) as total_devices,
  COUNT(DISTINCT user_id) as unique_users,
  COUNT(DISTINCT device_id) as unique_device_ids
FROM devices_unified;"

echo ""
echo "✅ Schema validation complete"
