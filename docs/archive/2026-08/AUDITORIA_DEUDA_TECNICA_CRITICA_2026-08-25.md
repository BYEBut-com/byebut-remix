# 🔴 AUDITORÍA DEUDA TÉCNICA CRÍTICA
**Fecha:** 25 de Agosto, 2026  
**Estado:** ANÁLISIS COMPLETO - REQUIERE ACCIÓN INMEDIATA

---

## 📊 RESUMEN EJECUTIVO

Se identificaron **5 problemas críticos** de deuda técnica que requieren resolución inmediata:

1. **13 workflows GitHub Actions deshabilitados** - Security scanning y CI/CD no funcionan
2. **Marketplace NFT en memoria** - Pérdida de datos al reiniciar servidor
3. **3 backends con funcionalidades superpuestas** - Carbon/ESG duplicado en Node.js, Go y Rust
4. **Inconsistencia arquitectónica** - Documentación vs realidad del código
5. **Solana "fantasma"** - Código implementado pero no funcional

---

## ❌ PROBLEMA 1: Workflows GitHub Actions Deshabilitados

### Hallazgo
**13 workflows con extensión `.disabled` en `.github/workflows/`:**

```
automated-testing-god-mode.yml.disabled    ← Testing completo (unit, integration, e2e, performance)
ci-cd.yml.disabled                          ← Pipeline CI/CD completo
ci-god-mode.yml.disabled                    ← CI avanzado
deploy-god-mode.yml.disabled                ← Deploy automatizado
e2e-tests.yml.disabled                      ← E2E tests
owasp-zap.yml.disabled                      ← DAST security scanning
rollback.yml.disabled                       ← Rollback automatizado
rust-sidecar-god-mode.yml.disabled           ← Rust testing
security-snyk.yml.disabled                  ← Dependency scanning
security-sonarqube.yml.disabled             ← SAST code analysis
security-zap.yml.disabled                    ← Security scanning
sonarqube.yml.disabled                      ← SonarQube
telemetry-monitoring-god-mode.yml.disabled  ← Monitoring
```

### Impacto
- ❌ **Security scanning deshabilitado** - SonarQube, OWASP ZAP, Snyk no ejecutan
- ❌ **CI/CD roto** - No hay validación automática antes de deploy
- ❌ **Testing automatizado deshabilitado** - Unit, integration, E2E no corren en CI
- ❌ **Sin monitoreo de calidad de código** - No hay métricas de coverage

### Contexto
Según memoria del sistema, **Fase 2 Altos (13 Ago 2026)** implementó:
- SonarQube SAST
- OWASP ZAP DAST  
- Snyk dependency scanning
- Redis production
- Log aggregation (Loki/Grafana)
- Performance testing (k6)

**PERO** los workflows están deshabilitados, por lo que estas implementaciones NO se ejecutan automáticamente.

### Recomendación
**Reactivar workflows críticos inmediatamente:**

1. **P0 (Crítico - Seguridad):**
   - `security-sonarqube.yml` → Renombrar a `.yml`
   - `security-snyk.yml` → Renombrar a `.yml`
   - `owasp-zap.yml` → Renombrar a `.yml`

2. **P0 (Crítico - Testing):**
   - `ci.yml` (ya activo) - Verificar que funciona
   - `e2e.yml` (ya activo) - Verificar que funciona
   - `automated-testing-god-mode.yml` → Renombrar a `.yml` (opcional, si se necesita testing completo)

3. **P1 (Importante - CI/CD):**
   - `ci-cd.yml` → Renombrar a `.yyl` (si se necesita pipeline completo)
   - `deploy.yml` (ya activo) - Verificar que funciona

---

## ❌ PROBLEMA 2: Marketplace NFT en Memoria

### Hallazgo
**Archivo:** `server/routes/nftMarketplace.ts`

