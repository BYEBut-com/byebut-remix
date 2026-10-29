# Correcciones de Seguridad y Rendimiento - Base de Datos

**Fecha:** 2026-07-27
**Propósito:** Abordar problemas identificados en el reporte de salud de Supabase

## Resumen de Problemas Abordados

### ✅ Problemas de Seguridad (CRÍTICOS)

1. **RLS activado sin políticas en `xp_transactions`**
   - **Riesgo:** Usuarios no pueden leer/escribir filas o comportamiento inconsistente
   - **Solución:** Agregar políticas RLS apropiadas para SELECT, INSERT, UPDATE

1. **Funciones SECURITY DEFINER expuestas públicamente**
   - **Riesgo:** Posible vector de escalada de privilegios
   - **Funciones afectadas:**
     - `handle_robust_new_user()`
     - `update_profile()`
     - Funciones de retención de datos
   - **Solución:** Revocar permisos EXECUTE para roles `anon` y `authenticated`

1. **search_path mutable en funciones SECURITY DEFINER**
   - **Riesgo:** Ataques de manipulación de search_path
   - **Solución:** Fijar `search_path = public` en todas las funciones SECURITY DEFINER

### ✅ Problemas de Rendimiento

1. **Claves foráneas sin índices de cobertura**
   - **FKs afectadas:**
     - `audit_log.device_id`
     - `curfew_configs.device_id`
   - **Solución:** Crear índices para mejorar JOINs y consultas relacionadas

1. **Políticas RLS con llamadas por fila (auth.uid() directo)**
   - **Estado:** Ya abordado en migraciones anteriores (20260724000004, 20260724000005)
   - **Solución:** Usar `(SELECT auth.uid())` para forzar InitPlan

1. **Múltiples políticas permisivas**
   - **Estado:** Ya consolidado en migración 20260724000005
   - **Solución:** Unificar políticas con OR lógico

## Migraciones Creadas

### 1. `20260727000001_fix_security_definer_functions.sql`

**Propósito:** Endurecer funciones SECURITY DEFINER

**Cambios:**

- Revocar permisos EXECUTE para roles públicos en funciones sensibles
- Fijar `search_path = public` en todas las funciones SECURITY DEFINER
- Actualizar funciones:
  - `handle_robust_new_user()`
  - `update_profile()`
  - `cleanup_expired_relay_sessions()`
  - `cleanup_old_activity_logs()`
  - `cleanup_completed_family_challenges()`
  - `anonymize_audit_log_for_deleted_user()`
  - `process_expired_deletion_requests()`
  - `cleanup_retention_jobs()`

### 2. `20260727000002_add_fk_covering_indexes.sql`

**Propósito:** Agregar índices de cobertura para FKs

**Cambios:**

- Crear índice `idx_audit_log_device_id` en `public.audit_log(device_id)`
- Crear índice `idx_curfew_configs_device_id` en `public.curfew_configs(device_id)`

### 3. `20260727000003_ensure_xp_transactions_rls.sql`

**Propósito:** Asegurar políticas RLS para xp_transactions

**Cambios:**

- Habilitar RLS en `public.xp_transactions`
- Crear políticas:
  - `xp_transactions_select_own` - SELECT para usuarios autenticados
  - `xp_transactions_insert_own` - INSERT para usuarios autenticados
  - `xp_transactions_update_own` - UPDATE para usuarios autenticados

## Instrucciones de Aplicación

### Opción Recomendada: Vía Dashboard de Supabase

Esta opción no requiere configuración local y es la más directa.

