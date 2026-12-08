# Guía de Provisión de Roles de Admin

## Fecha: 2026-08-03

## Resumen

Esta guía documenta el procedimiento para configurar y usar la provisión automática de roles de administrador en el sistema ByeBut.

---

## Configuración

### 1. Variables de Entorno

Agregar o modificar la variable `ADMIN_EMAILS` en tu archivo `.env`:

````bash
# Emails que recibirán rol admin automáticamente al registrarse
# Separados por comas, sin espacios

ADMIN_EMAILS="admin@byebut.com,dev@byebut.com,founder@byebut.com"

```text
**Notas:**

- Los emails deben estar en minúsculas (el sistema los normaliza)
- Si está vacío (`ADMIN_EMAILS=""`), nadie recibe rol admin automáticamente
- No incluir espacios entre los emails

### 2. Reiniciar Servidor

Después de cambiar las variables de entorno, reiniciar el backend:

```bash
npm run dev:server
# o

npm run start

```text
---

## Uso

### Registro de Usuario Admin

El proceso es idéntico al registro normal, pero si el email está en `ADMIN_EMAILS`, el rol se asigna automáticamente:

```bash
curl -X POST [http://localhost:3102/api/auth/register](http://localhost:3102/api/auth/register) \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@byebut.com",
    "password": "SecurePassword123!",
    "displayName": "Admin User"
  }'

```text
**Respuesta esperada:**

```json
{
  "message": "User registered successfully",
  "userId": "uuid-del-usuario",
  "email": "admin@byebut.com",
  "displayName": "Admin User",
  "token": "jwt-token",
  "expiresAt": "2026-08-03T12:00:00.000Z"
}

```text
**En el servidor verás:**

```[Auth] Auto-provisioned admin role for: admin@byebut.com

```text
### Verificación del Rol

Para verificar que el rol se asignó correctamente:

```bash
curl -X GET [http://localhost:3102/api/auth/me](http://localhost:3102/api/auth/me) \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

```text
O acceder a cualquier ruta protegida con `requireRole('admin')`:

```bash
curl -X GET [http://localhost:3102/api/monitoring/logs](http://localhost:3102/api/monitoring/logs) \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

```text
**Si es admin:** `200 OK` con los datos solicitados
**Si NO es admin:** `403 FORBIDDEN` con mensaje de error

---

## Ambientes

### Desarrollo Local

```bash
# .env.local o .env

ADMIN_EMAILS="tu-email-dev@byebut.com,otro-dev@byebut.com"

```text
### Staging

```bash
# Variables de entorno en servicio de staging

ADMIN_EMAILS="dev-lead@byebut.com,qa-lead@byebut.com"

```text
### Producción

```bash
# Variables de entorno en servicio de producción

ADMIN_EMAILS="founder@byebut.com,cto@byebut.com,ops@byebut.com"

```text
---

## Troubleshooting

### El usuario no recibió rol admin

**Posibles causas:**

1. Email no está en `ADMIN_EMAILS` (verificar spelling y minúsculas)
2. Variable de entorno no está configurada correctamente
3. Servidor no se reinició después del cambio
4. El usuario ya existía antes de configurar `ADMIN_EMAILS`

**Solución para usuarios existentes:**

```bash
# Usar Supabase Dashboard o SQL Editor para actualizar manualmente

UPDATE auth.users
SET app_metadata = jsonb_set(
  COALESCE(app_metadata, '{}'::jsonb),
  '{role}',
  '"admin"'
)
WHERE email = 'admin@byebut.com';

```text
### Error 403 en rutas de monitoreo

**Verificar:**

1. Que el JWT token es válido y no expiró
2. Que el usuario tiene `app_metadata.role = 'admin'`
3. Que el middleware `requireRole('admin')` está funcionando correctamente

```bash
# Decodificar el JWT para ver su contenido (usar jwt.io o herramienta similar)
# Verificar que contiene el rol en app_metadata

```text
---

## Seguridad

### Best Practices

1. **Mínimo Privilegio:** Solo asignar rol admin a quienes realmente lo necesitan
2. **Rotación:** Revisar periódicamente la lista de admins en producción
3. **Auditoría:** Monitorear los logs del servidor para ver asignaciones de admin
4. **Secretos:** Nunca commitear el archivo `.env` con emails reales

### Procedimiento de Revocación

Para revocar el rol admin de un usuario:

```sql
-- En Supabase SQL Editor
UPDATE auth.users
SET app_metadata = app_metadata - 'role'
WHERE email = 'usuario-a-revocar@byebut.com';

```text
O usar el endpoint manual de promoción (Fase 2 - pendiente de implementación).

---

## Pruebas

### Test 1: Registro con email admin

```bash
# 1. Configurar ADMIN_EMAILS con tu email
# 2. Registrar usuario
# 3. Verificar rol en /api/auth/me
# Expected: role = 'admin'

```text
### Test 2: Registro con email normal

```bash
# 1. Registrar usuario con email NO en ADMIN_EMAILS
# 2. Verificar rol en /api/auth/me
# Expected: role = 'user' o null

```text
### Test 3: Acceso a rutas protegidas

```bash
# 1. Con token admin: GET /api/monitoring/logs
# Expected: 200 OK

# 2. Con token user: GET /api/monitoring/logs
# Expected: 403 FORBIDDEN

```text
---

## Próximos Pasos (Fase 2)

La Fase 1 implementa provisión automática basada en emails. La Fase 2 agregará:

1. **Endpoint manual de promoción:** `POST /api/auth/promote-to-admin`
2. **Endpoint manual de revocación:** `POST /api/auth/revoke-admin`
3. **Auditoría de cambios de roles:** Log de quién promovió a quién y cuándo
4. **UI de gestión de roles:** Interfaz para administradores gestionar roles

---

## Referencias

- Documentación completa: `ADMIN_ROLE_PROVISION_HALLAZGOS.md`
- Código de implementación: `server/routes/auth.ts`
- Middleware de autenticación: `server/middleware/auth.ts`
````
