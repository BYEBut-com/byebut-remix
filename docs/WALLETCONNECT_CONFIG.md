# Configuración WalletConnect (Reown) - ByeBut

## 📋 Información del Proyecto

**Dashboard:** [https://dashboard.reown.com/a4b2042c-1f4a-4405-b967-c210f2b02e9f/709ff593-3011-47cd-97da-70c5cda6a89c](https://dashboard.reown.com/a4b2042c-1f4a-4405-b967-c210f2b02e9f/709ff593-3011-47cd-97da-70c5cda6a89c)

**Detalles:**

- **Equipo:** ByeBut FullStack
- **Proyecto:** byebut.com
- **Project ID:** `4a5a54881d3c5d7a5b6f54ae4a1c834c`
- **Fecha de Configuración:** 25 de Agosto, 2026

---

## ✅ Estado Actual

### Variables de Entorno Configuradas

````env
# ✅ Agregado a .env (Local)

NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c
VITE_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c

```text
### Archivos Actualizados

- ✅ `.env` - Configuración local
- ✅ `.env.example` - Template con instrucciones
- ✅ `landing-next/.env.example` - Template frontend

---

## 🚀 Pasos de Deployment

### 1. Vercel (Requerido para Frontend)

```bash
# Agregar en Vercel Dashboard → Settings → Environment Variables

NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c

#
# ☑ Production
# ☑ Preview
# ☑ Development

```text
**URL:** [https://vercel.com/your-team/byebut/settings/environment-variables](https://vercel.com/your-team/byebut/settings/environment-variables)

### 2. Railway (Requerido para Backend si usa Web3)

```bash
# Agregar en Railway Dashboard → Variables

NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c
VITE_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c

# Aplicar al servicio: byebut-backend

```text
**URL:** [https://railway.app/project/your-project/service/byebut-backend/variables](https://railway.app/project/your-project/service/byebut-backend/variables)

### 3. Testing Local

```bash
# 1. Verificar que .env tiene la variable

cat .env | grep WALLETCONNECT

# 2. Iniciar frontend

cd landing-next
npm run dev

# 3. Abrir navegador y verificar
# [http://localhost:3000/dashboard/nft](http://localhost:3000/dashboard/nft)

# 4. Abrir consola del navegador
# Buscar: "WalletConnect initialized"
# NO debe mostrar: "Missing WalletConnect Project ID"

```text
---

## 🔍 Verificación de Integración

### Frontend (Next.js)

**Archivo:** `landing-next/src/components/web3/Web3Providers.tsx`

```typescript
// Verifica que se use la variable
const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;

if (!projectId) {
  console.error('❌ Missing WalletConnect Project ID');
}

```text
### Uso en Código

```typescript
// Los componentes que usan WalletConnect:
import { Web3Modal } from '@web3modal/wagmi/react';
import { WagmiConfig } from 'wagmi';

// Wallets soportadas (configuradas en Web3Providers):

- MetaMask
- WalletConnect
- Coinbase Wallet
- Rainbow
- Trust Wallet
- Ledger
- Y más...

```text
---

## 🌐 Configuración del Dashboard Reown

### Domains Permitidos

**⚠️ IMPORTANTE:** Agregar tus dominios en el dashboard de Reown:

1. Ir a: [https://dashboard.reown.com/a4b2042c-1f4a-4405-b967-c210f2b02e9f/709ff593-3011-47cd-97da-70c5cda6a89c](https://dashboard.reown.com/a4b2042c-1f4a-4405-b967-c210f2b02e9f/709ff593-3011-47cd-97da-70c5cda6a89c)
2. Click en "Settings" → "Allowed Domains"
3. Agregar:
   - `[https://byebut.com`](https://byebut.com`)
   - `[https://www.byebut.com`](https://www.byebut.com`)
   - `[https://*.vercel.app`](https://*.vercel.app`) (para previews)
   - `[http://localhost:3000`](http://localhost:3000`) (desarrollo)

### Webhooks (Opcional)

Si necesitas notificaciones de eventos de wallet:

```bash
# Webhook URL (ejemplo)

[https://byebut.com/api/webhooks/walletconnect](https://byebut.com/api/webhooks/walletconnect)

#
- session_request
- session_update
- session_delete
- auth_request

```text
---

## 📊 Features Habilitadas

Con WalletConnect configurado, estas features están disponibles:

### 1. Dashboard NFT (`/dashboard/nft`)

```typescript
// Funcionalidades:
✅ Conectar wallet (MetaMask, WalletConnect, etc.)
✅ Ver balance de tokens
✅ Mintear Carbon NFTs
✅ Ver NFTs en marketplace
✅ Comprar/vender NFTs
✅ Ver historial de transacciones

```text
### 2. Solana Pay (`/api/v1/solana`)

```typescript
// Funcionalidades:
✅ Generar QR codes de pago
✅ Verificar transacciones
✅ Webhook de confirmaciones
✅ Balance check

```text
### 3. Smart Contracts

```typescript
// Polygon Amoy Testnet (configurado en .env)
NEXT_PUBLIC_CARBON_NFT_ADDRESS_TESTNET = 0x0000000000000000000000000000000000000000;
NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_TESTNET = 0x0000000000000000000000000000000000000000;

// ⚠️ Actualizar con addresses reales cuando se depliegue

```text
---

## 🐛 Troubleshooting

### Error: "Missing WalletConnect Project ID"

```bash
# Causa: Variable no cargada
#
1. Verificar .env tiene NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
2. Reiniciar dev server: npm run dev
3. Limpiar cache: rm -rf .next && npm run dev

```text
### Error: "Invalid Project ID"

```bash
# Causa: Project ID incorrecto
#
1. Verificar en dashboard: [https://dashboard.reown.com](https://dashboard.reown.com)
2. Copiar Project ID exacto (case sensitive)
3. Actualizar .env
4. Reiniciar server

```text
### Error: "Domain not allowed"

```bash
# Causa: Domain no configurado en Reown
#
1. Ir a Reown Dashboard → Settings → Allowed Domains
2. Agregar tu dominio
3. Esperar 1-2 minutos para propagación
4. Refresh página

```text
### Error: "RPC Error"

```bash
# Causa: Network issue o RPC endpoint down
#
1. Verificar conexión internet
2. Cambiar RPC endpoint en código
3. Verificar que wallet tenga fondos (testnet)

```text
---

## 📚 Recursos

### Documentación Oficial

- **Reown (WalletConnect):** [https://docs.reown.com](https://docs.reown.com)
- **Dashboard:** [https://dashboard.reown.com](https://dashboard.reown.com)
- **Web3Modal:** [https://docs.reown.com/appkit/overview](https://docs.reown.com/appkit/overview)
- **Wagmi:** [https://wagmi.sh](https://wagmi.sh)

### Código Relacionado

```bash
# Frontend Web3 Providers

landing-next/src/components/web3/Web3Providers.tsx
landing-next/src/components/web3/Web3ConditionalProvider.tsx

# Dashboard NFT

landing-next/src/app/dashboard/nft/page.tsx
landing-next/src/app/dashboard/nft/components/

# Backend APIs

server/routes/api/v1/nft/nftMarketplace.ts
server/routes/api/v1/solana/

```text
### Testing

```bash
# E2E Tests (cuando se implementen)

landing-next/e2e/walletconnect.spec.ts

# Unit Tests

landing-next/src/components/web3/__tests__/

```text
---

## 🔐 Seguridad

### Best Practices

1. **NUNCA commitear Project ID en código**
   - ✅ Siempre usar variables de entorno
   - ✅ Project ID es público (OK exponer en frontend)
   - ❌ API Keys/Secrets deben estar en backend solo

1. **Validar transacciones en backend**

   ```typescript
   // ❌ NO confiar solo en frontend
   // ✅ Siempre verificar en backend

   // Backend debe:

   - Verificar firma de transacción
   - Validar monto y destinatario
   - Confirmar en blockchain
````

1. **Rate limiting**
   ```typescript
   // Proteger endpoints de Web3
   app.use(
     '/api/v1/nft',
     rateLimit({
       windowMs: 15 * 60 * 1000, // 15 minutos
       max: 100, // 100 requests por IP
     })
   );
   ```

---

## 📈 Analytics

### Métricas a Monitorear en Reown Dashboard

- **Conexiones de Wallet:** Cuántos usuarios conectan wallets
- **Sesiones Activas:** Wallets conectadas actualmente
- **Transacciones:** Número de transacciones procesadas
- **Errores:** Rate de errores de conexión

### Custom Events (Opcional)

````typescript
// Agregar en código para tracking
import { analytics } from '@/lib/analytics';

analytics.track('wallet_connected', {
  wallet_type: 'metamask',
  user_id: userId,
  timestamp: Date.now(),
});

```text
---

## ✅ Checklist de Deployment

### Pre-Deploy

- [x] WalletConnect Project ID obtenido
- [x] Variables agregadas a `.env`
- [x] Documentación actualizada
- [ ] Variables agregadas a Vercel
- [ ] Variables agregadas a Railway
- [ ] Domains configurados en Reown Dashboard
- [ ] Testing local completado

### Post-Deploy

- [ ] Verificar wallet connection en producción
- [ ] Monitorear errores en Reown Dashboard
- [ ] Verificar transacciones de prueba
- [ ] Documentar cualquier issue
- [ ] Actualizar este documento si es necesario

---

## 🆘 Soporte

###
1. **Revisar logs de consola** (browser DevTools)
2. **Verificar Reown Dashboard** → Analytics → Errors
3. **Verificar variables de entorno** en Vercel/Railway
4. **Consultar documentación oficial:** [https://docs.reown.com](https://docs.reown.com)
5. **Contactar soporte Reown:** support@reown.com

###

```Project ID: 4a5a54881d3c5d7a5b6f54ae4a1c834c
Domain: byebut.com
Framework: Next.js 14 + Wagmi + Web3Modal
Error: [describir error específico]

```text
---

**Última actualización:** 25 de Agosto, 2026
**Mantenedor:** ByeBut FullStack Team
**Estado:** ✅ Configurado y listo para deploy
````