1. Ir al dashboard de Supabase: [https://supabase.com/dashboard](https://supabase.com/dashboard)
2. Seleccionar tu proyecto
3. Navegar a **SQL Editor** en el menú lateral
4. Ejecutar cada archivo de migración en orden:

**Primero:** `20260727000004_fix_security_robust.sql`

- Copiar el contenido del archivo
- Pegar en el SQL Editor
- Click en **Run** (o presionar Ctrl+Enter)
- **Nota:** Esta versión usa IF EXISTS para evitar errores con funciones que no existen

**Segundo:** `20260727000002_add_fk_covering_indexes.sql`

- Copiar el contenido del archivo
- Pegar en el SQL Editor
- Click en **Run**

**Tercero:** `20260727000003_ensure_xp_transactions_rls.sql`

- Copiar el contenido del archivo
- Pegar en el SQL Editor
- Click en **Run**

### Opción 2: Vía CLI de Supabase (requiere configuración)

El CLI requiere configuración del archivo `.env`. Si hay errores de configuración, usa la opción del dashboard.

````bash
# Navegar al directorio del proyecto

cd "c:\Users\byebu\Desktop\ByeBut Remix"

# Aplicar todas las migraciones pendientes (incluye las 3 nuevas)

supabase db push

```text
## Verificación Post-Implementación

### 1. Verificar políticas RLS en xp_transactions

```sql
-- Verificar que las políticas existen
SELECT
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE tablename = 'xp_transactions';

```text
### 2. Verificar permisos de funciones

```sql
-- Verificar que los permisos fueron revocados
SELECT
    proname as function_name,
    array_agg(
        grantee::regrole
        ORDER BY grantee::regrole
    ) as granted_to
FROM pg_proc p
JOIN pg_authid a ON a.oid = p.proowner
JOIN aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl ON true
JOIN pg_roles ON acl.grantee = pg_roles.oid
WHERE proname IN (
    'handle_robust_new_user',
    'update_profile',
    'cleanup_expired_relay_sessions'
)
GROUP BY proname;

```text
### 3. Verificar índices creados

```sql
-- Verificar que los índices existen
SELECT
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE indexname IN (
    'idx_audit_log_device_id',
    'idx_curfew_configs_device_id'
);

```text
### 4. Verificar search_path en funciones

```sql
-- Verificar que search_path está fijado
SELECT
    proname as function_name,
    prosecdef as is_security_definer,
    proconfig as config
FROM pg_proc
WHERE proname IN (
    'handle_robust_new_user',
    'update_profile'
);

```text
## Problemas NO Abordados (Requieren Análisis Adicional)

### Índices No Utilizados

El reporte indica muchos índices no utilizados. **No se eliminaron** porque:

- Requieren análisis de patrones de consulta reales
- Podrían ser necesarios para operaciones periódicas o reports
- Recomendación: Monitorear por 30 días y luego decidir

### Errores en Logs Históricos

Los logs muestran errores de esquema históricos:

- `devices.owner_user_id no existe` - Ya corregido en migraciones anteriores
- `profiles no existe en trigger` - Ya corregido con trigger robusto
- FK violations en audit_log - Requieren revisión de datos existentes

## Recomendaciones Futuras

1. **Monitoreo de rendimiento:** Configurar pg_stat_statements para identificar consultas lentas
2. **Limpieza de índices:** Después de 30 días de monitoreo, eliminar índices no utilizados
3. **Auditoría periódica:** Ejecutar el linter de Supabase mensualmente
4. **Validación de datos:** Verificar integridad de datos en audit_log con FKs rotos

## Notas Importantes

- Las migraciones de seguridad (SECURITY DEFINER) son **CRÍTICAS** y deben aplicarse ASAP
- Las migraciones de rendimiento (índices) mejoran el desempeño pero no bloquean funcionalidad
- Las políticas RLS para xp_transactions son necesarias para que la funcionalidad de XP funcione correctamente
- **BACKUP:** Siempre hacer backup antes de aplicar migraciones a producción

## Contacto

Para preguntas o problemas con estas migraciones, revisar:

- Documentación de Supabase: [https://supabase.com/docs](https://supabase.com/docs)
- Logs de migraciones en el dashboard de Supabase
- Archivo de migración específico para detalles técnicos
````
