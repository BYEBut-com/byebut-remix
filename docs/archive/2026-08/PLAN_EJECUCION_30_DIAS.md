# 📋 PLAN DE EJECUCIÓN - 30 Días para Coherencia Total

**Fecha inicio:** 24 de Agosto, 2026  
**Objetivo:** Resolver la confusión arquitectónica y activar blockchain coherentemente  
**Documento maestro:** `ARQUITECTURA_COHERENTE.md`

---

## ✅ CHECKLIST SEMANAL

### 🔴 SEMANA 1: Cleanup & Decisiones Críticas

#### 🗓️ DÍA 1 (Lunes): Decisiones Estratégicas

**⏰ Duración:** 2-3 horas (reunión de equipo)

**Objetivo:** Responder las 4 preguntas críticas

- [ ] **DECISIÓN 1: ¿Blockchain real o mock?**
  - [ ] Opción A: Full on-chain (contratos en Polygon Mainnet)
  - [ ] Opción B: Hybrid (carbon credits on-chain, resto off-chain)
  - [ ] Opción C: Full off-chain (mock completo, remover código Web3)
  - **Decisión tomada:** ________________
  - **Razón:** ________________

- [ ] **DECISIÓN 2: ¿Solana sí o no?**
  - [ ] Sí, implementar Solana completo (agregar 2-3 semanas al timeline)
  - [ ] No, solo Polygon (remover código Solana)
  - **Decisión tomada:** ________________
  - **Razón:** ________________

- [ ] **DECISIÓN 3: ¿Go backend existe?**
  - [ ] Verificar si puerto 8081 está activo: `curl http://localhost:8081/health`
  - [ ] Si NO existe: Remover referencias de ARCHITECTURE.md
  - **Estado verificado:** ________________

- [ ] **DECISIÓN 4: ¿Prioridad Smart TV cloud APIs?**
  - [ ] Alta: Configurar SmartThings/ThinQ esta semana
  - [ ] Media: LAN direct es suficiente por ahora
  - [ ] Baja: Feature secundaria, postponer
  - **Prioridad:** ________________

**📝 Output:** Documento `DECISIONES_ESTRATEGICAS.md` con las 4 decisiones

---

#### 🗓️ DÍA 2 (Martes): Cleanup de Solana

**⏰ Duración:** 2-4 horas

**Prerequisito:** Decisión 2 = "No, remover Solana"

**Tareas:**

```bash
# 1. Eliminar directorio Solana
cd landing-next/src/lib
rm -rf solana/

# 2. Remover imports de Solana en contracts.ts
# Editar: landing-next/src/lib/web3/contracts.ts
# Eliminar sección: "Solana SPL Token-2022 Reference"
```

- [ ] Eliminar `landing-next/src/lib/solana/` completo
- [ ] Buscar todas las referencias: `grep -r "solana" landing-next/src/`
- [ ] Remover imports de Solana en `contracts.ts`
- [ ] Remover referencias en `ARCHITECTURE.md`
- [ ] Remover referencias en `.env.example`
- [ ] Buscar en APIs: `grep -r "solana" landing-next/src/app/api/`
- [ ] Eliminar endpoints `/api/v1/solana/*` si existen
- [ ] Commit: `git commit -m "Remove Solana integration (decision: Polygon only)"`

**🎯 Verificación:**
```bash
grep -r "solana" landing-next/src/ | grep -v node_modules | wc -l
# Debe retornar 0
```

---

#### 🗓️ DÍA 3 (Miércoles): Unificar Tablas de Dispositivos - Parte 1

**⏰ Duración:** 4-6 horas

**Objetivo:** Ejecutar migración SQL y verificar datos

**Tareas:**

```bash
# 1. Verificar migración SQL existe
ls supabase/migrations/20260824000002_unificar_devices.sql

# 2. Aplicar migración (en dev primero)
npx supabase migration up

# 3. Verificar tabla devices_unified
```

- [ ] Revisar migración SQL: `supabase/migrations/20260824000002_unificar_devices.sql`
- [ ] Aplicar migración en entorno DEV
- [ ] Verificar conteo de registros:
  ```sql
  SELECT COUNT(*) FROM devices;           -- Anotar: ___
  SELECT COUNT(*) FROM child_devices;     -- Anotar: ___
  SELECT COUNT(*) FROM smart_tv_devices;  -- Anotar: ___
  SELECT COUNT(*) FROM devices_unified;   -- Anotar: ___
  ```
- [ ] Verificar categorías migradas correctamente:
  ```sql
  SELECT device_category, COUNT(*) FROM devices_unified GROUP BY device_category;
  ```
- [ ] Verificar Smart TVs tienen smart_tv_config:
  ```sql
  SELECT * FROM devices_unified WHERE device_category = 'smart_tv' LIMIT 5;
  ```
- [ ] Verificar ownership (solo uno debe estar lleno):
  ```sql
  SELECT 
    COUNT(*) FILTER (WHERE owner_user_id IS NOT NULL) as owner_count,
    COUNT(*) FILTER (WHERE organization_id IS NOT NULL) as org_count,
    COUNT(*) FILTER (WHERE child_id IS NOT NULL) as child_count
  FROM devices_unified;
  ```

