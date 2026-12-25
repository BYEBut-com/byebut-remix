> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Configuración de Supabase para Proyecto Staging

## Instrucciones para Configurar Supabase

### 1. Crear Proyecto en Supabase

1. **Ir a [Supabase Dashboard](<[https://supabase.com/dashboard](https://supabase.com/dashboard)>)**
2. Click en "New Project"
3. Configurar proyecto:
   - **Name:** `byebut-staging`
   - **Database Password:** Generar contraseña segura
   - **Region:** Más cercano a usuarios (ej: East US)
   - **Pricing Plan:** Free tier para staging
   - **Compute:** Micro (CPU: shared, RAM: 1GB)

### 2. Obtener Credenciales

Una vez creado el proyecto, obtener estas credenciales:

````bash
# En Project Settings → API

SUPABASE_URL=[https://byebut-staging.supabase.co](https://byebut-staging.supabase.co)
SUPABASE_ANON_KEY=eyJ_staging_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=eyJ_staging_service_role_key_here
SUPABASE_PROJECT_REF=byebut-staging

# En Database Settings → Connection String

DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.byebut-staging.supabase.co:5432/postgres
SUPABASE_DB_HOST=db.byebut-staging.supabase.co

```text
### 3. Configurar Database Schema

#### 3.1 Ejecutar Migraciones

```bash
# Navegar a la carpeta de migraciones

cd supabase/migrations

# Ejecutar todas las migraciones
#
supabase db reset --linked

```text
#### 3.2 Migraciones Esenciales para Staging

Crear archivo `supabase/migrations/20240903000000_staging_schema.sql`:

```sql
-- Schema base para staging
-- Tabla principal: devices_unified
CREATE TABLE IF NOT EXISTS devices_unified (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT UNIQUE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  device_type TEXT NOT NULL CHECK (device_type IN ('phone', 'tablet', 'computer', 'smart_tv', 'console')),
  storage_mode TEXT NOT NULL DEFAULT 'cloud' CHECK (storage_mode IN ('local', 'cloud', 'hybrid')),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla para telemetría de dispositivos
CREATE TABLE IF NOT EXISTS device_telemetry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  metric_type TEXT NOT NULL,
  metric_value NUMERIC,
  metadata JSONB DEFAULT '{}'::jsonb,
  recorded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de verification_codes
CREATE TABLE IF NOT EXISTS verification_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL,
  device_id TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  used_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes para performance
CREATE INDEX idx_devices_unified_user_id ON devices_unified(user_id);
CREATE INDEX idx_devices_unified_device_id ON devices_unified(device_id);
CREATE INDEX idx_device_telemetry_device_user ON device_telemetry(device_id, user_id);
CREATE INDEX idx_device_telemetry_recorded_at ON device_telemetry(recorded_at);
CREATE INDEX idx_verification_codes_code ON verification_codes(code);
CREATE INDEX idx_verification_codes_expires_at ON verification_codes(expires_at);

```text
### 4. Configurar Row Level Security (RLS)

#### 4.1 Habilitar RLS en todas las tablas

```sql
-- Habilitar RLS en cada tabla
ALTER TABLE devices_unified ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_telemetry ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_codes ENABLE ROW LEVEL SECURITY;

-- Crear policies para devices_unified
CREATE POLICY "Users can view their own devices" ON devices_unified
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own devices" ON devices_unified
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own devices" ON devices_unified
  FOR UPDATE USING (auth.uid() = user_id);

-- Crear policies para device_telemetry
CREATE POLICY "Users can view their device telemetry" ON device_telemetry
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their device telemetry" ON device_telemetry
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Crear policies para verification_codes
CREATE POLICY "Users can view their verification codes" ON verification_codes
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their verification codes" ON verification_codes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their verification codes" ON verification_codes
  FOR UPDATE USING (auth.uid() = user_id);

```text
### 5. Configurar Authentication

#### 5.1 Configurar Email Templates para Staging

En Authentication → Email Templates:

- **Subject prefix:** `[ByeBut Staging]`
- **From email:** `noreply-staging@byebut.com`
- **Redirect URL:** `[https://byebut-staging.vercel.app/auth/callback`](https://byebut-staging.vercel.app/auth/callback`)

#### 5.2 Configurar OAuth Providers (Opcional)

Para pruebas con Google/GitHub:

- Usar credenciales de desarrollo
- Redirect URLs: `[https://byebut-staging.supabase.co/auth/v1/callback`](https://byebut-staging.supabase.co/auth/v1/callback`)

### 6. Configurar Storage (Opcional)

Crear bucket para staging:

```bash
Bucket Name: staging-assets
Public: true
File size limit: 10MB
Allowed MIME types: image/*, application/pdf

```text
### 7. Configurar Edge Functions (Opcional)

Para pruebas de serverless functions:

```bash
supabase functions deploy --project-ref byebut-staging

```text
### 8. Configurar Realtime

En Database → Realtime:

- Habilitar realtime para staging
- Configurar publications para tablas necesarias

### 9. Configurar Database Backups

En Database → Backups:

- **Automatic Backups:** Habilitar
- **Schedule:** Daily
- **Retention:** 7 días
- **Manual Backup:** Antes de cambios importantes

### 10. Configurar Monitoring

En Project Settings → Logs:

- Habilitar log retention (7 días)
- Configurar alertas para errores críticos

---

## Script para Configuración Automática (Supabase CLI)

```bash
# Instalar Supabase CLI

npm install -g supabase

# Login

supabase login

# Enlazar proyecto staging

supabase link --project-ref byebut-staging

# Pull schema remoto

supabase db pull

# Ejecutar migraciones

supabase db push

# Resetear base de datos (solo staging)

supabase db reset --linked

```text
---

## Configuración para Application

### Variables de Entorno para App

```bash
# Frontend (Next.js)

NEXT_PUBLIC_SUPABASE_URL=[https://byebut-staging.supabase.co](https://byebut-staging.supabase.co)
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ_staging_anon_key_here

# Backend (Express)

SUPABASE_URL=[https://byebut-staging.supabase.co](https://byebut-staging.supabase.co)
SUPABASE_ANON_KEY=eyJ_staging_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=eyJ_staging_service_role_key_here
DATABASE_URL=postgresql://postgres:password@db.byebut-staging.supabase.co:5432/postgres

```text
---

## Testing Data para Staging

### 10.1 Insertar Datos de Prueba

```sql
-- Insertar usuarios de prueba
INSERT INTO auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-1111-1111-111111111111',
  'authenticated',
  'authenticated',
  'test-staging@example.com',
  crypt('TestStaging123!', gen_salt('bf')),
  NOW(),
  '{"provider": "email", "providers": ["email"]}',
  '{}',
  NOW(),
  NOW(),
  '',
  '',
  '',
  ''
);

-- Insertar dispositivo de prueba
INSERT INTO devices_unified (
  device_id,
  user_id,
  device_type,
  storage_mode,
  metadata
) VALUES (
  'test-device-staging-001',
  '11111111-1111-1111-1111-111111111111',
  'phone',
  'cloud',
  '{"os": "iOS", "version": "17.0", "testing": true}'
);

```text
---

## Troubleshooting

### Problema: Conexión a Supabase falla

**Solución:**

1. Verificar que el proyecto existe y está activo
2. Verificar credenciales (URL, keys)
3. Verificar que la base de datos está corriendo

### Problema: RLS bloquea operaciones

**Solución:**

1. Verificar que usuario está autenticado
2. Verificar policies en tablas
3. Usar service_role_key para operaciones administrativas

### Problema: Migraciones no aplican

**Solución:**

1. Verificar que Supabase CLI está correctamente configurado
2. Verificar permisos de service_role_key
3. Ejecutar migraciones manualmente en SQL Editor

### Problema: Storage no accesible

**Solución:**

1. Verificar que bucket existe
2. Verificar políticas de RLS en storage
3. Verificar credenciales de anon/service role

---

## Seguridad para Staging

###
1. **NO usar** credenciales de producción en staging
2. **Deshabilitar** servicios no esenciales en staging
3. **Limitar** acceso a datos sensibles
4. **Usar** emails de prueba para auth
5. **Configurar** rate limiting apropiado

---

## Estado Actual del Día 2

✅ **Completado:**

1. Variables de entorno staging creadas
2. Endpoints de health extendidos implementados
3. Configuración de Railway para backend staging
4. Configuración de Vercel para frontend staging

🔧 **En Progreso:** 5. Configuración de Supabase proyecto staging

📋 **Próximo:** 6. Configuración de GitHub Actions para deployment staging 7. Configuración de monitoring básico para staging 8. Verificar endpoints de timeline funcionando
````