```typescript
// Línea 97: Marketplace en memoria (VOLÁTIL)
let globalMarketplaceListings = [...INITIAL_MARKETPLACE_LISTINGS];

// Línea 134: Se usa memoria en lugar de base de datos
let items = [...globalMarketplaceListings];
```

### Problema
- ❌ **Pérdida de datos** - Al reiniciar el servidor, se pierden todos los listings
- ❌ **Sin persistencia** - Las compras, ventas, mint no se guardan
- ❌ **Inconsistencia** - Existe tabla `carbon_nfts` en Supabase pero NO se usa

### Tabla Existente (NO USADA)
**Archivo:** `supabase/migrations/20260822000001_carbon_nfts_marketplace.sql`

```sql
CREATE TABLE carbon_nfts (
    id UUID PRIMARY KEY,
    token_id TEXT UNIQUE NOT NULL,
    owner_id TEXT NOT NULL,
    organization_id TEXT NOT NULL,
    name TEXT NOT NULL,
    rarity TEXT NOT NULL,
    certification_level TEXT NOT NULL,
    co2_kg DECIMAL(12, 4) NOT NULL,
    energy_saved_kwh DECIMAL(12, 4) NOT NULL,
    -- ... más campos
);

CREATE TABLE carbon_nft_listings (
    id UUID PRIMARY KEY,
    token_id TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    price_usd DECIMAL(12, 2) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    -- ... más campos
);
```

### Impacto
- ❌ **Marketplace no funcional en producción** - Los datos se pierden
- ❌ **Sin historial de transacciones** - No se puede auditar
- ❌ **Sin sincronización blockchain** - Si se implementa blockchain real, no habrá sync

### Recomendación
**Migrar marketplace de memoria a base de datos:**

1. **Modificar `server/routes/nftMarketplace.ts`:**
   - Remover `globalMarketplaceListings` (variable en memoria)
   - Implementar queries a Supabase:
     - `GET /marketplace` → `SELECT * FROM carbon_nft_listings WHERE is_active = true`
     - `POST /mint` → `INSERT INTO carbon_nfts (...)`
     - `POST /list` → `INSERT INTO carbon_nft_listings (...)`

2. **Crear servicio `server/services/nftMarketplaceService.ts`:**
   - Encapsular lógica de base de datos
   - Implementar cache con Redis para performance
   - Sincronización con blockchain (si se implementa)

---

## ❌ PROBLEMA 3: 3 Backends con Funcionalidades Superpuestas

### Hallazgo
**Tres backends implementando funcionalidades similares:**

#### 1. Node.js Backend (server/) - Puerto 3002
**Funcionalidades:**
- API RESTful general
- Autenticación (Supabase)
- Pagos (Mercado Pago)
- **NFT Marketplace** (`server/routes/nftMarketplace.ts`) - EN MEMORIA ❌
- Device management
- Smart TV control

#### 2. Go Backend (go-backend/) - Puerto 8081
**Funcionalidades:**
- **Carbon Engine** - Cálculo de huella de carbono en tiempo real
- **ESG Scoring** - Sistema de puntuación de sostenibilidad
- **Carbon Credits** - Generación y gestión de créditos
- **Marketplace de Carbon Credits** - Listings, compras, transfers
- Telemetry ingestion (heartbeats, activity signals)
- Anti-tampering events

**Endpoints implementados:**
```go
/api/v1/carbon/calculate              // Calcular huella de carbono
/api/v1/carbon/credits/generate       // Generar créditos
/api/v1/esg/score/{organizationId}   // ESG scoring
/api/v1/marketplace/credits           // Marketplace carbon credits
/api/v1/marketplace/credits/buy      // Comprar créditos
```

#### 3. Rust Sidecar (rust-sidecar/) - Puerto 8080
**Funcionalidades:**
- **Curfew Agent** - Reglas de horario
- **CO2 Agent** - Tracking de CO₂
- **Security Agent** - Anti-tampering
- **Relay Agent** - Blind relay (zero-knowledge telemetry)
- Swarm Orchestrator
- Habit tracker
- XP calculator
- Policy validator