**📝 Output:** Documento `MIGRACION_DEVICES_RESULTADOS.md` con resultados

---

#### 🗓️ DÍA 4 (Jueves): Unificar Tablas de Dispositivos - Parte 2

**⏰ Duración:** 4-6 horas

**Objetivo:** Actualizar código backend para usar devices_unified

**Tareas:**

- [ ] Buscar todas las queries a `devices`: `grep -r "FROM devices" server/`
- [ ] Buscar todas las queries a `child_devices`: `grep -r "FROM child_devices" server/`
- [ ] Buscar todas las queries a `smart_tv_devices`: `grep -r "FROM smart_tv_devices" server/`
- [ ] Crear función helper: `server/services/deviceService.ts`
  ```typescript
  // Helper functions para trabajar con devices_unified
  export async function getDevicesByOwner(userId: string) { ... }
  export async function getSmartTVs(userId: string) { ... }
  export async function getChildDevices(userId: string) { ... }
  ```
- [ ] Actualizar endpoints de API:
  - [ ] `/api/v1/devices` (general)
  - [ ] `/api/v1/smart-tv/*` (Smart TV)
  - [ ] `/api/v1/children/devices` (child devices)
- [ ] Testing manual de cada endpoint actualizado
- [ ] Commit: `git commit -m "Update backend to use devices_unified table"`

**🎯 Verificación:**
```bash
# No debe haber queries directas a tablas viejas
grep -r "FROM devices[^_]" server/ | grep -v devices_unified | wc -l
# Debe retornar 0 (ignorar comentarios)
```

---

#### 🗓️ DÍA 5 (Viernes): Actualizar Frontend para devices_unified

**⏰ Duración:** 4-6 horas

**Objetivo:** Actualizar componentes React para usar nueva estructura

**Tareas:**

- [ ] Buscar componentes que usan devices: `grep -r "devices" landing-next/src/components/`
- [ ] Actualizar tipos TypeScript:
  ```typescript
  // landing-next/src/types/device.ts
  export interface Device {
    id: string;
    device_id: string;
    device_category: 'laptop' | 'smartphone' | 'tablet' | 'smart_tv' | 'desktop' | 'other';
    device_type: string;
    smart_tv_config?: SmartTVConfig;
    enforcement_config?: EnforcementConfig;
    // ...
  }
  ```
- [ ] Actualizar componentes:
  - [ ] `landing-next/src/components/dashboard/DeviceList.tsx`
  - [ ] `landing-next/src/components/smart-tv/SmartTVCard.tsx`
  - [ ] `landing-next/src/app/dashboard/devices/page.tsx`
- [ ] Testing manual de UI:
  - [ ] Listar dispositivos generales
  - [ ] Listar Smart TVs
  - [ ] Agregar nuevo dispositivo
  - [ ] Editar configuración de dispositivo
- [ ] Commit: `git commit -m "Update frontend to use devices_unified structure"`

**🎯 Verificación:**
- [ ] Dashboard de dispositivos carga correctamente
- [ ] Smart TV dashboard muestra TVs correctamente
- [ ] No hay errores en consola del navegador

---

### 🟡 SEMANA 2: Deploy Blockchain (Solo si DECISIÓN 1 = On-chain)

#### 🗓️ DÍA 6 (Lunes): Setup de Infraestructura Web3

**⏰ Duración:** 2-3 horas

**Prerequisito:** Decisión 1 = "Blockchain real"

**Tareas:**

- [ ] Crear cuenta en Alchemy (gratis): https://www.alchemy.com/
  - [ ] Crear app para Polygon Amoy (testnet)
  - [ ] Copiar API key y URL
  - [ ] Agregar a `.env.local`:
    ```bash
    NEXT_PUBLIC_ALCHEMY_API_KEY=your_key_here
    NEXT_PUBLIC_POLYGON_RPC_URL=https://polygon-amoy.g.alchemy.com/v2/your_key
    ```

- [ ] Crear cuenta en WalletConnect Cloud: https://cloud.reown.com/
  - [ ] Crear proyecto: "ByeBut Carbon NFT"
  - [ ] Copiar Project ID
  - [ ] Agregar a `.env.local`:
    ```bash
    NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=abc123def456...
    ```

- [ ] Instalar Hardhat para deploy (si no está):
  ```bash
  cd contracts
  npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox
  npx hardhat init
  ```

- [ ] Configurar `hardhat.config.js`:
  ```javascript
  module.exports = {
    solidity: "0.8.20",
    networks: {
      polygonAmoy: {
        url: process.env.POLYGON_RPC_URL,
        accounts: [process.env.DEPLOYER_PRIVATE_KEY]
      }
    }
  };
  ```

- [ ] Obtener MATIC testnet del faucet:
  - [ ] Ir a: https://faucet.polygon.technology/
  - [ ] Conectar wallet de deployer
  - [ ] Request testnet MATIC

**🎯 Verificación:**
```bash
# Verificar balance de testnet MATIC
npx hardhat run scripts/check-balance.js --network polygonAmoy
```

---

#### 🗓️ DÍA 7 (Martes): Deploy Contratos a Testnet

**⏰ Duración:** 4-6 horas

**Objetivo:** Deploy de ByeButToken, CarbonNFT, Marketplace a Polygon Amoy

