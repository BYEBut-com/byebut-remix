# Guía de Despliegue - Migración de Retención de Datos GDPR/LGPD

## Migración: 20260921000001_enhanced_data_retention_gdpr.sql

### Opción 1: Supabase Dashboard (Recomendado para producción)

1. **Acceder al Dashboard de Supabase**
   - Ir a [https://app.supabase.com](https://app.supabase.com)
   - Seleccionar el proyecto `bcnlkieshcjseyyqnrwx`
   - Navegar a SQL Editor

1. **Ejecutar la migración**
   - Copiar el contenido de `supabase/migrations/20260921000001_enhanced_data_retention_gdpr.sql`
   - Pegar en el SQL Editor
   - Ejecutar el script

1. **Verificar la instalación**
   ```sql
   -- Verificar que los jobs de pg_cron están activos
   SELECT * FROM cron.job
   WHERE jobname LIKE '%retention%' OR jobname LIKE '%purge%' OR jobname LIKE '%archive%';

   -- Verificar la función de reporte de compliance
   SELECT * FROM generate_retention_compliance_report();
   ```

### Opción 2: Supabase CLI (Requiere Docker)

Si tienes Docker instalado, puedes usar el CLI:

````bash
# Ejecutar migración específica

supabase db push --included-migrations 20260921000001_enhanced_data_retention_gdpr.sql

# O aplicar todas las migraciones pendientes

supabase db push

```text
### Opción 3: API de Supabase (Programático)

```bash
# Usar la API de Supabase para ejecutar la migración

curl -X POST '[https://bcnlkieshcjseyyqnrwx.supabase.co/rest/v1/rpc/exec_sql'](https://bcnlkieshcjseyyqnrwx.supabase.co/rest/v1/rpc/exec_sql') \
  -H "apikey: YOUR_SERVICE_ROLE_KEY" \
  -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{"sql": "CONTENIDO_DE_LA_MIGRACION"}'

```text
## Verificación Post-Despliegue

### 1. Verificar Jobs de pg_cron

```sql
-- Listar todos los jobs programados
SELECT jobname, schedule, command
FROM cron.job
WHERE jobname LIKE '%retention%' OR jobname LIKE '%purge%';

```text
### 2. Verificar Funciones de Retención

```sql
-- Probar función de children
SELECT * FROM purge_expired_children_data();

-- Probar función de telemetry
SELECT purge_old_device_telemetry();

-- Probar función de carbon logs
SELECT * FROM archive_old_carbon_logs();

-- Probar función de consent records
SELECT archive_old_consent_records();

```text
### 3. Verificar Reporte de Compliance

```sql
-- Generar reporte completo
SELECT * FROM generate_retention_compliance_report();

```text
### 4. Verificar Audit Log

```sql
-- Verificar que se están registrando eventos de retención
SELECT * FROM audit_log
WHERE event_type IN (
  'child_data_anonymized',
  'device_telemetry_purged',
  'carbon_logs_purged',
  'consent_records_retention_check'
)
ORDER BY event_timestamp DESC
LIMIT 10;

```text
## Configuración de Alertas (Opcional)

### 1. Crear alerta en Supabase Dashboard

- Navegar a Database → Triggers
- Crear nuevo trigger que notifique cuando una tabla tenga datos expirados

### 2. Integración con el Dashboard Unificado

El endpoint `/api/v1/compliance/status` ya está configurado para consultar el estado de compliance desde el dashboard unificado.

## Políticas de Retención Implementadas

| Tabla                | Política de Retención             | Job Schedule         | Justificación                                |
| -------------------- | --------------------------------- | -------------------- | -------------------------------------------- |
| children             | 2 años después de mayoría de edad | Diario 3 AM          | GDPR Art. 8 - Protección de datos de menores |
| device_telemetry     | 90 días                           | Diario 4 AM          | Minimización de datos GDPR Art. 5(1)(e)      |
| carbon_logs          | 7 años                            | Semanal domingo 5 AM | Auditoría ESG corporativa                    |
| data_consent_records | 7 años (audit trail)              | Mensual 1° 6 AM      | Audit trail inmutable compliance             |

## Troubleshooting

### Jobs no se ejecutan

```sql
-- Verificar si pg_cron está habilitado
SELECT * FROM pg_extension WHERE extname = 'pg_cron';

-- Si no está habilitado:
CREATE EXTENSION IF NOT EXISTS pg_cron;

```text
### Permisos insuficientes

```sql
-- Asegurarse de que el usuario de Supabase tiene permisos
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO postgres;

```text
### Funciones no existen

```sql
-- Verificar que las funciones fueron creadas
SELECT routine_name, routine_type
FROM information_schema.routines
WHERE routine_schema = 'public'
AND routine_name LIKE '%retention%' OR routine_name LIKE '%purge%';

```text
## Rollback (si es necesario)

En caso de necesitar revertir la migración:

```sql
-- Desprogramar jobs
SELECT cron.unschedule('purge_expired_children_data');
SELECT cron.unschedule('purge_old_device_telemetry');
SELECT cron.unschedule('archive_old_carbon_logs');
SELECT cron.unschedule('archive_old_consent_records');
SELECT cron.unschedule('generate_retention_compliance_report');

-- Eliminar funciones
DROP FUNCTION IF EXISTS purge_expired_children_data();
DROP FUNCTION IF EXISTS purge_old_device_telemetry();
DROP FUNCTION IF EXISTS archive_old_carbon_logs();
DROP FUNCTION IF EXISTS archive_old_consent_records();
DROP FUNCTION IF EXISTS generate_retention_compliance_report();
DROP FUNCTION IF EXISTS calculate_children_retention_cutoff();

```text
## Monitoreo Continuo

El dashboard unificado en `/api/v1/compliance/status` proporciona monitoreo en tiempo real del estado de compliance. Se recomienda:

1. Revisar el dashboard semanalmente
2. Configurar alertas automáticas cuando el estado sea "action_required"
3. Revisar el audit log mensualmente para verificar que los jobs se están ejecutando correctamente
````
