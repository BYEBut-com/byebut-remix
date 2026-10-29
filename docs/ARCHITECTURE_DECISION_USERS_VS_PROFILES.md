# Decisión Arquitectónica: Users vs Profiles

**Fecha:** 2026-08-02
**Estado:** ✅ RESUELTO
**Decisión:** Usar `profiles` como tabla principal, eliminando tabla `users` independiente

---

## Contexto

Históricamente existían dos tablas compitiendo:

- `users` (tabla local con auth propia)
- `profiles` (tabla que extiende `auth.users` de Supabase)

Esto causaba:

- Duplicación de datos (email, display_name, timestamps)
- Confusión sobre dónde consultar información de usuario
- Foreign keys inconsistentes (`devices.owner_user_id` vs `devices.owner_id`)
- Triggers complejos intentando mantener ambas sincronizadas

## Decisión

**Usar exclusivamente `profiles` como tabla principal de usuarios**

### Arquitectura Final

````auth.users (Supabase Auth - maneja autenticación)
    ↓ (1:1)
profiles (nuestra tabla - extiende con datos de aplicación)
    ↓ (1:N)
devices, children, subscriptions, etc.

```text
### Tabla Profiles (Canónica)

```sql
CREATE TABLE profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    display_name VARCHAR(100),
    full_name TEXT,
    avatar_url TEXT,
    user_type TEXT CHECK (user_type IN ('family', 'corporate')),
    timezone VARCHAR(50) DEFAULT 'UTC',
    language VARCHAR(10) DEFAULT 'es',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

```text
### Trigger Auto-Sync

```sql
CREATE TRIGGER on_auth_user_created
    AFTER INSERT OR UPDATE ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION handle_new_user_profiles();

```text
Cuando un usuario se registra vía Supabase Auth:

1. Se crea registro en `auth.users` (email, password hash, metadata)
2. Trigger automáticamente crea registro en `profiles` (id sincronizado)
3. Toda la lógica de aplicación usa `profiles`

---

## Migración Realizada

### 1. Tabla `users` antigua → `users_backup`

La tabla `users` local fue renombrada a `users_backup` para preservar datos históricos:

```sql
ALTER TABLE IF EXISTS users RENAME TO users_backup;

```text
### 2. Foreign Keys Actualizadas

Todas las referencias ahora apuntan a `profiles`:

- `devices.owner_user_id` → `profiles.id`
- `children.parent_id` → `profiles.id`
- `subscriptions.user_id` → `profiles.id`
- `organizations.owner_user_id` → `profiles.id`
- etc.

### 3. Código de Aplicación

Actualizar todas las queries:

**ANTES:**

```typescript
const { data } = await supabase.from('users').select('*').eq('id', userId);

```text
**DESPUÉS:**

```typescript
const { data } = await supabase.from('profiles').select('*').eq('id', userId);

```text
---

## Ventajas de Esta Arquitectura

### ✅ Seguridad

- Separación clara: `auth.users` (autenticación) vs `profiles` (aplicación)
- Row Level Security (RLS) más simple
- No almacenamos password hashes en nuestra tabla

### ✅ Cumplimiento Supabase

- Sigue el patrón recomendado de Supabase
- Aprovecha funcionalidades de auth (OAuth, MFA, email verification)
- Integración nativa con `auth.uid()`

### ✅ Escalabilidad

- Una única fuente de verdad para datos de usuario
- Foreign keys consistentes
- Queries más eficientes (menos JOINs)

### ✅ Mantenibilidad

- Schema más simple de entender
- No hay sincronización manual entre tablas
- Trigger automático mantiene consistencia

---

## Patrón de Uso

### Registro de Usuario

```typescript
// 1. Supabase Auth crea el usuario
const { data: authData, error } = await supabase.auth.signUp({
  email: 'user@example.com',
  password: 'secure_password',
  options: {
    data: {
      display_name: 'John Doe',
      user_type: 'family',
    },
  },
});

// 2. Trigger automáticamente crea registro en profiles
// 3. Ya podemos usar profiles.id = authData.user.id

```text
### Query de Usuario Actual

```typescript
const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single();

```text
### Join con Dispositivos

```typescript
const { data: devices } = await supabase
  .from('devices')
  .select(
    `
    *,
    owner:profiles!owner_user_id(id, display_name, email)
  `
  )
  .eq('owner_user_id', userId);

```text
---

## Compatibilidad con Auth Providers

Esta arquitectura soporta múltiples proveedores de auth:

- ✅ Email/Password (Supabase Auth)
- ✅ OAuth (Google, GitHub, etc.)
- ✅ Magic Links
- ✅ Phone Auth (SMS)

Todos crean registro en `auth.users` → trigger crea `profiles` automáticamente.

---

## Rollback (si fuera necesario)

Si necesitamos revertir:

```sql
-- 1. Renombrar profiles → profiles_backup
ALTER TABLE profiles RENAME TO profiles_backup;

-- 2. Restaurar users_backup → users
ALTER TABLE users_backup RENAME TO users;

-- 3. Actualizar foreign keys
-- (ejecutar scripts de migración inversa)

```text
**⚠️ NO RECOMENDADO**: La arquitectura actual es la correcta.

---

## Referencias

- [Supabase Auth Schema]([https://supabase.com/docs/guides/auth/managing-user-data](https://supabase.com/docs/guides/auth/managing-user-data))
- Migrations:
  - `migrations/012_unify_users_profiles.sql` (intento inicial)
  - `migrations/042_cleanup_users_table.sql` (backup de users)
  - `supabase/migrations/20260802000001_consolidated_schema.sql` (esquema final)

---

## Estado Actual del Código

### ✅ Completado

- Schema de base de datos consolidado
- Trigger de auto-sync configurado
- RLS policies actualizadas
- Migraciones Supabase CLI organizadas

### 🔄 Pendiente

- Actualizar código TypeScript/React que use `from('users')`
- Actualizar tipos TypeScript (`User` → `Profile`)
- Actualizar documentación de API
- Verificar seeds y fixtures de tests

---

**Decisión Final:** Usar `profiles` como única tabla de usuarios de aplicación, enlazada 1:1 con `auth.users` de Supabase Auth.
````