**Tareas:**

- [ ] Crear script de deploy: `contracts/scripts/deploy.js`
  ```javascript
  async function main() {
    // 1. Deploy ByeButToken
    const ByeButToken = await ethers.getContractFactory("ByeButToken");
    const token = await ByeButToken.deploy(treasuryAddress);
    console.log("ByeButToken deployed to:", token.address);
    
    // 2. Deploy CarbonNFT
    const CarbonNFT = await ethers.getContractFactory("CarbonNFT");
    const nft = await CarbonNFT.deploy();
    console.log("CarbonNFT deployed to:", nft.address);
    
    // 3. Deploy CarbonMarketplace
    const Marketplace = await ethers.getContractFactory("CarbonMarketplace");
    const marketplace = await Marketplace.deploy(nft.address, token.address);
    console.log("CarbonMarketplace deployed to:", marketplace.address);
  }
  ```

- [ ] Deploy a testnet:
  ```bash
  npx hardhat run scripts/deploy.js --network polygonAmoy
  ```

- [ ] Anotar addresses desplegados:
  - **ByeButToken:** 0x________________
  - **CarbonNFT:** 0x________________
  - **CarbonMarketplace:** 0x________________

- [ ] Verificar contratos en PolygonScan:
  ```bash
  npx hardhat verify --network polygonAmoy 0xYOUR_TOKEN_ADDRESS
  npx hardhat verify --network polygonAmoy 0xYOUR_NFT_ADDRESS
  npx hardhat verify --network polygonAmoy 0xYOUR_MARKETPLACE_ADDRESS
  ```

- [ ] Actualizar addresses en código:
  ```typescript
  // landing-next/src/lib/web3/contracts.ts
  export const BYE_TOKEN_ADDRESS: Record<number, `0x${string}`> = {
    80002: '0xYOUR_TOKEN_ADDRESS_TESTNET',
  };
  
  export const CARBON_NFT_ADDRESS: Record<number, `0x${string}`> = {
    80002: '0xYOUR_NFT_ADDRESS_TESTNET',
  };
  
  export const CARBON_MARKETPLACE_ADDRESS: Record<number, `0x${string}`> = {
    80002: '0xYOUR_MARKETPLACE_ADDRESS_TESTNET',
  };
  ```

- [ ] Commit: `git commit -m "Deploy contracts to Polygon Amoy testnet"`

**🎯 Verificación:**
- [ ] Contratos verificados en: https://amoy.polygonscan.com/
- [ ] Addresses actualizados en `contracts.ts`

---

#### 🗓️ DÍA 8 (Miércoles): Testing End-to-End en Testnet

**⏰ Duración:** 4-6 horas

**Objetivo:** Verificar que todo el flujo Web3 funciona

**Tareas:**

- [ ] Activar Web3 en desarrollo:
  ```bash
  echo "NEXT_PUBLIC_ENABLE_WEB3=true" >> landing-next/.env.local
  ```

- [ ] Iniciar frontend:
  ```bash
  cd landing-next
  npm run dev
  ```

- [ ] Testing de wallet connection:
  - [ ] Ir a `http://localhost:3100/dashboard`
  - [ ] Click en "Connect Wallet"
  - [ ] Conectar MetaMask (red Polygon Amoy)
  - [ ] Verificar que muestra balance y address

- [ ] Testing de NFT minting:
  - [ ] Ir a `/dashboard/nft`
  - [ ] Click en "Mint Carbon NFT"
  - [ ] Firmar transacción en MetaMask
  - [ ] Esperar confirmación (30-45 segundos)
  - [ ] Verificar NFT aparece en "My Miners"

- [ ] Testing de marketplace:
  - [ ] Listar un NFT para venta
  - [ ] Firmar transacción de approval + listing
  - [ ] Verificar aparece en marketplace
  - [ ] Comprar NFT desde otra cuenta
  - [ ] Verificar ownership cambió

- [ ] Testing de yield/rewards:
  - [ ] Verificar balance de rewards en dashboard
  - [ ] Click en "Claim Rewards"
  - [ ] Firmar transacción
  - [ ] Verificar balance $BYE incrementó

**📝 Output:** Video/screenshots de testing exitoso

**🎯 Verificación:**
- [ ] Wallet se conecta sin errores
- [ ] Mint de NFT exitoso (ver tx en PolygonScan)
- [ ] Marketplace listing funciona
- [ ] Compra de NFT funciona
- [ ] Claim de rewards funciona

---

#### 🗓️ DÍA 9-10 (Jueves-Viernes): Preparación para Mainnet

**⏰ Duración:** 2 días

**Objetivo:** Auditoría y deployment a producción

**Tareas:**

**DÍA 9: Auditoría de Seguridad**

- [ ] Auditoría con Slither:
  ```bash
  pip install slither-analyzer
  slither contracts/solidity/
  ```
- [ ] Revisar warnings críticos de Slither
- [ ] Auditoría con MythX (opcional, gratis):
  ```bash
  npm install -g truffle-security
  mythx analyze contracts/solidity/ByeButToken.sol
  ```
