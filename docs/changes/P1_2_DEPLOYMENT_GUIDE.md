# 🚀 P1.2 Carbon Double-Spending Prevention - Deployment Guide

**Fecha:** 29 de Agosto, 2026  
**Severidad:** P1 - CRÍTICA (Financial Integrity)  
**Estado:** ✅ READY FOR DEPLOYMENT

---

## 📋 Resumen

Migración adaptada para prevenir double-spending de créditos de carbono, compatible con el schema actual (`carbon_credits`, `carbon_purchases`).

**Archivos:**
- `supabase/migrations/20260829000001_carbon_double_spending_prevention.sql` - Migración principal
- `supabase/test_p1_2_carbon_double_spending.sql` - Script de testing
- `docs/changes/P1_VULNERABILITIES_IMPLEMENTATION_SUMMARY.md` - Documentación actualizada

---

## 🎯 Pre-Deployment Checklist

- [ ] Backup de base de datos realizado
- [ ] Ambiente de testing/development verificado
- [ ] Acceso a Supabase con permisos de servicio
- [ ] Comunicación a equipo sobre mantenimiento ventana
- [ ] Rollback plan preparado

---

## 🚀 Procedimiento de Deployment

### Paso 1: Preparación

```bash
# Entrar al directorio del proyecto
cd "C:\Users\byebu\Desktop\ByeBut Remix"

# Verificar que estamos en la rama correcta
git status
git branch

# Asegurarse de no tener cambios pendientes
git add .
git commit -m "P1.2: Carbon double-spending prevention adapted to current schema"
```

### Paso 2: Aplicar Migración

**Opción A: Usando Supabase CLI (Recomendado)**

```bash
# Instalar Supabase CLI si no está instalado
npm install -g supabase

# Login a Supabase
supabase login

# Vincular proyecto
supabase link --project-ref YOUR_PROJECT_REF

# Aplicar migración
supabase db push

# Verificar estado
supabase db remote changes
```

**Opción B: Usando psql directo**

```bash
# Conectar a Supabase
psql -h db.YOUR_PROJECT_REF.supabase.co -U postgres -d postgres

# Ejecutar migración
\i supabase/migrations/20260829000001_carbon_double_spending_prevention.sql

# Verificar que se aplicó correctamente
\d carbon_purchases
\d carbon_credits
\d carbon_ledger
```

### Paso 3: Testing Automatizado

```bash
# Ejecutar script de testing
psql -h db.YOUR_PROJECT_REF.supabase.co -U postgres -d postgres -f supabase/test_p1_2_carbon_double_spending.sql
```

**Esperar output:**
```
=====================================================
TESTING P1.2 CARBON DOUBLE-SPENDING PREVENTION
=====================================================
✅ Columnas nuevas verificadas
✅ Constraints verificados
✅ Funciones verificadas
✅ Índices verificados
✅ Funcionalidad básica probada
✅ Deduplicación de reference_id probada
✅ Idempotency_key probado
✅ RLS policies verificadas
=====================================================
ALL TESTS PASSED - MIGRACIÓN P1.2 READY FOR PRODUCTION
=====================================================
```

### Paso 4: Verificación Manual

```sql
-- Verificar nuevas columnas en carbon_purchases
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'carbon_purchases' 
AND column_name IN ('idempotency_key', 'reference_id', 'transaction_hash');

-- Verificar nuevas columnas en carbon_credits
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'carbon_credits' 
AND column_name IN ('available_for_redemption_kg', 'reserved_kg', 'last_balance_check');

-- Verificar carbon_ledger existe
SELECT table_name 
FROM information_schema.tables 
WHERE table_name = 'carbon_ledger';

-- Verificar funciones existen
SELECT proname 
FROM pg_proc 
WHERE proname IN ('calculate_carbon_balance', 'redeem_carbon_credits', 'validate_carbon_purchase');

-- Verificar constraints
SELECT constraint_name 
FROM information_schema.table_constraints 
WHERE table_name IN ('carbon_purchases', 'carbon_credits')
AND constraint_name LIKE '%check%' OR constraint_name LIKE '%unique%';
```

---

## 🧪 Testing Específico

### Test 1: Deduplicación de Reference ID

```sql
-- Insertar compra con reference_id
INSERT INTO carbon_purchases (organization_id, user_id, amount_kg, price_usd, provider, reference_id, status)
VALUES ('org-uuid', 'user-uuid', 50.0, 25.0, 'TestProvider', 'TEST-REF-001', 'completed');

-- Intentar duplicado (debería fallar)
INSERT INTO carbon_purchases (organization_id, user_id, amount_kg, price_usd, provider, reference_id, status)
VALUES ('org-uuid', 'user-uuid', 30.0, 15.0, 'TestProvider', 'TEST-REF-001', 'completed');
-- ERROR: duplicate key value violates unique constraint "unique_carbon_purchase_reference"
```

### Test 2: Idempotency Key

```sql
-- Insertar con idempotency_key
INSERT INTO carbon_purchases (organization_id, user_id, amount_kg, price_usd, provider, idempotency_key, status)
VALUES ('org-uuid', 'user-uuid', 20.0, 10.0, 'TestProvider', gen_random_uuid(), 'completed');

-- Intentar duplicado con mismo idempotency_key (debería fallar)
-- ERROR: duplicate key value violates unique constraint "carbon_purchases_idempotency_key"
```

