# Estado de Migraciones - ByeBut Remix

**Fecha**: 2026-09-01  
**Proyecto**: ByeBut Remix  
**Base de Datos**: Supabase Postgres

---

## 📋 Resumen Ejecutivo

### Migraciones Críticas Pendientes (EJECUTAR YA)

| #   | Archivo                                        | Prioridad         | Estado       | Acción                 |
| --- | ---------------------------------------------- | ----------------- | ------------ | ---------------------- |
| 1   | `20260901000001_fix_verification_codes_fk.sql` | **P1 - HIGH**     | ⚠️ Pendiente | Ejecutar en SQL Editor |
| 2   | `20260901000001_fix_dpa_audit_trigger.sql`     | **P0 - CRITICAL** | ⚠️ Pendiente | Ejecutar en SQL Editor |

### Script Consolidado para Ejecutar

✅ **ARCHIVO LISTO**: `EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql`

Este script consolida las 2 migraciones críticas pendientes en un solo archivo ejecutable.

---

## 🚀 Cómo Ejecutar (Paso a Paso)

### 1. Hacer Backup Manual

1. Ir a: https://app.supabase.com
2. Seleccionar tu proyecto ByeBut
3. Navegar a: **Settings → Backups**
4. Click: **"Back up now"**
5. Esperar confirmación: ✅ Backup completado

### 2. Abrir Supabase SQL Editor

1. En el mismo proyecto
2. Navegar a: **SQL Editor** (menú lateral izquierdo)
3. Click: **"New query"**

### 3. Copiar y Pegar el Script

1. Abrir el archivo: `supabase/EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql`
2. Copiar TODO el contenido (Ctrl+A, Ctrl+C)
3. Pegar en el SQL Editor de Supabase (Ctrl+V)

### 4. Ejecutar

1. Click: **"Run"** (o presionar Ctrl+Enter)
2. Esperar a que complete (1-2 minutos)
3. Verificar que no hay errores rojos en el output

### 5. Verificar Éxito

Si todo salió bien, verás mensajes como:

```
✅ Verificación de tablas completada
✅ MIGRACIÓN 1 COMPLETADA: verification_codes FK actualizado
✅ MIGRACIÓN 2 COMPLETADA: DPA Audit Trigger corregido
✅ Migraciones críticas ejecutadas exitosamente
¡Migraciones completadas! 🚀
```

---

## 📊 Estado Completo de Migraciones

### Migraciones Base (Ya aplicadas o legacy)

Estas migraciones ya deberían estar aplicadas. Si estás configurando una instancia nueva, ejecutar en orden:

| Fecha      | Archivo                                        | Descripción                               | Estado  |
| ---------- | ---------------------------------------------- | ----------------------------------------- | ------- |
| 2026-07-24 | `20260724000001_unify_schemas.sql`             | Schema unification inicial                | ✅ Base |
| 2026-08-02 | `20260802000001_consolidated_schema.sql`       | Schema consolidado principal              | ✅ Base |
| 2026-08-02 | `20260802000002_consolidated_schema_part2.sql` | Schema consolidado parte 2                | ✅ Base |
| 2026-08-27 | `20260827000001_devices_unified_master.sql`    | Tabla canónica devices_unified            | ✅ Base |
| 2026-08-27 | `20260827000002_drop_legacy_tables.sql`        | Convierte devices/child_devices en vistas | ✅ Base |
| 2026-08-31 | `20260831000001_device_telemetry.sql`          | Tabla de telemetría (storage modes)       | ✅ Base |

### Migraciones Opcionales (Phases 2-9)

Estas son optimizaciones y auditorías que pueden ejecutarse después:

| Fase | Archivo                                 | Descripción              | Prioridad   | Estado      |
| ---- | --------------------------------------- | ------------------------ | ----------- | ----------- |
| 2    | `PHASE2_users_consolidation.sql`        | Consolidar users_backup  | P2 - MEDIUM | ⏭️ Opcional |
| 3    | `PHASE3_foreign_keys.sql`               | Foreign keys completos   | P2 - MEDIUM | ⏭️ Opcional |
| 4    | `PHASE4_timestamps_standardization.sql` | Timestamps con timezone  | P3 - LOW    | ⏭️ Opcional |
| 5    | `PHASE5_critical_indexes.sql`           | Índices para performance | P2 - MEDIUM | ⏭️ Opcional |
| 6    | `PHASE6_RLS_audit_hardening.sql`        | Auditoría de RLS         | P2 - MEDIUM | ⏭️ Opcional |
| 7    | `PHASE7_data_retention_policies.sql`    | Políticas de retención   | P3 - LOW    | ⏭️ Opcional |
| 8    | `PHASE8_encrypt_sensitive_jsonb.sql`    | Cifrado de JSONB         | P3 - LOW    | ⏭️ Opcional |

### Scripts de Ejecución Maestra

Estos scripts consolidan múltiples fases:

| Archivo                                       | Contenido                                | Cuándo Usar               |
| --------------------------------------------- | ---------------------------------------- | ------------------------- |
| `MASTER_EXECUTION_SCRIPT.sql`                 | Phases 2-8 completas                     | Setup nuevo con tiempo    |
| `MASTER_EXECUTION_SCRIPT_SUPABASE_EDITOR.sql` | Phases 2-8 adaptado para Supabase        | Setup nuevo en Supabase   |
| `PRODUCTION_SUPABASE_SETUP.sql`               | Setup de producción + RLS + monitoring   | Primera vez en producción |
| `EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql`  | **Solo migraciones críticas pendientes** | **USAR ESTE AHORA**       |