### Superposiciones Identificadas

| Funcionalidad | Node.js | Go | Rust | Problema |
|--------------|---------|-----|------|----------|
| **Carbon calculations** | ❌ No | ✅ Sí | ✅ Sí (CO2 Agent) | Duplicado |
| **Marketplace** | ✅ NFT (memoria) | ✅ Carbon credits (DB) | ❌ No | Duplicado, inconsistente |
| **ESG scoring** | ❌ No | ✅ Sí | ❌ No | Solo en Go |
| **Anti-tampering** | ✅ Sí | ✅ Sí | ✅ Sí | Triplicado |
| **Device telemetry** | ✅ Sí | ✅ Sí | ✅ Sí | Triplicado |

### Impacto
- ❌ **Complejidad de deployment** - 3 servicios para deployar y mantener
- ❌ **Inconsistencia de datos** - Mismo cálculo en 3 lugares puede dar resultados distintos
- ❌ **Dificultad de debugging** - No se sabe dónde ocurre un error
- ❌ **Costo de infraestructura** - 3 servidores corriendo
- ❌ **Team fragmentation** - Diferentes lenguajes (TS, Go, Rust)

### Análisis de Arquitectura

**¿Por qué 3 backends?**

Según `ARCHITECTURE.md`:
- **Node.js:** Backend general, API RESTful
- **Go:** Carbon Engine para "alta frecuencia" de telemetry
- **Rust:** Computación pesada, AI/ML, Swarm agents

**¿Es justificado?**

**Go Backend:**
- ✅ Tiene código de carbon engine completo
- ✅ Tiene endpoints de marketplace de carbon credits
- ❌ **PERO** Node.js también tiene marketplace (NFTs)
- ❌ **PERO** Rust también tiene CO2 Agent
- ❌ **CONCLUSIÓN:** Duplicación innecesaria

**Rust Sidecar:**
- ✅ Tiene Swarm agents (curfew, CO2, security)
- ✅ Tiene blind relay (zero-knowledge)
- ✅ Justificado para AI/ML pesado
- ❌ **PERO** CO2 calculations duplican Go backend
- ❌ **CONCLUSIÓN:** Parcialmente justificado, pero necesita limpieza

### Recomendación
**Consolidar a 2 backends (Node.js + Rust):**

#### Opción A: Mover Carbon Engine a Node.js (Recomendado)
**Razones:**
- Node.js ya tiene marketplace NFT
- Unificar carbon calculations en un solo lugar
- Simplificar deployment (2 backends en lugar de 3)
- Team ya sabe TypeScript

**Acciones:**
1. Migrar lógica de carbon engine de Go a Node.js
2. Migrar ESG scoring de Go a Node.js
3. Migrar marketplace de carbon credits de Go a Node.js (unificar con NFT marketplace)
4. Remover Go backend
5. Mantener Rust sidecar para Swarm agents y AI/ML

#### Opción B: Mover Marketplace a Go (Alternativa)
**Razones:**
- Go ya tiene carbon engine completo
- Go es más rápido para cálculos
- Unificar todo carbon-related en Go

**Acciones:**
1. Mover NFT marketplace de Node.js a Go
2. Mover ESG scoring a Go (ya está ahí)
3. Node.js se convierte en API gateway simple
4. Mantener Rust sidecar para Swarm agents

**CONCLUSIÓN:** Opción A es mejor porque:
- Menos refactorización (Node.js ya tiene más código)
- Team ya sabe TypeScript
- Go backend parece ser código experimental no production-ready

---

## ❌ PROBLEMA 4: Inconsistencia Arquitectónica

### Hallazgo
**Documentación vs Realidad:**

