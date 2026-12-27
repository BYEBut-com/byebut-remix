# 🏗️ ARQUITECTURA MEJORADA - PROPUESTA
**Fecha:** 25 de Agosto, 2026  
**Estado:** PROPUESTA DE CONSOLIDACIÓN

---

## 📋 RESUMEN EJECUTIVO

**Problema actual:** 3 backends con funcionalidades superpuestas, marketplace NFT en memoria, workflows deshabilitados.

**Solución propuesta:** Consolidar a 2 backends (Node.js + Rust), marketplace persistente en DB, workflows activados.

**Beneficios:**
- ✅ Reducción de 50% en complejidad de deployment
- ✅ Unificación de lógica de negocio
- ✅ Security scanning automatizado
- ✅ Marketplace persistente y funcional
- ✅ Documentación alineada con realidad

---

## 🎯 PRINCIPIOS DE DISEÑO

### 1. Single Source of Truth
- Cada funcionalidad vive en UN solo lugar
- No hay duplicación de lógica
- Base de datos es la fuente de verdad

### 2. Separación de Responsabilidades
- **Node.js:** API RESTful, lógica de negocio, integraciones
- **Rust:** Computación pesada, AI/ML, Swarm agents
- **Supabase:** Persistencia de datos

### 3. Pragmatismo sobre Perfeccionismo
- Usar tecnologías que el team ya conoce
- No agregar microservicios sin necesidad clara
- Deployment simple > arquitectura compleja

### 4. Security First
- Workflows de security SIEMPRE activos
- API keys nunca en código
- RLS policies en todas las tablas

---

## 🏗️ ARQUITECTURA CONSOLIDADA

