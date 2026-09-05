# 🚨 MIGRACIONES CRÍTICAS PENDIENTES

**Fecha**: 2026-09-01  
**Prioridad**: URGENTE  
**Acción Requerida**: Ejecutar migraciones en Supabase SQL Editor

---

## ⚡ Ejecución Rápida (5 minutos)

### Paso 1: Backup

1. Ir a: https://app.supabase.com
2. Seleccionar proyecto: **ByeBut Remix**
3. Navegar a: **Settings → Backups**
4. Click: **"Back up now"**
5. ✅ Esperar confirmación

### Paso 2: Ejecutar Migraciones

1. En el mismo proyecto, navegar a: **SQL Editor**
2. Click: **"New query"**
3. Abrir el archivo: `supabase/EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql`
4. Copiar TODO el contenido (Ctrl+A, Ctrl+C)
5. Pegar en SQL Editor (Ctrl+V)
6. Click: **"Run"** (o Ctrl+Enter)
7. ✅ Verificar que no hay errores rojos en el output

### Paso 3: Verificar Éxito

Deberías ver mensajes como:

```
✅ Verificación de tablas completada
✅ MIGRACIÓN 1 COMPLETADA: verification_codes FK actualizado
✅ MIGRACIÓN 2 COMPLETADA: DPA Audit Trigger corregido
¡Migraciones completadas! 🚀
```

---

## 🔍 ¿Qué se está arreglando?

### Migración 1: verification_codes FK (P1 - HIGH)

**Problema**: La tabla `verification_codes` tiene un foreign key apuntando a la tabla deprecated `devices`, que ahora es una vista. Esto rompe la integridad referencial.

**Solución**: Actualizar el FK para apuntar a `devices_unified` (tabla canónica).

**Impacto si NO se ejecuta**:
- ❌ No se pueden crear verification codes para dispositivos
- ❌ Errores en verificación parental (GDPR Art. 8)
- ❌ Posible data corruption

### Migración 2: DPA Audit Trigger (P0 - CRITICAL)

**Problema**: El trigger de auditoría de DPA usa columnas que no existen en el schema actual de `audit_log`.

**Solución**: Reescribir el trigger para usar el schema correcto consolidado.

**Impacto si NO se ejecuta**:
- ❌ Errores cada vez que se actualiza un DPA provider
- ❌ No se registran cambios de DPA (compliance GDPR Art. 28 roto)
- ❌ Posible crash en operaciones de DPA

---

## 📋 Documentación Completa

- **Script a ejecutar**: `supabase/EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql`
- **Estado de migraciones**: `supabase/MIGRATION_STATUS_2026-09-01.md`
- **Guía completa**: `supabase/EXECUTE_ALL_PHASES.md`
- **README de supabase**: `supabase/README.md`

---

## 🛡️ Rollback (Si algo sale mal)

El script usa transacciones (`BEGIN;` / `COMMIT;`), así que hará rollback automático ante cualquier error.

Si necesitas restaurar manualmente:

1. Ir a: **Settings → Backups** en Supabase
2. Seleccionar el backup reciente
3. Click: **"Restore"**

---

## ✅ Checklist Post-Migración

Después de ejecutar, verificar:

```sql
-- 1. FK de verification_codes actualizado
SELECT constraint_name, table_name 
FROM information_schema.table_constraints
WHERE constraint_name = 'verification_codes_device_id_fkey';
-- Esperado: 1 fila

-- 2. Trigger de DPA existe
SELECT tgname 
FROM pg_trigger 
WHERE tgname = 'audit_dpa_changes';
-- Esperado: 1 fila

-- 3. Últimos cambios de DPA registrados
SELECT event_timestamp, additional_metadata->>'provider_name' as provider
FROM audit_log
WHERE event_type = 'dpa_status_changed'
ORDER BY event_timestamp DESC
LIMIT 5;
-- Esperado: Ver cambios si los hay
```

---

## 📞 Ayuda

Si tienes problemas:

1. **Error de tabla no existe**: Es normal si no usas esa feature. El script la omitirá automáticamente.
2. **Error de permisos**: Verificar que eres owner/admin del proyecto en Supabase.
3. **Error de constraint duplicado**: Es normal en re-ejecución. El script lo maneja con `IF EXISTS`.

---

**🚀 EJECUTAR HOY**

Una vez completado, puedes archivar este archivo a `docs/archive/2026-09/`.

---

_Última actualización: 2026-09-01_