- [ ] Code review manual:
  - [ ] Revisar funciones `onlyOwner` y `onlyRole`
  - [ ] Verificar no hay reentrancy vulnerabilities
  - [ ] Verificar caps (MAX_SUPPLY, DAILY_MINT_CAP)
  - [ ] Verificar burn logic es correcto
- [ ] Preparar multisig para admin (opcional):
  - [ ] Deploy Gnosis Safe en Polygon Mainnet
  - [ ] Configurar 3/5 multisig con team members

**DÍA 10: Deploy a Mainnet**

- [ ] Obtener MATIC real para deployment:
  - [ ] Comprar MATIC en exchange (Binance, Coinbase)
  - [ ] Enviar a wallet de deployer (~10 MATIC suficiente)

- [ ] Configurar red mainnet en `hardhat.config.js`:
  ```javascript
  polygonMainnet: {
    url: process.env.POLYGON_MAINNET_RPC_URL,
    accounts: [process.env.DEPLOYER_PRIVATE_KEY_MAINNET],
    gasPrice: 50000000000 // 50 gwei
  }
  ```

- [ ] Deploy a mainnet:
  ```bash
  npx hardhat run scripts/deploy.js --network polygonMainnet
  ```

- [ ] Anotar addresses mainnet:
  - **ByeButToken:** 0x________________
  - **CarbonNFT:** 0x________________
  - **CarbonMarketplace:** 0x________________

- [ ] Verificar contratos en PolygonScan:
  ```bash
  npx hardhat verify --network polygonMainnet 0xYOUR_TOKEN_ADDRESS
  # etc...
  ```

- [ ] Actualizar `.env.production`:
  ```bash
  NEXT_PUBLIC_CARBON_NFT_ADDRESS_MAINNET=0xYOUR_NFT_ADDRESS
  NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_MAINNET=0xYOUR_MARKETPLACE_ADDRESS
  NEXT_PUBLIC_BYE_TOKEN_ADDRESS_MAINNET=0xYOUR_TOKEN_ADDRESS
  ```

- [ ] Commit: `git commit -m "Deploy contracts to Polygon Mainnet (PRODUCTION)"`

**🎯 Verificación:**
- [ ] Contratos verificados en: https://polygonscan.com/
- [ ] Addresses en `.env.production` actualizados
- [ ] Ownership de contratos correcto (multisig o admin address)

---

### 🟢 SEMANA 3: Activación y Sincronización

#### 🗓️ DÍA 11 (Lunes): Activar Blockchain en Producción

**⏰ Duración:** 2-3 horas

**Objetivo:** Cambiar feature flag y deploy a Vercel

**Tareas:**

- [ ] Actualizar `.env.example`:
  ```diff
  - NEXT_PUBLIC_ENABLE_WEB3=false
  + NEXT_PUBLIC_ENABLE_WEB3=true
  ```

- [ ] Actualizar `.env.production`:
  ```diff
  - NEXT_PUBLIC_ENABLE_WEB3=false
  + NEXT_PUBLIC_ENABLE_WEB3=true
  ```

- [ ] Commit cambios:
  ```bash
  git add .env.example .env.production
  git commit -m "Enable Web3 in production"
  git push origin main
  ```

- [ ] Configurar variables en Vercel:
  - [ ] Ir a Vercel Dashboard → Settings → Environment Variables
  - [ ] Agregar:
    ```
    NEXT_PUBLIC_ENABLE_WEB3=true
    NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=abc123...
    NEXT_PUBLIC_CARBON_NFT_ADDRESS_MAINNET=0x...
    NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_MAINNET=0x...
    NEXT_PUBLIC_BYE_TOKEN_ADDRESS_MAINNET=0x...
    NEXT_PUBLIC_ALCHEMY_API_KEY=your_key
    NEXT_PUBLIC_POLYGON_RPC_URL=https://polygon-mainnet.g.alchemy.com/v2/your_key
    ```
  - [ ] Environment: `Production`, `Preview`, `Development`

- [ ] Trigger redeploy en Vercel

- [ ] Verificar en producción:
  - [ ] Ir a `https://byebut.com/dashboard`
  - [ ] Verificar botón "Connect Wallet" aparece
  - [ ] Conectar wallet
  - [ ] Ir a `/dashboard/nft`
  - [ ] Verificar dashboard NFT carga correctamente

**🎯 Verificación:**
- [ ] Dashboard NFT visible en navegación
- [ ] Wallet se conecta sin errores
- [ ] Contratos se cargan (no son 0x000...)
- [ ] No hay errores en consola

---

#### 🗓️ DÍA 12-13 (Martes-Miércoles): Webhook para Sincronización Blockchain → DB

**⏰ Duración:** 2 días

**Objetivo:** Sincronizar eventos on-chain con base de datos

**Tareas:**

**DÍA 12: Implementar Webhook Endpoint**

- [ ] Crear endpoint: `server/routes/blockchain.ts`
  ```typescript
  // POST /api/v1/blockchain/sync
  router.post('/sync', async (req, res) => {
    const { event_type, contract_address, token_id, from, to, tx_hash } = req.body;
    
    switch (event_type) {
      case 'NFTMinted':
        await syncNFTMint(token_id, to, tx_hash);
        break;
      case 'Transfer':
        await syncNFTTransfer(token_id, from, to, tx_hash);
        break;
      case 'Listed':
        await syncMarketplaceListing(token_id, price, tx_hash);
        break;
      // etc...
    }
    
    res.json({ success: true });
  });
  ```

