# 🏗️ ARQUITECTURA COHERENTE - ByeBut Remix

**Fecha:** 24 de Agosto, 2026  
**Objetivo:** Resolver la confusión entre Blockchain, Smart Contracts, Smart TV y Dashboards  
**Estado:** PLAN DE COHERENCIA LÓGICA

---

## 📊 DIAGNÓSTICO: ¿Qué salió mal?

### ❌ PROBLEMA 1: Blockchain Implementado pero Invisible

**Síntoma:**
- Código Web3 completo (RainbowKit, wagmi, hooks, ABIs)
- Smart contracts escritos (ByeButToken, CarbonNFT, Marketplace)
- Dashboard NFT implementado
- **PERO:** `NEXT_PUBLIC_ENABLE_WEB3=false` oculta todo

**Causa raíz:** Feature flags inconsistentes entre desarrollo y producción

**Impacto:** 40+ horas de desarrollo blockchain que nadie puede usar

---

### ❌ PROBLEMA 2: Solana = Humo Puro

**Síntoma:**
```typescript
// landing-next/src/lib/solana/byeTokenSpec.ts
mintAddress: 'BYEtoken1111111111111111111111111111111111111',  // ← FAKE
programId: 'ByeBut1111111111111111111111111111111111111',      // ← FAKE
```

**Causa raíz:** 
- NO existe programa Anchor desplegado
- NO existe token $BYE en Solana Mainnet
- Todas las addresses son placeholders

**Impacto:** Documentación y código prometen Solana pero no funciona

---

### ❌ PROBLEMA 3: NFTs Duplicados (On-chain vs Off-chain)

**Síntoma:**
```
Smart Contract (CarbonNFT.sol)           Base de Datos (carbon_nfts table)
         ↓                                           ↓
    Token on-chain                            Metadata off-chain
         ↓                                           ↓
    ¿Quién es la fuente de verdad? ← ❌ NO ESTÁ CLARO
```

**Causa raíz:** Sin estrategia definida de qué va on-chain y qué va off-chain

**Impacto:** 
- Hooks Web3 esperan contratos desplegados
- APIs retornan datos de DB (mock)
- Sin sincronización entre ambos mundos

---

### ❌ PROBLEMA 4: 3 Tablas de Dispositivos

**Síntoma:**
```sql
devices              -- Tabla general
child_devices        -- Específica para menores
smart_tv_devices     -- Específica para TVs
```

**Causa raíz:** Cada feature agregó su propia tabla sin unificar

**Impacto:** 
- Confusión sobre dónde guardar qué
- Duplicación de lógica
- Posibles inconsistencias

---

### ❓ PROBLEMA 5: Go Backend MIA

**Síntoma:**
- `ARCHITECTURE.md` menciona Go Carbon Engine en puerto 8081
- Código de cálculos de carbono podría estar en Express o Go
- No está claro si Go backend está running

**Causa raíz:** Documentación desactualizada o servicio no verificado

**Impacto:** No se sabe dónde viven los cálculos de CO₂

---

## ✅ ARQUITECTURA COHERENTE (Solución)

### 1️⃣ DECISIÓN: Blockchain Strategy

**OPCIÓN A: Full On-Chain (Recomendado para credibilidad)**
```
✅ PRO:
- Transparencia total (auditabilidad blockchain)
- Carbon credits verificables externamente
- Marketplace descentralizado real
- Credibilidad para corporativos

❌ CONTRA:
- Costos de gas (Polygon ~$0.05/tx)
- Complejidad técnica
- Requiere deployment de contratos
```

**OPCIÓN B: Hybrid (On-chain para Credits, Off-chain para UI)**
```
✅ PRO:
- Balance entre costo y credibilidad
- Carbon credits on-chain (auditable)
- Metadata en DB (rápido para dashboards)
- Sincronización vía indexer (The Graph)

❌ CONTRA:
- Complejidad de sincronización
- Posible desincronización temporal
```

