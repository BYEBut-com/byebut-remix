# DRIFT ANALYSIS — Claims vs. Code Reality

**Fecha Creación**: 2026-10-13  
**Última Actualización**: 2026-10-13  
**Responsable**: Planning Agent + Founder  
**Frecuencia de Revisión**: Bi-weekly (post-release; o cuando se hagan marketing claims nuevas)  
**Upstream**: `.agents/tasks/plan-docs.md`

---

## PROPÓSITO

Este documento es la **fuente de verdad única** para tracking de drifts entre:
- Lo que documentamos en investor materials
- Lo que realmente existe en código y funciona

Su propósito es **evitar credibilidad damage** durante diligencia de inversores, auditoría técnica, o customer discovery.

**NO es un documento de marketing.** Es un checklist para equipo de qué arreglar antes de hablar con gente de afuera.

---

## MÉTRICAS CRÍTICAS

### 1. Claims % Implementado

**Definición**: Número de features prometidas que tienen código en producción.

**Método de Medida**:
```
% Implementado = (Features funcionales E2E / Features prometidas en INVESTOR_EXECUTIVE_SUMMARY) × 100
```

**Tracking**:

| Período | % Implementado | Bloqueadores | Cambio |
|---------|---|---|---|
| 2026-10-13 | 35% | Checkout; Dashboards; Onboarding | Baseline |
| 2026-10-20 | ⏳ TBD | Esperado: Checkout | +5-10% |
| 2026-10-27 | ⏳ TBD | Dashboard data + ESG real | +10-15% |
| 2026-11-10 | ⏳ TBD | Trial automation; Legal audit | +10% |

**Target**: ≥80% antes de cualquier investor call.

---

### 2. Test Coverage Reportado

**Definición**: % de code lines covered por automated tests (unit + integration + E2E).

**Método de Medida**:
```bash
# Instalar coverage tooling
npm install --save-dev @vitest/coverage-v8 @playwright/test

# Generar reporte
npm run coverage

# Publish a CI
# (ejemplo: codecov, coveralls, etc.)
```

**Tracking**:

| Período | Coverage | Herramienta | Status |
|---------|----------|-------------|--------|
| 2026-10-13 | UNKNOWN | None | 🔴 No tooling |
| 2026-10-18 | ? | vitest + codecov | 🔄 Installing |
| 2026-10-25 | Expected ±50% | vitest + codecov | ⏳ TBD |
| 2026-11-10 | Expected ±75% | vitest + codecov | ⏳ TBD |

**Target**: ≥80% (reclaimar en investor materials).

---

### 3. Production Features Count

**Definición**: Features que tienen:
- [ ] Code implementado
- [ ] Tests que pasan
- [ ] Endpoints activos (retornan 2xx, no 500)
- [ ] Data flowing end-to-end (no mocks)
- [ ] Deployed a staging o producción

**Tracking**:

| Feature | Código ✓ | Tests ✓ | Endpoint ✓ | Data ✓ | Deployed ✓ | Status |
|---------|----------|--------|-----------|--------|-----------|--------|
| Auth | ✅ | ✅ | ✅ | ✅ | ✅ | 🟢 LIVE |
| Devices | ✅ | ✅ | ✅ | ✅ | ✅ | 🟢 LIVE |
| CO₂ Tracking | ✅ | ⚠️ Partial | ✅ | ✅ Demo | ⚠️ Staging | 🟡 MVP |
| ESG Reporting | ✅ | ⚠️ Demo | ✅ | ⚠️ GRI 305 only | ⚠️ Staging | 🟡 MVP |
| Dashboards | ✅ Route | ⚠️ Limited | ✅ | ❌ Mock data | ❌ | 🔴 NOT READY |
| Checkout | ⚠️ Proxy only | ❌ | ❌ Disabled | ❌ | ❌ | 🔴 BLOCKED |
| Trial Automation | ❌ | ❌ | ❌ | ❌ | ❌ | 🔴 BLOCKED |
| Swarm Agents | ✅ | ⚠️ Unit | ✅ | ⚠️ Mock | ⚠️ Staging | 🟡 MVP |
| App Factory | ✅ | ⚠️ Limited | ✅ | ⚠️ Mock | ⚠️ Staging | 🟡 MVP |
| DRP Orchestrator | ✅ | ⚠️ Limited | ✅ | ⚠️ Endpoint | ⚠️ Staging | 🟡 MVP |

