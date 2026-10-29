# Hallazgos: Provisión de Roles de Admin

## Fecha: 2026-08-03

## Problema Identificado

El middleware `requireRole('admin')` en `monitoring.ts` verifica `req.user.role` o `req.user.app_metadata?.role`, pero no hay evidencia de que el rol 'admin' se provisione automáticamente en ningún flujo.

## Análisis del Código

### 1. Middleware de Autenticación (`server/middleware/auth.ts`)

```typescript
export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authentication required',
      });
      return;
    }

    const userRole = req.user.role || req.user.app_metadata?.role || 'user';
    if (!roles.includes(userRole)) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: `Requires one of roles: ${roles.join(', ')}`,
        userRole,
      });
      return;
    }

    next();
  };
}
```

**Observación:** El middleware verifica correctamente el rol, usando `app_metadata.role` como fallback.

### 2. Flujo de Registro (`server/routes/auth.ts`)

```typescript
const { data, error } = await supabaseAdmin.auth.admin.createUser({
  email: email.trim().toLowerCase(),
  password: password.trim(),
  email_confirm: true,
  user_metadata: {
    displayName: displayName?.trim() || email.split('@')[0],
  },
});
```

**Observación:** En el registro, solo se establece `user_metadata.displayName`, NO se establece `app_metadata.role`.

### 3. Roles por Defecto de Supabase

Supabase Auth asigna los siguientes roles por defecto:

- `authenticated` - usuarios autenticados
- `anon` - usuarios no autenticados
- `service_role` - servicio administrativo (no debe usarse en frontend)

**NO existe un rol 'admin' por defecto.**

## Impacto

### Rutas Afectadas

- `GET /api/monitoring/*` - Todas las rutas de monitoreo requieren rol 'admin'
- Cualquier otra ruta que use `requireRole('admin')`

### Comportamiento Actual

1. Usuario se registra normalmente
2. Usuario hace login y obtiene JWT
3. Usuario intenta acceder a `/api/monitoring/logs`
4. Middleware verifica `req.user.role || req.user.app_metadata?.role || 'user'`
5. Como no se seteó el rol 'admin', retorna 403 FORBIDDEN
6. **Nadie puede acceder a las rutas de monitoreo excepto service_role**

## Recomendaciones

### 1. Implementar Provisión Automática de Admin (Inmediata)

#### Opción A: Basado en Email (Simple)

```typescript
// En auth.ts, después de crear usuario
const ADMIN_EMAILS = process.env.ADMIN_EMAILS?.split(',') || [];

if (ADMIN_EMAILS.includes(email.trim().toLowerCase())) {
  await supabaseAdmin.auth.admin.updateUserById(data.user.id, {
    app_metadata: {
      role: 'admin',
      ...data.user.app_metadata,
    },
  });
}
```

#### Opción B: Primer Usuario es Admin (Simples MVPs)

```typescript
// Contar usuarios existentes
const { count } = await supabaseAdmin.from('profiles').select('*', { count: 'exact', head: true });

if (count === 0) {
  // Primer usuario es admin
  await supabaseAdmin.auth.admin.updateUserById(data.user.id, {
    app_metadata: {
      role: 'admin',
      ...data.user.app_metadata,
    },
  });
}
```

#### Opción C: Endpoint Manual de Promoción (Más Seguro)

```typescript
// Nuevo endpoint en auth.ts
router.post('/promote-to-admin', requireAuth, requireRole('admin'), async (req, res) => {
  const { targetUserId } = req.body;

  await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
    app_metadata: {
      role: 'admin',
    },
  });

  res.json({ success: true });
});
```

### 2. Implementar Sistema de Roles Completo (Futuro)

#### Definir Roles

```typescript
enum UserRole {
  USER = 'user',
  ADMIN = 'admin',
  SCHOOL_ADMIN = 'school_admin',
  SCHOOL_TEACHER = 'school_teacher',
  ORGANIZATION_ADMIN = 'organization_admin',
}
```

#### Tabla de Roles en Base de Datos

```sql
CREATE TABLE user_roles (
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'admin', 'school_admin', 'school_teacher', 'organization_admin')),
  granted_by UUID REFERENCES auth.users(id),
  granted_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, role)
);
```

#### Middleware Mejorado

```typescript
export function requireRole(...roles: UserRole[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Verificar JWT
    const userRole = req.user.app_metadata?.role || 'user';

    // Verificar en tabla user_roles para roles adicionales
    const { data: userRoles } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', req.user.id);

    const allRoles = new Set([userRole, ...userRoles.map((r) => r.role)]);

    if (!roles.some((role) => allRoles.has(role))) {
      return res.status(403).json({ error: 'FORBIDDEN' });
    }

    next();
  };
}
```

### 3. Documentación y Procedimientos

