# 🔗 PLAN DE ACTIVACIÓN: Blockchain/Web3 para Producción

**Fecha:** 24 de Agosto, 2026  
**Objetivo:** Activar TODO el stack blockchain que está listo pero deshabilitado  
**Estado Actual:** Web3 completamente implementado pero `NEXT_PUBLIC_ENABLE_WEB3=false`

---

## 📊 RESUMEN EJECUTIVO

### ✅ LO QUE YA ESTÁ IMPLEMENTADO (100%)

| Componente            | Status      | Ubicación                         |
| --------------------- | ----------- | --------------------------------- |
| **RainbowKit Wallet** | ✅ Completo | `@rainbow-me/rainbowkit: v2.2.11` |
| **wagmi Hooks**       | ✅ Completo | `wagmi: v2.19.5`                  |
| **viem Client**       | ✅ Completo | `viem: v2.21.54`                  |
| **Solana Support**    | ✅ Completo | `@x402/svm: v2.23.0`              |
| **Web3 Hooks**        | ✅ Completo | 4 hooks customs                   |
| **NFT Components**    | ✅ Completo | Dashboard NFT                     |
| **Web3 Provider**     | ✅ Completo | Condicional en layout             |
| **API Routes**        | ✅ Completo | `/api/v1/nft/*`                   |
| **Contratos**         | ✅ Completo | Carbon NFT + Marketplace          |

### 🔴 LO QUE ESTÁ DESHABILITADO

| Feature                     | Variable                  | Valor Actual | Debe Ser |
| --------------------------- | ------------------------- | ------------ | -------- |
| **Web3 en Producción**      | `NEXT_PUBLIC_ENABLE_WEB3` | `false`      | `true`   |
| **Web3 en .env.example**    | `NEXT_PUBLIC_ENABLE_WEB3` | `false`      | `true`   |
| **Web3 en .env.production** | `NEXT_PUBLIC_ENABLE_WEB3` | `false`      | `true`   |

---

## 🎯 COMPONENTES IMPLEMENTADOS

### 1. Web3 Hooks (landing-next/src/lib/web3/hooks/)

```typescript
✅ useMintNFT.ts           // Mintear Carbon NFTs
✅ useNFTBalance.ts        // Ver balance de NFTs
✅ useMarketplace.ts       // Comprar/vender NFTs
✅ useYield.ts             // Yield tracking
```

### 2. Componentes Web3 (landing-next/src/components/web3/)

```typescript
✅ WalletConnectButton.tsx           // Botón conectar wallet
✅ Web3ConditionalProvider.tsx       // Provider condicional
```

### 3. Páginas Web3

```typescript
✅ /web3-dev                // Dev playground (solo desarrollo)
✅ /dashboard/nft           // Dashboard Carbon NFTs
```

### 4. API Routes

```typescript
✅ /api/v1/nft/sign-mint    // Firma EIP-712 para minting
✅ /api/v1/nft/stats        // Estadísticas NFT
✅ /api/v1/nft/marketplace  // Listings marketplace
✅ /api/v1/nft/my-miners    // NFTs del usuario
✅ /api/v1/nft/claim-yield  // Claim rewards
✅ /api/v1/solana/wallet-miners  // NFTs Solana
```

### 5. Contratos Blockchain

```typescript
// landing-next/src/lib/web3/contracts.ts

✅ CarbonNFT Contract
   - Address Polygon Mainnet
   - Address Polygon Amoy (testnet)
   - ABI completo

✅ CarbonMarketplace Contract
   - Address Polygon Mainnet
   - Address Polygon Amoy (testnet)
   - ABI completo
```

### 6. Chains Soportados

```typescript
✅ Polygon Mainnet (Chain ID: 137)
✅ Polygon Amoy Testnet (Chain ID: 80002)
✅ Solana Mainnet (via @x402/svm)
```

---

## 🔧 PLAN DE ACTIVACIÓN PASO A PASO

### 🔴 PASO 1: Habilitar Web3 en Desarrollo (YA HECHO ✅)

```bash
# landing-next/.env.local
NEXT_PUBLIC_ENABLE_WEB3=true  ← YA ESTÁ
```

### 🔴 PASO 2: Habilitar Web3 en .env.example

```bash
# Editar: landing-next/.env.example
```

**CAMBIAR:**

