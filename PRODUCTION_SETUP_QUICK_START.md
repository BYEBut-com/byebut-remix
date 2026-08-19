# 🚀 ByeBut Remix - Setup Rápido para Producción

**Tiempo total estimado: 1-2 horas**

---

## 🎯 PASO 1: MERCADO PAGO (15 minutos)

### 1.1 Obtener Credenciales de PRODUCCIÓN

**En Mercado Pago Dashboard:**

1. Ir a: https://www.mercadopago.com.ar/developers/es/settings/accounts/credentials
2. Copiar las credenciales de **PRODUCCIÓN** (NO TEST):
   - **ACCESS_TOKEN**: `APP_USR-xxxxxxxxxxxx...` (token de acceso)
   - **PUBLIC_KEY**: `APP_USR-xxxxxxxxxxxx...` (clave pública)

3. Ir a: https://www.mercadopago.com.ar/developers/panel/applications
   - **APP_ID**: (id de aplicación)
   - **APP_SECRET**: (secreto de aplicación)

### 1.2 Registrar Webhook en Mercado Pago

**En Mercado Pago Dashboard → Settings → Webhooks:**

1. Click "Agregar webhook"
2. URL: `https://www.byebut.com/api/mercado-pago/webhook`
3. Eventos: payment, preapproval, preapproval_plan
4. **Copiar el WEBHOOK_SECRET generado automáticamente**

### 1.3 Guardar Credenciales

Crear un archivo temporal (NO COMMITEAR):
```
Archivo: MP_CREDENTIALS_PROD.txt

MERCADOPAGO_ACCESS_TOKEN=APP_USR-xxxxxxxxxxxx
MERCADOPAGO_PUBLIC_KEY=APP_USR-xxxxxxxxxxxx
MERCADOPAGO_APP_ID=xxxxxxxxxx
MERCADOPAGO_APP_SECRET=xxxxxxxxxxxxxx
MERCADOPAGO_WEBHOOK_SECRET=xxxxxxxxxxxxxx
MERCADOPAGO_WEBHOOK_URL=https://www.byebut.com/api/mercado-pago/webhook
```

---

## 🗄️ PASO 2: SUPABASE (10 minutos)

### 2.1 Obtener Credenciales de Supabase

**En Supabase Dashboard → Project Settings → API:**

1. Copiar:
   - **SUPABASE_URL**: `https://xxxxxxxxxxxx.supabase.co`
   - **SUPABASE_PUBLISHABLE_KEY**: `eyJhbGc...`
   - **SUPABASE_SERVICE_ROLE_KEY**: `eyJhbGc...` (⚠️ SECRETO)
   - **DATABASE_URL**: `postgresql://postgres.xxxx:xxxxx@aws-0-xxxx.supabase.com:5432/postgres`

### 2.2 Configurar SMTP en Supabase

**En Supabase Dashboard → Project Settings → Email Configuration:**

1. Elegir provider: **SendGrid** (recomendado)
2. Obtener API Key de SendGrid:
   - Ir a: https://app.sendgrid.com/settings/api_keys
   - Crear nueva API Key
3. Configurar en Supabase:
   - Provider: SendGrid
   - API Key: `SG.xxxxxxxxxxxxxxxx`
   - From Email: `noreply@byebut.com`

### 2.3 Guardar Credenciales

```
Archivo: SUPABASE_CREDENTIALS_PROD.txt

SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_PUBLISHABLE_KEY=eyJhbGc...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...
DATABASE_URL=postgresql://postgres.xxxx:xxxxx@aws-0-xxxx.supabase.com:5432/postgres
SENDGRID_API_KEY=SG.xxxxxxxxxxxxxxxx
```

### 2.4 Habilitar Email Confirmation

**En tu editor local:**

Archivo: `server/routes/auth.ts` línea ~50

Cambiar:
```typescript
// ANTES
email_confirm: true,

// DESPUÉS
email_confirm: false,
```

Commit y push:
```bash
git add server/routes/auth.ts
git commit -m "Enable email confirmation for production"
git push origin main
```

---