#### Para el Equipo

1. **Desarrollo:** Usar variable de entorno `ADMIN_EMAILS` para testing
2. **Staging:** Usar emails de desarrolladores como admins
3. **Producción:** Proceso manual de promoción con aprobación

#### Para Operaciones

1. Procedimiento para promover usuarios a admin
2. Procedimiento para revocar acceso admin
3. Auditoría de cambios de roles

## Implementación Recomendada (Inmediata)

Implementar **Opción A + Opción C**:

1. **Inmediato:** Agregar variable de entorno `ADMIN_EMAILS` para provisión automática
2. **Corto plazo:** Agregar endpoint manual de promoción para casos especiales
3. **Largo plazo:** Implementar sistema completo de roles con tabla en DB

## Plan de Acción

### Fase 1: Solución Rápida (1 día)

1. ✅ Agregar `ADMIN_EMAILS` a variables de entorno
2. ✅ Modificar `auth.ts` para verificar email y setear rol admin
3. ✅ Documentar procedimiento para desarrolladores

### Fase 2: Endpoint Manual (2-3 días)

1. ⏳ Implementar endpoint `/api/auth/promote-to-admin`
2. ⏳ Implementar endpoint `/api/auth/revoke-admin`
3. ⏳ Agregar auditoría de cambios de roles
4. ⏳ Actualizar documentación

### Fase 3: Sistema Completo (1-2 semanas)

1. ⏳ Diseñar esquema de roles
2. ⏳ Crear tabla `user_roles`
3. ⏳ Migrar roles existentes
4. ⏳ Actualizar middleware
5. ⏳ Implementar UI de gestión de roles

## Conclusión

**Estado Crítico:** Actualmente, las rutas de monitoreo son inaccesibles para todos los usuarios porque no existe provisión de roles de admin.

**Prioridad:** Alta - debe corregirse inmediatamente para que el equipo pueda acceder a monitoreo en producción.

**Recomendación:** Implementar Opción A (ADMIN_EMAILS) hoy, Opción C esta semana.

---

## Implementación Completada (2026-08-03)

### Cambios Realizados

#### 1. Variable de Entorno `ADMIN_EMAILS`

**Archivo:** `.env.example`

Agregada la variable de entorno para configurar emails administradores:

```bash
# Comma-separated list of emails that should automatically receive admin role upon registration
# Example: ADMIN_EMAILS="admin@byebut.com,dev@byebut.com,founder@byebut.com"
ADMIN_EMAILS=""
```

#### 2. Auto-Provisión en Registro

**Archivo:** `server/routes/auth.ts`

Agregada lógica en el endpoint `/api/auth/register` para asignar rol admin automáticamente:

```typescript
// Auto-provision admin role if email is in ADMIN_EMAILS list
const adminEmails = process.env.ADMIN_EMAILS?.split(',').map((e) => e.trim().toLowerCase()) || [];
if (adminEmails.includes(email.trim().toLowerCase())) {
  await supabaseAdmin.auth.admin.updateUserById(data.user.id, {
    app_metadata: {
      role: 'admin',
      ...data.user.app_metadata,
    },
  });
  console.log(`[Auth] Auto-provisioned admin role for: ${email.trim().toLowerCase()}`);
}
```

### Procedimiento para Desarrolladores

#### Configuración Local

1. Copiar `.env.example` a `.env` (si no existe)
2. Configurar la variable `ADMIN_EMAILS` con los emails administradores:
   ```bash
   ADMIN_EMAILS="tu-email@byebut.com,otro-admin@byebut.com"
   ```
3. Reiniciar el servidor backend

#### Registro de Admin

1. Usar el endpoint de registro normal: `POST /api/auth/register`
2. Si el email está en `ADMIN_EMAILS`, el rol `admin` se asigna automáticamente
3. Verificar el rol accediendo a `GET /api/auth/me` o `/api/monitoring/*`

#### Verificación

El middleware `requireRole('admin')` ahora verificará:

1. `req.user.role` (si está en el JWT)
2. `req.user.app_metadata?.role` (si está en Supabase metadata)
3. Si no existe ninguno, asume `role: 'user'`

#### Producción

Para producción:

1. Configurar `ADMIN_EMAILS` en las variables de entorno del servicio
2. Usar solo emails de confianza (fundadores, dev leads, ops)
3. Monitorear los logs del servidor para ver asignaciones de admin

### Pruebas Recomendadas

1. Registrar usuario con email en `ADMIN_EMAILS` → debe tener rol admin
2. Registrar usuario con email NO en `ADMIN_EMAILS` → debe tener rol user
3. Acceder a `/api/monitoring/logs` con usuario admin → debe funcionar (200)
4. Acceder a `/api/monitoring/logs` con usuario user → debe fallar (403)