- [ ] Implementar funciones de sync:
  ```typescript
  async function syncNFTMint(tokenId: number, owner: string, txHash: string) {
    // 1. Verificar si NFT ya existe en DB
    const existing = await supabase
      .from('carbon_nfts')
      .select('*')
      .eq('token_id', tokenId)
      .single();
    
    if (existing) return; // Ya está sincronizado
    
    // 2. Obtener metadata on-chain
    const metadata = await fetchNFTMetadata(tokenId);
    
    // 3. Guardar en DB
    await supabase.from('carbon_nfts').insert({
      token_id: tokenId,
      wallet_address: owner.toLowerCase(),
      contract_address: CARBON_NFT_ADDRESS[137],
      tx_hash: txHash,
      co2_kg: metadata.co2Grams / 1000,
      rarity: metadata.rarity,
      certification_level: metadata.certificationLevel,
      // etc...
    });
  }
  ```

- [ ] Testing manual del endpoint:
  ```bash
  curl -X POST http://localhost:3102/api/v1/blockchain/sync \
    -H "Content-Type: application/json" \
    -d '{
      "event_type": "NFTMinted",
      "token_id": 1,
      "to": "0xABC...",
      "tx_hash": "0xDEF..."
    }'
  ```

**DÍA 13: Configurar Listener de Eventos**

**Opción A: Alchemy Webhooks (Recomendado)**

- [ ] Ir a Alchemy Dashboard → Notify
- [ ] Crear Address Activity webhook:
  - Address: `0xYOUR_CARBON_NFT_ADDRESS`
  - Events: `Transfer`, `Listed`, `Sold`
  - Webhook URL: `https://api.byebut.com/api/v1/blockchain/sync`

**Opción B: The Graph (Más complejo)**

- [ ] Crear subgraph para contratos ByeBut
- [ ] Deploy a The Graph Network
- [ ] Configurar polling desde backend

**Opción C: ethers.js Listener (Simple pero requiere server 24/7)**

```typescript
// server/services/blockchainListener.ts
import { ethers } from 'ethers';

const provider = new ethers.providers.JsonRpcProvider(POLYGON_RPC_URL);
const carbonNFT = new ethers.Contract(CARBON_NFT_ADDRESS, carbonNFTAbi, provider);

// Listen to Transfer events
carbonNFT.on('Transfer', async (from, to, tokenId, event) => {
  console.log(`NFT ${tokenId} transferred from ${from} to ${to}`);
  await syncNFTTransfer(tokenId.toNumber(), from, to, event.transactionHash);
});

// Listen to Minted events
carbonNFT.on('NFTMinted', async (tokenId, owner, co2Grams, event) => {
  console.log(`NFT ${tokenId} minted to ${owner}`);
  await syncNFTMint(tokenId.toNumber(), owner, event.transactionHash);
});
```

- [ ] Elegir opción de listener: ________________
- [ ] Implementar listener elegido
- [ ] Testing:
  - [ ] Mintear NFT desde frontend
  - [ ] Verificar webhook recibe evento
  - [ ] Verificar DB se actualiza correctamente

**🎯 Verificación:**
- [ ] Mint de NFT → DB se actualiza automáticamente
- [ ] Transfer de NFT → Ownership se actualiza en DB
- [ ] Listing en marketplace → Se refleja en DB

---

#### 🗓️ DÍA 14-15 (Jueves-Viernes): Monitoreo y Estabilización

**⏰ Duración:** 2 días

**Objetivo:** Configurar monitoreo y fix de bugs

**Tareas:**

**DÍA 14: Configurar Monitoreo**

- [ ] Configurar Sentry para errores:
  ```bash
  npm install --save @sentry/nextjs
  npx @sentry/wizard -i nextjs
  ```

- [ ] Agregar tracking de transacciones blockchain:
  ```typescript
  // Wrap blockchain calls con Sentry
  Sentry.startTransaction({ name: 'NFT Mint' });
  try {
    await mintNFT();
    Sentry.captureMessage('NFT minted successfully');
  } catch (error) {
    Sentry.captureException(error);
  }
  ```

- [ ] Configurar alertas en Alchemy:
  - [ ] Low balance alert (< 0.1 MATIC en wallet)
  - [ ] High gas price alert (> 100 gwei)
  - [ ] Failed transaction alert

- [ ] Crear dashboard de métricas:
  ```typescript
  // Dashboard interno: /admin/blockchain-metrics
  - Total NFTs minted
  - Total transactions
  - Average gas cost
  - Failed transactions (last 24h)
  - Sync lag (DB vs blockchain)
  ```

**DÍA 15: Bug Fixes & Docs**

- [ ] Revisar logs de Sentry de últimos días
- [ ] Fix bugs críticos encontrados
- [ ] Actualizar documentación:
  - [ ] `ARCHITECTURE.md` con decisiones tomadas
  - [ ] `README.md` con instrucciones de setup Web3
  - [ ] Crear `docs/BLOCKCHAIN_SETUP.md` con guía completa
- [ ] Crear runbook de operaciones:
  - [ ] Qué hacer si sync falla
  - [ ] Cómo re-sincronizar manualmente
  - [ ] Cómo pausar contratos en emergencia

