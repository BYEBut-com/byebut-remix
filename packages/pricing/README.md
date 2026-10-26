# @byebut/pricing

Unique Source of Truth (SSOT) para todos los precios de ByeBut.

## Principios

- **Centralizado**: Todas las fuentes de pricing importan de aquí
- **Type-Safe**: Totalmente tipado en TypeScript
- **Auditable**: Cambios de precio son versionados en git
- **Determinista**: Los precios nunca cambian en runtime (const)
- **Coherente**: Sincronización garantizada entre backend, frontend y tests

## Instalación

```bash
npm install @byebut/pricing
```

El paquete exporta fuentes TypeScript y requiere `typescript >=5.8.2 <6` como dependencia peer en el proyecto consumidor.

## Uso Básico

```typescript
import {
  FAMILY_PRICING_MULTI,
  CORPORATE_TIERS,
  calculateCorporateTotal,
  formatUSD,
} from '@byebut/pricing';

// Acceder a precios
console.log(FAMILY_PRICING_MULTI.premium.monthlyUSD); // 35

// Calcular costos
const result = calculateCorporateTotal(25, 'annual');
console.log(formatUSD(result.total)); // $2,400.00
```

## Estructura

### Tipos

- `FamilyPlan` - Planes de familia (free, starter, premium, enterpriseFamily)
- `CorporateTier` - Tiers corporativos
- `PerformanceSegment` - Segmentos de performance pricing
- `HybridSegment` - Segmentos de hybrid pricing
- `ESGCertType` - Tipos de certificación ESG
- `DataServiceType` - Servicios de data
- `ConsultingProjectType` - Tipos de proyectos de consultoría

### Constantes

- `FAMILY_PRICING_MULTI` - Precios para familias (nuevo modelo)
- `CORPORATE_TIERS` - Tiers corporativos por seats
- `SCHOOL_PRICING` - Precios para escuelas
- `PERFORMANCE_PRICING` - Precios de performance (casino, gov, retail)
- `HYBRID_PRICING` - Precios híbridos (enterprise, schools, healthcare)
- `ESG_PRICING` - Precios de ESG (basic, premium, enterprise)
- `DATA_PRICING` - Precios de servicios de datos
- `CONSULTING_PRICING` - Precios de consultoría
- `FREE_LIMITS` - Límites del plan free
- `PREMIUM_UNLOCKS` - Desbloqueos del plan premium

### Helpers

- `getCorporateTier(seats)` - Obtiene el tier corporativo para cierta cantidad de seats
- `calculateCorporateTotal(seats, cycle)` - Calcula el total corporativo
- `calculateMaxDevices(planType)` - Calcula máximo de dispositivos
- `calculatePerformanceBill(pricing, baseline, current)` - Calcula billing de performance
- `calculateHybridBill(pricing, units, savingsKwh)` - Calcula billing híbrido
- `calculateESGRevenueShare(pricing, savings)` - Calcula revenue share de ESG
- `formatUSD(amount)` - Formatea número a USD
- `calculateAnnualDiscount(monthly, annual)` - Calcula descuento anual
- `isCustomTier(tier)` - Verifica si un tier es custom
- `getTiersSeatsRange(tier)` - Obtiene rango de seats como string

## Migración de Pricing

### De Legacy a Multi-Model

El archivo `server/config/pricing.ts` ahora re-exporta desde `@byebut/pricing` para mantener compatibilidad hacia atrás.

**Antes**:

```typescript
import { FAMILY_PRICING, getCorporateTier } from 'server/config/pricing';
```

**Ahora**:

```typescript
import { FAMILY_PRICING_MULTI, getCorporateTier } from '@byebut/pricing';
```

### Estado de Migración

| Componente         | Estado         | Ubicación                               |
| ------------------ | -------------- | --------------------------------------- |
| Backend (Express)  | ✅ Migrado     | `server/config/pricing.ts` (re-exports) |
| Frontend (Next.js) | ✅ Disponible  | `@byebut/pricing`                       |
| Tests              | ✅ Type-safe   | Importar desde `@byebut/pricing`        |
| Workspace config   | ✅ Configurado | Root `package.json`                     |

## Streams de Monetización

### 1. B2C Families (Freemium)

```typescript
const tier = FAMILY_PRICING_MULTI.premium;
// { monthlyUSD: 35, annualUSD: 350, maxDevices: 10, ... }
```

Tiers:

- **free**: $0/mo, 1 device, analytics básico
- **starter**: $19/mo, 3 devices, ESG tracking
- **premium**: $35/mo, 10 devices, ESG certification + mental health insights
- **enterpriseFamily**: $75/mo, unlimited devices, 24/7 support + consultoría

### 2. B2B Performance (Pay-per-Savings)

```typescript
const pricing = PERFORMANCE_PRICING.government;
// { setupFeeUSD: 5000, monthlyBaseUSD: 500, perUnitUSD: 50, ... }
```

Modelos:

- **casino**: $5k setup + $300/mo + $0.03/kWh
- **government**: $5k setup + $500/mo + $50/ton CO2
- **retail**: $2k setup + $100/mo + $0.015/kWh

### 3. B2B Hybrid (Subscription + Performance)

```typescript
const billing = calculateHybridBill(
  HYBRID_PRICING.enterprise,
  50, // 50 seats
  10000 // 10,000 kWh saved
);
// { monthlyBase: 300, perUnitFee: 400, performanceFee: 100, total: 800 }
```

Segmentos:

- **enterprise**: $300/mo base + $8/seat + $0.01/kWh
- **schools**: $200/mo base + $3/student + 10% energy share
- **healthcare**: $400/mo base + $15/bed + 10% energy share

### 4. ESG (Revenue Share)

```typescript
const esgShare = calculateESGRevenueShare(
  ESG_PRICING.premium,
  100000 // $100k savings
);
// { revenueShare: 25000, roi: 2400%, ... }
```

Tiers:

- **basic**: $500 cert + 20% revenue share
- **premium**: $1000 cert + 25% revenue share
- **enterprise**: $5000 cert + 30% revenue share

### 5. Data & Analytics (DaaS)

```typescript
const analyticsPrice = DATA_PRICING.analyticsDashboard.monthlyFeeUSD; // 50
```

Servicios:

- **analytics**: $50/mo dashboard
- **benchmarking**: $200/mo reportes
- **insights**: $500/mo personalizados
- **api**: $200/mo + $0.01 por call en exceso

### 6. Consulting (Professional Services)

```typescript
const implementation = CONSULTING_PRICING.implementation;
// { agreedFeeUSD: 5000, estimatedHours: 40, hourlyRateUSD: 125 }
```

Tipos:

- **implementation**: $5000 (40h @ $125/h)
- **optimization**: $3000 (20h @ $150/h)
- **esg**: $10000 (50h @ $200/h)
- **training**: $2000/día (8h @ $250/h)

## Cambios de Precio

Para cambiar un precio:

1. Edita el valor en `packages/pricing/src/constants.ts`
2. Actualiza la documentación si cambia el modelo
3. Commitea con mensaje: `chore(pricing): update XXXXX pricing`
4. Bump version en `packages/pricing/package.json` si es cambio breaking

## Sincronización de Precios

El paquete es la fuente única de verdad. Todos los módulos deben importar de aquí:

| Módulo          | Importar de                | Razón                      |
| --------------- | -------------------------- | -------------------------- |
| Backend Express | `@byebut/pricing`          | SSOT centralizado          |
| Landing Next    | `@byebut/pricing`          | Sincronización garantizada |
| Tests E2E       | `@byebut/pricing`          | No hardcodear precios      |
| Rust Sidecar    | Endpoint `/api/v1/pricing` | API REST hacia Express     |

## Lint & Type Checking

```bash
# Type check del paquete
npm --prefix packages/pricing run type-check

# Type check del monorepo
npm run type-check

# Verificar que landing-next resuelva imports
npm --prefix landing-next run type-check
```

## Deprecations

El pricing legacy aún está disponible para compatibilidad hacia atrás:

```typescript
import { FAMILY_PRICING } from '@byebut/pricing'; // ⚠️ Deprecated

// Prefiere
import { FAMILY_PRICING_MULTI } from '@byebut/pricing';
```

## Troubleshooting

### No resuelve `@byebut/pricing` en landing-next

Verifica:

- ✅ Root `package.json` tiene `"workspaces": ["packages/*"]`
- ✅ `landing-next/package.json` tiene `@byebut/pricing` en dependencies
- ✅ `tsconfig.json` tiene path alias configurado
- ✅ Corriste `npm install` en la raíz

### Errores de tipos al importar

Asegúrate de:

- ✅ Usas imports nombrados: `import { FAMILY_PRICING_MULTI } from '@byebut/pricing'`
- ✅ No importas funciones que no existen
- ✅ Path alias está configurado en tu `tsconfig.json`

## Contacto

Para cambios de pricing o preguntas, contacta al equipo de producto.
