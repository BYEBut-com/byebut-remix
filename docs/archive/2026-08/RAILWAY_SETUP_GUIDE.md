# 🚂 Railway Setup Guide - Production

**Fecha:** Agosto 19, 2026  
**Estado:** ✅ LISTO PARA DEPLOY  
**Tiempo estimado:** 20 min

---

## 📋 Checklist de Configuración en Railway

### Paso 1: Crear Projecto (si no existe)
```
1. Ir a: https://railway.app
2. Click "New Project"
3. Name: "byebut-backend"
4. Region: "South America (São Paulo) - aws-sa-east-1"
```

### Paso 2: Agregar Variables de Entorno

**En Railway Dashboard → Project → Environment → Production:**

Agregar las siguientes variables (del archivo `.env.railway.production`):

| Variable | Valor | Tipo |
|----------|-------|------|
| `SUPABASE_URL` | `https://bcnlkieshcjseyyqnrwx.supabase.co` | Plain |
| `SUPABASE_SERVICE_ROLE_KEY` | `eyJhbGciOiJIUzI1NiIs...` | **SECRET** |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_amQYTSgUy2v5ANhpGRsoKA_7l0ah-Ds` | Plain |
| `MERCADOPAGO_ACCESS_TOKEN` | `APP_USR-7172391609550199...` | **SECRET** |
| `MERCADOPAGO_PUBLIC_KEY` | `APP_USR-4ed9b8c9-9cbb-4516...` | Plain |
| `MERCADOPAGO_WEBHOOK_SECRET` | `<REEMPLAZAR>` | **SECRET** |
| `JWT_SECRET` | `066a85807a7ed5b8b6c52e627c58cf2cde784e7e68f0b212c63a21c85d318b1e` | **SECRET** |
| `SESSION_SECRET` | `c02ffedebc05f2453ccbc49e0939ba7c27089717f0fc950469d1bf05ce07c51d` | **SECRET** |
| `ENCRYPTION_KEY` | `819634bb71fec0f02993526f0f91caaaf9e6530613f60ea7cc2db0089032ddac` | **SECRET** |
| `SENTRY_DSN` | `<TU_DSN>` | **SECRET** |
| `REDIS_URL` | `<UPSTASH_URL>` | Plain |
| `SENDGRID_API_KEY` | `<SENDGRID_KEY>` | **SECRET** |

**Nota:** Las variables marcadas como **SECRET** se ocultan en el dashboard.

### Paso 3: Agregar Redis (Recomendado)

**Opción A: Railway Redis (automático)**
```
1. Railway Dashboard → Add Service
2. Select: Redis
3. Railway crea automáticamente REDIS_URL
```

**Opción B: Upstash Redis (serverless, mejor para producción)**
```
1. Ir a: https://console.upstash.com
2. Click "Create Database"
3. Name: "byebut-redis"
4. Region: "South America (São Paulo)"
5. Memory: 100 MB
6. Copy connection string: redis://default:xxxx@xxxx.upstash.io:xxxx
7. Agregar a Railway: REDIS_URL=redis://default:xxxx@xxxx.upstash.io:xxxx
```

### Paso 4: Agregar PostgreSQL (si no existe)

Railway crea automáticamente PostgreSQL para cada proyecto.
Verificar en: **Railway Dashboard → Resources → PostgreSQL**

Si necesitas configuración manual:
```
DATABASE_URL=postgresql://postgres.xxxxx:xxxxx@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require
```

### Paso 5: Configurar Webhooks de Mercado Pago

**En Mercado Pago Dashboard:**
1. Ir a: https://www.mercadopago.com.ar/developers/es/settings/webhooks
2. Click "Add Webhook"
3. Configurar:
   - URL: `https://byebut-backend-production.railway.app/api/mercado-pago/webhook`
   - Event Type: `payment`
   - Active: YES
4. Click "Save"

**Copiar el Webhook Secret** generado y actualizar en Railway:
- Variable: `MERCADOPAGO_WEBHOOK_SECRET`