| Documentado en ARCHITECTURE.md | Realidad en código |
|-------------------------------|-------------------|
| Go Carbon Engine en puerto 8081 | ✅ Existe código |
| Rust sidecar para AI/ML | ✅ Existe código |
| Marketplace NFT on-chain | ❌ Solo en memoria |
| Solana integration | ❌ Código existe pero no funcional |
| Smart TV cloud APIs | ❌ Parcialmente implementado |
| Blockchain activado | ❌ `NEXT_PUBLIC_ENABLE_WEB3=false` |

### Problema
- ❌ Documentación describe features que no funcionan
- ❌ Nuevos developers se confunden
- ❌ Tiempo perdido investigando features inexistentes

### Recomendación
**Actualizar ARCHITECTURE.md para reflejar realidad:**

1. Remover referencia a Solana (o marcar como "experimental")
2. Documentar que marketplace NFT está en memoria (no persistente)
3. Aclarar que Go backend existe pero no está claro si está en producción
4. Documentar estado real de Smart TV integration

---

## ❌ PROBLEMA 5: Solana "Fantasma"

### Hallazgo
**Código Solana existe pero no es funcional:**

```typescript
// landing-next/src/lib/solana/byeTokenSpec.ts
mintAddress: 'BYEtoken1111111111111111111111111111111111111',  // ← FAKE
programId: 'ByeBut1111111111111111111111111111111111111',      // ← FAKE
```

### Problema
- ❌ No existe programa Anchor desplegado
- ❌ No existe token $BYE en Solana Mainnet
- ❌ Todas las addresses son placeholders
- ❌ Documentación promete Solana pero no funciona

### Recomendación
**Remover código Solana (por ahora):**

1. Eliminar `landing-next/src/lib/solana/`
2. Remover referencias de Solana en `contracts.ts`
3. Actualizar `ARCHITECTURE.md`
4. Considerar Solana para Q3 2026 si hay demanda real

---

## ✅ PROBLEMAS NO CRÍTICOS (Bien manejados)

### API Keys en .env.example
**Hallazgo:** Revisé `server/.env.example` y `rust-sidecar/.env.example`

- ✅ `server/.env.example` - Solo tiene Redis URL (bien)
- ✅ `rust-sidecar/.env.example` - Tiene placeholders seguros:
  - `JWT_SECRET=CHANGE_ME_generate_with_openssl_rand_base64_64`
  - `API_KEY=CHANGE_ME_your_api_key_here`
  - `INTERNAL_API_KEY=dev-internal-key-12345`

**Conclusión:** NO hay API keys reales expuestas. Los placeholders son seguros.

### Tests Unitarios
**Hallazgo:** 32 archivos `.test.ts` en `server/`

- ✅ Tests de middleware (auth, rate limiter, cookies)
- ✅ Tests de servicios (dunning, upsell, retention, Mercado Pago)
- ✅ Tests de rutas (NFT marketplace, minor data protection)
- ✅ Tests de utilidades (circuit breaker, nonce store)

**Conclusión:** Cobertura decente. No es <5% como se mencionó inicialmente.

---

## 🎯 PLAN DE ACCIÓN PRIORITARIO

### FASE 1: Reactivar Security & CI (1-2 días)
1. Renombrar workflows críticos:
   - `security-sonarqube.yml.disabled` → `security-sonarqube.yml`
   - `security-snyk.yml.disabled` → `security-snyk.yml`
   - `owasp-zap.yml.disabled` → `owasp-zap.yml`
2. Verificar que `ci.yml` y `e2e.yml` funcionan
3. Configurar secrets en GitHub (SONAR_TOKEN, SNYK_TOKEN)

### FASE 2: Migrar Marketplace a DB (2-3 días)
1. Crear `server/services/nftMarketplaceService.ts`
2. Modificar `server/routes/nftMarketplace.ts` para usar Supabase
3. Implementar cache con Redis
4. Testing exhaustivo
5. Deploy a staging

### FASE 3: Consolidar Backends (1-2 semanas)
1. Decidir: ¿Opción A (mover a Node.js) o Opción B (mover a Go)?
2. Migrar carbon engine al backend elegido
3. Unificar marketplaces (NFT + carbon credits)
4. Remover backend redundante
5. Actualizar documentación