**🎯 Verificación:**
- [ ] Sentry reporta < 5 errores/día
- [ ] Alertas de Alchemy configuradas
- [ ] Dashboard de métricas funcionando
- [ ] Documentación actualizada

---

### 🔵 SEMANA 4: Smart TV Cloud APIs & Refinamiento

#### 🗓️ DÍA 16-17 (Lunes-Martes): Smart TV Cloud APIs

**⏰ Duración:** 2 días

**Prerequisito:** Decisión 4 = "Alta o Media prioridad"

**Tareas:**

**DÍA 16: Samsung SmartThings**

- [ ] Crear cuenta Developer: https://developer.smartthings.com/
- [ ] Crear nueva App:
  - Name: "ByeBut Parental Control"
  - OAuth: Enabled
  - Scopes: `r:devices:*`, `x:devices:*`
- [ ] Obtener credentials:
  - Client ID: ________________
  - Client Secret: ________________
- [ ] Agregar a `.env`:
  ```bash
  SMARTTHINGS_CLIENT_ID=your_client_id
  SMARTTHINGS_CLIENT_SECRET=your_client_secret
  SMARTTHINGS_REDIRECT_URI=https://api.byebut.com/api/v1/smart-tv/oauth/callback
  ```
- [ ] Implementar OAuth flow:
  ```typescript
  // GET /api/v1/smart-tv/oauth/smartthings
  router.get('/oauth/smartthings', (req, res) => {
    const authUrl = `https://api.smartthings.com/oauth/authorize?client_id=${CLIENT_ID}&redirect_uri=${REDIRECT_URI}&response_type=code`;
    res.redirect(authUrl);
  });
  
  // GET /api/v1/smart-tv/oauth/callback
  router.get('/oauth/callback', async (req, res) => {
    const { code } = req.query;
    const token = await exchangeCodeForToken(code);
    // Guardar token en DB
    await saveSmartThingsToken(req.user.id, token);
    res.redirect('/dashboard/smart-tv?success=true');
  });
  ```
- [ ] Testing:
  - [ ] Usuario inicia OAuth flow
  - [ ] Autoriza en SmartThings
  - [ ] Token se guarda correctamente
  - [ ] Listar dispositivos Samsung del usuario

**DÍA 17: LG ThinQ**

- [ ] Similar proceso que SmartThings pero con LG ThinQ API
- [ ] Docs: https://www.lg.com/us/business/smartthinq
- [ ] Implementar OAuth flow análogo
- [ ] Testing con TV LG real

**🎯 Verificación:**
- [ ] Usuario puede vincular cuenta Samsung/LG
- [ ] Dispositivos Samsung/LG aparecen en dashboard
- [ ] Comandos de control funcionan (lock, unlock, power_off)

---

#### 🗓️ DÍA 18-20 (Miércoles-Viernes): IPFS para Metadata de NFTs

**⏰ Duración:** 3 días

**Objetivo:** Migrar metadata de NFTs a IPFS para descentralización

**Tareas:**

**DÍA 18: Setup IPFS**

- [ ] Elegir servicio IPFS:
  - [ ] Opción A: Pinata (https://pinata.cloud/) - Gratis hasta 1GB
  - [ ] Opción B: NFT.Storage (https://nft.storage/) - Gratis ilimitado
  - [ ] Opción C: IPFS node propio (más complejo)

- [ ] Crear cuenta en Pinata (recomendado):
- [ ] Obtener API keys:
  - API Key: ________________
  - API Secret: ________________
- [ ] Agregar a `.env`:
  ```bash
  PINATA_API_KEY=your_api_key
  PINATA_API_SECRET=your_api_secret
  ```

**DÍA 19: Generar y Subir Metadata**

- [ ] Crear función para generar metadata JSON:
  ```typescript
  function generateNFTMetadata(tokenId: number, carbonData: any) {
    return {
      name: `ByeBut Carbon Miner #${tokenId}`,
      description: `This NFT represents ${carbonData.co2Kg} kg of CO2 saved through verified screen disconnection.`,
      image: `https://api.byebut.com/api/v1/nft/${tokenId}/image`,
      attributes: [
        { trait_type: 'CO2 Saved (kg)', value: carbonData.co2Kg },
        { trait_type: 'Energy Saved (kWh)', value: carbonData.energySavedKWh },
        { trait_type: 'Hours Disconnected', value: carbonData.hoursDisconnected },
        { trait_type: 'Rarity', value: carbonData.rarity },
        { trait_type: 'Certification Level', value: carbonData.certificationLevel },
        { trait_type: 'Issued At', value: new Date().toISOString() },
      ]
    };
  }
  ```

- [ ] Función para subir a IPFS:
  ```typescript
  import pinataSDK from '@pinata/sdk';
  
  const pinata = pinataSDK(PINATA_API_KEY, PINATA_API_SECRET);
  
  async function uploadMetadataToIPFS(metadata: any) {
    const result = await pinata.pinJSONToIPFS(metadata);
    return `ipfs://${result.IpfsHash}`;
  }
  ```

- [ ] Actualizar endpoint de mint:
  ```typescript
  // POST /api/v1/nft/sign-mint
  router.post('/sign-mint', async (req, res) => {
    // 1. Calcular carbon credits
    const carbonData = calculateCarbonCredits(req.body);
    
    // 2. Generar metadata
    const metadata = generateNFTMetadata(nextTokenId, carbonData);
    
    // 3. Subir a IPFS
    const tokenURI = await uploadMetadataToIPFS(metadata);
    
    // 4. Generar firma EIP-712 (incluye tokenURI)
    const signature = await signMintRequest({ ...carbonData, tokenURI });
    
    res.json({ signature, tokenURI, carbonData });
  });
  ```

**DÍA 20: Actualizar Contrato y Re-deploy**

- [ ] Modificar `CarbonNFT.sol` para aceptar tokenURI en mint:
  ```solidity
  function mintCarbonNFT(
      address recipient,
      uint256 co2Grams,
      string memory tokenURI  // ← Nuevo parámetro
  ) external onlyRole(MINTER_ROLE) {
      uint256 tokenId = _nextTokenId++;
      _safeMint(recipient, tokenId);
      _setTokenURI(tokenId, tokenURI);  // ← Setear URI de IPFS
      // ...
  }
  ```

- [ ] Re-deploy contrato (o usar `setTokenURI` si ya está deployed)
- [ ] Testing end-to-end:
  - [ ] Mintear NFT
  - [ ] Verificar metadata en IPFS: `https://gateway.pinata.cloud/ipfs/YOUR_HASH`
  - [ ] Verificar NFT en OpenSea testnet