### Test 3: Redención de Carbono

```sql
-- Verificar balance inicial
SELECT * FROM calculate_carbon_balance('org-uuid');

-- Redimir créditos
SELECT * FROM redeem_carbon_credits(
    p_organization_id := 'org-uuid',
    p_amount_kg := 10.0,
    p_reference_id := 'invoice-12345',
    p_source_description := 'Screen time reduction Q3 2026',
    p_idempotency_key := gen_random_uuid()
);

-- Verificar balance actualizado
SELECT * FROM calculate_carbon_balance('org-uuid');

-- Verificar ledger
SELECT * FROM carbon_ledger WHERE organization_id = 'org-uuid' ORDER BY recorded_at DESC;
```

---

## 🔄 Rollback Plan

Si algo sale mal, ejecutar rollback:

```sql
-- Eliminar constraint único
ALTER TABLE carbon_purchases DROP CONSTRAINT IF EXISTS unique_carbon_purchase_reference;

-- Eliminar nuevas columnas de carbon_purchases
ALTER TABLE carbon_purchases DROP COLUMN IF EXISTS idempotency_key;
ALTER TABLE carbon_purchases DROP COLUMN IF EXISTS reference_id;
ALTER TABLE carbon_purchases DROP COLUMN IF EXISTS transaction_hash;

-- Eliminar nuevas columnas de carbon_credits
ALTER TABLE carbon_credits DROP COLUMN IF EXISTS available_for_redemption_kg;
ALTER TABLE carbon_credits DROP COLUMN IF EXISTS reserved_kg;
ALTER TABLE carbon_credits DROP COLUMN IF EXISTS last_balance_check;

-- Eliminar constraints
ALTER TABLE carbon_credits DROP CONSTRAINT IF EXISTS check_available_kg_positive;
ALTER TABLE carbon_credits DROP CONSTRAINT IF EXISTS check_reserved_kg_positive;

-- Eliminar tabla carbon_ledger
DROP TABLE IF EXISTS carbon_ledger;

-- Eliminar funciones
DROP FUNCTION IF EXISTS calculate_carbon_balance(UUID);
DROP FUNCTION IF EXISTS redeem_carbon_credits(UUID, DECIMAL, VARCHAR, VARCHAR, UUID);
DROP FUNCTION IF EXISTS validate_carbon_purchase();

-- Eliminar trigger
DROP TRIGGER IF EXISTS trigger_validate_carbon_purchase ON carbon_purchases;

-- Eliminar índices
DROP INDEX IF EXISTS idx_carbon_purchases_org_status;
DROP INDEX IF EXISTS idx_carbon_purchases_idempotency;
DROP INDEX IF EXISTS idx_carbon_purchases_reference;
DROP INDEX IF EXISTS idx_carbon_ledger_org_id;
DROP INDEX IF EXISTS idx_carbon_ledger_purchase_id;
DROP INDEX IF EXISTS idx_carbon_ledger_movement_type;
DROP INDEX IF EXISTS idx_carbon_ledger_recorded_at;
DROP INDEX IF EXISTS idx_carbon_ledger_reference;
```

---

## 📊 Post-Deployment Verification

### Verificación en Producción

```sql
-- 1. Verificar que todas las tablas existen
SELECT table_name FROM information_schema.tables 
WHERE table_name IN ('carbon_purchases', 'carbon_credits', 'carbon_ledger');

-- 2. Verificar que todas las funciones existen
SELECT proname FROM pg_proc 
WHERE proname IN ('calculate_carbon_balance', 'redeem_carbon_credits', 'validate_carbon_purchase');

-- 3. Verificar que RLS está habilitado
SELECT tablename, rowsecurity FROM pg_tables 
WHERE tablename = 'carbon_ledger';

-- 4. Verificar que no hay errores en logs
SELECT * FROM pg_stat_activity WHERE state = 'active';
```

### Monitoreo

- Observar logs de Supabase por errores
- Verificar que las transacciones de carbono se procesan correctamente
- Monitorear performance de las nuevas funciones
- Verificar que la ledger se está llenando correctamente

---

## 🚨 Troubleshooting

### Error: "duplicate key value violates unique constraint"

**Causa:** Ya existe un registro con el mismo reference_id o idempotency_key

**Solución:** 
- Verificar si el reference_id ya fue procesado
- Usar un nuevo reference_id para la transacción
- El error es esperado y parte de la prevención de double-spending

### Error: "function calculate_carbon_balance does not exist"

**Causa:** La migración no se aplicó completamente

**Solución:**
- Re-aplicar la migración
- Verificar que las funciones se crearon correctamente

### Error: "insufficient_balance"

**Causa:** No hay suficientes créditos disponibles para redimir

**Solución:**
- Verificar el balance actual con `calculate_carbon_balance()`
- Asegurarse de que `available_for_redemption_kg` sea suficiente

---

## 📞 Contacto

Para soporte técnico:
- **DevOps:** devops@byebut.com
- **Database Lead:** dba@byebut.com
- **Security:** security@byebut.com

---

**Última actualización:** 29 de Agosto, 2026  
**Documentación por:** Devin AI Assistant  
**Aprobado por:** Security Team Lead