```
┌─────────────────────────────────────────────────────────────────────┐
│                    FRONTEND (Next.js 16)                            │
│  Puerto: 3000 | Deployment: Vercel | Framework: React              │
├─────────────────────────────────────────────────────────────────────┤
│  Páginas:                                                           │
│  • / (landing)                                                      │
│  • /auth/login, /auth/signup                                       │
│  • /dashboard (overview)                                            │
│  • /dashboard/nft (marketplace NFT)                                 │
│  • /dashboard/smart-tv (control TVs)                                │
│  • /dashboard/settings (configuración)                             │
│  • /web3-dev (dev tools, si ENABLE_WEB3=true)                      │
├─────────────────────────────────────────────────────────────────────┤
│  Integraciones:                                                      │
│  ✅ RainbowKit (wallet connect)                                    │
│  ✅ wagmi v2 (contract interactions)                                │
│  ✅ Zustand (state management)                                      │
│  ✅ React Query (API caching)                                       │
│  ✅ Sentry (error tracking)                                         │
│  ✅ PostHog (analytics)                                             │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                                    │ HTTPS/REST
                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│              BACKEND API (Node.js + Express) - UNIFICADO            │
│  Puerto: 3002 | Deployment: Railway | Runtime: Node.js 20          │
├─────────────────────────────────────────────────────────────────────┤
│  RESPONSABILIDADES CONSOLIDADAS:                                    │
│                                                                     │
│  🔐 Autenticación & Autorización:                                   │
│  • Supabase Auth integration                                        │
│  • JWT validation                                                   │
│  • Role-based access control (RBAC)                                 │
│                                                                     │
│  💰 Pagos & Subscriptions:                                          │
│  • Mercado Pago integration                                         │
│  • Subscription management                                         │
│  • Dunning & retención                                             │
│                                                                     │
│  🎮 Device Management:                                             │
│  • Device registration & pairing                                    │
│  • Heartbeat monitoring                                            │
│  • Enforcement rules (curfew, limits)                              │
│  • Anti-tampering detection                                          │
│                                                                     │
│  📺 Smart TV Control:                                               │
│  • LAN direct control (mDNS/UPnP)                                  │
│  • Cloud APIs (SmartThings, ThinQ)                                 │
│  • WebPWA fallback                                                  │
│  • Session tracking                                                 │
│                                                                     │
│  🌍 Carbon Engine (MIGRADO DE GO):                                  │
│  • CO₂ footprint calculation                                        │
│  • Energy savings metrics                                           │
│  • Device longevity impact                                          │
│  • Productivity calculations                                         │
│                                                                     │
│  📊 ESG Scoring (MIGRADO DE GO):                                    │
│  • Environmental score                                              │
│  • Social score                                                     │
│  • Governance score                                                 │
│  • Certification levels (Basic → Platinum)                          │
│                                                                     │
│  💎 NFT Marketplace (PERSISTENTE EN DB):                            │
│  • Carbon NFT minting                                               │
│  • Marketplace listings (direct & auction)                          │
│  • Buying & selling                                                  │
│  • Yield distribution                                               │
│  • Retirement certificates                                           │
│                                                                     │
│  💰 Carbon Credits Marketplace (UNIFICADO CON NFT):                 │
│  • Credit generation from CO₂ savings                               │
│  • Credit listings                                                  │
│  • Credit trading                                                   │
│  • Certification verification                                        │
│                                                                     │
│  🔒 Security & Compliance:                                          │
│  • Rate limiting (Redis)                                            │
│  • Input validation (Zod)                                           │
│  • SQL injection prevention                                         │
│  • XSS protection                                                   │
│                                                                     │
│  📝 Logging & Monitoring:                                           │
│  • Structured logging                                                │
│  • Loki integration                                                 │
│  • Grafana dashboards                                               │
│  • OpenTelemetry metrics                                             │
└─────────────────────────────────────────────────────────────────────┘
                      │                              │
                      │ HTTP/WebSocket              │ HTTP
                      │                              │
        ┌─────────────┘                              └─────────────┐
        │                                                          │
        ▼                                                          ▼
┌──────────────────────┐                              ┌──────────────────────┐
│  RUST SIDECAR        │                              │  POLYGON MAINNET     │
│  (Optimizado)        │                              │  (Blockchain)        │
├──────────────────────┤                              ├──────────────────────┤
│  Puerto: 8080        │                              │  Chain ID: 137       │
│  Framework: Actix    │                              │  RPC: Alchemy        │
├──────────────────────┤                              ├──────────────────────┤
│  RESPONSABILIDADES   │                              │  CONTRATOS:          │
│  ESPECÍFICAS:        │                              │  ✅ ByeButToken      │
│                      │                              │     (ERC-20)         │
│  🤖 Swarm Agents:    │                              │  ✅ CarbonNFT        │
│  • Curfew Agent      │                              │     (ERC-721)         │
│  • Security Agent    │                              │  ✅ Marketplace      │
│  • Relay Agent       │                              │     (Smart Contract)  │
│  (Zero-knowledge)    │                              │                      │
│                      │                              │  SINCRONIZACIÓN:     │
│  🔐 Blind Relay:     │                              │  🔄 Events → Webhook │
│  • Zero-knowledge    │                              │     → API → DB       │
│    telemetry         │                              │                      │
│  • Privacy-first     │                              │                      │
│    data collection   │                              │                      │
│                      │                              │                      │
│  🧠 AI/ML (Futuro):  │                              │                      │
│  • Sentiment analysis│                              │                      │
│  • Anomaly detection │                              │                      │
│  • Predictive models │                              │                      │
│                      │                              │                      │
│  🔐 Crypto Ops:      │                              │                      │
│  • E2EE encryption   │                              │                      │
│  • Hash generation   │                              │                      │
│  • Signature verification│                              │                      │
│                      │                              │                      │
│  ❌ REMOVIDO:        │                              │                      │
│  • CO2 calculations  │                              │                      │
│    (duplicado)       │                              │                      │
│  • Anti-tampering    │                              │                      │
│    (ya en Node.js)   │                              │                      │
└──────────────────────┘                              └──────────────────────┘
        │
        │
        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     SUPABASE (PostgreSQL)                          │
│  Hosting: Supabase Cloud | DB: PostgreSQL 15+                      │
├─────────────────────────────────────────────────────────────────────┤
│  TABLAS PRINCIPALES:                                                 │
│                                                                     │
│  👤 Auth & Users:                                                    │
│  • auth.users (Supabase Auth)                                       │
│  • profiles (user metadata, extends auth.users)                      │
│                                                                     │
│  📱 Devices (UNIFICADA):                                             │
│  • devices (laptops, smartphones, tablets, smart_tv)                │
│  • Columns: device_category, device_type, smart_tv_config, etc.       │
│                                                                     │
│  👨‍👩‍👧 Family & Organizations:                                        │
│  • children (perfiles de menores)                                    │
│  • organizations (B2B multi-tenant)                                  │
│  • organization_members (relación user-org)                         │
│                                                                     │
│  💎 NFT & Carbon Credits:                                           │
│  • carbon_nfts (NFT miners - cache on-chain)                        │
│  • carbon_nft_listings (marketplace listings)                        │
│  • carbon_nft_yield_logs (yield distribution)                        │
│  • carbon_nft_certificates (ESG retirement certs)                    │
│                                                                     │
│  📊 Carbon & ESG Metrics:                                            │
│  • carbon_metrics (métricas CO₂ por dispositivo)                     │
│  • carbon_credits (créditos generados)                               │
│  • esg_scores (puntuaciones ESG por organización)                    │
│  • carbon_certifications (certificaciones ESG)                       │
│                                                                     │
│  📺 Smart TV:                                                        │
│  • smart_tv_sessions (tracking de uso)                               │
│  • smart_tv_commands (cola de comandos)                              │
│                                                                     │
│  💰 Payments:                                                        │
│  • subscriptions (Mercado Pago)                                       │
│  • payments (historial de transacciones)                             │
│                                                                     │
│  🔒 Security:                                                        │
│  • mfa_settings (MFA configuration)                                  │
│  • audit_logs (auditoría de acciones)                                │
│                                                                     │
│  ROW LEVEL SECURITY (RLS):                                           │
│  ✅ Todas las tablas con RLS habilitado                              │
│  ✅ Policies por rol (authenticated, service_role)                   │
│  ✅ Policies por owner_id/organization_id                             │
└─────────────────────────────────────────────────────────────────────┘
        │
        │
        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     REDIS (Cache & Rate Limit)                      │
│  Hosting: Upstash or Railway Redis                                   │
├─────────────────────────────────────────────────────────────────────┤
│  USOS:                                                              │
│  ✅ Rate limiting (distributed)                                     │
│  ✅ Cache de marketplace listings                                    │
│  ✅ Cache de ESG scores                                             │
│  ✅ Session storage (opcional)                                      │
│  ✅ Circuit breaker state                                           │
└─────────────────────────────────────────────────────────────────────┘
        │
        │
        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     CLOUDFLARE R2 (Storage)                         │
│  Assets: Imágenes, videos, archivos de usuario                      │
├─────────────────────────────────────────────────────────────────────┤
│  USOS:                                                              │
│  ✅ NFT metadata images                                             │
│  ✅ User avatars                                                     │
│  ✅ Documentos ESG                                                  │
│  ✅ Certificates PDF                                                │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                     DEVICE AGENT (Python)                            │
│  Deployment: MSI installer | Plataformas: Windows, macOS, Linux     │
├─────────────────────────────────────────────────────────────────────┤
│  FUNCIONALIDADES:                                                   │
│  ✅ Screen time tracking                                             │
│  ✅ Enforcement de límites (curfew, daily limits)                    │
│  ✅ Heartbeat al backend cada 60s                                    │
│  ✅ E2EE para comunicación padre-hijo                                │
│  ✅ Anti-tampering (root detection, time manipulation)               │
│  ✅ Auto-update con verificación de checksums                        │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🔄 FLUJO DE DATOS CONSOLIDADO

### Flujo 1: NFT Marketplace
```
Frontend (Next.js)
    ↓ POST /api/v1/nft/mint