**🎯 Verificación:**
- [ ] Metadata de NFT es accesible vía IPFS
- [ ] OpenSea muestra metadata correctamente
- [ ] Imagen del NFT carga desde CDN/IPFS

---

#### 🗓️ DÍA 21-23 (Sábado-Lunes): Hacer Visible Dashboard NFT

**⏰ Duración:** 3 días

**Objetivo:** Activar dashboard NFT en navegación y crear onboarding

**Tareas:**

**DÍA 21: Actualizar Navegación**

- [ ] Agregar link en sidebar principal:
  ```typescript
  // landing-next/src/components/dashboard/Sidebar.tsx
  <nav>
    <Link href="/dashboard">Dashboard</Link>
    <Link href="/dashboard/devices">Devices</Link>
    <Link href="/dashboard/smart-tv">Smart TV</Link>
    
    {/* ← NUEVO */}
    <Link href="/dashboard/nft" className="flex items-center gap-2">
      <Leaf className="w-5 h-5" />
      Carbon NFTs
    </Link>
    
    <Link href="/dashboard/settings">Settings</Link>
  </nav>
  ```

- [ ] Agregar en mobile menu
- [ ] Agregar badge "NEW" temporal:
  ```tsx
  <Link href="/dashboard/nft">
    Carbon NFTs
    <span className="ml-2 px-2 py-1 text-xs bg-green-500 rounded">NEW</span>
  </Link>
  ```

**DÍA 22: Tutorial de Onboarding**

- [ ] Crear modal de onboarding: `landing-next/src/components/nft/OnboardingModal.tsx`
  ```tsx
  export function OnboardingModal() {
    return (
      <Dialog>
        <DialogContent>
          <h2>Welcome to Carbon NFTs</h2>
          <p>Earn Carbon Miners by saving CO2 through verified disconnection.</p>
          
          <Steps>
            <Step num={1}>Connect your wallet (MetaMask, Coinbase)</Step>
            <Step num={2}>Earn CO2 credits by disconnecting</Step>
            <Step num={3}>Mint Carbon NFTs with your credits</Step>
            <Step num={4}>Trade NFTs or hold for yield</Step>
          </Steps>
          
          <Button onClick={onComplete}>Get Started</Button>
        </DialogContent>
      </Dialog>
    );
  }
  ```

- [ ] Mostrar modal solo primera vez:
  ```typescript
  const [hasSeenOnboarding, setHasSeenOnboarding] = useLocalStorage('nft-onboarding-seen', false);
  
  useEffect(() => {
    if (!hasSeenOnboarding && isWeb3Page) {
      setShowOnboarding(true);
    }
  }, []);
  ```

**DÍA 23: Analytics y Polish**

- [ ] Agregar analytics tracking:
  ```typescript
  // Track NFT dashboard visits
  analytics.track('NFT Dashboard Viewed', { userId, timestamp });
  
  // Track wallet connections
  analytics.track('Wallet Connected', { address, chainId });
  
  // Track NFT mints
  analytics.track('NFT Minted', { tokenId, rarity, co2Kg });
  ```

- [ ] Polish UI:
  - [ ] Animaciones suaves de entrada
  - [ ] Loading states claros
  - [ ] Error states informativos
  - [ ] Success celebrations (confetti al mintear)

- [ ] Testing en múltiples dispositivos:
  - [ ] Desktop (Chrome, Firefox, Safari)
  - [ ] Mobile (iOS Safari, Android Chrome)
  - [ ] Tablet

**🎯 Verificación:**
- [ ] Link a NFT dashboard visible en sidebar
- [ ] Modal de onboarding se muestra correctamente
- [ ] Analytics tracking funciona
- [ ] UI responsive en todos los dispositivos

---