**Target**: ≥10 features en 🟢 LIVE antes de Series A.

---

## DRIFTS DOCUMENTADOS

### DRIFT #1: Checkout No Existe

**Claim Investor Summary**:
> "SaaS Subscriptions (B2B): Enterprise $1,000/month, Schools $500/month, Healthcare $2,000/month"

**Realidad Código**:
- ✅ Endpoint `POST /api/checkout` existe
- ✅ Endpoint valida `planId === 'family-premium'`
- ❌ Endpoint retorna `CHECKOUT_NOT_AVAILABLE` para todos los plans no `family-premium`
- ❌ Mercado Pago SDK NO utilizado en ruta
- ❌ Webhook handling NO existe
- ❌ Trial-to-paid NO automatizado

**Archivo(s)**: `landing-next/src/app/api/checkout/route.ts`

**Impacto**:
- 🔴 **CRÍTICO**: Sin checkout, NO se puede monetizar
- Inversionista: "¿Cómo cobrás?" → "Todavía no implementamos"
- Red flag: "Product-market fit sin monetización funcional"

**Acción Requerida**:
1. Implementar checkout real con Mercado Pago (3-5 days)
2. Agregar webhook handling (1-2 days)
3. Automizar trial-to-paid (2 days)
4. Tests E2E (2 days)
5. Deploy a staging (1 day)

**Próxima Revisión**: 2026-10-20

**Owner**: Backend engineer (asignar)

---

### DRIFT #2: "80%+ Test Coverage" es Desconocido

**Claim Investor Summary**:
> "Test Coverage: 80%+ (Rust), 75%+ (Frontend), 70%+ (Backend)"

**Realidad Código**:
```
❌ No hay reporte de cobertura unificado
❌ No hay codecov integration
❌ No hay coverage script en package.json
❌ Coverage es UNKNOWN (no medido)
```

**Archivos que DEBERÍA existir pero NO existen**:
- ❌ `coverage/` directory
- ❌ `.codecov.yml`
- ❌ `npm run coverage` script
- ❌ `.github/workflows/coverage.yml` (CI/CD coverage reporting)

**Impacto**:
- 🟡 **ALTO**: Inversionista técnico pedirá cobertura
- Asunción: "Si no lo muestran, es probablemente <50%"
- Reputacional: "Équipo no riguroso con testing"

**Acción Requerida**:
1. Instalar `@vitest/coverage-v8` (1 hour)
2. Crear `.codecov.yml` (1 hour)
3. Agregar `npm run coverage` script (30 mins)
4. Integrar con GitHub Actions (2 hours)
5. Generar reporte inicial (30 mins)
6. Si coverage <80%, identificar gaps y plan timeline

**Próxima Revisión**: 2026-10-18

**Owner**: QA/DevOps engineer (asignar)

---

### DRIFT #3: "12 Verticals LIVE" = 0 Operacionales

**Claim Investor Summary**:
> "Market Status: ✅ Live" (para todas las 12 verticals en tabla de TAM)

**Realidad Código**:

| Vertical | Dashboard Route | Status | Data |
|----------|-----------------|--------|------|
| Families | `/dashboard/family` | ✅ Route exists | ❌ Mock |
| Enterprise | `/dashboard/enterprise` | ✅ Route exists | ❌ Mock |
| Schools | `/dashboard/schools` | ✅ Route exists | ❌ Mock |
| Healthcare | `/dashboard/healthcare` | ✅ Route exists | ❌ Mock |
| Government | `/dashboard/government` | ❌ NO Route | - |
| Retail | `/dashboard/retail` | ❌ NO Route | - |
| Casino | `/dashboard/casino` | ❌ NO Route | - |
| Video Studio | `/dashboard/video-studio` | ❌ NO Route | - |
| Tech Startups | `/dashboard/tech-startups` | ❌ NO Route | - |
| Web3 | `/dashboard/web3` | ❌ NO Route | - |
| ESG | `/dashboard/esg` | ✅ Route exists | ❌ Mock |
| App Factory | `/dashboard/my-apps` | ✅ Route exists | ❌ Mock |