```diff
# Web3 / Blockchain (Carbon NFT)
- NEXT_PUBLIC_ENABLE_WEB3=false
+ NEXT_PUBLIC_ENABLE_WEB3=true

NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=   # Gratis en cloud.reown.com
NEXT_PUBLIC_CARBON_NFT_ADDRESS_TESTNET= # Address del contrato en Polygon Amoy
NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_TESTNET= # Address del marketplace en Polygon Amoy
```

**AGREGAR (si faltan):**

```bash
# Web3 - Polygon Mainnet (producción)
NEXT_PUBLIC_CARBON_NFT_ADDRESS_MAINNET=0x...         # Contract address mainnet
NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_MAINNET=0x... # Marketplace address mainnet
```

### 🔴 PASO 3: Habilitar Web3 en .env.production

```bash
# Editar: landing-next/.env.production
```

**CAMBIAR:**

```diff
# Web3 desactivado en producción
- NEXT_PUBLIC_ENABLE_WEB3=false
+ NEXT_PUBLIC_ENABLE_WEB3=true

# Agregar:
+ NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=tu_project_id_aqui
+ NEXT_PUBLIC_CARBON_NFT_ADDRESS_MAINNET=0x...
+ NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_MAINNET=0x...
```

### 🔴 PASO 4: Configurar WalletConnect Project ID

#### Obtener Project ID (GRATIS):

1. Ir a: https://cloud.reown.com/ (antes WalletConnect Cloud)
2. Crear cuenta gratis
3. Crear nuevo proyecto: "ByeBut Carbon NFT"
4. Copiar el **Project ID**

#### Agregar a .env:

```bash
# landing-next/.env.production
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=abc123def456...
```

### 🔴 PASO 5: Verificar Addresses de Contratos

```bash
# ¿Ya están desplegados los contratos en Polygon Mainnet?
```

**SI SÍ:**

```bash
# Agregar addresses reales:
NEXT_PUBLIC_CARBON_NFT_ADDRESS_MAINNET=0xABC...123
NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_MAINNET=0xDEF...456
```

**SI NO:**

```bash
# Opción A: Usar Polygon Amoy Testnet primero
NEXT_PUBLIC_CARBON_NFT_ADDRESS_TESTNET=0x...
NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_TESTNET=0x...

# Opción B: Desplegar contratos a mainnet
# Ver: landing-next/src/lib/web3/contracts.ts
```

### 🔴 PASO 6: Configurar Variables en Vercel

```bash
# Ir a: https://vercel.com/tu-proyecto/settings/environment-variables

# Agregar:
NEXT_PUBLIC_ENABLE_WEB3=true
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=abc123...
NEXT_PUBLIC_CARBON_NFT_ADDRESS_MAINNET=0x...
NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_MAINNET=0x...
```

**Environments:** `Production`, `Preview`, `Development`

### 🔴 PASO 7: Configurar Variables en Railway (Backend)

```bash
# Ir a: Railway dashboard → Variables

# Agregar (si backend necesita Web3):
WEB3_ENABLED=true
POLYGON_RPC_URL=https://polygon-rpc.com
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
```

---

## 🎨 ACTIVAR PÁGINAS WEB3 EN NAVBAR

### Agregar Link a /dashboard/nft en Navegación

```typescript
// landing-next/src/components/sections/Header.tsx (o similar)

<nav>
  <Link href="/dashboard">Dashboard</Link>
  <Link href="/dashboard/nft">Carbon NFTs</Link>  ← AGREGAR
  <Link href="/pricing">Pricing</Link>
</nav>
```

### Agregar en Dashboard Sidebar

```typescript
// landing-next/src/app/dashboard/layout.tsx (o componente sidebar)

<nav>
  <Link href="/dashboard">Overview</Link>
  <Link href="/dashboard/nft">
    <Leaf className="w-5 h-5" />
    Carbon NFTs
  </Link>  ← AGREGAR
  <Link href="/dashboard/settings">Settings</Link>
</nav>
```

---

## 📝 ARCHIVOS A MODIFICAR

### ✅ Checklist de Cambios:

