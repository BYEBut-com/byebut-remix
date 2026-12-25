> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🗄️ Supabase - Configuración de Producción

**Tiempo total estimado: 30 minutos**

---

## 📋 Tabla de Contenidos

1. [Credenciales](#credenciales)
2. [SMTP Email Configuration](#smtp-email-configuration)
3. [RLS Policies](#rls-policies)
4. [Backups & PITR](#backups--pitr)
5. [Monitoreo](#monitoreo)
6. [Verificación](#verificación)

---

## 🔑 Credenciales

### Paso 1: Obtener Credenciales

**En Supabase Dashboard → Project Settings → API:**

Copiar:

- **SUPABASE_URL**: `[https://xxxxxxxx.supabase.co`](https://xxxxxxxx.supabase.co`)
- **SUPABASE_PUBLISHABLE_KEY**: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`
- **SUPABASE_SERVICE_ROLE_KEY**: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` (⚠️ SECRETO)
- **DATABASE_URL**: `postgresql://postgres.xxxxxxxx:xxxxxxxx@aws-0-xxx.supabase.com:5432/postgres`

### Paso 2: Guardar en Environment Variables

**Railway:**

````env
SUPABASE_URL=<copiar desde arriba>
SUPABASE_PUBLISHABLE_KEY=<copiar desde arriba>
SUPABASE_SERVICE_ROLE_KEY=<copiar desde arriba>
DATABASE_URL=<copiar desde arriba>

```text
**Vercel:**

```env
NEXT_PUBLIC_SUPABASE_URL=<copiar desde arriba>
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<copiar desde arriba>

```text
---

## 📧 SMTP Email Configuration

### Paso 1: Elegir Provider

**Opciones recomendadas:**

1. **SendGrid** (recomendado) - $20/mes, 50k emails/mes
2. **Mailgun** - $20/mes, 50k emails/mes
3. **Resend** - $20/mes, 100 emails libres

### Paso 2: Configurar SendGrid (recomendado)

**En SendGrid Dashboard:**

1. Ir a: [https://app.sendgrid.com/settings/api_keys](https://app.sendgrid.com/settings/api_keys)
2. Click "Create API Key"
3. Name: "ByeBut Supabase"
4. Permission: Full Access
5. Click "Create & Copy"
6. Copiar el API Key: `[REDACTED_SENDGRID_API_KEY]`

**En Supabase Dashboard:**

1. Ir a: Project Settings → Email Configuration
2. Seleccionar: **SendGrid**
3. Llenar:
   - **SendGrid API Key**: `[REDACTED_SENDGRID_API_KEY]`
   - **From Email**: `noreply@byebut.com`
   - **From Name**: `ByeBut`
1. Click "Save"

### Paso 3: Test Email

**En Supabase Dashboard:**

1. Ir a: Authentication → Email Templates
2. Ir a: "Confirm signup" template
3. Click "Send test email"
4. Ingresar email de prueba
5. Verificar que email llega en bandeja de entrada

### Paso 4: Configurar Email Templates

**Templates disponibles:**

1. **Confirm signup** (obligatorio)
   - Enviado cuando usuario se registra
   - Debe incluir link de confirmación

1. **Magic Link** (opcional)
   - Para login sin contraseña
   - Link con token temporal

1. **Reset password** (recomendado)
   - Para reset de contraseña
   - Link con token temporal

**Personalizar templates:**

En Supabase Dashboard → Authentication → Email Templates:

- Cambiar sender
- Personalizar asunto
- Personalizar contenido HTML

---

## 🔐 RLS Policies

### Paso 1: Ejecutar Script SQL

**En Supabase Dashboard → SQL Editor:**

1. Crear nueva query
2. Copiar y ejecutar: `supabase/PRODUCTION_SUPABASE_SETUP.sql`
3. Ejecutar **SECCIÓN 1** (verificación)
4. Ejecutar **SECCIÓN 2** (habilitar RLS)
5. Ejecutar **SECCIÓN 7** (verificación final)

### Paso 2: Verificar RLS está habilitado

**Ejecutar en SQL Editor:**

```sql
SELECT
  tablename,
  rowsecurity as "RLS Enabled"
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('subscriptions', 'profiles', 'devices', 'audit_log')
ORDER BY tablename;

```text
**Resultado esperado:**

```tablename         | RLS Enabled
================== | ============
audit_log         | true
devices           | true
profiles          | true
subscriptions     | true

```text
### Paso 3: Verificar Policies

**Ejecutar en SQL Editor:**

```sql
SELECT
  tablename,
  policyname,
  qual as "WHERE clause"
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

```text
**Debe haber mínimo 12+ policies:**

- 4 en subscriptions
- 3 en profiles
- 3 en audit_log
- 2 en security_events

---

## 💾 Backups & PITR

### Paso 1: Configurar Backups Automáticos

**En Supabase Dashboard:**

1. Ir a: Project Settings → Backups
2. Configurar:
   - **Backup Frequency**: Daily (recomendado)
   - **Backup Retention**: 30 days
1. Guardar cambios

### Paso 2: Habilitar Point-in-Time Recovery (PITR)

**En Supabase Dashboard:**

1. Ir a: Project Settings → Backups
2. Activar: "Point-in-Time Recovery (PITR)"
   - Permite recuperar estado de BD en cualquier momento de los últimos 7 días
1. Guardar cambios

### Paso 3: Test Backup Manual

**Para verificar que los backups funcionan:**

1. Ir a: Project Settings → Backups
2. Click "Back up now"
3. Esperar a que complete (⏱️ ~5-10 min)
4. Verificar estado: Green checkmark

### Paso 4: Documentar Backup Process

**Crear documento con:**

- Frecuencia de backups: Daily
- Retención: 30 days
- PITR: 7 days
- Último backup: [timestamp]
- Testeado restore: [Yes/No] - [fecha]

---

## 📊 Monitoreo

### Paso 1: Ejecutar Script de Monitoreo

**Para activar tareas automáticas de monitoreo:**

```bash
# Copiar script de cron a backend

cp server/cron/supabase-production-tasks.ts server/cron/

# Instalar dependencia (si no está)

npm install node-cron

# Test manual

npx ts-node server/cron/supabase-production-tasks.ts

```text
### Paso 2: Crear Tabla de Logs (opcional)

**En Supabase Dashboard → SQL Editor:**

```sql
-- Crear tabla para logs de cron jobs
CREATE TABLE IF NOT EXISTS public.cron_execution_logs (
  id BIGSERIAL PRIMARY KEY,
  cron_job_name TEXT NOT NULL,
  execution_date TIMESTAMP WITH TIME ZONE NOT NULL,
  status TEXT NOT NULL, -- 'all_passed', 'some_failed'
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índice para búsquedas rápidas
CREATE INDEX IF NOT EXISTS idx_cron_execution_logs_date
  ON public.cron_execution_logs(execution_date DESC);

```text
### Paso 3: Programar Cron Job en Railway

**En Railway Dashboard:**

1. Variables → Agregar scheduler (si aplica)
2. O: configurar en `server/index.ts` para llamar automáticamente

**En `server/index.ts`:**

```typescript
import { scheduleSupabaseProductionTasks } from './cron/supabase-production-tasks.js';

// Después de conectar Supabase
const supabaseScheduler = scheduleSupabaseProductionTasks();
supabaseScheduler.start();

logger.info('✅ Supabase production tasks scheduler started');

```text
### Paso 4: Monitorear Logs

**Ver ejecuciones de cron jobs:**

```sql
SELECT
  cron_job_name,
  execution_date,
  status,
  details->'total_tasks' as total_tasks,
  details->'successful_tasks' as successful,
  details->'failed_tasks' as failed
FROM public.cron_execution_logs
ORDER BY execution_date DESC
LIMIT 10;

```text
---

## ✅ Verificación

### Verificación 1: Health Check desde Backend

```bash
curl [https://byebut-backend-production.railway.app/health](https://byebut-backend-production.railway.app/health)

#
{
  "status": "healthy",
  "supabase": "connected",
  "database": "healthy",
  "redis": "connected",
  "rls": "enabled"
}

```text
### Verificación 2: Test Email Confirmation

1. Abrir: [https://www.byebut.com](https://www.byebut.com)
2. Click "Registrarse"
3. Llenar formulario con email de prueba
4. Submit
5. Verificar email de confirmación llega
6. Click link de confirmación
7. Dashboard debe permitir acceso

### Verificación 3: Datos en BD

**Ejecutar en Supabase SQL Editor:**

```sql
-- Ver users creados
SELECT COUNT(*) as total_users FROM auth.users;

-- Ver profiles creados
SELECT COUNT(*) as total_profiles FROM public.profiles;

-- Ver subscriptions creados
SELECT COUNT(*) as total_subscriptions FROM public.subscriptions;

-- Ver audit logs
SELECT COUNT(*) as total_logs FROM public.audit_log;

```text
### Verificación 4: RLS Funciona

**Ejecutar desde el backend con un JWT user token:**

```bash
# Esto debería retornar solo datos del usuario autenticado

curl [https://byebut-backend-production.railway.app/api/auth/me](https://byebut-backend-production.railway.app/api/auth/me) \
  -H "Authorization: Bearer YOUR_USER_JWT_TOKEN"

# Esto debería retornar error 401 (RLS bloqueando acceso sin token)

curl [https://byebut-backend-production.railway.app/api/auth/me](https://byebut-backend-production.railway.app/api/auth/me)

```text
### Verificación 5: Backups Funcionan

**En Supabase Dashboard:**

1. Ir a: Project Settings → Backups
2. Verificar que hay backups listados
3. Ver último backup completado

---

## 🆘 Troubleshooting

### Email confirmation no se envía

**Causas comunes:**

- [ ] SMTP no está configurado
- [ ] SendGrid API Key inválida
- [ ] Email template no está habilitado

**Solución:**

1. Verificar SendGrid API Key válida
2. Verificar email template "Confirm signup" está activo
3. Test manual: Project Settings → Email Configuration → Send test email
4. Revisar logs en SendGrid dashboard

### RLS policies no funcionan

**Causa:**

- RLS no está habilitado en tabla

**Solución:**

```sql
-- Verificar
SELECT rowsecurity FROM pg_tables WHERE tablename = 'subscriptions';

-- Si es false, habilitar:
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

```text
### Backup no se completa

**Causa:**

- Espacio en disco insuficiente
- Base de datos muy grande

**Solución:**

1. Ejecutar `VACUUM` para liberar espacio
2. Contactar Supabase support si problema persiste

### Database URL no funciona

**Causa:**

- Database password expiró
- URL inválida

**Solución:**

1. Ir a: Project Settings → Database
2. Reset password si es necesario
3. Copiar Database URL nueva

---

## 📚 Comandos Útiles

```sql
-- Ver tamaño de la base de datos
SELECT pg_size_pretty(pg_database_size('postgres'));

-- Ver tablas ordenadas por tamaño
SELECT
  schemaname,
  tablename,
  pg_size_pretty(pg_total_relation_size(schemaname || '.' || tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname || '.' || tablename) DESC;

-- Limpiar espacio (VACUUM)
VACUUM ANALYZE;

-- Ver conexiones activas
SELECT * FROM pg_stat_activity;

-- Ver queries lentas (si log_statement está activo)
SELECT query, calls, mean_exec_time FROM pg_stat_statements ORDER BY mean_exec_time DESC LIMIT 10;

```text
---

## 📞 Documentos Relacionados

- `PRODUCTION_CONFIG_CHECKLIST.md` - Checklist completo
- `PRODUCTION_SETUP_QUICK_START.md` - Setup rápido
- `supabase/PRODUCTION_SUPABASE_SETUP.sql` - Script SQL
- `server/cron/supabase-production-tasks.ts` - Cron job

---

## ✨ Resumen

✅ **Supabase configurado para producción cuando:**

- [x] Email confirmation habilitado con SMTP
- [x] RLS policies activas en todas las tablas
- [x] Backups automáticos diarios activados
- [x] PITR (Point-in-Time Recovery) habilitado
- [x] Monitoreo y health checks configurados
- [x] Test de registración completo funciona
- [x] Test de email confirmación funciona

🚀 **Listo para producción!**
````