**Realidad**: 0 verticals operacionales (solo 5 rutas UI con datos mock)

**Archivo(s)**: `landing-next/src/app/dashboard/*/page.tsx`

**Impacto**:
- 🔴 **CRÍTICO**: Claim "12 market segments served" vs. "0 tested end-to-end"
- Inversionista: "Demostrame Family vertical completo" → Falla: datos no fluyen
- Conclusión: "Massively overstated product readiness"

**Acción Requerida**:
1. Remover "✅ Live" de tabla de TAM en INVESTOR_EXECUTIVE_SUMMARY
2. Cambiar a "🔄 In Development" con % implementado
3. Plan: 1 vertical completamente funcional por semana (starting 2026-10-20)
4. Target: Family vertical 100% funcional por 2026-11-03

**Próxima Revisión**: 2026-10-20 (weekly hasta completar Family MVP)

**Owner**: Product + Frontend (asignar)

---

### DRIFT #4: "DRP <15min Recovery" No Medido

**Claim Investor Summary**:
> "Autonomous Operations: Self-healing DRP with <15min recovery time"

**Realidad Código**:
```rust
// Endpoint existe
GET /api/v1/drp/status
POST /api/v1/drp/smoke-test

// Pero:
❌ Recovery time NO measured in tests
❌ Smoke test retorna status sin verify real recovery
❌ No chaos engineering tests (network partitions, node failures, etc.)
❌ No production incident logs
```

**Archivos que DEBERÍA existir pero NO existen**:
- ❌ `tests/drp-recovery-time.spec.ts` (benchmark)
- ❌ `docs/DRP_RECOVERY_SLA.md` (with measured times)
- ❌ `.github/workflows/chaos-engineering.yml` (CI/CD chaos tests)

**Impacto**:
- 🟡 **ALTO**: Competitive advantage claim no verificable
- Inversionista: "¿Probaste realmente la recuperación ante fallos?"
- Respuesta: "No, es especulativo"

**Acción Requerida**:
1. Crear chaos engineering test suite (3-5 days):
   - Network partition (5 mins)
   - Node failure (5 mins)
   - Slow queries (5 mins)
2. Measure actual recovery times
3. Document SLA con datos reales
4. Actualizar claim en investor materials OR remover si no cumple <15min

**Próxima Revisión**: 2026-11-03

**Owner**: Infrastructure/Rust engineer (asignar)

---

### DRIFT #5: "ESG GRI/SASB/TCFD/ESRS E1" = Solo GRI 305

**Claim Investor Summary**:
> "ESG Reporting: GRI 305, SASB TC-SI, TCFD, ESRS E1 reporting standards"

**Realidad Código**:

```typescript
// server/routes/esg.ts
POST /api/v1/esg/report        // Generic (maps to GRI 305 mostly)
POST /api/v1/esg/report/sasb   // EXISTS pero returns mock data
POST /api/v1/esg/report/tcfd   // ❌ NO EXISTE
POST /api/v1/esg/report/esrs   // ❌ NO EXISTE

// rust-sidecar/src/modules/esg_reporting_engine.rs
✅ GRI 305 mapeado correctamente
❌ SASB calculation no real
❌ TCFD calculation no existe
❌ ESRS E1 calculation no existe
```

**Archivos analizados**: 
- ❌ `rust-sidecar/src/modules/esg_reporting_engine.rs` — falta implementación SASB/TCFD/ESRS

**Impacto**:
- 🟡 **MEDIO-ALTO**: ESG es diferenciador de ByeBut
- "Certified carbon reporting" es claim fuerte para enterprise customers
- Verdad: Solo GRI 305; otros son aspiracionales

**Acción Requerida**:
1. Implementar SASB reporting real (3-4 days):
   - Define SASB TC-SI fields for tech companies
   - Calculate from CO₂ tracker data
   - Validate against Sustainalytics definitions
