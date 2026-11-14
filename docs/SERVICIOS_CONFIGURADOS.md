# 📋 Servicios Configurados - ByeBut

**Fecha:** 25 de Agosto, 2026
**Estado:** ✅ Configuración Local Completa

---

## ✅ Servicios Completamente Configurados

### 1. WalletConnect (Reown)

**Estado:** ✅ Configurado y listo

````env
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c
VITE_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c

```text
**Detalles:**

- **Proyecto:** byebut.com
- **Equipo:** ByeBut FullStack
- **Dashboard:** [https://dashboard.reown.com/a4b2042c-1f4a-4405-b967-c210f2b02e9f/709ff593-3011-47cd-97da-70c5cda6a89c](https://dashboard.reown.com/a4b2042c-1f4a-4405-b967-c210f2b02e9f/709ff593-3011-47cd-97da-70c5cda6a89c)
- **Documentación:** `docs/WALLETCONNECT_CONFIG.md`
- **Setup Rápido:** `docs/QUICK_WALLETCONNECT_SETUP.md`

**Funcionalidades habilitadas:**

- ✅ Conexión de wallets (MetaMask, WalletConnect, etc.)
- ✅ Dashboard NFT (`/dashboard/nft`)
- ✅ Transacciones blockchain
- ✅ Solana Pay integration

**Pendiente:**

- ⚠️ Agregar domains en Reown Dashboard
- ⚠️ Configurar en Vercel Environment Variables

---

### 2. SendGrid (Email Service)

**Estado:** ✅ Configurado y listo

```env
SENDGRID_API_KEY=[REDACTED_SENDGRID_API_KEY]
SENDGRID_FROM_EMAIL=noreply@byebut.com
SENDGRID_FROM_NAME=ByeBut
SENDGRID_ACCOUNT_ID=113155331