### FASE 4: Cleanup Solana (1 día)
1. Eliminar `landing-next/src/lib/solana/`
2. Remover referencias en `contracts.ts`
3. Actualizar `ARCHITECTURE.md`

### FASE 5: Actualizar Documentación (1 día)
1. Actualizar `ARCHITECTURE.md` para reflejar realidad
2. Documentar decisiones arquitectónicas
3. Crear diagramas actualizados

---

## 📐 ARQUITECTURA PROPUESTA (Consolidada)

```
┌─────────────────────────────────────────────────────────────────────┐
│                    FRONTEND (Next.js)                              │
│  Puerto: 3000 | Deployment: Vercel                                │
├─────────────────────────────────────────────────────────────────────┤
│  • Landing page                                                    │
│  • Dashboard (overview, NFT, Smart TV, settings)                   │
│  • Web3 dev (si ENABLE_WEB3=true)                                 │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                                    │ HTTPS/REST
                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│              BACKEND API (Node.js + Express) - CONSOLIDADO         │
│  Puerto: 3002 | Deployment: Railway                               │
├─────────────────────────────────────────────────────────────────────┤
│  Responsabilidades UNIFICADAS:                                     │
│  ✅ API RESTful general                                            │
│  ✅ Autenticación (Supabase)                                       │
│  ✅ Pagos (Mercado Pago)                                           │
│  ✅ NFT Marketplace (PERSISTENTE en DB)                            │
│  ✅ Carbon Engine (migrado de Go)                                  │
│  ✅ ESG Scoring (migrado de Go)                                   │
│  ✅ Carbon Credits Marketplace (unificado con NFT)                 │
│  ✅ Device management                                              │
│  ✅ Smart TV control                                               │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                                    │ HTTP/WebSocket
                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│                   RUST SIDECAR (Optimizado)                         │
│  Puerto: 8080 | Deployment: Railway (Docker)                       │
├─────────────────────────────────────────────────────────────────────┤
│  Responsabilidades ESPECÍFICAS:                                    │
│  ✅ Swarm Orchestrator (agents: curfew, security, relay)           │
│  ✅ Blind relay (zero-knowledge telemetry)                          │
│  ✅ AI/ML inference (si se implementa)                              │
│  ✅ Operaciones criptográficas                                     │
│  ❌ REMOVIDO: CO2 calculations (duplicado con Node.js)              │
│  ❌ REMOVIDO: Anti-tampering (ya en Node.js)                       │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     SUPABASE (PostgreSQL)                          │
│  Tablas: profiles, devices, carbon_nfts, carbon_nft_listings,      │
│          carbon_metrics, smart_tv_sessions, subscriptions           │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🤔 PREGUNTAS PARA EL EQUIPO

1. **¿Go backend está en producción?**
   - [ ] Sí, está running en puerto 8081
   - [ ] No, solo es código experimental
   - [ ] No sé, hay que verificar

2. **¿Blockchain real o mock?**
   - [ ] Sí, queremos blockchain real (deploy contratos a Polygon)
   - [ ] No, es solo marketing (remover código Web3)
   - [ ] Híbrido (solo carbon credits on-chain)

3. **¿Consolidar backends?**
   - [ ] Sí, mover todo a Node.js (Opción A)
   - [ ] Sí, mover carbon a Go (Opción B)
   - [ ] No, mantener 3 backends

4. **¿Prioridad de Solana?**
   - [ ] Alta: implementar Solana completo (2-3 semanas)
   - [ ] Media: considerar para Q3 2026
   - [ ] Baja: remover código Solana

---

**🎯 OBJETIVO FINAL:** Reducir deuda técnica de 5 problemas críticos a 0, consolidar arquitectura a 2 backends, y asegurar que todo lo documentado funcione realmente.