---

## ⚠️ Migraciones Críticas - Detalle

### Migración 1: Fix verification_codes FK

**Archivo**: `20260901000001_fix_verification_codes_fk.sql`  
**Prioridad**: P1 - HIGH  
**Problema**: La tabla `verification_codes` tiene un FK a `devices(id)`, pero `devices` ahora es una vista (desde 2026-08-27). Esto rompe la integridad referencial.

**Solución**: Actualizar el FK para apuntar a `devices_unified(id)` (tabla canónica).

**Impacto si NO se ejecuta**:

- ❌ No se pueden crear verification codes para dispositivos
- ❌ Errores en el flujo de verificación parental (GDPR Art. 8)
- ❌ Posible data corruption si se intenta insertar

**Requisitos previos**:

- ✅ Tabla `devices_unified` debe existir (migración 20260827000001)
- ✅ Tabla `verification_codes` debe existir (migración 20260804000003)

---

### Migración 2: Fix DPA Audit Trigger

**Archivo**: `20260901000001_fix_dpa_audit_trigger.sql`  
**Prioridad**: P0 - CRITICAL  
**Problema**: El trigger `audit_dpa_status_changes()` usa columnas que no existen en el schema consolidado de `audit_log` (específicamente: `actor_type`, `actor_id`, `resource_type`, `resource_id`, `action`).

**Solución**: Reescribir el trigger para usar el schema correcto de `audit_log`:

- `event_type`, `event_timestamp`, `user_id`, `device_id`, `additional_metadata`, `success`, `failure_reason`

**Impacto si NO se ejecuta**:

- ❌ Errores cada vez que se actualiza un DPA provider
- ❌ No se registran cambios de DPA (compliance GDPR Art. 28 roto)
- ❌ Posible crash en operaciones de DPA

**Requisitos previos**:

- ✅ Tabla `audit_log` con schema consolidado (migración 20260802000002)
- ✅ Tabla `dpa_providers` debe existir (migración 20260804000002)

---

## 🎯 Recomendación Final

### Acción Inmediata (HOY)

1. ✅ **Ejecutar**: `EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql` en Supabase SQL Editor
2. ✅ **Verificar**: No hay errores en el output
3. ✅ **Probar**: Crear un verification code de prueba en la app
4. ✅ **Probar**: Actualizar un DPA provider y verificar que se registra en audit_log

### Acción Opcional (Esta Semana)

Si tienes tiempo y quieres optimizar performance:

1. ⏭️ Ejecutar: `PHASE5_critical_indexes.sql` (mejora queries en ~10-50x)
2. ⏭️ Ejecutar: `PHASE6_RLS_audit_hardening.sql` (auditoría de seguridad)

### Acción Futura (Próxima Semana)

Setup completo de producción:

1. ⏭️ Ejecutar: `PRODUCTION_SUPABASE_SETUP.sql` (RLS, monitoring, backups)
2. ⏭️ Configurar: Backups automáticos diarios en Supabase Dashboard
3. ⏭️ Configurar: Email templates en Auth settings

---

## 📞 Ayuda y Troubleshooting

### Si el script falla

**Error**: `table "devices_unified" does not exist`  
**Solución**: Ejecutar primero la migración `20260827000001_devices_unified_master.sql`

**Error**: `table "verification_codes" does not exist`  
**Solución**: La migración 1 se omitirá automáticamente (no es crítica si no usas verification codes)

**Error**: `table "dpa_providers" does not exist`  
**Solución**: La migración 2 se omitirá automáticamente (no es crítica si no usas DPA tracking)

**Error**: `constraint "verification_codes_device_id_fkey" does not exist`  
**Solución**: Es normal, significa que es la primera ejecución. El script lo creará desde cero.

### Rollback

Si algo sale mal, el script tiene `BEGIN;` y `COMMIT;`, así que hará rollback automático ante cualquier error.

Alternativamente, puedes restaurar el backup manual:

1. Ir a: **Settings → Backups**
2. Seleccionar el backup más reciente
3. Click: **"Restore"**

---

## ✅ Checklist de Verificación Post-Migración

Después de ejecutar el script, verificar:

```sql
-- 1. Verificar FK de verification_codes
SELECT constraint_name, table_name, column_name
FROM information_schema.key_column_usage
WHERE constraint_name = 'verification_codes_device_id_fkey';
-- Esperado: 1 fila (device_id → devices_unified.id)

-- 2. Verificar trigger de DPA
SELECT tgname, tgrelid::regclass
FROM pg_trigger
WHERE tgname = 'audit_dpa_changes';
-- Esperado: 1 fila (trigger en dpa_providers)

-- 3. Probar el trigger de DPA (si tienes dpa_providers)
-- Ver últimos registros de cambios de DPA:
SELECT event_timestamp, additional_metadata->>'provider_name' as provider,
       additional_metadata->>'action' as action
FROM audit_log
WHERE event_type = 'dpa_status_changed'
ORDER BY event_timestamp DESC
LIMIT 5;
-- Esperado: Ver cambios recientes (si los hay)
```

---

**Estado**: ⚠️ PENDIENTE  
**Última Actualización**: 2026-09-01  
**Próxima Revisión**: Después de ejecutar las migraciones

---

_Generado por: ByeBut Engineering Team_