- [ ] `landing-next/.env.example` - Cambiar `ENABLE_WEB3` a `true`
- [ ] `landing-next/.env.production` - Cambiar `ENABLE_WEB3` a `true`
- [ ] `landing-next/.env.production` - Agregar `WALLETCONNECT_PROJECT_ID`
- [ ] `landing-next/.env.production` - Agregar contract addresses mainnet
- [ ] Vercel - Configurar environment variables
- [ ] Railway - Configurar environment variables (si backend necesita)
- [ ] Navegación - Agregar link a `/dashboard/nft`
- [ ] Sidebar Dashboard - Agregar link a NFT dashboard

---

## ⚠️ PRECAUCIONES

### 1. Verificar Contratos Desplegados

```typescript
// landing-next/src/lib/web3/contracts.ts

export const isContractDeployed = (address: string): boolean => {
  return address && address !== '0x0000000000000000000000000000000000000000';
};

// Verificar antes de activar:
console.log('NFT deployed:', isContractDeployed(CARBON_NFT_ADDRESS[137]));
console.log('Market deployed:', isContractDeployed(CARBON_MARKETPLACE_ADDRESS[137]));
```

### 2. Testing en Testnet Primero

```bash
# Usar Polygon Amoy (testnet) antes de mainnet
NEXT_PUBLIC_CARBON_NFT_ADDRESS_TESTNET=0x...
NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_TESTNET=0x...

# En wagmi.config.ts, usar polygonAmoy por defecto
```

### 3. Costos de Gas

```
Polygon Mainnet:
  - Gas fees: ~$0.01 - $0.10 por transacción
  - Minting NFT: ~$0.05
  - Trading NFT: ~$0.10

Polygon Amoy (Testnet):
  - Gratis (faucet: https://faucet.polygon.technology/)
```

### 4. Rate Limits

```
WalletConnect (gratis):
  - 1,000 requests/day
  - 100 concurrent connections

Si necesitas más:
  - Plan Pro: $99/mes
  - Unlimited requests
```

---

## 🚀 COMANDO RÁPIDO (Activación en 1 minuto)

```bash
#!/bin/bash
echo "🔗 ACTIVANDO WEB3/BLOCKCHAIN PARA PRODUCCIÓN"

# 1. Actualizar .env.example
cd landing-next
sed -i 's/NEXT_PUBLIC_ENABLE_WEB3=false/NEXT_PUBLIC_ENABLE_WEB3=true/g' .env.example

# 2. Actualizar .env.production
sed -i 's/NEXT_PUBLIC_ENABLE_WEB3=false/NEXT_PUBLIC_ENABLE_WEB3=true/g' .env.production

# 3. Verificar cambios
echo "✅ Verificando cambios:"
grep "ENABLE_WEB3" .env.example
grep "ENABLE_WEB3" .env.production

# 4. Agregar a git
git add .env.example .env.production

echo ""
echo "📝 Próximos pasos:"
echo "1. Obtener WalletConnect Project ID en https://cloud.reown.com"
echo "2. Agregar a .env.production: NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=..."
echo "3. Configurar contract addresses (mainnet o testnet)"
echo "4. Configurar variables en Vercel"
echo "5. Deploy y test"
```

---

## 📊 TESTING DE ACTIVACIÓN

### Test Local:

```bash
cd landing-next

# 1. Verificar que Web3 está habilitado
echo "NEXT_PUBLIC_ENABLE_WEB3=true" >> .env.local

# 2. Iniciar dev server
npm run dev

# 3. Abrir navegador:
open http://localhost:3000/web3-dev
# Debería ver: Página de dev playground

# 4. Conectar wallet:
# - Instalar MetaMask
# - Conectar a Polygon Amoy testnet
# - Conectar wallet en la página

# 5. Verificar componentes:
open http://localhost:3000/dashboard/nft
# Debería ver: Dashboard NFT con botón "Connect Wallet"
```

### Test en Producción (Staging):

```bash
# 1. Deploy a Vercel Preview
git push origin feature/enable-web3

# 2. Vercel crea preview URL automáticamente
# Ejemplo: https://byebut-preview-abc123.vercel.app

# 3. Probar en preview:
# - Conectar wallet
# - Ver dashboard NFT
# - Intentar mint (testnet)
# - Verificar transacciones en PolygonScan
```

---

## 🔥 BENEFICIOS INMEDIATOS

### 1. Carbon NFT Marketplace LIVE ✅