```text
**Detalles:**

- **Account:** Andrés Pereira (byebut@hotmail.com)
- **Account ID:** 113155331
- **Timezone:** America/Chicago (GMT-06:00)
- **Dashboard:** [https://app.sendgrid.com/](https://app.sendgrid.com/)

**Funcionalidades habilitadas:**

- ✅ Emails transaccionales
- ✅ Confirmación de registro
- ✅ Reset de password
- ✅ Notificaciones
- ✅ Newsletters

**Archivos configurados:**

- ✅ `.env` (raíz)
- ✅ `server/.env` (backend)

**Pendiente:**

- ⚠️ Verificar dominio `byebut.com` en SendGrid
- ⚠️ Configurar en Vercel/Railway Environment Variables
- ⚠️ Testing de envío de emails

---

### 3. Supabase (Database + Auth)

**Estado:** ✅ Configurado

```env
SUPABASE_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co](https://bcnlkieshcjseyyqnrwx.supabase.co)
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

```text
**Funcionalidades:**

- ✅ PostgreSQL Database
- ✅ Authentication
- ✅ Storage
- ✅ Real-time subscriptions
- ✅ Row Level Security (RLS)

---

### 4. Cloudflare R2 (Storage)

**Estado:** ✅ Configurado y Rotado

```env
# Token: wandering-sun-cad3
# ✅ Rotado: 25 Agosto 2026 (por seguridad)

R2_ACCOUNT_ID=3855e5c720be5faa832a4e663172a56e
R2_ACCESS_KEY_ID=[REDACTED_R2_ACCESS_KEY_ID]
R2_SECRET_ACCESS_KEY=[REDACTED_R2_SECRET_ACCESS_KEY]
R2_BUCKET=byebut-com
R2_ENDPOINT=[https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com](https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com)
CLOUDFLARE_API_TOKEN=[REDACTED_CLOUDFLARE_API_TOKEN]

```text
**Funcionalidades:**

- ✅ File uploads
- ✅ Image storage
- ✅ Asset management
- ✅ CDN integration

**Seguridad:**

- ✅ Credenciales anteriores revocadas
- ✅ Nuevas credenciales generadas (25 Agosto 2026)
- ⚠️ Actualizar en Railway/Vercel

---

## 🟡 Servicios Parcialmente Configurados

### 5. Mercado Pago (Payments)

**Estado:** 🟡 Configurado - Modo Simulación

```env
FORCE_SIMULATION_MODE=true
MERCADOPAGO_ACCESS_TOKEN=APP_USR-<REDACTED>-rotate-in-mercadopago-dashboard...
MERCADOPAGO_PUBLIC_KEY=APP_USR-<REDACTED>-rotate-in-mercadopago-dashboard

```text
**Notas:**

- ✅ Modo simulación activo
- ⚠️ Cambiar a credenciales de producción cuando esté listo
- ⚠️ Configurar webhook URL

---

### 6. Blockchain (Solana + Polygon)

**Estado:** 🟡 Configurado - Testnet

```env
# Solana Treasury

NEXT_PUBLIC_SOLANA_TREASURY_ADDRESS=7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU

# Smart Contracts (Polygon Amoy Testnet)

NEXT_PUBLIC_CARBON_NFT_ADDRESS_TESTNET=0x0000000000000000000000000000000000000000
NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_TESTNET=0x0000000000000000000000000000000000000000

```text
**Notas:**

- ✅ Solana Treasury configurado
- ⚠️ Smart contracts usando addresses placeholder
- ⚠️ Necesita deploy de contratos reales en testnet

---

## ❌ Servicios No Configurados

### 7. Twilio (SMS/WhatsApp)

**Estado:** ❌ Placeholder

```env
TWILIO_ACCOUNT_SID=ACyour_new_twilio_account_sid
TWILIO_AUTH_TOKEN=your_new_twilio_auth_token
TWILIO_FROM_NUMBER=+1234567890

```text
**Acción requerida:**

- Crear cuenta en [https://twilio.com](https://twilio.com)
- Obtener credenciales
- Actualizar `.env`

---

### 8. Stripe (Payments - Opcional)

**Estado:** ❌ No configurado

```env
STRIPE_SECRET_KEY=[REDACTED_STRIPE_SECRET]
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...

```text
**Notas:**

- 🔵 Opcional - Ya existe MercadoPago
- Solo configurar si se necesita alternativa de pago
- Dashboard: [https://dashboard.stripe.com](https://dashboard.stripe.com)

---

## 📊 Resumen por Estado

| Servicio          | Estado            | Prioridad | Acción                   |
| ----------------- | ----------------- | --------- | ------------------------ |
| **WalletConnect** | ✅ Configurado    | Alta      | Agregar a Vercel         |
| **SendGrid**      | ✅ Configurado    | Alta      | Agregar a Vercel/Railway |
| **Supabase**      | ✅ Configurado    | Alta      | OK                       |
| **Cloudflare R2** | ✅ Configurado    | Media     | OK                       |
| **Mercado Pago**  | 🟡 Simulación     | Media     | Cambiar a producción     |
| **Blockchain**    | 🟡 Testnet        | Media     | Deploy contratos         |
| **Twilio**        | ❌ No configurado | Baja      | Configurar si necesario  |
| **Stripe**        | ❌ No configurado | Baja      | Opcional                 |

---

## 🚀 Próximos Pasos

### Crítico (Para Deploy)

**1. Configurar variables en Vercel** (5 minutos)

```bash
# Ir a: [https://vercel.com/your-team/byebut/settings/environment-variables](https://vercel.com/your-team/byebut/settings/environment-variables)

#
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c
SENDGRID_API_KEY=[REDACTED_SENDGRID_API_KEY]
SENDGRID_FROM_EMAIL=noreply@byebut.com
SENDGRID_FROM_NAME=ByeBut

# Marcar en: Production, Preview, Development

```text
**2. Configurar variables en Railway** (5 minutos)

```bash
# Ir a: [https://railway.app/project/your-project](https://railway.app/project/your-project)

# Agregar las mismas variables del paso 1

```text
**3. Configurar dominios en servicios** (10 minutos)

```bash
# SendGrid: Verificar dominio byebut.com

[https://app.sendgrid.com/settings/sender_auth](https://app.sendgrid.com/settings/sender_auth)

# Reown: Agregar dominios permitidos

[https://dashboard.reown.com](https://dashboard.reown.com) → Settings → Allowed Domains

```text
---

### Opcional (Mejoras)

**4. Testing de servicios**

```bash
# Test SendGrid

cd server
npm run test:email

# Test WalletConnect

cd landing-next
npm run dev
# Abrir [http://localhost:3000/dashboard/nft](http://localhost:3000/dashboard/nft)
# Click "Connect Wallet"

```text
**5. Deploy Smart Contracts a testnet**

```bash
#
- Configurar Hardhat/Foundry
- Deploy CarbonNFT contract
- Deploy Marketplace contract
- Actualizar addresses en .env

```text
**6. Configurar Twilio (si se necesita SMS)**

```bash
# Solo si el proyecto requiere SMS/WhatsApp
# Ir a [https://twilio.com](https://twilio.com)
# Crear cuenta
# Obtener credenciales

```text
---

## 🔐 Seguridad

### ⚠️ IMPORTANTE: Rotar Keys Expuestas

Los siguientes secrets fueron expuestos en GitHub y deben rotarse:

1. **Mercado Pago** (ALTA PRIORIDAD)
   - Acceder a [https://mercadopago.com.ar/developers](https://mercadopago.com.ar/developers)
   - Revocar access token actual
   - Generar nuevo access token
   - Actualizar en `.env` y Vercel/Railway

1. **Cloudflare R2** ✅ **YA ROTADO - 25 Agosto 2026**
   - ✅ Token anterior revocado
   - ✅ Nuevo token generado: wandering-sun-cad3
   - ⚠️ Pendiente: Actualizar en Railway/Vercel

1. **Supabase** (MEDIA PRIORIDAD)
   - Solo si keys fueron expuestas públicamente
   - Rotar service_role_key desde Supabase Dashboard

1. **SendGrid** (BAJA PRIORIDAD - Nuevo)
   - ✅ Key recién creada (25 Agosto 2026)
   - Solo rotar si se expone públicamente

### 🔒 Best Practices

```bash
# NUNCA commitear .env al repo

echo ".env" >> .gitignore
echo "server/.env" >> .gitignore

# Usar variables de entorno en CI/CD
# Vercel/Railway/GitHub Actions

# Rotar secrets cada 90 días (recomendado)
# Usar secretos diferentes por ambiente (dev/staging/prod)

```text
---

## 📚 Documentación de Referencia

### Por Servicio

| Servicio          | Doc Oficial                               | Doc Local                      |
| ----------------- | ----------------------------------------- | ------------------------------ |
| **WalletConnect** | [https://docs.reown.com](https://docs.reown.com)                    | `docs/WALLETCONNECT_CONFIG.md` |
| **SendGrid**      | [https://docs.sendgrid.com](https://docs.sendgrid.com)                 | Este documento                 |
| **Supabase**      | [https://supabase.com/docs](https://supabase.com/docs)                 | -                              |
| **Cloudflare R2** | [https://developers.cloudflare.com/r2](https://developers.cloudflare.com/r2)      | -                              |
| **Mercado Pago**  | [https://www.mercadopago.com.ar/developers](https://www.mercadopago.com.ar/developers) | -                              |
| **Solana**        | [https://docs.solana.com](https://docs.solana.com)                   | -                              |
| **Polygon**       | [https://docs.polygon.technology](https://docs.polygon.technology)           | -                              |

### General

- **Estado del Proyecto:** `STATUS_REAL_AGOSTO_2026.md`
- **Integración Completa:** `INTEGRACION_LIMPIA_RESUMEN.md`
- **Variables de Entorno:** `.env.example`

---

## 🆘 Troubleshooting

### SendGrid: Emails no llegan

```bash
# 1. Verificar API Key está activa

→ [https://app.sendgrid.com/settings/api_keys](https://app.sendgrid.com/settings/api_keys)

# 2. Verificar dominio verificado

→ [https://app.sendgrid.com/settings/sender_auth](https://app.sendgrid.com/settings/sender_auth)

# 3. Check logs

→ [https://app.sendgrid.com/email_activity](https://app.sendgrid.com/email_activity)

# 4. Test con curl

curl -X POST [https://api.sendgrid.com/v3/mail/send](https://api.sendgrid.com/v3/mail/send) \
  -H "Authorization: Bearer $SENDGRID_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "personalizations": [{"to": [{"email": "test@example.com"}]}],
    "from": {"email": "noreply@byebut.com"},
    "subject": "Test",
    "content": [{"type": "text/plain", "value": "Test email"}]
  }'

```text
### WalletConnect: No abre modal

```bash
# 1. Verificar Project ID en .env

cat .env | grep WALLETCONNECT

# 2. Verificar consola browser

→ Buscar errores relacionados con WalletConnect

# 3. Verificar domains en Reown Dashboard

→ [https://dashboard.reown.com](https://dashboard.reown.com)

# 4. Limpiar cache

rm -rf .next node_modules/.cache
npm run dev

```text
---

## ✅ Checklist Final

### Pre-Deploy

- [x] WalletConnect Project ID configurado localmente
- [x] SendGrid API Key configurado localmente
- [x] Documentación creada
- [ ] Variables agregadas a Vercel
- [ ] Variables agregadas a Railway
- [ ] Dominios verificados en servicios
- [ ] Testing local completado

### Post-Deploy

- [ ] Emails funcionan en producción
- [ ] Wallet connection funciona en producción
- [ ] Monitorear logs de errores
- [ ] Rotar secrets expuestos
- [ ] Documentar issues encontrados

---

**Última actualización:** 25 de Agosto, 2026
**Mantenedor:** ByeBut FullStack Team
**Estado:** ✅ 6/8 servicios configurados (75%)
````
