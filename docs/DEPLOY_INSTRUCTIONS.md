# 🚀 Instrucciones de Deploy - ByeBut

**Fecha:** 25 de Agosto, 2026  
**Estado:** Archivos listos para deploy

---

## ✅ Resumen: Todo Configurado Localmente

Todos los archivos de configuración están actualizados y listos:

- ✅ `.env` (desarrollo local)
- ✅ `server/.env` (backend local)
- ✅ `.env.railway.production` (Railway - sin duplicados)
- ✅ `landing-next/.env.vercel` (Vercel)
- ✅ Documentación completa creada
- ✅ `.gitignore` protegiendo archivos sensibles

---

## 📋 Variables Configuradas

### Servicios Críticos

1. **WalletConnect:** Project ID configurado
2. **SendGrid:** API Key configurado
3. **Cloudflare R2:** Credenciales rotadas (seguridad)
4. **Supabase:** Configurado
5. **Mercado Pago:** En modo simulación

---

## 🎯 Próximo Paso: Deploy Manual

Como los CLIs requieren autenticación interactiva, aquí están las instrucciones para configurar manualmente:

### 1️⃣ Vercel (10 minutos)

**Paso A: Acceder al Dashboard**

```
URL: https://vercel.com/
→ Login con tu cuenta
→ Seleccionar proyecto "byebut" o "landing-next"
→ Settings → Environment Variables
```

**Paso B: Agregar Variables**

Copiar estas variables del archivo `landing-next/.env.vercel`:

```env
# WalletConnect
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c

# SendGrid
SENDGRID_API_KEY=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
SENDGRID_FROM_EMAIL=noreply@byebut.com
SENDGRID_FROM_NAME=ByeBut

# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2ODkwODUsImV4cCI6MjEwMDI2NTA4NX0.i4qrHpZOLailDlOT94dgSSXct2HRQ5JNlqy8Ar-7UKQ

# Backend
NEXT_PUBLIC_API_URL=https://byebut-backend-production.railway.app

# Mercado Pago
NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY=APP_USR-4ed9b8c9-9cbb-4516-be76-60743a872ead

# Solana
NEXT_PUBLIC_SOLANA_TREASURY_ADDRESS=7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU

# Smart Contracts (Testnet)
NEXT_PUBLIC_CARBON_NFT_ADDRESS_TESTNET=0x0000000000000000000000000000000000000000
NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_TESTNET=0x0000000000000000000000000000000000000000
```

**Paso C: Aplicar a Todos los Ambientes**

Para cada variable:

- ☑️ Marcar: **Production**
- ☑️ Marcar: **Preview**
- ☑️ Marcar: **Development**
- Click **Save**

**Paso D: Redeploy**

```
En el dashboard de Vercel:
→ Deployments
→ Click en "..." del último deployment
→ "Redeploy"
```

---

### 2️⃣ Railway (10 minutos)

**Paso A: Acceder al Dashboard**

```
URL: https://railway.app/
→ Login con tu cuenta
→ Seleccionar proyecto
→ Click en tu servicio backend
→ Variables tab
```

**Paso B: Agregar Variables Críticas**

Copiar estas variables del archivo `.env.railway.production`:

```env
# SendGrid
SENDGRID_API_KEY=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
SENDGRID_FROM_EMAIL=noreply@byebut.com
SENDGRID_FROM_NAME=ByeBut
SENDGRID_ACCOUNT_ID=113155331

# Cloudflare R2 (ROTADAS - IMPORTANTE)
R2_ACCOUNT_ID=3855e5c720be5faa832a4e663172a56e
R2_ACCESS_KEY_ID=eab67fe69ad6b76fca1217bb83a33003
R2_SECRET_ACCESS_KEY=8f758061035d877e94e591821eadab966415fce0fd3adcf0f6eb3d6e8c9d9104
R2_BUCKET=byebut-com
R2_ENDPOINT=https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com
R2_PUBLIC_BASE_URL=https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com/byebut-com
CLOUDFLARE_API_TOKEN=cfat_yF11nYCTDRvpGOxBu5WmDmGHhDMm3LAK9MmSWc7q298c9aec

# WalletConnect
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c
VITE_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c

# Web3
NEXT_PUBLIC_SOLANA_TREASURY_ADDRESS=7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU
SOLANA_TREASURY_ADDRESS=7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU
```

**Nota:** Railway hace redeploy automático al guardar variables.

---

### 3️⃣ Configurar Dominios (5 minutos)

**A. Reown/WalletConnect**

```
1. Ir a: https://dashboard.reown.com/a4b2042c-1f4a-4405-b967-c210f2b02e9f/709ff593-3011-47cd-97da-70c5cda6a89c
2. Settings → Allowed Domains
3. Agregar:
   - https://byebut.com
   - https://www.byebut.com
   - https://*.vercel.app
   - http://localhost:3000
4. Save
```