#### 🗓️ DÍA 24-30 (Martes-Lunes): Stabilización & Documentación Final

**⏰ Duración:** 7 días

**Objetivo:** Bug fixes, performance, y documentación completa

**Tareas:**

**DÍA 24-26: Bug Fixing**

- [ ] Revisar todos los issues reportados en Sentry
- [ ] Priorizar bugs por severidad:
  - P0 (Crítico): App crashes, pérdida de datos
  - P1 (Alto): Features no funcionan
  - P2 (Medio): UX issues
  - P3 (Bajo): Polish, nice-to-have
- [ ] Fix todos los P0 y P1
- [ ] Testing regression completo

**DÍA 27-28: Performance Optimization**

- [ ] Análisis de performance:
  ```bash
  npm run build
  npm run analyze  # Ver bundle size
  ```

- [ ] Optimizaciones:
  - [ ] Lazy load de componentes pesados
  - [ ] Code splitting de rutas Web3
  - [ ] Optimize images (next/image)
  - [ ] Implement React Query caching
  - [ ] Reduce bundle size (remover deps no usadas)

- [ ] Lighthouse audit:
  - [ ] Performance: > 90
  - [ ] Accessibility: > 95
  - [ ] Best Practices: > 90
  - [ ] SEO: > 90

**DÍA 29-30: Documentación Final**

- [ ] Actualizar `ARCHITECTURE.md` con decisiones finales
- [ ] Crear `docs/BLOCKCHAIN_GUIDE.md`:
  - [ ] Cómo funcionan los contratos
  - [ ] Cómo mintear NFTs
  - [ ] Cómo usar marketplace
  - [ ] FAQ de usuarios

- [ ] Crear `docs/OPERATIONS_RUNBOOK.md`:
  - [ ] Cómo monitorear blockchain
  - [ ] Cómo re-sincronizar DB
  - [ ] Cómo pausar contratos en emergencia
  - [ ] Contactos de soporte (Alchemy, Vercel, Railway)

- [ ] Crear `CHANGELOG.md`:
  - [ ] v2.0.0 - Blockchain Activation
    - ✅ Deploy contratos a Polygon Mainnet
    - ✅ Activar Web3 en producción
    - ✅ Unificar tablas de dispositivos
    - ✅ Remover Solana (postponed)
    - ✅ Smart TV cloud APIs (Samsung, LG)
    - ✅ IPFS metadata storage

- [ ] Video demo de 5 minutos:
  - [ ] Conectar wallet
  - [ ] Mintear NFT
  - [ ] Listar en marketplace
  - [ ] Comprar NFT
  - [ ] Claim rewards

**🎯 Verificación:**
- [ ] Cero bugs P0/P1 abiertos
- [ ] Lighthouse score > 90 en todas las métricas
- [ ] Documentación completa y actualizada
- [ ] Video demo publicado

---

## 🎉 CELEBRACIÓN - DÍA 31

**¡Lo lograste!** 🚀

Checklist final:

- [ ] Blockchain activado y funcionando en producción
- [ ] Tablas de dispositivos unificadas
- [ ] Solana removido (o implementado si esa fue la decisión)
- [ ] Smart TV cloud APIs configuradas
- [ ] IPFS metadata storage implementado
- [ ] Dashboard NFT visible y funcional
- [ ] Documentación completa
- [ ] Monitoreo configurado
- [ ] Performance optimizado

**Métricas de éxito:**

- [ ] > 10 NFTs minteados en producción
- [ ] > 5 wallets conectadas
- [ ] 0 transactions fallidas por bugs
- [ ] < 5 errores/día en Sentry
- [ ] Lighthouse score > 90

---

## 📊 TRACKING DE PROGRESO

**Semana 1:** ☐ ☐ ☐ ☐ ☐  
**Semana 2:** ☐ ☐ ☐ ☐ ☐  
**Semana 3:** ☐ ☐ ☐ ☐ ☐  
**Semana 4:** ☐ ☐ ☐ ☐ ☐ ☐ ☐  

**Progreso total:** 0/30 días completados

---

## 🚨 ESCALATION PATH

**Si algo sale mal:**

1. **Blockchain no funciona:**
   - Verificar RPC endpoint (Alchemy status)
   - Verificar addresses de contratos
   - Revisar logs de Sentry
   - Contactar: [email del tech lead]

2. **Sincronización falla:**
   - Pausar webhook temporalmente
   - Re-sincronizar manualmente desde bloque X
   - Ver runbook: `docs/OPERATIONS_RUNBOOK.md`

3. **Performance issues:**
   - Revisar Vercel analytics
   - Verificar bundle size no creció mucho
   - Implementar lazy loading adicional

4. **Necesito más tiempo:**
   - Priorizar: Blockchain > Smart TV > IPFS
   - Blockchain debe estar en producción en Semana 2
   - Smart TV y IPFS pueden postponerse

---

**🎯 OBJETIVO FINAL:** En 30 días, tener una arquitectura coherente, blockchain activado, y cero confusión sobre qué existe y qué funciona.

**✨ BONUS:** Si terminas antes, considera:
- [ ] Integración con OpenSea para marketplace
- [ ] Mobile app (React Native con WalletConnect)
- [ ] Programa de referidos con $BYE token