### Paso 6: Desplegar

**En Railway Dashboard:**
```
1. Verificar que todos los secrets estén configurados
2. Click "Redeploy" (si ya existe deployment)
3. Esperar a que el deployment termine (green status)
```

**Verificar logs:**
```
[Supabase] ✅ Connected
[MercadoPago] ✅ Connected
[RateLimit] ✅ Redis connected
[EmailService] ✅ Ready
```

---

## 🔍 Verificación de Deployment

### 1. Health Check
```bash
curl https://byebut-backend-production.railway.app/health
```

**Respuesta esperada:**
```json
{
  "status": "healthy",
  "supabase": "connected",
  "mercadoPago": "connected",
  "redis": "connected",
  "timestamp": "2026-08-19T..."
}
```

### 2. Test Signup API
```bash
curl -X POST https://byebut-backend-production.railway.app/api/v1/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test-production@byebut.com",
    "password": "TestPass123!",
    "displayName": "Test Production",
    "country": "AR",
    "plan": "trial-30"
  }'
```

**Respuesta esperada:**
```json
{
  "success": true,
  "userId": "uuid...",
  "token": "eyJ...",
  "plan": {
    "type": "trial",
    "trialDays": 30
  }
}
```

### 3. Verificar Redis
```bash
# En Railway Dashboard → Logs
# Buscar: [RateLimit] ✅ Redis connected
```

---

## ⚠️ Common Issues

### Issue: "SUPABASE_SERVICE_ROLE_KEY missing"
**Solution:**
```
1. Railway Dashboard → Variables
2. Buscar SUPABASE_SERVICE_ROLE_KEY
3. Asegurar que el valor esté exactamente como en Supabase Dashboard
4. Redeploy
```

### Issue: "MERCADOPAGO_ACCESS_TOKEN invalid"
**Solution:**
```
1. Verificar que uses PRODUCTION token (no TEST)
2. URL correcta: https://www.mercadopago.com.ar/developers/es/settings/accounts/credentials
3. Buscar "Access Token" (Producción)
```

### Issue: Redis connection failed
**Solution:**
```
1. Verificar REDIS_URL en Railway
2. Opcional: railway up redis (si usas Railway Redis)
3. Opcional: Configurar Upstash Redis manualmente
```

### Issue: Webhook not receiving
**Solution:**
```
1. Verificar MERCADOPAGO_WEBHOOK_URL en Railway
2. Verificar URL es HTTPS (no HTTP)
3. Test manual desde MP Dashboard
4. Verificar firewall no bloquea
```

---

## 📊 Railway Dashboard Checklist

- [ ] Variables de entorno configuradas (15+ variables)
- [ ] Redis service added (si usa distributed rate limiting)
- [ ] PostgreSQL service active
- [ ] Deployment green (success)
- [ ] Logs muestran servicios conectados
- [ ] Health endpoint responde 200
- [ ] Signup endpoint funciona
- [ ] Mercado Pago webhook registrado

---

## 🔄 Post-Deploy Tasks

### 1. Configurar Sentry (Opcional pero recomendado)
```
1. Crear proyecto en: https://sentry.io
2. Copiar DSN
3. Agregar a Railway: SENTRY_DSN=...
4. Verificar errores aparecen en Sentry
```

### 2. Configurar Alertas
```
Railway Dashboard → Monitoring → Alerts
- Deployment failure
- High memory usage
- High CPU usage
```

### 3. Verificar Backups
```
Supabase Dashboard → Settings → Backups
- Frequency: Daily
- Retention: 30 days
```

---

## 📞 Support

Si algo falla:
1. Verificar Railway Logs: `https://railway.app/dashboard`
2. Verificar Supabase Logs
3. Verificar Mercado Pago Dashboard → Webhooks
4. Revisar documentation: `RAILWAY_SETUP_GUIDE.md`

---

**✅ Railway Setup Complete: Agosto 19, 2026**

**Next Step:** Configurar Vercel Frontend