- ✅ Usuarios pueden mintear Carbon NFTs
- ✅ Tracking de CO2 savings on-chain
- ✅ Marketplace para trading
- ✅ Yield rewards automáticos

### 2. Web3 Wallet Integration ✅

- ✅ MetaMask connect
- ✅ WalletConnect (mobile)
- ✅ Coinbase Wallet
- ✅ Multi-chain (Polygon + Solana)

### 3. Blockchain Transparency ✅

- ✅ CO2 savings verificables on-chain
- ✅ Immutable carbon credits
- ✅ Transparent marketplace
- ✅ DAO governance ready

### 4. Revenue Streams ✅

- ✅ NFT minting fees
- ✅ Marketplace fees (2-5%)
- ✅ Premium NFT tiers
- ✅ Corporate ESG packages

---

## 📈 MÉTRICAS DE ÉXITO

### Antes de Activación:

```
Web3 Enabled:           ❌ NO
Carbon NFTs:            ❌ No accesibles
Wallet Connect:         ❌ No funciona
Blockchain Integration: ❌ Invisible
Revenue from NFTs:      $0
```

### Después de Activación:

```
Web3 Enabled:           ✅ SÍ
Carbon NFTs:            ✅ Minteable/tradeable
Wallet Connect:         ✅ MetaMask + WalletConnect
Blockchain Integration: ✅ Polygon + Solana
Revenue from NFTs:      $$ Fees activos
ESG Credibility:        🚀 On-chain proof
```

---

## 🎯 ROADMAP POST-ACTIVACIÓN

### Semana 1-2: Testnet

- [ ] Activar en testnet (Polygon Amoy)
- [ ] Beta testing con 10-20 usuarios
- [ ] Mint 100-200 test NFTs
- [ ] Verificar todas las funciones

### Semana 3-4: Mainnet Soft Launch

- [ ] Desplegar contratos a Polygon Mainnet
- [ ] Configurar variables en Vercel (mainnet)
- [ ] Soft launch con early adopters
- [ ] Mint primeros 1,000 NFTs reales

### Mes 2: Public Launch

- [ ] Anuncio público de Carbon NFT Marketplace
- [ ] Marketing campaign
- [ ] Partnerships con proyectos ESG
- [ ] Target: 10,000 NFTs minted

### Mes 3-6: Expansión

- [ ] Multi-chain (añadir Ethereum, Base, Arbitrum)
- [ ] DAO governance
- [ ] Staking rewards
- [ ] Corporate ESG bundles

---

## 🔗 RECURSOS

### Documentación:

- **RainbowKit:** https://rainbowkit.com
- **wagmi:** https://wagmi.sh
- **viem:** https://viem.sh
- **WalletConnect:** https://cloud.reown.com
- **Polygon:** https://polygon.technology

### Faucets (Testnet):

- **Polygon Amoy:** https://faucet.polygon.technology
- **Solana Devnet:** https://faucet.solana.com

### Explorers:

- **Polygon Mainnet:** https://polygonscan.com
- **Polygon Amoy:** https://amoy.polygonscan.com
- **Solana:** https://explorer.solana.com

---

## ✅ CHECKLIST FINAL

### Pre-Activación:

- [ ] Leer este documento completo
- [ ] Obtener WalletConnect Project ID
- [ ] Verificar contract addresses
- [ ] Decidir: testnet o mainnet first?
- [ ] Backup de .env files actuales

### Activación:

- [ ] Cambiar `ENABLE_WEB3=true` en .env.example
- [ ] Cambiar `ENABLE_WEB3=true` en .env.production
- [ ] Agregar `WALLETCONNECT_PROJECT_ID`
- [ ] Agregar contract addresses
- [ ] Configurar Vercel variables
- [ ] Agregar links en navegación

### Post-Activación:

- [ ] Test en local
- [ ] Deploy a staging/preview
- [ ] Test en preview
- [ ] Deploy a producción
- [ ] Verificar en producción
- [ ] Monitor errors (Sentry)
- [ ] Track analytics (PostHog)

---

**Generado por:** Kiro - Sistema de Activación Blockchain  
**Fecha:** 24 de Agosto, 2026  
**Status:** ✅ LISTO PARA ACTIVAR  
**Tiempo Estimado:** 30 minutos - 1 hora  
**Riesgo:** 🟢 BAJO (código ya tested)