Backend (Node.js)
    ↓ Validación & cálculos
Supabase (carbon_nfts table)
    ↓ INSERT
Blockchain (Polygon) [opcional]
    ↓ Mint transaction
Frontend (Next.js)
    ↓ GET /api/v1/nft/marketplace
Backend (Node.js)
    ↓ Query Supabase + Redis cache
Supabase (carbon_nft_listings table)
    ↓ SELECT
Frontend (Next.js)
```

### Flujo 2: Carbon Engine
```
Device Agent (Python)
    ↓ Heartbeat con métricas
Backend (Node.js) - Carbon Engine
    ↓ Cálculo de CO₂
Supabase (carbon_metrics table)
    ↓ INSERT
Backend (Node.js) - ESG Scoring
    ↓ Cálculo de score
Supabase (esg_scores table)
    ↓ UPDATE
Frontend (Next.js)
    ↓ GET /api/v1/esg/score/{orgId}
Backend (Node.js)
    ↓ Query Supabase + Redis cache
Frontend (Next.js)
```

### Flujo 3: Smart TV Control
```
Frontend (Next.js)
    ↓ POST /api/v1/smart-tv/commands
Backend (Node.js)
    ↓ Determinar tipo de control
LAN Direct (mDNS/UPnP)
    ↓ HTTP request local