## 🚂 PASO 3: RAILWAY (20 minutos)

### 3.1 Agregar Environment Variables

**En Railway Dashboard → Project → Environment → Production:**

1. Click "Add Variable"
2. Agregar las siguientes variables (copiar de paso 1 y 2):

```
NODE_ENV=production
PORT=3002
FRONTEND_URL=https://www.byebut.com
SUPABASE_URL=<desde SUPABASE_CREDENTIALS_PROD.txt>
SUPABASE_PUBLISHABLE_KEY=<desde SUPABASE_CREDENTIALS_PROD.txt>
SUPABASE_SERVICE_ROLE_KEY=<desde SUPABASE_CREDENTIALS_PROD.txt>
DATABASE_URL=<desde SUPABASE_CREDENTIALS_PROD.txt>
MERCADOPAGO_ACCESS_TOKEN=<desde MP_CREDENTIALS_PROD.txt>
MERCADOPAGO_PUBLIC_KEY=<desde MP_CREDENTIALS_PROD.txt>
MERCADOPAGO_APP_ID=<desde MP_CREDENTIALS_PROD.txt>
MERCADOPAGO_APP_SECRET=<desde MP_CREDENTIALS_PROD.txt>
MERCADOPAGO_WEBHOOK_SECRET=<desde MP_CREDENTIALS_PROD.txt>
MERCADOPAGO_WEBHOOK_URL=https://www.byebut.com/api/mercado-pago/webhook
ALLOWED_ORIGINS=https://www.byebut.com,https://byebut.com,https://byebut-backend-production.railway.app
JWT_SECRET=<GENERAR: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
SESSION_SECRET=<GENERAR: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
ENCRYPTION_KEY=<GENERAR: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
```

### 3.2 Generar Secrets

En terminal local:
```bash
# Ejecutar 3 veces para generar 3 secrets diferentes
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copiar los valores generados y usarlos en JWT_SECRET, SESSION_SECRET, ENCRYPTION_KEY.

### 3.3 Redeploy

En Railway Dashboard:
1. Click "Redeploy" (botón arriba a la derecha)
2. Esperar a que el deployment termine (estado verde)
3. Verificar logs: `[MercadoPago] ✅ Connected`

---

## 🎨 PASO 4: VERCEL (15 minutos)

### 4.1 Agregar Environment Variables

**En Vercel Dashboard → Settings → Environment Variables:**

Para cada variable, copiar del paso 2 y 3:

```
NEXT_PUBLIC_SUPABASE_URL=<desde SUPABASE_CREDENTIALS_PROD.txt>
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<desde SUPABASE_CREDENTIALS_PROD.txt>
NEXT_PUBLIC_API_URL=https://byebut-backend-production.railway.app
NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY=<desde MP_CREDENTIALS_PROD.txt>
```

Nota: Solo variables con prefijo `NEXT_PUBLIC_` (públicas)

### 4.2 Configurar Custom Domain

**En Vercel Dashboard → Domains:**

1. Click "Add Custom Domain"
2. Dominio: `www.byebut.com`
3. Tipo: CNAME
4. Valor: `cname.vercel-dns.com`

**En tu registrador de dominio (GoDaddy, Namecheap, etc.):**

1. Ir a DNS settings
2. Agregar record:
   - Tipo: CNAME
   - Nombre: `www`
   - Valor: `cname.vercel-dns.com`
3. Guardar y esperar propagación (5-15 min)

### 4.3 Redeploy

En Vercel Dashboard:
1. Click "Redeploy" o push a main
2. Esperar deployment exitoso
3. Verificar SSL: Debe estar ✅ Green

---

## ✅ PASO 5: VALIDACIÓN (10 minutos)

### 5.1 Verificar Health Checks

En terminal:
```bash
# Verificar backend
curl https://byebut-backend-production.railway.app/health

# Debe retornar algo como: { "status": "healthy", ... }
```

### 5.2 Verificar Mercado Pago

```bash
curl https://api.mercadopago.com/v1/users/me \
  -H "Authorization: Bearer APP_USR-xxxxxxxxxxxx"