**B. SendGrid - Verificar Dominio**

```
1. Ir a: https://app.sendgrid.com/settings/sender_auth
2. Click "Authenticate Your Domain"
3. Ingresar: byebut.com
4. Seguir instrucciones DNS (agregar records en tu proveedor de dominio)
5. Click "Verify"
```

---

## ✅ Checklist de Verificación

### Antes de Deploy

- [x] Archivos `.env` actualizados localmente
- [x] Variables sin duplicados
- [x] Credenciales de seguridad rotadas (R2)
- [x] Documentación creada
- [ ] Variables copiadas a Vercel
- [ ] Variables copiadas a Railway
- [ ] Dominios configurados

### Después de Deploy

- [ ] Verificar build exitoso en Vercel
- [ ] Verificar build exitoso en Railway
- [ ] Probar wallet connection en production
- [ ] Verificar envío de emails
- [ ] Revisar logs para errores

---

## 🧪 Testing Post-Deploy

### Frontend (Vercel)

```bash
# 1. Verificar sitio cargue
https://byebut.com

# 2. Probar wallet connection
→ Ir a: https://byebut.com/dashboard/nft
→ Click "Connect Wallet"
→ Debe mostrar modal con wallets disponibles
→ Conectar con MetaMask o similar

# 3. Verificar consola del navegador
→ F12 → Console
→ No debe haber errores de WalletConnect
→ Buscar: "WalletConnect initialized"
```

### Backend (Railway)

```bash
# 1. Verificar health check
curl https://byebut-backend-production.railway.app/health

# 2. Ver logs en Railway Dashboard
→ Railway → Tu servicio → Logs
→ Buscar errores de inicio
→ Verificar que no haya "Missing environment variable"

# 3. Test email (opcional)
→ Usar endpoint de test de tu backend
→ Verificar en SendGrid Activity Feed
```

---

## 🆘 Troubleshooting

### Error: "Missing WalletConnect Project ID"

**Síntoma:** Modal de wallet no abre  
**Causa:** Variable no configurada en Vercel  
**Solución:**

1. Verificar variable en Vercel Dashboard
2. Debe ser `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`
3. Redeploy después de agregar

### Error: Emails no se envían

**Síntoma:** No llegan emails  
**Causa:** API Key incorrecta o dominio no verificado  
**Solución:**

1. Verificar `SENDGRID_API_KEY` en Railway
2. Verificar dominio en SendGrid Dashboard
3. Revisar Activity Feed en SendGrid

### Error: R2 uploads fallan

**Síntoma:** Error al subir archivos  
**Causa:** Credenciales antiguas en Railway  
**Solución:**

1. Verificar que uses las NUEVAS credenciales (25 Agosto)
2. Access Key debe empezar con: `eab67fe69ad6...`
3. Redeploy Railway si necesario

### Error: "Domain not allowed"

**Síntoma:** Error en wallet connection  
**Causa:** Dominio no configurado en Reown  
**Solución:**

1. Ir a Reown Dashboard → Settings → Allowed Domains
2. Agregar tu dominio exacto
3. Esperar 1-2 minutos para propagación

---

## 📚 Archivos de Referencia

| Archivo                               | Propósito                       |
| ------------------------------------- | ------------------------------- |
| `landing-next/.env.vercel`            | Variables para copiar a Vercel  |
| `.env.railway.production`             | Variables para copiar a Railway |
| `docs/SERVICIOS_CONFIGURADOS.md`      | Estado de todos los servicios   |
| `docs/WALLETCONNECT_CONFIG.md`        | Guía completa WalletConnect     |
| `docs/CREDENCIALES_RESUMEN.md`        | 🔒 Referencia de credenciales   |
| `docs/CONFIGURACION_FINAL_RESUMEN.md` | Resumen ejecutivo               |

---

## 📊 Estado Final

```
✅ Configuración local: 100%
✅ Archivos preparados: 100%
✅ Documentación: 100%
⏳ Deploy Vercel: Pendiente (10 min)
⏳ Deploy Railway: Pendiente (10 min)
⏳ Dominios: Pendiente (5 min)

Total: 60% completado
Tiempo para 100%: ~25 minutos
```

---

## 🎉 Cuando Termines

Una vez completados los pasos:

1. Todo estará funcionando en producción
2. Usuarios podrán conectar wallets
3. Emails se enviarán correctamente
4. Storage funcionará con nuevas credenciales
5. ¡Tu aplicación estará 100% operativa! 🚀

---

**Última actualización:** 25 de Agosto, 2026  
**Creado por:** ByeBut FullStack Team  
**Tiempo estimado:** 25-30 minutos
