# Arquitectura e Integración Completa - ByeBut Remix

## 📊 Estado Actual del Sistema

### Componentes Principales

| Componente             | Puerto | Tecnología        | Propósito                                 |
| ---------------------- | ------ | ----------------- | ----------------------------------------- |
| **Frontend (Landing)** | 3000   | Next.js 16        | Landing page, dashboard, UI principal     |
| **Backend API**        | 3002   | Express/Node.js   | API REST, auth, lógica de negocio         |
| **Rust Sidecar**       | 8080   | Rust              | Computaciones pesadas, swarm intelligence |
| **WebSocket Server**   | 8082   | Node.js           | Comunicación en tiempo real               |
| **Supabase**           | -      | PostgreSQL + Auth | Base de datos y autenticación             |
| **Redis**              | 6379   | Redis             | Caching, rate limiting                    |

### Flujo de Datos Actual

````┌─────────────────┐
│   Frontend      │
│   (Next.js)     │
│   Puerto 3000   │
└────────┬────────┘
         │
         │ 1. Auth (Supabase)
         │ 2. API Calls (Express)
         │ 3. WebSocket (Real-time)
         │
    ┌────┴──────────────────────────┐
    │                                 │
┌───▼────────┐              ┌────────▼────────┐
│ Supabase   │              │  Backend API    │
│ Auth + DB  │              │  Express 3002   │
└────────────┘              └────────┬────────┘
                                     │
                          ┌──────────┴──────────┐
                          │                     │
                    ┌─────▼─────┐       ┌──────▼──────┐
                    │   Rust    │       │   Redis     │
                    │ Sidecar   │       │   Cache     │
                    │   8080    │       └─────────────┘
                    └───────────┘

