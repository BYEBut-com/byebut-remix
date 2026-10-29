# Supabase Migrations - ByeBut Remix

Este directorio contiene todas las migraciones de base de datos para el proyecto ByeBut Remix.

---

## 🚨 ACCIÓN REQUERIDA (2026-09-01)

### Migraciones Críticas Pendientes

**HAY 2 MIGRACIONES CRÍTICAS QUE DEBEN EJECUTARSE YA:**

1. **Fix verification_codes FK** (P1 - HIGH)
2. **Fix DPA audit trigger** (P0 - CRITICAL)

### ⚡ Ejecución Rápida (5 minutos)

```bash
# 1. Hacer backup en Supabase Dashboard:
#    https://app.supabase.com → Settings → Backups → "Back up now"

# 2. Abrir Supabase SQL Editor:
#    https://app.supabase.com → SQL Editor → New query

# 3. Copiar y pegar el contenido de este archivo:
#    supabase/EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql

# 4. Ejecutar (Run o Ctrl+Enter)

# 5. Verificar que no hay errores ❌ en el output
```

### 📋 Documentación Detallada

- **Estado completo**: Ver `MIGRATION_STATUS_2026-09-01.md`
- **Script a ejecutar**: `EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql`
- **Guía de ejecución**: `EXECUTE_ALL_PHASES.md`

---

## 📁 Estructura de Archivos

### Migraciones Individuales (carpeta `migrations/`)

Todas las migraciones están en orden cronológico:

```text
migrations/
├── 20260724000001_unify_schemas.sql                    # Base inicial
├── 20260802000001_consolidated_schema.sql              # Schema consolidado
├── 20260827000001_devices_unified_master.sql           # Tabla canónica devices_unified
├── 20260831000001_device_telemetry.sql                 # Telemetría (storage modes)
├── 20260901000001_fix_verification_codes_fk.sql        # ⚠️ PENDIENTE
└── 20260901000001_fix_dpa_audit_trigger.sql            # ⚠️ PENDIENTE
```

### Scripts de Ejecución Consolidados

| Archivo                                       | Descripción                              | Cuándo Usar                 |
| --------------------------------------------- | ---------------------------------------- | --------------------------- |
| `EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql`  | **Solo migraciones críticas pendientes** | **USAR ESTE AHORA** ✅      |
| `MASTER_EXECUTION_SCRIPT_SUPABASE_EDITOR.sql` | Phases 2-8 completas                     | Setup nuevo completo        |
| `PRODUCTION_SUPABASE_SETUP.sql`               | Setup de producción + RLS                | Primera vez en producción   |
| `EXECUTE_ALL_PHASES.md`                       | Guía completa de ejecución               | Documentación de referencia |

### Documentación

| Archivo                          | Descripción                            |
| -------------------------------- | -------------------------------------- |
| `MIGRATION_STATUS_2026-09-01.md` | Estado actual de todas las migraciones |
| `README_AUDIT_EXECUTION.md`      | Guía de auditoría y ejecución          |
| `EXECUTE_ALL_PHASES.md`          | Guía completa de fases 2-9             |

---

## 🎯 Orden de Ejecución Recomendado

### Instancia Nueva (Primera Vez)

1. Ejecutar todas las migraciones en `migrations/` en orden cronológico
2. Ejecutar `PRODUCTION_SUPABASE_SETUP.sql` para RLS y monitoring
3. Configurar backups en Supabase Dashboard

### Instancia Existente (Actualización)

1. ✅ **AHORA**: Ejecutar `EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql`
2. ⏭️ **Esta semana**: Ejecutar `PHASE5_critical_indexes.sql` (performance)
3. ⏭️ **Próxima semana**: Ejecutar `PRODUCTION_SUPABASE_SETUP.sql` (monitoring)

---

## 🔍 Verificación de Estado Actual

Para saber qué migraciones ya están aplicadas, ejecuta esto en Supabase SQL Editor:

```sql
-- Ver tablas existentes
SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- Ver si devices_unified existe (migración 20260827)
SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'devices_unified'
);

-- Ver si verification_codes FK apunta a devices_unified (migración 20260901)
SELECT constraint_name, table_name
FROM information_schema.table_constraints
WHERE constraint_name = 'verification_codes_device_id_fkey';

-- Ver si DPA audit trigger existe y está correcto (migración 20260901)
SELECT tgname
FROM pg_trigger
WHERE tgname = 'audit_dpa_changes';
```

---

## 📞 Troubleshooting

### Error: "table does not exist"

Si una tabla mencionada en la migración no existe, puede significar:

1. **Migraciones anteriores no aplicadas**: Ejecutar migraciones en orden desde `migrations/`
2. **Feature no habilitada**: Algunas tablas son opcionales (ej: dpa_providers solo si usas DPA tracking)

### Error: "constraint already exists"

Es normal en migraciones idempotentes. El script usará `IF EXISTS` / `IF NOT EXISTS` para evitar errores.

### Error: "permission denied"

Necesitas ser owner o admin del proyecto en Supabase. Verifica que estás usando el usuario correcto.

---

## 🔐 Seguridad

- ✅ Todas las migraciones están versionadas
- ✅ Usar `BEGIN;` y `COMMIT;` para transacciones atómicas
- ✅ Hacer backup antes de ejecutar cualquier migración
- ✅ Probar en staging antes de producción (si es posible)

---

## 📚 Referencias

- [Supabase Migrations Docs](https://supabase.com/docs/guides/database/migrations)
- [PostgreSQL ALTER TABLE](https://www.postgresql.org/docs/current/sql-altertable.html)
- [RLS Policies](https://supabase.com/docs/guides/database/postgres/row-level-security)

---

**Última Actualización**: 2026-09-01  
**Próxima Revisión**: Después de ejecutar migraciones críticas

---
Generado por: ByeBut Engineering Team