2. Implementar TCFD reporting real (3-4 days)
3. Implementar ESRS E1 reporting real (3-4 days)
4. Tests para cada estándar (2 days)
5. Update investor materials

**Próxima Revisión**: 2026-10-27

**Owner**: Rust engineer (asignar)

---

## ACCIONES INMEDIATAS (Esta Semana)

### 🔴 CRÍTICO — Implementar ahora

- [ ] **Actualizar INVESTOR_EXECUTIVE_SUMMARY.md**
  - Cambiar claims "Live" a "In Development" donde corresponda
  - Agregar % explícitamente
  - Especificar "MVP Stage: 35% production-ready"
  - Propósito: Ser honesto antes de cualquier investor call
  - Dueño: Founder + Planning Agent
  - Deadline: 2026-10-15

- [ ] **Crear issue para Checkout Implementation**
  - Sprint: 3-5 days
  - Blockers: Payment gateway integration (Mercado Pago)
  - Milestone: Q4 2026 Week 2
  - Asignar a: Backend engineer
  - Deadline: 2026-10-20

- [ ] **Configurar Coverage Reporting**
  - Instalar vitest coverage plugin
  - Crear codecov config
  - Add npm script
  - Integrate CI/CD
  - Dueño: DevOps/QA
  - Deadline: 2026-10-18

### 🟡 ALTO — Próximas dos semanas

- [ ] **Reconectar Dashboard Widgets**
  - Cada widget debería llamar Rust Sidecar API real (no mock)
  - Agregar fallback si API no responde
  - E2E tests para 1 widget completo
  - Dueño: Frontend
  - Deadline: 2026-10-27

- [ ] **Implementar ESG Reporting Real**
  - Al menos SASB TC-SI debe funcionar
  - Tests para validación de datos
  - Dueño: Rust engineer
  - Deadline: 2026-10-27

- [ ] **Remover Claims No Verificables**
  - "80% test coverage" → "Coverage configured, initial ?: TBD"
  - "12 verticals LIVE" → "3 verticals UI ready, 0 operacionales"
  - "DRP <15min" → "DRP orchestrator operational, SLA to be measured"
  - Dueño: Founder
  - Deadline: 2026-10-20

---

## CHECKLIST DE CREDIBILIDAD INVESTOR

**Antes de cualquier investor call, verificar**:

- [ ] Claims % Implementado ≥80% (hoy: 35%)
- [ ] Test coverage > 70% (hoy: unknown)
- [ ] Checkout funcional E2E (hoy: no existe)
- [ ] ≥1 vertical completamente operacional (hoy: 0)
- [ ] Deuda técnica documentada y tracked (hoy: sí, en MONETIZATION_READINESS)
- [ ] Roadmap con fechas realistas (hoy: Q1 2027 es optimista)
- [ ] Features "LIVE" tienen tests que pasan (hoy: algunos)
- [ ] Comparativas vs. competitors verificables (hoy: no verificable)

**Resultado Actual**: 3/8 criterios cumplidos

**Target**: 7/8 cumplidos antes de due diligence serio

---

## TEMPLATE PARA FUTURE DRIFTS

Cuando se descubra un nuevo drift:

```markdown
### DRIFT #N: [Title]

**Claim**: [Exact quote from investor materials]

**Realidad**: [What code actually does]

**Archivos**: [Files to look at]

**Impacto**: [Severity: 🔴 Critical / 🟡 High / 🟢 Low]

**Acción Requerida**:
1. [Step 1]
2. [Step 2]
...

**Próxima Revisión**: [Date]

**Owner**: [Person responsible]
```

---

## REVISIÓN HISTÓRICA

| Fecha | Versión | Drifts Encontrados | Drifts Resueltos | % Implementado |
|-------|---------|-------------------|------------------|---|
| 2026-10-13 | 1.0 | 5 | 0 | 35% |
| 2026-10-20 | ⏳ | ? | ? | ? |
| 2026-10-27 | ⏳ | ? | ? | ? |
| 2026-11-10 | ⏳ | ? | ? | ? |

---

**Próxima Revisión Programada**: 2026-10-20  
**Responsable de Actualización**: Planning Agent  
**Escalación a**: Founder + CTO si algún drift no se resuelve a tiempo