**OPCIÓN C: Full Off-Chain (Mockup completo)**
```
✅ PRO:
- Cero costos de blockchain
- Velocidad máxima
- Control total

❌ CONTRA:
- Cero credibilidad blockchain
- No es realmente Web3
- Competidores pueden auditar y exponer
```

### 🎯 RECOMENDACIÓN: Opción B (Hybrid)

**Implementación:**

```
┌─────────────────────────────────────────────────────────────────┐
│                         HYBRID STRATEGY                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ON-CHAIN (Polygon Mainnet):                                     │
│  ✅ Token $BYE (ERC-20)                                          │
│  ✅ Carbon Credit NFTs (ERC-721)                                 │
│  ✅ Marketplace listings (smart contract)                        │
│  ✅ Ownership & Transfers                                        │
│                                                                  │
│  OFF-CHAIN (Supabase DB):                                        │
│  ✅ User profiles & auth                                         │
│  ✅ Device tracking & enforcement                                │
│  ✅ Screen time logs                                             │
│  ✅ CO₂ calculations (cache)                                     │
│  ✅ Dashboard metrics                                            │
│  ✅ NFT metadata (cache for speed)                               │
│                                                                  │
│  SINCRONIZACIÓN:                                                 │
│  🔄 Eventos de contrato → Webhook → API → DB update             │
│  🔄 The Graph (opcional) para queries rápidas                    │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

### 2️⃣ DECISIÓN: Solana Strategy

**OPCIÓN A: Implementar Solana Real**
```
Requiere:
- Desarrollar programa Anchor completo (2-3 semanas)
- Deploy a Solana Devnet → Mainnet
- Crear token $BYE SPL Token-2022
- Implementar Compressed NFTs (Bubblegum)
- Testing extensivo

Beneficio:
- Velocidad: 400ms vs 2s de Polygon
- Costo: $0.00005 vs $0.05 de Polygon
- Diferenciación tecnológica
```

**OPCIÓN B: Remover Solana (Recomendado por pragmatismo)**
```
Razones:
- Polygon ya está implementado
- Solana agrega complejidad sin beneficio claro para MVP
- Usuarios no notarán la diferencia
- Polygon es suficientemente rápido y barato