# Debe retornar datos del usuario
```

### 5.3 Verificar Supabase

```bash
# Abrir en navegador: https://www.byebut.com
# Debería cargar sin errores
```

### 5.4 Test de Registro

1. Abrir: https://www.byebut.com
2. Click "Registrarse"
3. Llenar:
   - Email: `test@byebut.com`
   - Password: `TestPassword123!`
   - Nombre: `Test User`
4. Submit
5. Verificar email de confirmación (si SMTP está configurado)

### 5.5 Test de Pago

1. Login con usuario de prueba
2. Ir a Dashboard → Planes
3. Click "Suscribirse" en Family
4. Redirige a Mercado Pago
5. Usar tarjeta TEST: `4111 1111 1111 1111`
6. Completar pago
7. Debe redirigir a `/success`
8. Dashboard debe mostrar suscripción activa

---

## 🔐 PASO 6: LIMPIAR ARCHIVOS SENSIBLES

**IMPORTANTE: NO COMMITEAR ARCHIVOS CON CREDENCIALES**

```bash
# Borrar archivos temporales
rm MP_CREDENTIALS_PROD.txt
rm SUPABASE_CREDENTIALS_PROD.txt

# Verificar que .gitignore contiene:
.env
.env.production
.env.railway.production
.env.*.production
```

---

## 📊 CHECKLIST FINAL

```
MERCADO PAGO:
  ✅ Credenciales PROD obtidas
  ✅ Webhook URL registrado
  ✅ Webhook Secret copiado
  ✅ Variables en Railway

SUPABASE:
  ✅ Credenciales obtidas
  ✅ SMTP configurado (SendGrid)
  ✅ Email confirmation habilitada
  ✅ Variables en Railway

RAILWAY:
  ✅ Environment variables agregadas
  ✅ Deployment exitoso
  ✅ Health check retorna 200
  ✅ Logs muestran servicios conectados

VERCEL:
  ✅ Environment variables agregadas
  ✅ Custom domain www.byebut.com
  ✅ SSL certificate activo
  ✅ Frontend carga sin errores

TESTING:
  ✅ Health checks pasan
  ✅ Registro de usuario funciona
  ✅ Email confirmación enviado
  ✅ Flujo de pago completo funciona
  ✅ Webhook recibido y procesado
  ✅ Dashboard muestra suscripción activa

SEGURIDAD:
  ✅ Archivos sensibles no commiteados
  ✅ Secrets en dashboards (no en .env)
  ✅ HTTPS habilitado
  ✅ Rate limiting activo
```

---

## 🆘 PROBLEMAS COMUNES

### "Webhook URL no accesible"
- ✅ Verificar que URL es HTTPS (no HTTP)
- ✅ Verificar que www.byebut.com está apuntando a Vercel
- ✅ Esperar propagación DNS (5-15 min)

### "Access Token inválido"
- ✅ Verificar que es PRODUCCIÓN (no TEST)
- ✅ Verificar que empieza con `APP_USR-`
- ✅ Copiar exactamente desde MP Dashboard

### "Email confirmation no enviado"
- ✅ Verificar que SMTP_API_KEY es válida
- ✅ Verificar que email_confirm: false en auth.ts
- ✅ Ver logs de SendGrid

### "SSL certificate no funciona"
- ✅ Esperar 10-15 minutos
- ✅ Verificar DNS apunta a Vercel
- ✅ Forzar redeploy en Vercel

---

## 📞 SIGUIENTE PASO

Después de completar este setup:

1. Revisar `PRODUCTION_CONFIG_CHECKLIST.md` para configuración avanzada
2. Monitorear logs en Railway y Vercel
3. Configurar alertas en Sentry
4. Realizar backup manual de Supabase
5. Documentar proceso para el equipo

---

**¡🎉 Listo para producción!**

Ahora puedes:
- ✅ Recibir pagos reales en Mercado Pago
- ✅ Usuarios registrados con email confirmación
- ✅ Suscripciones activas en producción
- ✅ Webhooks procesando pagos automáticamente

