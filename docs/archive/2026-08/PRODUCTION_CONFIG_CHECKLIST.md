# 🚀 ByeBut Remix - Configuración Completa para Producción

**Última actualización:** 19 de agosto de 2026  
**Estado:** LISTO PARA IMPLEMENTACIÓN  
**Tiempo estimado:** 2-3 horas  

---

## 📋 TABLA DE CONTENIDOS

1. [Estado Actual](#estado-actual)
2. [Mercado Pago](#mercado-pago)
3. [Supabase](#supabase)
4. [Vercel Frontend](#vercel-frontend)
5. [Railway Backend](#railway-backend)
6. [Seguridad](#seguridad)
7. [Testing & Validación](#testing--validación)
8. [Paso a Paso de Implementación](#paso-a-paso-de-implementación)

---

## 🔍 ESTADO ACTUAL

### ✅ Completado
- **Backend Express.js** en servidor con Helmet, CORS, rate limiting
- **Frontend Next.js** con autenticación Supabase y Zustand store
- **Integración Mercado Pago** con webhooks, firma HMAC, idempotencia
- **Base de datos Supabase** con tablas, RLS policies
- **Monitoreo**: Loki logger, Sentry integration, error tracking
- **102 tests** con 100% pass rate en Mercado Pago

### ⚠️ Configuración Pendiente (MVP → PROD)
- **Credenciales reales** de Mercado Pago (TEST → PROD)
- **SMTP en Supabase** para email confirmation (MVP deshabilitado)
- **Variables de entorno** en Railway, Vercel, secrets
- **Rate limiting distribuido** con Redis (en desarrollo usa memory store)
- **Monitoreo adicional** (Sentry, PostHog, Datadog)
- **Backups automáticos** en Supabase
- **Domain DNS** configurado

---

## 💳 MERCADO PAGO

### Paso 1: Obtener Credenciales de PRODUCCIÓN

**En Mercado Pago Dashboard:**

1. Ir a: https://www.mercadopago.com.uy/developers/es/settings/accounts/credentials
2. Copiar (NO TEST):
   ```
   - ACCESS_TOKEN: APP_USR-xxxxxxxxxxxx (Producción)
   - PUBLIC_KEY: APP_USR-xxxxxxxxxxxx (Producción)
   ```
3. Ir a: Settings → Applications → OAuth (si aplica)
   ```
   - APP_ID: (para client credentials flow)
   - APP_SECRET: (para client credentials flow)
   ```

### Paso 2: Generar Webhook Secret

**En Mercado Pago Dashboard:**

1. Ir a: Settings → Webhooks
2. Agregar webhook:
   ```
   URL: https://www.byebut.com/api/mercado-pago/webhook
   (O: https://byebut.vercel.app/api/mercado-pago/webhook)
   ```
3. Copiar el **Webhook Secret** generado automáticamente

### Paso 3: Configurar en Railway

**En Railway Dashboard:**

1. Ir a: Variables → Environment Variables
2. Actualizar:
   ```env
   MERCADOPAGO_ACCESS_TOKEN=APP_USR-xxxxxxxxxxxx  # PRODUCCIÓN
   MERCADOPAGO_PUBLIC_KEY=APP_USR-xxxxxxxxxxxx    # PRODUCCIÓN
   MERCADOPAGO_APP_ID=xxxxxxxxx
   MERCADOPAGO_APP_SECRET=xxxxxxxxxxxxxx
   MERCADOPAGO_WEBHOOK_SECRET=xxxxxxxxxxxxxx      # Del paso 2
   MERCADOPAGO_WEBHOOK_URL=https://www.byebut.com/api/mercado-pago/webhook
   VITE_MERCADOPAGO_PUBLIC_KEY=APP_USR-xxxxxxxxxxxx  # Mismo que PUBLIC_KEY
   ```

### Paso 4: Testing de Webhook

**Validar conexión:**

```bash
# Simular webhook desde local
curl -X POST https://www.byebut.com/api/mercado-pago/webhook \
  -H "X-Signature: ts=1692648060,v1=594356def785c1c16d10f68b69eac676defb3b94b48788434d265b91dcc64b96" \
  -H "Content-Type: application/json" \
  -d '{
    "id": "test-payment-1",
    "topic": "payment",
    "resource": "/v1/payments/test-payment-1"
  }'

# Respuesta esperada: 200 OK
```

**Checklist Mercado Pago:**
- [ ] Credenciales de PROD obtidas
- [ ] Webhook URL registrado en MP Dashboard
- [ ] Webhook Secret guardado en Railway
- [ ] Test de webhook exitoso

---

## 🗄️ SUPABASE

### Paso 1: Configurar SMTP para Email Confirmation

**En Supabase Dashboard:**

1. Ir a: Project Settings → Email Templates
2. Provider: SendGrid (recomendado) o Mailgun
3. API Key: (obtener de SendGrid)

**En SendGrid:**
1. Ir a: https://app.sendgrid.com/settings/api_keys
2. Crear API Key: "ByeBut Supabase"
3. Copiar key

**Actualizar Supabase SMTP:**
```
Provider: SendGrid
API Key: SG.xxxxxxxxxxxxxxxx
Sender Email: noreply@byebut.com
Sender Name: ByeBut
```

### Paso 2: Habilitar Email Confirmation en Backend

**Archivo: `server/routes/auth.ts` línea 50**

Cambiar:
```typescript
// ANTES (MVP)
email_confirm: true,  // Auto-confirmado

// DESPUÉS (PROD)
email_confirm: false,  // Requiere email confirmation
```

Verifying template en Supabase → Authentication → Email Templates → Confirm signup

### Paso 3: Verificar RLS Policies

**Ejecutar en Supabase SQL Editor:**

```sql
-- Verificar que las policies existen
SELECT schemaname, tablename, policyname 
FROM pg_policies 
WHERE tablename IN ('subscriptions', 'profiles', 'devices', 'audit_log');

-- Salida esperada: Mínimo 12+ policies activas
```

**Si faltan policies, ejecutar migraciones:**
```bash
# En Supabase Dashboard → SQL Editor
-- Copiar y ejecutar desde: supabase/PHASE6_RLS_audit_hardening.sql
```

### Paso 4: Configurar Backups Automáticos

**En Supabase Dashboard:**

1. Ir a: Settings → Backups
2. Frequency: Daily (recomendado)
3. Retention: 30 days
4. Enable Point-in-Time Recovery: ON

### Paso 5: Configurar Variables de Entorno en Supabase

**En Supabase Dashboard → Project Settings → Configuration:**

```
SUPABASE_URL: https://xxxxxxxxxxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_PUBLISHABLE_KEY: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Checklist Supabase:**
- [ ] SMTP configurado (SendGrid)
- [ ] Email confirmation habilitada
- [ ] RLS policies verificadas
- [ ] Backups automáticos activados
- [ ] Variables de entorno actualizadas

---

## 🎨 VERCEL FRONTEND

### Paso 1: Configurar Variables de Entorno en Vercel

**En Vercel Dashboard → Settings → Environment Variables:**

```env
# Public Variables (prefijo: NEXT_PUBLIC_)
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
NEXT_PUBLIC_API_URL=https://byebut-backend-production.railway.app
NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY=APP_USR-xxxxxxxxxxxx

# Secret Variables (NO PREFIX)
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
JWT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx (32+ chars)
```

### Paso 2: Configurar Custom Domain

**En Vercel Dashboard → Domains:**

1. Add Custom Domain: `www.byebut.com`
2. Seguir instrucciones de DNS (en registrador)
3. Apuntar a: `cname.vercel-dns.com`
4. Verificar: Green checkmark en Vercel

**En Registrador (GoDaddy, Namecheap, etc.):**
```
Tipo: CNAME
Nombre: www
Valor: cname.vercel-dns.com
```

### Paso 3: Configurar Redirects (opcional)

**Archivo: `vercel.json`:**

```json
{
  "redirects": [
    {
      "source": "/",
      "destination": "/landing",
      "permanent": false
    },
    {
      "source": "/api/:path*",
      "destination": "https://byebut-backend-production.railway.app/api/:path*",
      "permanent": false
    }
  ]
}
```

### Paso 4: Desactivar Requirement de Approval (si no lo necesitas)

**En Vercel Dashboard → Settings → Deployments:**

- "Require approval for production deployments": OFF (si confías en tu CI/CD)
- "Automatic Git deployments": ON

### Paso 5: Verificar SSL Certificate

**En Vercel Dashboard → Domains:**

- Estado: "SSL Certificate" debe estar ✅ Green
- Si falta: Vercel genera automáticamente (esperar 10 min)

**Checklist Vercel:**
- [ ] Variables de entorno configuradas
- [ ] Custom domain www.byebut.com apuntando
- [ ] SSL Certificate activo
- [ ] Deployments automáticos habilitados
- [ ] Approval requirement según necesidad

---

## 🚂 RAILWAY BACKEND

### Paso 1: Crear Archivo `.env` Actualizado

**Copiar `.env.railway.production` a Railway Dashboard:**

```env
# Node Configuration
NODE_ENV=production
PORT=3002
FRONTEND_URL=https://www.byebut.com
VITE_API_URL=https://byebut-backend-production.railway.app
VITE_LANDING_URL=https://www.byebut.com

# Supabase (copiar de Supabase Dashboard)
SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_PUBLISHABLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
DATABASE_URL=postgresql://postgres.xxxxxx:xxxxxxxx@aws-0-xxxxx.supabase.com:5432/postgres

# Security (GENERAR NUEVOS)
JWT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx  # node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
SESSION_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
ENCRYPTION_KEY=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# Mercado Pago (PRODUCCIÓN)
MERCADOPAGO_ACCESS_TOKEN=APP_USR-xxxxxxxxxxxx
MERCADOPAGO_PUBLIC_KEY=APP_USR-xxxxxxxxxxxx
MERCADOPAGO_APP_ID=xxxxxxxxx
MERCADOPAGO_APP_SECRET=xxxxxxxxxxxxxx
MERCADOPAGO_WEBHOOK_SECRET=xxxxxxxxxxxxxx
MERCADOPAGO_WEBHOOK_URL=https://www.byebut.com/api/mercado-pago/webhook

# CORS
ALLOWED_ORIGINS=https://www.byebut.com,https://byebut.com,https://byebut-backend-production.railway.app

# Redis (si Railway proporciona)
REDIS_URL=${{REDIS_URL}}

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
AUTH_RATE_LIMIT_MAX_REQUESTS=5

# Monitoring
SENTRY_DSN=YOUR_SENTRY_DSN_HERE
POSTHOG_API_KEY=phc_xxxxxxxx
```

### Paso 2: Configurar Environment Variables en Railway

**En Railway Dashboard → Variables:**

1. Ir a: Project → Environment → Production
2. Agregar todas las variables del paso anterior
3. Click "Save"

### Paso 3: Configurar Logs & Monitoring

**En Railway Dashboard → Monitoring:**

1. Deployments: Ver histórico
2. Logs: Ver logs en tiempo real
3. Metrics: CPU, Memory, Disk

**Integración Sentry:**
1. Crear proyecto en Sentry: https://sentry.io
2. Copiar DSN
3. Agregar en Railway: `SENTRY_DSN=...`

### Paso 4: Configurar Redis (para distributed rate limiting)

**Opción A: Railway Redis**
1. En Railway: Add Service → Redis
2. Copiar `REDIS_URL`
3. Agregar a environment variables

**Opción B: Upstash Redis (serverless, recomendado)**
1. Ir a: https://console.upstash.com
2. Crear database
3. Copiar connection string: `redis://default:xxxxx@xxxxx.upstash.io:xxxxx`
4. Agregar a Railway variables

### Paso 5: Restart & Verificar

**En Railway Dashboard:**
1. Click "Redeploy"
2. Esperar a que el deployment termine (green status)
3. Ver logs: `[MercadoPago] ✅ Connected` y `[RateLimit] ✅ Redis connected`

**Checklist Railway:**
- [ ] Environment variables configuradas
- [ ] Deployment exitoso (green status)
- [ ] Logs muestran servicios conectados
- [ ] Redis conectado (si aplica)
- [ ] Sentry DSN activo

---

## 🔐 SEGURIDAD

### 1. HTTPS Everywhere

**Vercel:**
- ✅ Automático con SSL certificate

**Railway:**
- ✅ Automático (Railway.app domain)

**Custom Domain:**
- ✅ HSTS headers habilitados en server/index.ts
- ✅ Verificar: `Strict-Transport-Security: max-age=31536000`

### 2. CORS Whitelist

**Archivo: `server/index.ts` línea 75**

Verificar:
```typescript
const allowedOrigins = [
  'https://www.byebut.com',
  'https://byebut.com',
  'https://byebut-backend-production.railway.app'
];
```

### 3. Rate Limiting

**Archivo: `server/middleware/rateLimiter.ts`**

Límites configurados:
- `/api/auth/*`: 5 intentos / 15 min (brute force protection)
- `/api/*`: 100 req / min (general)
- `/api/payments/webhook`: 60 req / min (webhooks)

**Verificar Redis está conectado:**
```
[RateLimit] ✅ Redis connected successfully
```

### 4. Content Security Policy (CSP)

**Archivo: `server/index.ts` línea 56**

CSP headers activos:
```
default-src 'self'
script-src 'self' 'unsafe-inline' (necesario para Next.js)
style-src 'self' 'unsafe-inline'
```

### 5. Environment Variables Secrets

**NUNCA commit `.env` con credenciales reales**

- ✅ .env.example documentado (sin valores reales)
- ✅ Credenciales en Railway Dashboard (secrets)
- ✅ Credenciales en Vercel Dashboard (secrets)

### 6. Webhook Security

**Mercado Pago Webhook:**
- ✅ HMAC-SHA256 signature validation
- ✅ Timing-safe comparison (prevent timing attacks)
- ✅ Timestamp validation (5 min max)
- ✅ Idempotency con Redis

### 7. Database Security

**RLS (Row Level Security):**
- ✅ Usuarios ven solo sus datos
- ✅ Service role para webhooks tiene acceso total

**Encriptación:**
- ✅ JSONB fields cifrados (si aplica)
- ✅ Contraseñas hasheadas por Supabase Auth

**Checklist Seguridad:**
- [ ] HTTPS habilitado en todos los dominios
- [ ] CORS whitelist configurado
- [ ] Rate limiting activo
- [ ] Redis conectado para distributed rate limiting
- [ ] CSP headers en lugar
- [ ] Environment variables secrets en dashboards
- [ ] Webhook signature validation activo
- [ ] RLS policies verificadas
- [ ] Backups encriptados

---

## 🧪 TESTING & VALIDACIÓN

### Test 1: Verificar Stack Completo

```bash
# 1. Verificar backends conectados
curl https://byebut-backend-production.railway.app/health
# Respuesta esperada: { status: "healthy", ... }

# 2. Verificar Supabase
curl -X POST https://xxxxxxxxxxxx.supabase.co/auth/v1/signup \
  -H "apikey: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
  -d '{"email":"test@byebut.com","password":"TestPass123!"}'

# 3. Verificar Mercado Pago credentials
curl https://api.mercadopago.com/v1/users/me \
  -H "Authorization: Bearer APP_USR-xxxxxxxxxxxx"
# Respuesta: Usuario de Mercado Pago
```

### Test 2: Flujo de Registro Completo

```
1. Abrir: https://www.byebut.com
2. Click "Registrarse"
3. Llenar formulario:
   - Email: test@byebut.com
   - Password: TestPass123!
   - Nombre: Test User
4. Submit → Debería redireccionar a /dashboard
5. Verificar localStorage:
   - auth_token: eyJ... (JWT)
   - byebut-auth: {...}
```

### Test 3: Flujo de Pago Completo

```
1. Dashboard → Planes de Suscripción
2. Click "Suscribirse" en Family
3. Redirige a Mercado Pago
4. En TEST: Usar tarjeta 4111 1111 1111 1111
5. Completar pago
6. Webhook procesa en background:
   - POST /api/mercado-pago/webhook
   - Valida firma HMAC
   - Actualiza BD: subscriptions.status = 'active'
7. Dashboard muestra "Suscripción Activa"
```

### Test 4: Rate Limiting

```bash
# Simular muchas solicitudes
for i in {1..10}; do
  curl -X POST https://www.byebut.com/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"test@byebut.com","password":"wrong"}'
done

# Respuesta en request 6+: 429 Too Many Requests
```

### Test 5: Webhook Retry Logic

```
1. Simular webhook fallido (perder conexión momentáneamente)
2. Verificar que Mercado Pago reinenta (automático)
3. Verificar que idempotency evita duplicados
4. Verificar audit_log registra intento
```

**Checklist Testing:**
- [ ] Health check retorna 200
- [ ] Registro de usuario funciona
- [ ] Email confirmation enviado (si habilitado)
- [ ] Flujo de pago completo funciona
- [ ] Webhook recibido y procesado
- [ ] BD actualizada correctamente
- [ ] Rate limiting activo
- [ ] Retry logic funciona

---

## 📋 PASO A PASO DE IMPLEMENTACIÓN

### FASE 1: Preparación (30 min)

- [ ] 1.1 Generar nuevos secrets:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
  Generar 3 veces para: JWT_SECRET, SESSION_SECRET, ENCRYPTION_KEY

- [ ] 1.2 Obtener credenciales Mercado Pago PROD
  - Ir a MP Dashboard
  - Copiar: ACCESS_TOKEN, PUBLIC_KEY, APP_ID, APP_SECRET
  - Registrar webhook URL
  - Copiar: WEBHOOK_SECRET

- [ ] 1.3 Verificar credenciales Supabase
  - Ir a Supabase Dashboard
  - Copiar: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SERVICE_ROLE_KEY, DATABASE_URL

### FASE 2: Configurar Supabase (20 min)

- [ ] 2.1 Configurar SMTP en Supabase
  - Provider: SendGrid
  - API Key: (de SendGrid)

- [ ] 2.2 Habilitar email confirmation
  - Cambiar `email_confirm: true` → `false` en auth.ts

- [ ] 2.3 Ejecutar migraciones SQL
  - Verificar RLS policies
  - Verificar indexes

- [ ] 2.4 Habilitar backups
  - Frequency: Daily
  - Retention: 30 days

### FASE 3: Configurar Railway Backend (30 min)

- [ ] 3.1 Agregar Redis (Upstash)
  - Crear database
  - Copiar REDIS_URL

- [ ] 3.2 Actualizar environment variables
  - Todos los secrets de FASE 1
  - Todas las credenciales de FASE 1.2 y 1.3
  - Agregar REDIS_URL

- [ ] 3.3 Redeploy
  - Click "Redeploy"
  - Esperar deployment exitoso
  - Verificar logs

- [ ] 3.4 Configurar Sentry (opcional pero recomendado)
  - Crear proyecto en Sentry
  - Copiar DSN
  - Agregar SENTRY_DSN a Railway

### FASE 4: Configurar Vercel Frontend (20 min)

- [ ] 4.1 Actualizar environment variables
  - NEXT_PUBLIC_SUPABASE_URL
  - NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  - NEXT_PUBLIC_API_URL=https://byebut-backend-production.railway.app
  - NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY

- [ ] 4.2 Configurar custom domain
  - Agregar: www.byebut.com
  - Configurar DNS (CNAME a cname.vercel-dns.com)
  - Esperar verificación

- [ ] 4.3 Verificar SSL certificate
  - Debe estar ✅ Green
  - Si falta: esperar 10 min y reintentar

- [ ] 4.4 Redeploy
  - Push a main o forzar redeploy en Vercel

### FASE 5: Testing (30 min)

- [ ] 5.1 Health checks
  ```bash
  curl https://byebut-backend-production.railway.app/health
  curl https://www.byebut.com/api/health
  ```

- [ ] 5.2 Registro de usuario
  - Abrir https://www.byebut.com
  - Registrarse con test@byebut.com
  - Verificar email confirmación (si habilitada)

- [ ] 5.3 Flujo de pago
  - Dashboard → Planes
  - Seleccionar Family
  - Completar pago en MP (tarjeta test)
  - Verificar webhook procesado
  - Verificar suscripción activa en BD

- [ ] 5.4 Rate limiting
  - Hacer >5 intentos de login fallidos
  - Esperar error 429

- [ ] 5.5 Logs & Monitoring
  - Verificar Sentry
  - Verificar Railway logs
  - Verificar Vercel logs

### FASE 6: Producción (Finalización)

- [ ] 6.1 Backup final
  - Backup manual de BD
  - Guardar credenciales en password manager

- [ ] 6.2 DNS cutover (si aplica)
  - Cambiar DNS a Vercel nameservers
  - Esperar TTL expiration

- [ ] 6.3 Monitoreo
  - Alertas en Sentry
  - Alertas en Railway
  - Health checks automáticos

- [ ] 6.4 Documentation
  - Actualizar README
  - Documentar process de deployment

---

## 🎯 SUMA RIO DE CHECKLIST COMPLETO

### Mercado Pago ✅
- [ ] Credenciales PROD
- [ ] Webhook configurado
- [ ] Webhook URL en Railway
- [ ] Testing exitoso

### Supabase ✅
- [ ] SMTP configurado
- [ ] Email confirmation habilitada
- [ ] RLS policies OK
- [ ] Backups automáticos

### Vercel ✅
- [ ] Variables de entorno
- [ ] Custom domain
- [ ] SSL certificate
- [ ] Deployments automáticos

### Railway ✅
- [ ] Environment variables
- [ ] Redis conectado
- [ ] Deployment exitoso
- [ ] Logs OK

### Seguridad ✅
- [ ] HTTPS everywhere
- [ ] CORS whitelist
- [ ] Rate limiting
- [ ] CSP headers
- [ ] Webhook security
- [ ] RLS policies

### Testing ✅
- [ ] Health checks
- [ ] Registro funciona
- [ ] Pago completo funciona
- [ ] Rate limiting activo
- [ ] Logs disponibles

---

## 📞 SOPORTE & TROUBLESHOOTING

**Webhook no recibido:**
```
1. Verificar MERCADOPAGO_WEBHOOK_URL en Railway
2. Verificar MERCADOPAGO_WEBHOOK_SECRET correcto
3. Verificar que URL es HTTPS (no HTTP)
4. Test manual desde MP Dashboard
```

**Email confirmation no enviado:**
```
1. Verificar SMTP configurado en Supabase
2. Verificar email_confirm: false en auth.ts
3. Verificar SendGrid API key válida
4. Revisar logs de SendGrid
```

**Rate limiting muy restrictivo:**
```
1. Verificar Redis conectado
2. Aumentar RATE_LIMIT_MAX_REQUESTS si necesario
3. Agregar IPs a whitelist si es necesario
```

**SSL certificate no funciona:**
```
1. Esperar 10-15 minutos
2. Verificar DNS apunta a Vercel
3. Forzar redeploy en Vercel
```

---

## 📚 REFERENCIAS

- Mercado Pago Docs: https://www.mercadopago.com.ar/developers/es
- Supabase Docs: https://supabase.com/docs
- Vercel Docs: https://vercel.com/docs
- Railway Docs: https://docs.railway.app
- Security Best Practices: https://owasp.org/www-project-top-ten/

---

**¡Listo para producción!** 🚀

Si tienes dudas, consulta los logs de cada servicio o contacta support.

