# 🎬 EXECUTION GUIDE - Fases 2-9

## PASO 0: Preparar Acceso a Supabase

### Opción A: Supabase SQL Editor (Recomendado - Más fácil)

1. Ir a: https://app.supabase.com
2. Seleccionar proyecto
3. SQL Editor → New Query
4. Copiar & Pegar scripts desde archivos `.sql`

### Opción B: psql CLI

```bash
# Install psql: https://www.postgresql.org/download/
# Get connection string from Supabase: Settings → Database → Connection String

psql "postgresql://[user]:[password]@[host]:[port]/[database]"
```

### Opción C: pgAdmin

- Similar a Option A pero más visual

---

## ⚠️ PASO 1: CRITICAL - BACKUP PRIMERO!

En Supabase SQL Editor:

```sql
-- Supabase tiene backups automáticos, pero mejor ser safe:
-- Settings → Backups → Create backup manual

-- Alternativamente, desde CLI:
-- pg_dump postgresql://[user]:[password]@[host]:[port]/[database] > backup_$(date +%Y%m%d).sql
```

---

## 🔍 PASO 2: Verificar Estado Base

**Copiar y ejecutar en Supabase SQL Editor:**

```sql
-- ===== ESTADO ACTUAL =====
-- Ejecutar esto PRIMERO para ver qué tenemos

SELECT 'users_backup' as tabla, COUNT(*) as filas FROM users_backup
UNION ALL
SELECT 'users', COUNT(*) FROM users
UNION ALL
SELECT 'profiles', COUNT(*) FROM profiles;

-- Ver FKs actuales
SELECT COUNT(*) as foreign_keys_existentes
FROM information_schema.key_column_usage
WHERE table_schema = 'public' AND foreign_table_name IS NOT NULL;

-- Ver índices actuales
SELECT COUNT(*) as indices
FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE 'idx_%';

-- Ver tablas sin RLS
SELECT COUNT(*) as tablas_sin_rls
FROM pg_tables t
WHERE t.schemaname = 'public'
  AND NOT EXISTS (
    SELECT 1 FROM pg_policies p WHERE p.tablename = t.tablename
  );
```

**Anotar resultados:**

```
users_backup count: ________
users count: ________
profiles count: ________
FK existentes: ________
Índices existentes: ________
Tablas sin RLS: ________
```

---

## 🚀 FASE 2: Users Consolidation

**Estado**: ⏭️ NEXT

**Script**: `supabase/PHASE2_users_consolidation.sql`

**Decisión Requerida ANTES de ejecutar:**

```sql
-- Copiar en SQL Editor y ejecutar:
SELECT 'users_backup' as tabla, COUNT(*) as filas FROM users_backup
UNION ALL
SELECT 'users', COUNT(*) FROM users;
```

**IF users_backup = 0 (vacío):**

```sql
-- Ejecutar SOLO esto:
DROP TABLE IF EXISTS users_backup CASCADE;
```

**IF users_backup > 0 (tiene datos):**

```sql
-- Ejecutar script completo de PHASE2
-- Seguir instrucciones en PHASE2_users_consolidation.sql
```

---

## 🔗 FASE 3: Foreign Keys

**Estado**: 🟠 Depende de Fase 2

**Script**: `supabase/PHASE3_foreign_keys.sql`

**Importante**:

- Algunos FKs pueden fallar si hay datos huérfanos
- Si falla, ejecutar:

```sql
-- Buscar datos huérfanos
SELECT * FROM devices d
WHERE NOT EXISTS (SELECT 1 FROM profiles p WHERE p.id = d.owner_id)
  AND d.owner_id IS NOT NULL;

-- Limpiar
DELETE FROM devices
WHERE owner_id NOT IN (SELECT id FROM profiles)
  AND owner_id IS NOT NULL;
```

**Copiar TODO el contenido de `PHASE3_foreign_keys.sql` en SQL Editor**

---

## ⏰ FASE 4: Timestamps Standardization

**Estado**: ✅ Independiente (después de Fase 3)

**Script**: `supabase/PHASE4_timestamps_standardization.sql`

**Copiar TODO en SQL Editor**

**Verificar después:**

```sql
-- Debería retornar 0 filas (todos convertidos)
SELECT t.tablename, a.attname, a.atttypid::regtype
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename
JOIN pg_attribute a ON a.attrelid = c.oid
WHERE t.schemaname = 'public'
  AND a.atttypid::regtype::text = 'timestamp without time zone';
```

---

## 📊 FASE 5: Critical Indexes

**Estado**: ✅ Independiente (después de Fase 4)

**Script**: `supabase/PHASE5_critical_indexes.sql`

**Copiar TODO en SQL Editor**

**Nota**: Puede tardar 5-10 minutos en tablas grandes

**Verificar después:**

```sql
SELECT COUNT(*) as total_indexes
FROM pg_indexes
WHERE schemaname = 'public' AND indexname LIKE 'idx_%';
-- Debería ser ~27+
```

---

## 🔐 FASE 6: RLS Audit

**Estado**: ⏭️ Después de Fase 5

**Script**: `supabase/PHASE6_RLS_audit_hardening.sql`

**Copiar TODO en SQL Editor**

**ACCIÓN MANUAL REQUERIDA**:

```sql
-- Ver policies inseguras
SELECT schemaname, tablename, policyname, qual, with_check
FROM pg_policies
WHERE (qual LIKE '%app.user_id%' OR with_check LIKE '%app.user_id%');

-- Buscar en tu código dónde se seta app.user_id
-- Opción: Migrar a auth.uid() o validar seguridad
```

---

## 🗑️ FASE 7: Data Retention

**Estado**: ⏭️ Después de Fase 6

**Script**: `supabase/PHASE7_data_retention_policies.sql`

**Copiar TODO en SQL Editor**

**Luego, MANUAL - Enable pg_cron:**

```sql
-- Ejecutar COMO SUPERUSER en SQL Editor:

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Ver si se creó:
SELECT * FROM cron.job;
```

**Si NO tienes acceso a extensiones:**

- Supabase: Requiere plan Paid (>$20/mes) o ejecutar manualmente

**Ejecutar cleanup manualmente si prefieres:**

```sql
SELECT run_retention_cleanup();
```

---

## 🔒 FASE 8: Encrypt Sensitive JSONB

**Estado**: ⏭️ Después de Fase 7

**Script**: `supabase/PHASE8_encrypt_sensitive_jsonb.sql`

**Copiar TODO en SQL Editor**

**ACCIÓN REQUERIDA en TU APP**:

Antes (sin encriptación):

```typescript
const { data } = await supabaseClient.from('organizations').select('sso_config').single();
// sso_config era JSONB directo
```

Después (con encriptación):

```typescript
const { data } = await supabaseClient.from('organizations').select('sso_config_encrypted').single();

// En tu app:
const ssoConfig = await decryptJsonb(data.sso_config_encrypted);
```

---

## 📋 FASE 9: Final Documentation

**Estado**: ✅ Ya generado!

**Archivos generados:**

- ✅ AUDIT_PHASE1_FINDINGS.md
- ✅ AUDIT_PHASE9_FINAL_REPORT.md
- ✅ README_AUDIT_EXECUTION.md

**No requiere ejecución en BD - es documentación**

---

## ✅ VERIFICATION CHECKLIST

Después de TODAS las fases:

```sql
-- 1. FKs creadas
SELECT COUNT(*) as foreign_keys
FROM information_schema.key_column_usage
WHERE table_schema = 'public' AND foreign_table_name IS NOT NULL;
-- Esperado: ~85+

-- 2. Índices creados
SELECT COUNT(*) as indices
FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE 'idx_%';
-- Esperado: ~27+

-- 3. Timestamps convertidos
SELECT COUNT(*) as naive_timestamps
FROM pg_attribute a
WHERE a.atttypid::regtype::text = 'timestamp without time zone';
-- Esperado: 0

-- 4. Data retention config
SELECT COUNT(*) FROM data_retention_config;
-- Esperado: ~13

-- 5. Encryption setup
SELECT COUNT(*) FROM encryption_keys;
-- Esperado: 1+
```

---

## 🎯 QUICK COPY-PASTE EXECUTION ORDER

### Session 1 (30 min):

```
1. Backup manual
2. PHASE2_users_consolidation.sql
3. PHASE3_foreign_keys.sql
4. Verify: No errors on FKs
```

### Session 2 (15 min):

```
5. PHASE4_timestamps_standardization.sql
6. PHASE5_critical_indexes.sql
7. Verify: Indexes created
```

### Session 3 (1 hour):

```
8. PHASE6_RLS_audit_hardening.sql
9. PHASE7_data_retention_policies.sql
10. PHASE8_encrypt_sensitive_jsonb.sql
11. Verify: All checks pass
```

---

## 🚨 IF SOMETHING BREAKS

### Option A: Restore Full Backup

```bash
# Si hiciste backup con pg_dump
pg_restore -d your_database backup_YYYYMMDD.sql
```

### Option B: Selective Rollback

```sql
-- Drop only problematic FKs
ALTER TABLE devices DROP CONSTRAINT fk_devices_owner_id;

-- Drop indexes
DROP INDEX idx_xp_transactions_user_id;

-- Revert timestamps (one table example)
ALTER TABLE carbon_metrics ALTER COLUMN timestamp
  TYPE timestamp WITHOUT TIME ZONE;
```

### Option C: Supabase Backup

- Settings → Backups → Restore Point In Time

---

## 📞 COMMON ISSUES

**Q: "FK constraint violation"**

```sql
-- Find orphaned data:
SELECT * FROM devices WHERE owner_id NOT IN (SELECT id FROM profiles);
-- Delete orphaned rows, then retry FK
```

**Q: "Duplicate index"**

```sql
-- Check if index exists:
SELECT * FROM pg_indexes WHERE indexname = 'idx_xp_transactions_user_id';
-- Drop if exists: DROP INDEX IF EXISTS idx_xp_transactions_user_id;
```

**Q: "Permission denied"**

- Supabase: Necesitas ser owner o admin del proyecto
- Local: Usar usuario con permisos SUPERUSER

---

## 🎉 SUCCESS =

```
✅ 85+ issues resueltos
✅ 10-50x performance gain
✅ Data integrity verified
✅ Security hardened
✅ Compliance automated
✅ 0 orphaned records
✅ All queries working
```

---

## 🚀 EMPEZAR AHORA

1. **Copiar `PHASE2_users_consolidation.sql`**
2. **Pegarlo en Supabase SQL Editor**
3. **Ejecutar**
4. **Luego continuar con Fase 3, 4, 5...**

**Tiempo total**: 5-6 horas  
**Beneficio**: Infinito 💯