Acción:
- Remover todo código de Solana
- Actualizar documentación
- Enfocarse en Polygon únicamente
```

### 🎯 RECOMENDACIÓN: Opción B (Remover Solana por ahora)

**Plan:**
1. Eliminar `landing-next/src/lib/solana/`
2. Remover referencias de Solana en `contracts.ts`
3. Actualizar `ARCHITECTURE.md`
4. Considerar Solana para Q3 2026 si hay demanda

---

### 3️⃣ DECISIÓN: Dispositivos (Unificación de Tablas)

**NUEVA ESTRUCTURA:**

```sql
-- ÚNICA TABLA DE DISPOSITIVOS (unificada)
CREATE TABLE devices (
    id UUID PRIMARY KEY,
    device_id TEXT UNIQUE NOT NULL,           -- ID único del dispositivo
    
    -- Ownership
    owner_user_id UUID REFERENCES profiles(id),
    organization_id UUID REFERENCES organizations(id),
    child_id UUID REFERENCES children(id),
    
    -- Categorización
    device_category TEXT NOT NULL CHECK (
        device_category IN ('laptop', 'smartphone', 'tablet', 'smart_tv', 'desktop')
    ),
    device_type TEXT,                         -- windows, macos, linux, android, ios, tizen, webos
    
    -- Smart TV específico (JSONB para flexibilidad)
    smart_tv_config JSONB DEFAULT NULL,      -- { platform, integration_type, pairing_code, etc. }
    
    -- Enforcement (para child devices)
    enforcement_enabled BOOLEAN DEFAULT false,
    enforcement_config JSONB DEFAULT '{}',    -- { curfew, daily_limit, allowed_apps, etc. }
    
    -- Estado
    status TEXT DEFAULT 'offline',
    last_heartbeat TIMESTAMP WITH TIME ZONE,
    
    -- Metadata
    device_name TEXT,
    public_key TEXT,
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices estratégicos
CREATE INDEX idx_devices_owner ON devices(owner_user_id);
CREATE INDEX idx_devices_org ON devices(organization_id);
CREATE INDEX idx_devices_child ON devices(child_id);
CREATE INDEX idx_devices_category ON devices(device_category);
CREATE INDEX idx_devices_smart_tv ON devices(device_category) WHERE device_category = 'smart_tv';
```

**Migración:**
```sql
-- Script de migración para unificar las 3 tablas
-- Ver: supabase/migrations/NUEVA_migracion_unificar_devices.sql
```

---

### 4️⃣ DECISIÓN: Smart TV Integration

**ESTRATEGIA:**

```
┌─────────────────────────────────────────────────────────────────┐
│                    SMART TV INTEGRATION TIERS                    │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  TIER 1: LAN Direct Control (✅ IMPLEMENTADO)                   │
│  - Discovery via mDNS/UPnP                                       │
│  - Control vía HTTP API local del TV                             │
│  - Funciona: Samsung, LG, Android TV, Roku                       │
│                                                                  │
│  TIER 2: Cloud APIs (⚠️ PARCIAL - falta credentials)            │
│  - Samsung SmartThings API                                       │
│  - LG ThinQ API                                                  │
│  - Google Home API                                               │
│  - Requiere: OAuth tokens, API keys                              │
│                                                                  │
│  TIER 3: WebPWA Fallback (✅ IMPLEMENTADO)                      │
│  - Para TVs sin API (Hisense, TCL, etc.)                         │
│  - Usuario instala app web en TV                                 │
│  - Control vía WebSocket desde backend                           │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

**Plan de Acción:**
1. **Fase 1 (Ya listo):** LAN Direct + WebPWA → Cubre 80% de casos
2. **Fase 2 (Q3 2026):** Cloud APIs para integración premium
3. **Fase 3 (Q4 2026):** Certificación oficial de Samsung/LG

---

### 5️⃣ DECISIÓN: Carbon Engine (Go vs Node.js)

**ANÁLISIS:**

```
Go Backend (puerto 8081):
✅ PRO: Performance para cálculos de alta frecuencia
✅ PRO: Concurrency nativa (goroutines)
❌ CONTRA: Complejidad de deployment (2 backends)
❌ CONTRA: Team debe saber Go

Node.js Backend (puerto 3002):
✅ PRO: Ya implementado y funcionando
✅ PRO: Un solo backend (simplicidad)
✅ PRO: Team ya sabe Node.js/TypeScript
❌ CONTRA: Performance menor para cálculos pesados
```

### 🎯 RECOMENDACIÓN: Node.js únicamente (por ahora)

**Razón:**
- Cálculos de CO₂ NO son tan pesados (1-2ms por request)
- Simplicidad de deployment > Performance marginal
- Si hay bottleneck en futuro, migrar a Go

**Acción:**
1. Verificar si Go backend está running
2. Si NO → Remover referencias en `ARCHITECTURE.md`
3. Si SÍ → Decidir si vale la pena mantenerlo

---

## 🛠️ PLAN DE ACCIÓN (30 días)

### SEMANA 1: Cleanup & Unificación

#### Día 1-2: Remover Solana
- [ ] Eliminar `landing-next/src/lib/solana/`
- [ ] Remover referencias Solana de `contracts.ts`
- [ ] Actualizar `ARCHITECTURE.md`
- [ ] Actualizar `.env.example`

#### Día 3-5: Unificar Tablas de Dispositivos
- [ ] Crear migración SQL para unificar devices
- [ ] Actualizar APIs para usar tabla unificada
- [ ] Migrar datos de tablas viejas → nueva tabla
- [ ] Testing exhaustivo

### SEMANA 2: Deploy Contratos Blockchain

#### Día 6-8: Polygon Testnet
- [ ] Deploy `ByeButToken.sol` a Polygon Amoy
- [ ] Deploy `CarbonNFT.sol` a Polygon Amoy
- [ ] Deploy `CarbonMarketplace.sol` a Polygon Amoy
- [ ] Actualizar addresses en `contracts.ts` (testnet)
- [ ] Testing end-to-end en testnet

#### Día 9-10: Configuración Web3
- [ ] Obtener WalletConnect Project ID (gratis)
- [ ] Configurar Alchemy RPC endpoint (gratis hasta 300M requests/mes)
- [ ] Configurar IPFS para metadata (Pinata o NFT.Storage)
- [ ] Testing de wallets: MetaMask, Coinbase Wallet

### SEMANA 3: Activación Blockchain

#### Día 11-13: Deploy a Mainnet
- [ ] Auditoría de contratos (Slither, MythX)
- [ ] Deploy a Polygon Mainnet
- [ ] Actualizar addresses en `contracts.ts` (mainnet)
- [ ] Verificar contratos en PolygonScan

#### Día 14-15: Activación Frontend
- [ ] Cambiar `NEXT_PUBLIC_ENABLE_WEB3=true` en `.env.production`
- [ ] Deploy a Vercel con nuevas variables
- [ ] Testing en producción
- [ ] Monitoreo de errores (Sentry)

### SEMANA 4: Sincronización & Monitoreo

#### Día 16-18: Indexer (The Graph o Webhook)
- [ ] Configurar webhook para eventos de contrato
- [ ] Endpoint `/api/v1/blockchain/sync` para procesar eventos
- [ ] Actualizar DB cuando hay mint/transfer/listing
- [ ] Testing de sincronización

#### Día 19-20: Smart TV Cloud APIs
- [ ] Configurar Samsung SmartThings OAuth
- [ ] Configurar LG ThinQ OAuth
- [ ] Testing de integración cloud
- [ ] Documentación para usuarios

#### Día 21-23: Dashboard NFT
- [ ] Hacer visible ruta `/dashboard/nft` en navegación
- [ ] Testing de mint, buy, sell NFTs
- [ ] Tutorial onboarding para nuevos usuarios
- [ ] Analytics de uso

#### Día 24-30: Stabilización & Documentación
- [ ] Monitoreo de performance
- [ ] Fix de bugs reportados
- [ ] Documentación técnica actualizada
- [ ] Runbook de operaciones

---

## 📐 ARQUITECTURA FINAL (Coherente)

```
┌──────────────────────────────────────────────────────────────────────┐
│                        BYEBUT REMIX - ARQUITECTURA FINAL              │
└──────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                          FRONTEND (Next.js)                          │
│  Puerto: 3000 | Framework: Next.js 16 | Deployment: Vercel          │
├─────────────────────────────────────────────────────────────────────┤
│  Páginas:                                                            │
│  • / (landing)                                                       │
│  • /dashboard (overview)                                             │
│  • /dashboard/nft (✅ activado cuando ENABLE_WEB3=true)              │
│  • /dashboard/smart-tv                                               │
│  • /dashboard/settings                                               │
│  • /web3-dev (solo dev)                                              │
├─────────────────────────────────────────────────────────────────────┤
│  Integraciones:                                                      │
│  ✅ RainbowKit (wallet connect)                                      │
│  ✅ wagmi v2 (contract interactions)                                 │
│  ✅ viem (low-level Web3)                                            │
│  ✅ Zustand (state management)                                       │
│  ✅ React Query (API caching)                                        │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                                    │ HTTPS/REST
                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     BACKEND API (Node.js + Express)                  │
│  Puerto: 3002 | Runtime: Node.js 20 | Deployment: Railway           │
├─────────────────────────────────────────────────────────────────────┤
│  Endpoints:                                                          │
│  • /api/v1/nft/*          (Carbon NFT operations)                    │
│  • /api/v1/smart-tv/*     (Smart TV control)                         │
│  • /api/v1/carbon/*       (Carbon calculations)                      │
│  • /api/v1/esg/*          (ESG scoring)                              │
│  • /api/v1/subscriptions  (Mercado Pago)                             │
│  • /api/v1/blockchain/sync (Webhook para eventos on-chain)           │
├─────────────────────────────────────────────────────────────────────┤
│  Responsabilidades:                                                  │
│  ✅ Autenticación (Supabase Auth)                                    │
│  ✅ Lógica de negocio                                                │
│  ✅ Cálculos de CO₂ (en Node.js, NO Go)                              │
│  ✅ Orchestration de Smart TV                                        │
│  ✅ Sincronización blockchain → DB                                   │
└─────────────────────────────────────────────────────────────────────┘
                      │                              │
                      │                              │
        ┌─────────────┘                              └─────────────┐
        │                                                          │
        ▼                                                          ▼
┌──────────────────────┐                              ┌──────────────────────┐
│  RUST SIDECAR        │                              │  POLYGON MAINNET     │
│  (Opcional)          │                              │  (Blockchain)        │
├──────────────────────┤                              ├──────────────────────┤
│  Puerto: 8080        │                              │  Chain ID: 137       │
│  Framework: Actix    │                              │  RPC: Alchemy        │
├──────────────────────┤                              ├──────────────────────┤
│  Propósito:          │                              │  Contratos:          │
│  • AI/ML inference   │                              │  ✅ ByeButToken      │
│  • Swarm agents      │                              │  ✅ CarbonNFT        │
│  • Crypto ops        │                              │  ✅ Marketplace      │
│  (Solo si necesario) │                              │                      │
└──────────────────────┘                              └──────────────────────┘
        │
        │
        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     SUPABASE (PostgreSQL)                            │
│  Hosting: Supabase Cloud | DB: PostgreSQL 13+                       │
├─────────────────────────────────────────────────────────────────────┤
│  Tablas Principales:                                                 │
│  ✅ profiles (usuarios, extiende auth.users)                         │
│  ✅ devices (UNIFICADA: laptops, tablets, smart_tv)                  │
│  ✅ children (perfiles de menores)                                   │
│  ✅ organizations (B2B multi-tenant)                                 │
│  ✅ carbon_nfts (cache de NFTs on-chain)                             │
│  ✅ carbon_metrics (métricas CO₂)                                    │
│  ✅ smart_tv_sessions (tracking de uso)                              │
│  ✅ subscriptions (Mercado Pago)                                     │
├─────────────────────────────────────────────────────────────────────┤
│  Sincronización:                                                     │
│  🔄 Blockchain events → Webhook → API → DB update                   │
└─────────────────────────────────────────────────────────────────────┘
        │
        │
        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     CLOUDFLARE R2 (Storage)                          │
│  Assets: Imágenes, videos, archivos de usuario                      │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                     DEVICE AGENT (Python)                            │
│  Deployment: MSI installer | Plataformas: Windows, macOS, Linux     │
├─────────────────────────────────────────────────────────────────────┤
│  Funcionalidades:                                                    │
│  ✅ Screen time tracking                                             │
│  ✅ Enforcement de límites                                           │
│  ✅ Heartbeat al backend cada 60s                                    │
│  ✅ E2EE para comunicación padre-hijo                                │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🎯 REGLAS DE ORO (Para no cometer el error nuevamente)

### 1. Un Solo Framework Frontend
- ✅ **Next.js ÚNICAMENTE** para todo el frontend
- ❌ NO agregar React puro, Vue, Angular, etc.

### 2. Un Solo Backend API
- ✅ **Express (Node.js) ÚNICAMENTE** para API RESTful
- ❌ NO agregar Flask, FastAPI, Go Gin, etc. sin razón CLARA

### 3. Feature Flags Consistentes
- ✅ Si implementas feature, `ENABLE_X=true` en `.env.example`
- ❌ NO dejar features ocultas con flags `false` por meses

### 4. Blockchain: On-chain o Off-chain, NO ambos sin estrategia
- ✅ **DECIDIR:** ¿Es on-chain o mock? Documentar claramente
- ✅ Si on-chain: Deploy contratos ANTES de hacer PR
- ❌ NO escribir código Web3 con placeholders por meses

### 5. Tablas de DB: No Duplicar
- ✅ Una tabla unificada con `type` o `category` column
- ❌ NO crear `users`, `profiles`, `accounts` para lo mismo
- ❌ NO crear `devices`, `child_devices`, `smart_tv_devices` separadas

### 6. Documentación Viva
- ✅ `ARCHITECTURE.md` es fuente de verdad
- ✅ Actualizar ARCHITECTURE.md con cada cambio mayor
- ❌ NO documentar features que no existen todavía

### 7. Sidecars: Solo Si Es Necesario
- ✅ Rust sidecar: Solo para AI/ML pesado
- ✅ Go backend: Solo si Node.js es bottleneck PROBADO
- ❌ NO agregar microservicios por "moda" o "escalabilidad futura"

### 8. Testing Antes de Merge
- ✅ Feature debe funcionar end-to-end antes de PR
- ✅ Variables de entorno en `.env.example` actualizadas
- ❌ NO merge de código con TODOs, FIXMEs, o placeholders

### 9. Deployment: Simple es Mejor
- ✅ Vercel (frontend) + Railway (backend) es suficiente
- ❌ NO sobre-ingenierizar con Kubernetes, microservicios, etc. en MVP

### 10. Comunicación del Equipo
- ✅ Antes de agregar nueva tecnología: discutir en team meeting
- ✅ Antes de crear nueva tabla: verificar que no existe algo similar
- ❌ NO desarrollar en silos sin comunicar cambios arquitectónicos

---

## 📞 PRÓXIMOS PASOS INMEDIATOS

### ⚡ ACCIÓN RÁPIDA (1 hora):

```bash
# 1. Activar blockchain en desarrollo
cd landing-next
echo "NEXT_PUBLIC_ENABLE_WEB3=true" >> .env.local

# 2. Ver el dashboard NFT (antes invisible)
npm run dev
# Ir a: http://localhost:3000/dashboard/nft

# 3. Ver qué funciona y qué falta
```

### 📋 BACKLOG PRIORITARIO:

**P0 (Crítico - Esta semana):**
1. Decidir: ¿Queremos blockchain real o mock?
2. Si real: Deploy contratos a Polygon Amoy testnet
3. Si mock: Remover TODO el código Web3

**P1 (Importante - Próximas 2 semanas):**
1. Unificar tablas de dispositivos
2. Remover referencias a Solana
3. Verificar si Go backend existe o removerlo de docs

**P2 (Puede esperar - Próximo mes):**
1. Smart TV cloud APIs (SmartThings, ThinQ)
2. Sincronización blockchain → DB vía webhook
3. Optimización de performance

---

## 💡 PREGUNTAS A RESPONDER (Para ti)

1. **¿Blockchain sí o no?**
   - [ ] Sí, queremos blockchain real (deploy contratos)
   - [ ] No, es solo marketing (remover código Web3)
   - [ ] Híbrido (solo carbon credits on-chain)

2. **¿Solana sí o no?**
   - [ ] Sí, vamos a implementar Solana completo (2-3 semanas)
   - [ ] No, solo Polygon (remover código Solana)

3. **¿Go backend existe?**
   - [ ] Sí, está running en puerto 8081
   - [ ] No, solo está en ARCHITECTURE.md (remover docs)
   - [ ] No sé, hay que verificar

4. **¿Smart TV prioridad?**
   - [ ] Alta: necesitamos integraciones cloud YA
   - [ ] Media: LAN direct es suficiente por ahora
   - [ ] Baja: es feature secundaria

---

## 📚 DOCUMENTOS RELACIONADOS

- `ARCHITECTURE.md` - Arquitectura técnica general
- `ACTIVACION_BLOCKCHAIN_PRODUCCION.md` - Plan de activación Web3
- `landing-next/src/lib/web3/contracts.ts` - Configuración contratos
- `supabase/migrations/20260802000001_consolidated_schema.sql` - Schema DB

---

**🎯 OBJETIVO FINAL:** Tener una arquitectura coherente donde cada componente tenga un propósito claro, sin duplicaciones, sin features ocultas, y sin tecnologías "fantasma" documentadas pero no implementadas.

**✨ RESULTADO ESPERADO:** Un desarrollador nuevo puede leer `ARCHITECTURE.md` y entender exactamente qué existe, qué funciona, y por qué se tomó cada decisión técnica.