```text
## 🔴 Gaps y Problemas Identificados

### 1. **Configuración de URLs Inconsistente**

**Problema**: Múltiples variables de entorno para URLs que pueden causar confusión.

**Variables Actuales**:

- `FRONTEND_URL=[http://localhost:3100`](http://localhost:3100`)
- `BACKEND_URL=[http://localhost:3102`](http://localhost:3102`)
- `VITE_API_URL=[http://localhost:3102`](http://localhost:3102`)
- `NEXT_PUBLIC_API_URL` (no definida en .env.example)
- `ALLOWED_ORIGINS` (para CORS)

**Impacto**:

- Dificultad para cambiar entre dev/staging/prod
- Errores de CORS si las URLs no coinciden
- Confusión sobre cuál variable usar en cada contexto

**Solución Recomendada**:

```bash
#
NEXT_PUBLIC_API_URL=[http://localhost:3102](http://localhost:3102)  # Frontend usa esta
BACKEND_URL=[http://localhost:3102](http://localhost:3102)          # Backend usa esta
FRONTEND_URL=[http://localhost:3100](http://localhost:3100)         # Backend usa para CORS
ALLOWED_ORIGINS=[http://localhost:3100](http://localhost:3100)      # Backend usa para CORS

```text
### 2. **Next.js API Routes vs Backend Express**

**Problema**: El frontend tiene rutas API en `src/app/api/` pero también llama al backend Express. No está claro cuándo usar cada uno.

**Rutas Next.js Actuales**:

- `src/app/api/carbon/` - Rutas de carbon footprint
- `src/app/api/child-devices/` - Rutas de dispositivos
- `src/app/api/devices/` - Rutas de dispositivos
- `src/app/api/payments/` - Rutas de pagos
- `src/app/api/mercado-pago/` - Rutas de Mercado Pago
- `src/app/api/v1/` - Rutas de API v1

**Rutas Backend Express**:

- Todas las rutas están en `server/routes/`
- Montadas en `/api/v1/` y `/api/`

**Solución Recomendada**:

- **Usar Backend Express** para todas las operaciones de negocio
- **Usar Next.js API Routes** solo para:
  - Server-side rendering (SSR) data fetching
  - Webhooks externos (Mercado Pago, Stripe)
  - Operaciones que requieren secrets de servidor
- **Documentar claramente** qué rutas van a cada servicio

### 3. **CORS Configuration**

**Problema**: La configuración de CORS puede bloquear peticiones en producción.

**Configuración Actual** (server/index.ts):

```typescript
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  process.env.FRONTEND_URL ||
  '[http://localhost:3100'](http://localhost:3100')
)
  .split(',')
  .map((o) => o.trim());

if (process.env.NODE_ENV === 'production') {
  allowedOrigins.push('[https://www.byebut.com'](https://www.byebut.com'));
  allowedOrigins.push('[https://byebut.com'](https://byebut.com'));
}

```text
**Solución Recomendada**:

```typescript
// En .env.production:
ALLOWED_ORIGINS=[https://byebut.com,https://www.byebut.com,https://landing-next.vercel.app](https://byebut.com,https://www.byebut.com,https://landing-next.vercel.app)

// En .env.local:
ALLOWED_ORIGINS=[http://localhost:3100](http://localhost:3100)

```text
### 4. **Mapeo de Endpoints**

**Problema**: No hay un documento claro que mapee qué endpoints del backend corresponden a qué llamadas del frontend.

**Solución**: Ver sección "Mapeo Completo de Endpoints" abajo.

### 5. **Auth Flow**

**Problema**: El frontend usa Supabase Auth pero el backend también tiene endpoints de auth. El flujo no está completamente claro.

**Flujo Actual**:

1. Frontend llama a `supabase.auth.signInWithPassword()`
2. Supabase devuelve session token
3. Frontend incluye token en headers (Authorization: Bearer)
4. Backend valida token con Supabase JWKS

**Gaps**:

- El backend tiene endpoints `/api/auth/login`, `/api/auth/register` que pueden no ser necesarios
- No está claro si el backend valida tokens correctamente

**Solución Recomendada**:

- **Usar Supabase Auth exclusivamente** para autenticación
- **Eliminar endpoints de auth redundantes** del backend
- **Backend solo valida tokens** usando Supabase JWKS
- **Documentar el flujo completo** en un diagrama

### 6. **WebSocket**

**Problema**: El backend tiene WebSocket server en puerto 8082 pero no está claro si el frontend lo usa.

**Solución Recomendada**:

- Verificar si el frontend usa WebSocket
- Si no se usa, eliminar o documentar para futuro uso
- Si se usa, crear cliente WebSocket en el frontend

## 📋 Mapeo Completo de Endpoints

### Backend Express (server/routes/)

#### Auth & User Management

- `POST /api/v1/auth/login` - Login (¿necesario?)
- `POST /api/v1/auth/register` - Registro (¿necesario?)
- `GET /api/v1/auth/me` - Obtener usuario actual
- `POST /api/v1/auth/logout` - Logout
- `GET /api/v1/me` - Perfil de usuario
- `GET /api/v1/user` - Perfil de usuario (alternativa)

#### Organizations

- `GET /api/v1/organizations` - Listar organizaciones
- `POST /api/v1/organizations` - Crear organización
- `GET /api/v1/organizations/:id` - Obtener organización
- `PUT /api/v1/organizations/:id` - Actualizar organización
- `DELETE /api/v1/organizations/:id` - Eliminar organización

#### Devices

- `GET /api/v1/devices` - Listar dispositivos
- `POST /api/v1/devices/register` - Registrar dispositivo
- `GET /api/v1/devices/:id` - Obtener dispositivo
- `PUT /api/v1/devices/:id` - Actualizar dispositivo
- `POST /api/v1/devices/:id/pause` - Pausar dispositivo
- `POST /api/v1/devices/:id/resume` - Reanudar dispositivo
- `DELETE /api/v1/devices/:id` - Eliminar dispositivo

#### Child Devices (Enforcement)

- `GET /api/v1/child-devices/list` - Listar dispositivos de hijos
- `GET /api/v1/child-devices/:id` - Obtener dispositivo de hijo
- `POST /api/v1/child-devices/link-by-code` - Vincular por código
- `POST /api/v1/child-devices/:id/pause` - Pausar dispositivo de hijo
- `POST /api/v1/child-devices/:id/resume` - Reanudar dispositivo de hijo
- `GET /api/v1/child-devices/:id/screen-time` - Obtener tiempo de pantalla

#### Payments (Mercado Pago)

- `GET /api/v1/payments/config` - Obtener configuración de pagos
- `POST /api/v1/payments/subscription-plan` - Crear plan de suscripción
- `POST /api/v1/payments/checkout` - Crear checkout
- `GET /api/v1/payments/subscription/status` - Obtener estado de suscripción
- `POST /api/v1/payments/family-subscription` - Crear suscripción familiar

#### Swarm & AI

- `GET /api/v1/swarm/decisions` - Obtener decisiones del swarm
- `POST /api/v1/swarm/dispatch` - Dispatch evento al swarm
- `GET /api/v1/swarm/autonomy` - Obtener nivel de autonomía

#### Analytics & Metrics

- `GET /api/v1/analytics` - Analytics general
- `GET /api/v1/dashboard-analytics` - Analytics del dashboard
- `GET /api/v1/enterprise-metrics` - Metrics empresariales
- `GET /api/v1/performance` - Métricas de rendimiento

### Frontend API Client (src/lib/api.ts)

El frontend usa un cliente API centralizado que llama al backend Express:

```typescript
const API_BASE_URL =
  process.env.NODE_ENV === 'production'
    ? process.env.NEXT_PUBLIC_API_URL || '/api'
    : process.env.NEXT_PUBLIC_API_URL || '[http://localhost:3102';](http://localhost:3102';)

```text
**Funciones API Principales**:

- `authApi.login()` - Llama a `/api/auth/login`
- `authApi.register()` - Llama a `/api/auth/register`
- `organizationsApi.list()` - Llama a `/api/organizations`
- `devicesApi.list()` - Llama a `/api/devices`
- `childDevicesApi.list()` - Llama a `/api/child-devices/list`
- `paymentsApi.getConfig()` - Llama a `/api/payments/config`
- `swarmApi.getDecisions()` - Llama a `/api/swarm/decisions`

### Next.js API Routes (src/app/api/)

Estas rutas son server-side functions de Next.js:

- `GET /api/carbon/*` - Carbon footprint calculations
- `GET /api/child-devices/*` - Child device operations
- `GET /api/devices/*` - Device operations
- `POST /api/payments/*` - Payment operations
- `POST /api/mercado-pago/*` - Mercado Pago webhooks
- `GET /api/v1/*` - API v1 proxy

## 🔧 Recomendaciones Específicas

### 1. Estandarizar Variables de Entorno

**Crear archivo `.env.example` actualizado**:

```bash
# ===== FRONTEND (Next.js) =====

NEXT_PUBLIC_SUPABASE_URL=[https://your-project.supabase.co](https://your-project.supabase.co)
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
NEXT_PUBLIC_API_URL=[http://localhost:3102](http://localhost:3102)  # Backend API URL

# ===== BACKEND (Express) =====

PORT=3002
NODE_ENV=development
BACKEND_URL=[http://localhost:3102](http://localhost:3102)
FRONTEND_URL=[http://localhost:3100](http://localhost:3100)
ALLOWED_ORIGINS=[http://localhost:3100](http://localhost:3100)

# ===== SUPABASE =====

SUPABASE_URL=[https://your-project.supabase.co](https://your-project.supabase.co)
SUPABASE_SECRET_KEY=sb_secret_your_key
SUPABASE_SERVICE_ROLE_KEY=eyJ_your_service_role_key

# ===== DATABASE =====

DATABASE_URL=postgresql://postgres.project:password@host:5432/postgres

# ===== REDIS =====

REDIS_URL=redis://localhost:6379

# ===== SECURITY =====

JWT_SECRET=your_64_character_jwt_secret
SESSION_SECRET=your_32_character_session_secret

# ===== RUST SIDECAR =====

RUST_SIDECAR_URL=[http://localhost:8080](http://localhost:8080)

# ===== MERCADO PAGO =====

MERCADOPAGO_PUBLIC_KEY=TEST-your-public-key
MERCADOPAGO_ACCESS_TOKEN=TEST-your-access-token
FORCE_SIMULATION_MODE=true

```text
### 2. Configurar CORS Correctamente

**En desarrollo** (.env.local):

```bash
ALLOWED_ORIGINS=[http://localhost:3100,http://localhost:3102](http://localhost:3100,http://localhost:3102)
FRONTEND_URL=[http://localhost:3100](http://localhost:3100)

```text
**En producción Railway** (.env.railway.production):

```bash
ALLOWED_ORIGINS=[https://byebut.com,https://www.byebut.com,https://landing-next.vercel.app](https://byebut.com,https://www.byebut.com,https://landing-next.vercel.app)
FRONTEND_URL=[https://byebut.com](https://byebut.com)

```text
**En producción Vercel** (.env.production):

```bash
ALLOWED_ORIGINS=[https://byebut.com,https://www.byebut.com](https://byebut.com,https://www.byebut.com)
FRONTEND_URL=[https://byebut.com](https://byebut.com)
NEXT_PUBLIC_API_URL=/api  # Usa serverless functions

```text
### 3. Simplificar Auth Flow

**Recomendación**: Usar exclusivamente Supabase Auth

**Pasos**:

1. Frontend usa `supabase.auth.signInWithPassword()`
2. Supabase devuelve session token
3. Frontend incluye token en headers: `Authorization: Bearer <token>`
4. Backend valida token usando Supabase JWKS
5. Backend no necesita endpoints de login/register propios

**Eliminar del backend**:

- `POST /api/v1/auth/login` (no necesario)
- `POST /api/v1/auth/register` (no necesario)
- `POST /api/v1/auth/logout` (no necesario)

**Mantener en el backend**:

- `GET /api/v1/auth/me` - Validar token y devolver usuario
- Middleware de auth para validar tokens

### 4. Documentar y Testear Endpoints

**Crear script de test de endpoints**:

```typescript
// scripts/test-endpoints.ts
import { request } from '../landing-next/src/lib/api';

async function testEndpoints() {
  console.log('Testing API endpoints...');

  // Test health check
  const health = await healthApi.check();
  console.log('Health:', health);

  // Test organizations
  const orgs = await organizationsApi.list();
  console.log('Organizations:', orgs);

  // Test devices
  const devices = await devicesApi.list();
  console.log('Devices:', devices);
}

```text
### 5. Implementar Error Handling Centralizado

**En el frontend** (src/lib/api.ts):

```typescript
// Ya existe, pero verificar que maneje todos los casos:

- 401 Unauthorized → Refresh token
- 403 Forbidden → Mostrar error de permisos
- 404 Not Found → Mostrar error de recurso no encontrado
- 500 Server Error → Mostrar error genérico
- Network Error → Mostrar error de conexión

```text
**En el backend** (server/middleware/errorHandler.ts):

```typescript
// Ya existe, pero verificar:

- Logging de errores
- Response format consistente
- No exponer información sensible

```text
### 6. Implementar Monitoring

**Health Checks**:

- `GET /health` - Health check básico
- `GET /api/health` - Health check detallado
- `GET /api/health/admin` - Health check admin (requiere token)

**Metrics**:

- `GET /api/metrics` - Métricas básicas
- `GET /api/metrics/admin` - Métricas detalladas (requiere token)

**Logging**:

- Request logging middleware
- Error logging middleware
- Performance metrics

## 🧪 Testing y Debugging

### Test de Conexión

**1. Verificar que el backend está corriendo**:

```bash
curl [http://localhost:3102/health](http://localhost:3102/health)

```text
**2. Verificar CORS**:

```bash
curl -H "Origin: [http://localhost:3100"](http://localhost:3100") \
     -H "Access-Control-Request-Method: GET" \
     -X OPTIONS [http://localhost:3102/api/v1/organizations](http://localhost:3102/api/v1/organizations)

```text
**3. Verificar auth**:

```bash
curl -H "Authorization: Bearer <token>" \
     [http://localhost:3102/api/v1/auth/me](http://localhost:3102/api/v1/auth/me)

```text
### Debugging Checklist

**Frontend no conecta al backend**:

- [ ] Backend está corriendo en puerto 3002
- [ ] NEXT_PUBLIC_API_URL está configurado correctamente
- [ ] CORS permite el origen del frontend
- [ ] No hay firewall bloqueando la conexión

**Auth falla**:

- [ ] Supabase está configurado correctamente
- [ ] JWT_SECRET coincide entre frontend y backend
- [ ] Token se está enviando en headers
- [ ] Token no está expirado

**WebSocket no conecta**:

- [ ] WebSocket server está corriendo en puerto 8082
- [ ] Frontend tiene cliente WebSocket
- [ ] No hay proxy bloqueando WebSocket

**Redis no conecta**:

- [ ] Redis está corriendo en puerto 6379
- [ ] REDIS_URL está configurado correctamente
- [ ] No hay firewall bloqueando Redis

## 📚 Documentación Recomendada

### 1. Diagrama de Arquitectura

Crear diagrama visual mostrando:

- Todos los componentes
- Flujo de datos
- Puertos
- Conexiones

### 2. Guía de API

Documentar:

- Todos los endpoints
- Request/response schemas
- Authentication requirements
- Rate limits

### 3. Guía de Deployment

Documentar:

- Variables de entorno por ambiente
- Pasos de deployment
- Health checks post-deployment
- Rollback procedures

### 4. Guía de Troubleshooting

Documentar:

- Problemas comunes
- Soluciones
- Logs a revisar
- Commands útiles

## 🚀 Próximos Pasos

### Inmediato (Esta semana)

1. Estandarizar variables de entorno
2. Configurar CORS correctamente
3. Testear todos los endpoints principales
4. Documentar auth flow

### Corto Plazo (2 semanas)

1. Eliminar endpoints de auth redundantes
2. Implementar error handling mejorado
3. Agregar monitoring completo
4. Crear guía de API

### Mediano Plazo (1 mes)

1. Optimizar performance
2. Implementar caching agresivo
3. Agregar tests E2E
4. Documentar arquitectura completa

## 📞 Soporte

Si tienes problemas:

1. Revisa los logs del backend: `server/logs/`
2. Revisa los logs del frontend: Next.js console
3. Usa los health checks para diagnosticar
4. Consulta esta guía de troubleshooting
````