Smart TV
    ↓ Ejecutar comando
Backend (Node.js)
    ↓ UPDATE smart_tv_commands
Supabase (smart_tv_commands table)
    ↓ UPDATE status
Frontend (Next.js)
    ↓ WebSocket update
```

---

## 📊 COMPARACIÓN: ARQUITECTURA ACTUAL VS PROPUESTA

| Aspecto | Actual (3 backends) | Propuesta (2 backends) | Mejora |
|---------|-------------------|----------------------|--------|
| **Backends** | Node.js + Go + Rust | Node.js + Rust | -33% |
| **Puertos** | 3000, 3002, 8080, 8081 | 3000, 3002, 8080 | -25% |
| **Marketplace** | En memoria (volátil) | En DB (persistente) | ✅ |
| **Carbon Engine** | Duplicado (Go + Rust) | Unificado (Node.js) | ✅ |
| **ESG Scoring** | Solo en Go | En Node.js | ✅ |
| **Security Scanning** | Deshabilitado | Habilitado | ✅ |
| **CI/CD** | Parcial | Completo | ✅ |
| **Documentación** | Desactualizada | Actualizada | ✅ |
| **Deployment** | Complejo | Simplificado | ✅ |
| **Team Skills** | TS + Go + Rust | TS + Rust | ✅ |

---

## 🚀 PLAN DE MIGRACIÓN

### FASE 1: Reactivar Security & CI (1-2 días)
**Objetivo:** Habilitar security scanning automatizado

**Acciones:**
1. Renombrar workflows críticos:
   ```bash
   mv .github/workflows/security-sonarqube.yml.disabled .github/workflows/security-sonarqube.yml
   mv .github/workflows/security-snyk.yml.disabled .github/workflows/security-snyk.yml
   mv .github/workflows/owasp-zap.yml.disabled .github/workflows/owasp-zap.yml
   ```

2. Configurar secrets en GitHub:
   - `SONAR_TOKEN`
   - `SNYK_TOKEN`
   - `SONAR_HOST_URL`

3. Verificar que workflows corren:
   ```bash
   # Trigger manual workflow
   gh workflow run security-sonarqube.yml
   ```

**Entregable:** Security scanning activo en cada PR

---

### FASE 2: Migrar Marketplace a DB (2-3 días)
**Objetivo:** Marketplace persistente en Supabase

**Acciones:**
1. Crear servicio `server/services/nftMarketplaceService.ts`:
   ```typescript
   export class NFTMarketplaceService {
     async getListings(filters: ListingFilters): Promise<NFTListing[]>
     async createListing(data: CreateListingDTO): Promise<NFTListing>
     async buyListing(listingId: string, buyerId: string): Promise<Transaction>
     async mintNFT(data: MintNFTDTO): Promise<CarbonNFT>
   }
   ```

2. Modificar `server/routes/nftMarketplace.ts`:
   - Remover `globalMarketplaceListings` (variable en memoria)
   - Usar `NFTMarketplaceService` para todas las operaciones
   - Implementar cache con Redis para performance

3. Implementar sincronización con blockchain (opcional):
   - Webhook endpoint `/api/v1/blockchain/sync`
   - Procesar eventos de contrato
   - Actualizar DB cuando hay mint/transfer

4. Testing exhaustivo:
   - Unit tests del servicio
   - Integration tests con Supabase
   - E2E tests del marketplace

**Entregable:** Marketplace funcional y persistente

---

### FASE 3: Consolidar Backends (1-2 semanas)
**Objetivo:** Mover Carbon Engine y ESG Scoring de Go a Node.js

**Acciones:**
1. Migrar Carbon Engine:
   - Copiar lógica de `go-backend/main.go` a `server/services/carbonEngine.ts`
   - Traducir Go a TypeScript
   - Implementar tests unitarios

2. Migrar ESG Scoring:
   - Copiar lógica de `go-backend/compliance.go` a `server/services/esgScoring.ts`
   - Traducir Go a TypeScript
   - Implementar tests unitarios

3. Unificar Marketplaces:
   - Mergear NFT marketplace con carbon credits marketplace
   - Usar tabla unificada `carbon_nft_listings`
   - Mapear endpoints antiguos a nuevos

4. Verificar Go backend:
   - ¿Está running en producción?
   - ¿Hay tráfico real?
   - ¿Se puede desactivar sin impacto?

5. Remover Go backend (si es seguro):
   - Remover directorio `go-backend/`
   - Actualizar `ARCHITECTURE.md`
   - Actualizar `docker-compose.yml`

**Entregable:** Backend unificado en Node.js

---

### FASE 4: Cleanup Solana (1 día)
**Objetivo:** Remover código Solana no funcional

**Acciones:**
1. Eliminar directorio:
   ```bash
   rm -rf landing-next/src/lib/solana/
   ```

2. Remover referencias:
   - Actualizar `landing-next/src/lib/web3/contracts.ts`
   - Remover imports de Solana
   - Remover feature flags de Solana

3. Actualizar documentación:
   - Remover Solana de `ARCHITECTURE.md`
   - Actualizar `ARQUITECTURA_COHERENTE.md`

**Entregable:** Código limpio sin Solana

---

### FASE 5: Actualizar Documentación (1 día)
**Objetivo:** Documentación alineada con realidad

**Acciones:**
1. Actualizar `ARCHITECTURE.md`:
   - Remover Go backend
   - Documentar marketplace persistente
   - Actualizar diagramas
   - Remover Solana

2. Crear `API_DOCUMENTATION.md`:
   - Documentar todos los endpoints
   - Ejemplos de requests/responses
   - Códigos de error

3. Crear `DEPLOYMENT_GUIDE.md`:
   - Guía paso a paso de deployment
   - Variables de entorno requeridas
   - Troubleshooting común

**Entregable:** Documentación actualizada y completa

---

## 🎯 CRITERIOS DE ÉXITO

### Técnicos
- ✅ Security scanning corre en cada PR
- ✅ Marketplace persistente en DB
- ✅ Carbon engine unificado en Node.js
- ✅ 2 backends en lugar de 3
- ✅ Documentación alineada con código

### De Negocio
- ✅ Reducción de costos de infraestructura
- ✅ Mejor performance (menos latencia inter-servicio)
- ✅ Más fácil de mantener y debuggear
- ✅ Team más productivo (menos contexto switching)

### De Calidad
- ✅ Zero data loss en marketplace
- ✅ Consistencia de cálculos de carbon
- ✅ Mejor seguridad (scanning activo)
- ✅ Mejor experiencia de desarrollo

---

## ⚠️ RIESGOS Y MITIGACIÓN

### Riesgo 1: Migración de Go a Node.js puede introducir bugs
**Mitigación:**
- Testing exhaustivo antes de deploy
- Feature flags para rollback rápido
- Monitoreo intensivo post-deploy

### Riesgo 2: Marketplace en DB puede ser más lento que en memoria
**Mitigación:**
- Implementar cache con Redis
- Optimizar queries con índices
- Usar connection pooling

### Riesgo 3: Reactivar workflows puede revelar muchos issues de seguridad
**Mitigación:**
- Comenzar con warnings (no bloquear PRs)
- Priorizar fixes críticos
- Documentar deuda técnica remanente

### Riesgo 4: Go backend puede estar en producción sin que lo sepamos
**Mitigación:**
- Verificar logs de tráfico
- Consultar con equipo de ops
- Tener plan de rollback listo

---

## 📞 PRÓXIMOS PASOS

### Inmediato (hoy):
1. Revisar este documento con el equipo
2. Decidir: ¿Proceder con consolidación?
3. Asignar responsables por cada fase

### Esta semana:
1. FASE 1: Reactivar security scanning
2. FASE 2: Comenzar migración marketplace

### Próximas 2 semanas:
1. FASE 3: Consolidar backends
2. FASE 4: Cleanup Solana
3. FASE 5: Actualizar documentación

---

**🎯 OBJETIVO FINAL:** Arquitectura limpia, consolidada, documentada, y mantenible. Menos complejidad, más velocidad, mejor calidad.
