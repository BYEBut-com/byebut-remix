# Design Document — Monetización e Ingresos de ByeBut

## Índice

1. [Visión general de la arquitectura](#1-visión-general-de-la-arquitectura)
2. [Módulos y responsabilidades](#2-módulos-y-responsabilidades)
3. [Modelos de datos](#3-modelos-de-datos)
4. [Interfaces y contratos de API](#4-interfaces-y-contratos-de-api)
5. [Flujos de datos críticos](#5-flujos-de-datos-críticos)
6. [Manejo de errores](#6-manejo-de-errores)
7. [Consideraciones de seguridad y privacidad](#7-consideraciones-de-seguridad-y-privacidad)
8. [Correctness Properties](#8-correctness-properties)

---

## 1. Visión general de la arquitectura

El sistema de monetización se construye como un conjunto de servicios Express.js que extienden la infraestructura existente en `server/`. No se introducen runtimes nuevos ni tablas que dupliquen responsabilidades de `devices_unified`. Todo persiste en Supabase Postgres vía `pg` client directo + Zod para validación de schema.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  Next.js 14 (landing-next/)   ← UI de pricing, opt-in, wallet, marketplace │
└────────────────────┬────────────────────────────────────────────────────────┘
                     │ HTTPS, JWT de usuario (Supabase Auth)
                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  Express.js (server/, puerto 3002)                                          │
│                                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌────────────────┐ │
│  │Subscription  │  │ BYE Token    │  │ Data Economy │  │ NFT / Carbon   │ │
│  │Service       │  │ Service      │  │ Service      │  │ Service        │ │
│  │(existente+)  │  │(nuevo)       │  │(nuevo)       │  │(existente+)    │ │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────┬─────────┘ │
│         │                 │                  │                  │           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌────────────────┐ │
│  │White-Label   │  │ Public API   │  │ B2B Data     │  │ Revenue        │ │
│  │Service       │  │ Service      │  │ Marketplace  │  │ Service        │ │
│  │(existente+)  │  │(nuevo)       │  │(nuevo)       │  │(nuevo)         │ │
│  └──────────────┘  └──────────────┘  └──────────────┘  └────────────────┘ │
│                                                                             │
│  ── Servicios compartidos existentes ──────────────────────────────────── │
│  dunningService.ts  upsellService.ts  storageService.ts  apiKeys.js        │
│  nftMarketplaceService.ts  whiteLabel.ts  carbonCalculator.ts              │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               │ pg client + supabaseAdmin
                               ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│  Supabase Postgres                                                           │
│  devices_unified (canónica)  subscription_events  bye_token_transactions    │
│  data_consent_records  nft_achievements  carbon_savings_log                 │
│  data_contracts  data_access_audit  revenue_events  api_keys                │
│  white_label_configs (existente)  carbon_emission_factors  wellness_score_weights │
└──────────────────────────────────────────────────────────────────────────────┘
                               │
                               ▼ (solo si NEXT_PUBLIC_BLOCKCHAIN_ENABLED=true)
┌──────────────────────────────────────────────────────────────────────────────┐
│  Solana (mainnet prod / devnet staging)                                      │
│  SPL Token — Token Treasury  — NFT minting (Metaplex compatible)            │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Principios de diseño

- **Extensión, no reemplazo**: cada nuevo service sigue el patrón existente (`supabaseAdmin` + Zod + error explícito + `logger`).
- **Blockchain como feature flag**: `NEXT_PUBLIC_BLOCKCHAIN_ENABLED=true` activa las rutas on-chain; `false` opera en modo off-chain con Supabase como fuente de verdad.
- **Privacidad por diseño**: ningún path de código expone `user_id` o `device_id` en datos B2B o de seguros. La anonimización ocurre en la capa de servicio, antes de cualquier salida.
- **Un logger**: todos los servicios usan el `logger` de `server/services/logger.ts` (winston/pino). Sin `console.log` en producción.
- **Redis opcional**: los servicios que usan Redis (rate limiting, buffer hybrid) degradan gracefully si `REDIS_URL` no está configurado.

---

## 2. Módulos y responsabilidades

### 2.1 SubscriptionService (extensión de existente)

Extiende la lógica existente de pricing.ts, dunningService.ts y upsellService.ts.

**Responsabilidades nuevas:**

- Registrar eventos de ciclo de vida en `subscription_events`.
- Invocar `upsellService.detectUpsellOpportunities` cuando se detecta `device_limit_reached`.
- Calcular prorrateo en cambios de ciclo mensual ↔ anual.
- Disparar `dunningService.initializeDunningState` en cobros fallidos.

**Archivos a modificar/crear:**

- `server/services/subscriptionService.ts` (nuevo, extiende patrones de dunningService)
- `server/routes/subscriptions.ts` (nuevo)

```typescript
// server/services/subscriptionService.ts
import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';
import {
  FAMILY_PRICING,
  CORPORATE_TIERS,
  SCHOOL_PRICING,
  getCorporateTier,
} from '../config/pricing.js';

export const PlanTypeSchema = z.enum(['free', 'premium', 'family', 'enterprise', 'school']);
export type PlanType = z.infer<typeof PlanTypeSchema>;

export const BillingCycleSchema = z.enum(['monthly', 'annual']);

export interface SubscriptionEvent {
  subscription_id: string;
  user_id: string;
  event_type:
    | 'created'
    | 'upgraded'
    | 'downgraded'
    | 'cancelled'
    | 'renewed'
    | 'trial_started'
    | 'trial_expiring';
  plan_from?: PlanType;
  plan_to?: PlanType;
  reason?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

/**
 * Calcula el prorrateo al cambiar ciclo de facturación.
 * Invariante: el monto prorrateado nunca debe ser negativo.
 * Property 1 (ver §8): para cualquier (daysRemaining, monthlyUSD, annualUSD),
 * el prorrateo es determinista y no negativo.
 */
export function calculateProrating(
  daysRemainingInPeriod: number,
  currentCyclePrice: number,
  newCyclePrice: number,
  totalDaysInPeriod: number
): { credit: number; charge: number; net: number } {
  const dailyRate = currentCyclePrice / totalDaysInPeriod;
  const credit = Math.max(0, dailyRate * daysRemainingInPeriod);
  const charge = Math.max(0, newCyclePrice);
  const net = Math.max(0, charge - credit);
  return { credit: parseFloat(credit.toFixed(2)), charge, net: parseFloat(net.toFixed(2)) };
}

export async function checkDeviceLimit(
  userId: string,
  planType: PlanType
): Promise<{ allowed: boolean; currentCount: number; maxAllowed: number }> {
  const { count } = await supabaseAdmin
    .from('devices_unified')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId);

  const currentCount = count ?? 0;
  const maxAllowed =
    planType === 'free' ? FAMILY_PRICING.free.maxDevices : FAMILY_PRICING.premium.maxDevices;

  return { allowed: currentCount < maxAllowed, currentCount, maxAllowed };
}

export async function recordSubscriptionEvent(
  event: Omit<SubscriptionEvent, 'created_at'>
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('subscription_events')
    .insert({ ...event, created_at: new Date().toISOString() });

  if (error) {
    logger.error('[SubscriptionService] Failed to record event', { event, error });
    throw new Error(`subscription_events insert failed: ${error.message}`);
  }
}
```

### 2.2 BYETokenService (nuevo)

Gestiona la economía del token $BYE: consulta de saldo, transferencias desde el Treasury, staking, y alertas de saldo.

**Separación de responsabilidades:**

- `byeTokenService.ts` — lógica de negocio pura (cálculo de rewards, validación de elegibilidad, persistencia en `bye_token_transactions`).
- `solanaClient.ts` — wrapper de conexión Solana/SPL Token. Instanciado solo si `NEXT_PUBLIC_BLOCKCHAIN_ENABLED=true`.
- `stakingService.ts` — cálculo de rewards APY y gestión de períodos de staking.

```typescript
// server/services/byeTokenService.ts
import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

export const RewardReasonSchema = z.enum([
  'data_opt_in',
  'wellness_achievement',
  'staking_reward',
  'referral',
  'b2b_distribution',
]);

export const BYETransactionSchema = z.object({
  user_id: z.string().uuid(),
  amount_bye: z.number().positive(),
  reason: RewardReasonSchema,
  tx_hash: z.string().optional(), // null en off-chain mode
  reference_id: z.string().optional(), // achievement_id, package_id, etc.
  created_at: z.string().datetime(),
});

export type BYETransaction = z.infer<typeof BYETransactionSchema>;

/**
 * Calcula la recompensa en $BYE para una acción elegible.
 * Función pura — no efectúa operaciones de red.
 * Property 2 (§8): para cualquier RewardReason elegible, el amount calculado
 * debe ser > 0 y consistente con la tabla de reward_rates configurada.
 */
export function calculateRewardAmount(
  reason: z.infer<typeof RewardReasonSchema>,
  rewardRates: Record<string, number>
): number {
  const rate = rewardRates[reason];
  if (!rate || rate <= 0) {
    throw new Error(`No reward rate configured for reason: ${reason}`);
  }
  return rate;
}

/**
 * Calcula rewards de staking.
 * Property 3 (§8): para cualquier (stakedAmount, apy, daysElapsed >= 30),
 * reward = stakedAmount × (apy / 365) × daysElapsed, siempre >= 0.
 */
export function calculateStakingReward(
  stakedAmount: number,
  apyDecimal: number,
  daysElapsed: number
): number {
  if (daysElapsed < 30) return 0; // período mínimo no cumplido
  return Math.max(0, stakedAmount * (apyDecimal / 365) * daysElapsed);
}

export async function recordBYETransaction(
  transaction: Omit<BYETransaction, 'created_at'>
): Promise<string> {
  const payload = BYETransactionSchema.parse({
    ...transaction,
    created_at: new Date().toISOString(),
  });

  const { data, error } = await supabaseAdmin
    .from('bye_token_transactions')
    .insert(payload)
    .select('id')
    .single();

  if (error) {
    logger.error('[BYETokenService] Transaction insert failed', { error });
    throw new Error(`bye_token_transactions insert failed: ${error.message}`);
  }

  return data.id;
}

export async function getUserBYEBalance(userId: string): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from('bye_token_transactions')
    .select('amount_bye')
    .eq('user_id', userId);

  if (error) throw new Error(`Balance query failed: ${error.message}`);

  return (data || []).reduce((sum, row) => sum + (row.amount_bye ?? 0), 0);
}

export async function checkTreasuryBalance(
  minBalance: number,
  currentBalance: number
): Promise<void> {
  if (currentBalance < minBalance) {
    logger.error('[BYETokenService] Treasury balance below minimum threshold', {
      currentBalance,
      minBalance,
      level: 'critical',
    });
    throw new Error('TREASURY_BALANCE_CRITICAL');
  }
}
```

### 2.3 DataEconomyService (nuevo)

Gestiona el ciclo completo de opt-in/revocación, anonimización y distribución de rewards.

**Reglas de privacidad enforced en este servicio:**

- Ningún método retorna `user_id`, `device_id`, nombres ni emails.
- El método `buildDataPackage` filtra dispositivos con `storage_mode = 'local'` antes de agregar.
- La cohorte mínima es 100 usuarios opt-in activos; si no se alcanza, el package no se genera.

```typescript
// server/services/dataEconomyService.ts
import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

export const DataConsentSchema = z.object({
  user_id: z.string().uuid(),
  consented_at: z.string().datetime(),
  consent_version: z.string(),
  ip_address: z.string(),
  revoked_at: z.null(),
});

export const MIN_COHORT_SIZE = 100; // Invariante de privacidad

/**
 * Registra el consentimiento opt-in de un usuario.
 * Property 4 (§8): para cualquier opt-in activado, el registro debe tener
 * todos los campos requeridos y revoked_at == null.
 */
export async function recordDataConsent(input: {
  userId: string;
  consentVersion: string;
  ipAddress: string;
}): Promise<void> {
  const payload = DataConsentSchema.parse({
    user_id: input.userId,
    consented_at: new Date().toISOString(),
    consent_version: input.consentVersion,
    ip_address: input.ipAddress,
    revoked_at: null,
  });

  const { error } = await supabaseAdmin
    .from('data_consent_records')
    .upsert(payload, { onConflict: 'user_id' });

  if (error) throw new Error(`Consent insert failed: ${error.message}`);
}

export async function revokeDataConsent(userId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('data_consent_records')
    .update({ revoked_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('revoked_at', null);

  if (error) throw new Error(`Consent revocation failed: ${error.message}`);
  logger.info('[DataEconomy] Consent revoked', { userId });
}

/**
 * Verifica que un dispositivo es elegible para opt-in de datos.
 * Property 5 (§8): para cualquier device con storage_mode='local',
 * la elegibilidad debe ser false.
 */
export async function isDeviceEligibleForDataOptIn(deviceId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('devices_unified')
    .select('storage_mode')
    .eq('device_id', deviceId)
    .single();

  if (error || !data) return false;
  return data.storage_mode !== 'local';
}

/**
 * Calcula la distribución de $BYE para un Data Package vendido.
 * Función pura — Property 6 (§8): para cualquier (b2b_revenue, n_contributors),
 * la suma de rewards distribuidos <= 60% del ingreso neto.
 */
export function calculateDataRewardDistribution(
  b2bRevenueUSD: number,
  activeContributors: number
): { totalDistributed: number; perUserBYE: number; platformRetained: number } {
  if (activeContributors <= 0) {
    return { totalDistributed: 0, perUserBYE: 0, platformRetained: b2bRevenueUSD };
  }

  const totalDistributed = b2bRevenueUSD * 0.6;
  const perUserBYE = totalDistributed / activeContributors;
  const platformRetained = b2bRevenueUSD - totalDistributed;

  return {
    totalDistributed: parseFloat(totalDistributed.toFixed(4)),
    perUserBYE: parseFloat(perUserBYE.toFixed(6)),
    platformRetained: parseFloat(platformRetained.toFixed(4)),
  };
}

/**
 * Verifica que un Data Package no contiene identificadores individuales.
 * Usado en la capa de servicio antes de cualquier exposición externa.
 * Property 7 (§8): para cualquier DataPackage, no debe contener campos
 * user_id, device_id, email, nombre, ni IP individual.
 */
const FORBIDDEN_FIELDS = ['user_id', 'device_id', 'email', 'name', 'ip_address', 'exact_location'];

export function assertAnonymized(packageData: Record<string, unknown>): void {
  for (const field of FORBIDDEN_FIELDS) {
    if (field in packageData) {
      throw new Error(`DATA_ANONYMIZATION_VIOLATION: field "${field}" present in Data Package`);
    }
  }
}
```

### 2.4 CarbonService (extensión de existente)

Extiende `carbonCalculator.ts` y `carbonCredits.ts` con el ciclo completo: cálculo de ahorro, registro en `carbon_savings_log`, y conversión a Carbon NFT.

**Integración con Device Agent:**
En modo `storage_mode = 'local'`, el device agent envía solo agregados (`co2_grams_saved`, `kWh_saved`, `period_start`, `period_end`) sin telemetría cruda. El CarbonService acepta este formato en el heartbeat.

```typescript
// server/services/carbonService.ts  (extensión de carbonCalculator.ts)
import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';
import { calculateCarbonSaved, calculateEquivalents } from './carbonCalculator.js';
import crypto from 'crypto';

export const CarbonSavingsSchema = z.object({
  device_id: z.string(),
  co2_grams_saved: z.number().nonnegative(),
  kWh_saved: z.number().nonnegative(),
  period_start: z.string().datetime(),
  period_end: z.string().datetime(),
  verification_hash: z.string(),
});

export const CO2_LOG_THRESHOLD_GRAMS = 100; // mínimo para registrar
export const CO2_NFT_THRESHOLD_GRAMS = 1000; // mínimo para acuñar (1 kg)

/**
 * Genera el hash de verificación para un registro de ahorro.
 * Función pura y determinista.
 */
export function generateVerificationHash(
  deviceId: string,
  co2Grams: number,
  periodStart: string,
  periodEnd: string
): string {
  const payload = `${deviceId}:${co2Grams}:${periodStart}:${periodEnd}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

/**
 * Registra ahorro verificado cuando supera el threshold de 100g.
 * Property 8 (§8): para cualquier secuencia de savings donde la suma
 * acumulada supere CO2_LOG_THRESHOLD_GRAMS, se crea exactamente un registro.
 */
export async function recordVerifiedCarbonSavings(
  deviceId: string,
  co2GramsSaved: number,
  kWhSaved: number,
  periodStart: Date,
  periodEnd: Date
): Promise<void> {
  if (co2GramsSaved < CO2_LOG_THRESHOLD_GRAMS) return;

  const hash = generateVerificationHash(
    deviceId,
    co2GramsSaved,
    periodStart.toISOString(),
    periodEnd.toISOString()
  );

  const record = CarbonSavingsSchema.parse({
    device_id: deviceId,
    co2_grams_saved: co2GramsSaved,
    kWh_saved: kWhSaved,
    period_start: periodStart.toISOString(),
    period_end: periodEnd.toISOString(),
    verification_hash: hash,
  });

  const { error } = await supabaseAdmin.from('carbon_savings_log').insert(record);

  if (error) {
    logger.error('[CarbonService] Failed to record savings', { error });
    throw new Error(`carbon_savings_log insert failed: ${error.message}`);
  }
}

/**
 * Verifica elegibilidad para convertir savings a Carbon NFT.
 * Property 9 (§8): si co2_grams_total < CO2_NFT_THRESHOLD_GRAMS, retorna ineligible.
 */
export async function getCarbonNFTEligibility(
  userId: string,
  deviceId: string
): Promise<{ eligible: boolean; totalGrams: number; missingGrams: number }> {
  const { data, error } = await supabaseAdmin
    .from('carbon_savings_log')
    .select('co2_grams_saved')
    .eq('device_id', deviceId);

  if (error) throw new Error(`Eligibility query failed: ${error.message}`);

  const totalGrams = (data || []).reduce((sum, r) => sum + r.co2_grams_saved, 0);
  const eligible = totalGrams >= CO2_NFT_THRESHOLD_GRAMS;

  return {
    eligible,
    totalGrams,
    missingGrams: eligible ? 0 : CO2_NFT_THRESHOLD_GRAMS - totalGrams,
  };
}
```

### 2.5 B2BDataMarketplaceService (nuevo)

Gestiona contratos DPA, acceso a Data Packages y auditoría.

```typescript
// server/services/b2bDataMarketplaceService.ts
import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';
import { MIN_COHORT_SIZE, assertAnonymized } from './dataEconomyService.js';

export async function validateB2BAccess(orgId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('data_contracts')
    .select('status, dpa_signed_at')
    .eq('org_id', orgId)
    .single();

  if (error || !data) return false;
  return data.status === 'active' && data.dpa_signed_at !== null;
}

export async function recordDataAccess(params: {
  contractId: string;
  requesterOrgId: string;
  dataPackageId: string;
  rowsReturned: number;
}): Promise<void> {
  const { error } = await supabaseAdmin.from('data_access_audit').insert({
    ...params,
    accessed_at: new Date().toISOString(),
  });

  if (error) {
    logger.error('[B2BMarketplace] Audit record failed', { error });
    throw new Error(`data_access_audit insert failed: ${error.message}`);
  }
}

/**
 * Calcula el precio de un Data Package.
 * Property 10 (§8): para cualquier (cohort_size, granularity, data_type),
 * el precio debe ser > 0 y consistente con data_package_pricing.
 */
export function calculatePackagePrice(
  cohortSize: number,
  granularityMultiplier: number,
  dataTypeMultiplier: number,
  basePrice: number
): number {
  if (cohortSize < MIN_COHORT_SIZE) {
    throw new Error(`COHORT_TOO_SMALL: minimum ${MIN_COHORT_SIZE} users required`);
  }
  return Math.max(0, basePrice * cohortSize * granularityMultiplier * dataTypeMultiplier);
}
```

### 2.6 WellnessInsuranceService (nuevo)

```typescript
// server/services/wellnessInsuranceService.ts
import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import { MIN_COHORT_SIZE } from './dataEconomyService.js';

export const WellnessMetricsSchema = z.object({
  screenTimeRatio: z.number().min(0).max(2), // actual/baseline
  curfewAdherence: z.number().min(0).max(1), // 0–1
  appDiversityIndex: z.number().min(0).max(1),
  co2ReductionPct: z.number().min(0).max(1),
});

/**
 * Calcula el wellness score de una cohorte.
 * Función pura. Property 11 (§8): para cualquier vector de métricas válidas,
 * el score debe ser la suma ponderada de los factores configurados.
 */
export function calculateWellnessScore(
  metrics: z.infer<typeof WellnessMetricsSchema>,
  weights: { screenTime: number; curfew: number; appDiversity: number; co2: number }
): number {
  // Menor tiempo de pantalla = mejor score; inversión de la ratio
  const screenScore = Math.max(0, 1 - metrics.screenTimeRatio);

  const raw =
    screenScore * weights.screenTime +
    metrics.curfewAdherence * weights.curfew +
    metrics.appDiversityIndex * weights.appDiversity +
    metrics.co2ReductionPct * weights.co2;

  const totalWeight = weights.screenTime + weights.curfew + weights.appDiversity + weights.co2;
  return parseFloat((raw / totalWeight).toFixed(4));
}

export async function validateInsuranceAccess(orgId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('data_contracts')
    .select('status, dpa_signed_at, partner_type')
    .eq('org_id', orgId)
    .single();

  if (error || !data) return false;
  return (
    data.partner_type === 'insurance' && data.status === 'active' && data.dpa_signed_at !== null
  );
}
```

### 2.7 RevenueService (nuevo)

Consolida todos los vectores de ingreso y calcula métricas financieras.

```typescript
// server/services/revenueService.ts
import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

export const RevenueSourceSchema = z.enum([
  'subscription_family',
  'subscription_enterprise',
  'subscription_school',
  'nft_sale',
  'nft_marketplace_fee',
  'b2b_data_package',
  'carbon_credit',
  'white_label_license',
  'public_api_usage',
]);

export const RevenueEventSchema = z.object({
  source: RevenueSourceSchema,
  amount_usd: z.number().nonnegative(),
  amount_bye: z.number().nonnegative().optional(),
  currency: z.string().default('USD'),
  event_type: z.string(),
  reference_id: z.string(),
  created_at: z.string().datetime(),
});

export async function recordRevenueEvent(
  event: Omit<z.infer<typeof RevenueEventSchema>, 'created_at'>
): Promise<void> {
  const payload = RevenueEventSchema.parse({ ...event, created_at: new Date().toISOString() });
  const { error } = await supabaseAdmin.from('revenue_events').insert(payload);
  if (error) throw new Error(`revenue_events insert failed: ${error.message}`);
}

/**
 * Calcula MRR de suscripciones activas.
 * Property 12 (§8): para cualquier conjunto de suscripciones activas,
 * MRR == suma de montos mensuales vigentes.
 */
export function calculateMRR(activeSubscriptions: Array<{ monthly_amount_usd: number }>): number {
  return activeSubscriptions.reduce((sum, s) => sum + s.monthly_amount_usd, 0);
}

/**
 * Verifica si el MRR cayó más del 10% respecto al mes anterior.
 * Property 13 (§8): para cualquier (mrr_prev, mrr_curr),
 * si mrr_curr < mrr_prev * 0.9 → alerta; si no, silencio.
 */
export function checkMRRDeclineAlert(mrrPrev: number, mrrCurr: number): boolean {
  if (mrrPrev <= 0) return false;
  return mrrCurr < mrrPrev * 0.9;
}
```

### 2.8 PublicAPIService (extensión de apiKeys.js existente)

Extiende la lógica existente en `apiKeys.js` con rate limiting Redis y middleware de autorización por plan.

```typescript
// server/middleware/publicApiAuth.ts
import { Request, Response, NextFunction } from 'express';
import { validateApiKey } from '../services/apiKeys.js';
import logger from '../services/logger.js';

const ELIGIBLE_PLANS = ['enterprise', 'reseller', 'gov'];

export async function requireApiKey(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const apiKey = req.headers['x-api-key'] as string;

  if (!apiKey) {
    res.status(401).json({ error: 'MISSING_API_KEY' });
    return;
  }

  const validation = await validateApiKey(apiKey);

  if (!validation.valid) {
    res.status(401).json({ error: 'INVALID_API_KEY' });
    return;
  }

  if (!ELIGIBLE_PLANS.includes(validation.organization?.plan_tier)) {
    res.status(403).json({ error: 'PLAN_NOT_ELIGIBLE_FOR_PUBLIC_API' });
    return;
  }

  req.apiOrganization = validation.organization;
  next();
}
```

---

## 3. Modelos de datos

### 3.1 Tablas nuevas en Supabase

Todas las migraciones van en `supabase/migrations/`. Convención: `YYYYMMDDHHMMSS_<descripcion>.sql`.

#### `subscription_events`

```sql
CREATE TABLE subscription_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id TEXT NOT NULL,
  user_id         UUID NOT NULL REFERENCES auth.users(id),
  event_type      TEXT NOT NULL CHECK (event_type IN (
    'created','upgraded','downgraded','cancelled','renewed','trial_started','trial_expiring'
  )),
  plan_from       TEXT,
  plan_to         TEXT,
  reason          TEXT,
  metadata        JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX subscription_events_user_id_idx ON subscription_events(user_id);
CREATE INDEX subscription_events_created_at_idx ON subscription_events(created_at);
```

#### `bye_token_transactions`

```sql
CREATE TABLE bye_token_transactions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id),
  amount_bye   NUMERIC(18,6) NOT NULL,
  reason       TEXT NOT NULL CHECK (reason IN (
    'data_opt_in','wellness_achievement','staking_reward','referral','b2b_distribution'
  )),
  tx_hash      TEXT,           -- null en modo off-chain
  reference_id TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX bye_token_transactions_user_id_idx ON bye_token_transactions(user_id);
```

#### `staking_positions`

```sql
CREATE TABLE staking_positions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id),
  staked_amount  NUMERIC(18,6) NOT NULL CHECK (staked_amount > 0),
  apy_decimal    NUMERIC(6,4) NOT NULL,
  started_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_reward_at TIMESTAMPTZ,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT staking_min_period CHECK (
    last_reward_at IS NULL OR last_reward_at >= started_at + INTERVAL '30 days'
  )
);
```

#### `data_consent_records`

```sql
CREATE TABLE data_consent_records (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) UNIQUE,
  consented_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  consent_version  TEXT NOT NULL,
  ip_address       TEXT NOT NULL,
  revoked_at       TIMESTAMPTZ        -- null = activo
);
```

#### `nft_achievements`

```sql
CREATE TABLE nft_achievements (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_id          TEXT UNIQUE,
  user_id           UUID NOT NULL REFERENCES auth.users(id),
  achievement_type  TEXT NOT NULL CHECK (achievement_type IN (
    'curfew_streak','screen_time_reduction','content_compliance_streak','wellness_challenge'
  )),
  verified_data_hash TEXT NOT NULL,
  minted_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  on_chain_tx       TEXT,             -- null si BLOCKCHAIN_ENABLED=false
  is_listed         BOOLEAN DEFAULT false,
  listing_price_bye NUMERIC(18,6),
  is_retired        BOOLEAN DEFAULT false
);
CREATE INDEX nft_achievements_user_id_idx ON nft_achievements(user_id);
```

#### `carbon_savings_log`

```sql
CREATE TABLE carbon_savings_log (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id         TEXT NOT NULL,
  co2_grams_saved   NUMERIC(12,4) NOT NULL CHECK (co2_grams_saved >= 0),
  kWh_saved         NUMERIC(12,6) NOT NULL CHECK (kWh_saved >= 0),
  period_start      TIMESTAMPTZ NOT NULL,
  period_end        TIMESTAMPTZ NOT NULL,
  verification_hash TEXT NOT NULL UNIQUE,
  used_for_nft      BOOLEAN DEFAULT false,
  CONSTRAINT carbon_period_order CHECK (period_end > period_start)
);
CREATE INDEX carbon_savings_log_device_id_idx ON carbon_savings_log(device_id);
```

#### `carbon_emission_factors`

```sql
CREATE TABLE carbon_emission_factors (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  region_code TEXT NOT NULL UNIQUE, -- ISO 3166-1 alpha-2 o 'DEFAULT'
  kg_per_kWh  NUMERIC(8,6) NOT NULL CHECK (kg_per_kWh > 0),
  source      TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO carbon_emission_factors (region_code, kg_per_kWh, source)
VALUES ('DEFAULT', 0.233, 'IEA World Average 2023');
```

#### `data_contracts`

```sql
CREATE TABLE data_contracts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID NOT NULL REFERENCES organizations(id),
  partner_type    TEXT NOT NULL CHECK (partner_type IN ('b2b', 'research', 'insurance', 'gov')),
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended','terminated')),
  dpa_signed_at   TIMESTAMPTZ,
  contract_start  TIMESTAMPTZ,
  contract_end    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### `data_access_audit`

```sql
CREATE TABLE data_access_audit (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id     UUID NOT NULL REFERENCES data_contracts(id),
  requester_org_id UUID NOT NULL,
  data_package_id TEXT NOT NULL,
  accessed_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  rows_returned   INTEGER NOT NULL CHECK (rows_returned >= 0)
);
CREATE INDEX data_access_audit_contract_idx ON data_access_audit(contract_id);
CREATE INDEX data_access_audit_accessed_at_idx ON data_access_audit(accessed_at);
```

#### `revenue_events`

```sql
CREATE TABLE revenue_events (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source       TEXT NOT NULL,
  amount_usd   NUMERIC(12,2) NOT NULL CHECK (amount_usd >= 0),
  amount_bye   NUMERIC(18,6),
  currency     TEXT NOT NULL DEFAULT 'USD',
  event_type   TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX revenue_events_source_idx ON revenue_events(source);
CREATE INDEX revenue_events_created_at_idx ON revenue_events(created_at);
```

#### `wellness_score_weights`

```sql
CREATE TABLE wellness_score_weights (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  screen_time    NUMERIC(4,2) NOT NULL DEFAULT 0.35,
  curfew         NUMERIC(4,2) NOT NULL DEFAULT 0.30,
  app_diversity  NUMERIC(4,2) NOT NULL DEFAULT 0.20,
  co2_reduction  NUMERIC(4,2) NOT NULL DEFAULT 0.15,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT weights_sum_one CHECK (
    ABS((screen_time + curfew + app_diversity + co2_reduction) - 1.0) < 0.001
  )
);
```

### 3.2 Tablas existentes (sin cambios estructurales)

| Tabla                 | Estado                | Uso en este spec                         |
| --------------------- | --------------------- | ---------------------------------------- |
| `devices_unified`     | canónica, sin cambios | `storage_mode`, `user_id`, `device_type` |
| `white_label_configs` | existente             | tenant branding, `maxSeats`              |
| `api_keys`            | existente             | validación Public API                    |
| `organizations`       | existente             | plan_tier, owner_id                      |

### 3.3 Política RLS

Todas las tablas nuevas heredan la política de aislamiento por `user_id` o `org_id`. Ejemplos:

```sql
-- bye_token_transactions: usuario solo ve sus propias transacciones
ALTER TABLE bye_token_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_own_transactions" ON bye_token_transactions
  FOR ALL USING (auth.uid() = user_id);

-- data_access_audit: solo admins y el contratante pueden leer
ALTER TABLE data_access_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contract_owner_audit" ON data_access_audit
  FOR SELECT USING (
    requester_org_id IN (
      SELECT id FROM organizations WHERE owner_id = auth.uid()
    )
  );
```

---

## 4. Interfaces y contratos de API

### 4.1 Nuevos endpoints Express

Todos montan en `server/index.ts` bajo `/api/v1/`. Patrón: `router.use(requireAuth)` antes de las rutas protegidas.

| Método   | Ruta                               | Auth                            | Servicio                          | Req #   |
| -------- | ---------------------------------- | ------------------------------- | --------------------------------- | ------- |
| `GET`    | `/api/v1/tokens/balance`           | JWT usuario                     | BYETokenService                   | 3.6     |
| `POST`   | `/api/v1/tokens/stake`             | JWT usuario                     | StakingService                    | 3.4     |
| `POST`   | `/api/v1/data-consent/opt-in`      | JWT usuario                     | DataEconomyService                | 4.2     |
| `DELETE` | `/api/v1/data-consent/opt-out`     | JWT usuario                     | DataEconomyService                | 4.3     |
| `GET`    | `/api/v1/nft/my-achievements`      | JWT usuario                     | NFTMarketplaceService             | 5.5     |
| `POST`   | `/api/v1/nft/mint`                 | JWT usuario                     | NFTMarketplaceService (existente) | 5.1–5.2 |
| `GET`    | `/api/v1/carbon/report`            | JWT usuario                     | CarbonService                     | 6.3     |
| `POST`   | `/api/v1/nft/:tokenId/retire`      | JWT usuario                     | CarbonService                     | 6.5     |
| `GET`    | `/api/v1/insurance/wellness-score` | API key, partner_type=insurance | WellnessInsuranceService          | 10.1    |
| `GET`    | `/api/v1/admin/revenue/metrics`    | JWT admin                       | RevenueService                    | 11.2    |
| `GET`    | `/api/v1/public/docs`              | ninguna                         | OpenAPI schema                    | 9.4     |

### 4.2 Contratos de respuesta Zod

```typescript
// Respuesta de /api/v1/tokens/balance
export const TokenBalanceResponseSchema = z.object({
  balance_bye: z.number().nonnegative(),
  staked_bye: z.number().nonnegative(),
  available_bye: z.number().nonnegative(),
  last_transaction_at: z.string().datetime().optional(),
});

// Respuesta de /api/v1/carbon/report
export const CarbonReportResponseSchema = z.object({
  device_id: z.string(),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  co2_saved_kg: z.number().nonnegative(),
  kWh_saved: z.number().nonnegative(),
  baseline_comparison_pct: z.number(),
  equivalents: z.object({
    tree_days: z.number(),
    km_not_driven: z.number(),
  }),
});

// Respuesta de /api/v1/insurance/wellness-score
export const WellnessScoreResponseSchema = z.object({
  cohort_id: z.string(),
  cohort_size: z.number().int().min(100),
  wellness_score: z.number().min(0).max(1),
  calculated_at: z.string().datetime(),
  // Sin user_id, device_id ni identificadores individuales
});

// Respuesta de /api/v1/admin/revenue/metrics
export const RevenueMetricsResponseSchema = z.object({
  mrr_usd: z.number().nonnegative(),
  arr_usd: z.number().nonnegative(),
  churn_rate: z.number().min(0).max(1),
  arpu_by_segment: z.record(z.number().nonnegative()),
  period: z.object({ from: z.string().datetime(), to: z.string().datetime() }),
});
```

### 4.3 Rate limiting en Public API

Middleware Redis-backed. Degrada a allow-all si Redis no está disponible (con warning en logger).

```typescript
// server/middleware/rateLimiter.ts
import { Request, Response, NextFunction } from 'express';
import logger from '../services/logger.js';

const WINDOW_SECONDS = 3600; // 1 hora
const MAX_REQUESTS = 1000;

export function createApiKeyRateLimiter(redisClient?: any) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!redisClient) {
      logger.warn('[RateLimiter] Redis not available, skipping rate limit');
      next();
      return;
    }

    const key = `ratelimit:apikey:${req.apiOrganization?.id}`;
    const count = await redisClient.incr(key);

    if (count === 1) {
      await redisClient.expire(key, WINDOW_SECONDS);
    }

    if (count > MAX_REQUESTS) {
      const ttl = await redisClient.ttl(key);
      res.setHeader('Retry-After', ttl.toString());
      res.status(429).json({ error: 'RATE_LIMIT_EXCEEDED', retryAfterSeconds: ttl });
      return;
    }

    res.setHeader('X-RateLimit-Remaining', Math.max(0, MAX_REQUESTS - count).toString());
    next();
  };
}
```

---

## 5. Flujos de datos críticos

### 5.1 Flujo de opt-in de datos y distribución de rewards

```
Usuario activa opt-in (UI)
    │
    ▼
POST /api/v1/data-consent/opt-in
    │
    ├─→ Validar JWT de usuario
    ├─→ Verificar que dispositivo(s) tienen storage_mode != 'local'
    ├─→ Registrar en data_consent_records (consented_at, consent_version, ip_address)
    └─→ Emitir reward inicial en $BYE vía byeTokenService.recordBYETransaction

[Ciclo mensual]
    │
    ▼
Job de liquidación (cron/scheduler externo)
    │
    ├─→ Agregar datos opt-in activos → Data Package (sin user_id ni device_id)
    ├─→ Verificar cohort size >= 100
    ├─→ Calcular precio del package (b2bDataMarketplaceService.calculatePackagePrice)
    ├─→ Procesar pago B2B
    ├─→ Calcular distribución: 60% ingresos netos / n_contributors
    └─→ Acreditar $BYE a cada usuario opt-in activo via byeTokenService
```

### 5.2 Flujo de acuñación de NFT de Logro

```
Device Agent reporta métrica verificada (heartbeat)
    │
    ▼
POST /devices/heartbeat (existente)
    │
    ├─→ Detectar achievement threshold cumplido
    ├─→ Verificar elegibilidad: plan del usuario, nft_count actual
    │
    ├─ [BLOCKCHAIN_ENABLED=true] ────────────────────────────────────────────┐
    │   ├─→ Firmar tx con SOLANA_TREASURY_ADDRESS                           │
    │   ├─→ Enviar a Solana devnet/mainnet                                  │
    │   ├─→ Esperar confirmación (tx_hash)                                  │
    │   └─→ Insertar en nft_achievements (on_chain_tx = tx_hash)           │
    │                                                                        │
    └─ [BLOCKCHAIN_ENABLED=false] ─────────────────────────────────────────┘
        ├─→ Generar UUID como token_id
        ├─→ Insertar en nft_achievements (on_chain_tx = null)
        └─→ (opcional) Generar certificado PDF firmado
```

### 5.3 Flujo de acceso a Data Package B2B

```
Org B2B autenticada con API key solicita Data Package
    │
    ▼
GET /api/v1/public/data-packages/:packageId
    │
    ├─→ requireApiKey middleware (plan check: enterprise/reseller/gov)
    ├─→ validateB2BAccess(orgId) → verifica data_contracts (status=active, dpa_signed_at NOT NULL)
    │   └─ Si falla → HTTP 403
    │
    ├─→ Obtener Data Package (solo usuarios con consent activo, storage_mode != local)
    ├─→ assertAnonymized(packageData) → verifica ausencia de identificadores individuales
    ├─→ Verificar cohort size >= 100 → si no alcanza, retornar error COHORT_TOO_SMALL
    │
    ├─→ recordDataAccess(contract_id, requester_org_id, package_id, rows_returned)
    └─→ Retornar Data Package anonimizado
```

---

## 6. Manejo de errores

Todos los servicios nuevos usan el mismo patrón del repo: errores explícitos con código string + mensaje, sin stack traces expuestos al cliente.

```typescript
// Códigos de error canónicos para monetización
export const MonetizationErrors = {
  // Suscripciones
  DEVICE_LIMIT_REACHED: 'DEVICE_LIMIT_REACHED',
  SUBSCRIPTION_NOT_FOUND: 'SUBSCRIPTION_NOT_FOUND',

  // Tokens
  TREASURY_BALANCE_CRITICAL: 'TREASURY_BALANCE_CRITICAL',
  INSUFFICIENT_BYE_BALANCE: 'INSUFFICIENT_BYE_BALANCE',
  STAKING_PERIOD_NOT_MET: 'STAKING_PERIOD_NOT_MET',

  // Data Economy
  CONSENT_NOT_ACTIVE: 'CONSENT_NOT_ACTIVE',
  DEVICE_LOCAL_MODE_INELIGIBLE: 'DEVICE_LOCAL_MODE_INELIGIBLE',
  DATA_ANONYMIZATION_VIOLATION: 'DATA_ANONYMIZATION_VIOLATION',
  COHORT_TOO_SMALL: 'COHORT_TOO_SMALL',

  // NFT / Carbon
  NFT_PLAN_LIMIT_REACHED: 'NFT_PLAN_LIMIT_REACHED',
  CO2_THRESHOLD_NOT_MET: 'CO2_THRESHOLD_NOT_MET',
  NFT_NOT_FOUND: 'NFT_NOT_FOUND',
  NFT_ALREADY_RETIRED: 'NFT_ALREADY_RETIRED',

  // B2B / Insurance
  DPA_NOT_ACTIVE: 'DPA_NOT_ACTIVE',
  PARTNER_TYPE_MISMATCH: 'PARTNER_TYPE_MISMATCH',
  INDIVIDUAL_DATA_FORBIDDEN: 'INDIVIDUAL_DATA_FORBIDDEN',

  // API Pública
  MISSING_API_KEY: 'MISSING_API_KEY',
  INVALID_API_KEY: 'INVALID_API_KEY',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  PLAN_NOT_ELIGIBLE_FOR_PUBLIC_API: 'PLAN_NOT_ELIGIBLE_FOR_PUBLIC_API',

  // Revenue
  MRR_DECLINE_ALERT: 'MRR_DECLINE_ALERT',
} as const;
```

**Patrón en rutas Express:**

```typescript
router.post(
  '/data-consent/opt-in',
  requireAuth,
  asyncHandler(async (req, res) => {
    const eligible = await isDeviceEligibleForDataOptIn(req.body.device_id);
    if (!eligible) {
      return res.status(400).json({
        error: MonetizationErrors.DEVICE_LOCAL_MODE_INELIGIBLE,
        message: 'Devices in local storage mode are not eligible for data opt-in.',
      });
    }
    // ... continúa
  })
);
```

---

## 7. Consideraciones de seguridad y privacidad

### 7.1 Anonimización

- `assertAnonymized()` se llama en **todos** los métodos que construyen o retornan Data Packages, antes del return al cliente.
- Los campos `user_id`, `device_id`, `email`, `name`, `ip_address`, `exact_location` están explícitamente prohibidos en cualquier salida B2B o de seguros.
- La función lanza error hard si detecta violación; no silencia ni parchea.

### 7.2 Secretos y env vars nuevos

Variables que deben agregarse a `.env.example`:

```bash
# Blockchain / Token
SOLANA_TREASURY_ADDRESS=         # Billetera treasury de distribución $BYE
SOLANA_RPC_URL=                  # https://api.devnet.solana.com (staging)
SOLANA_TREASURY_MIN_BALANCE=     # Umbral en lamports para alerta crítica
NEXT_PUBLIC_BLOCKCHAIN_ENABLED=  # true | false

# Revenue / Admin
ADMIN_ALERT_EMAIL=               # Email para alertas de MRR decline

# Wellness insurance
# Reutiliza DATA_CONTRACTS_TABLE ya existente, no requiere nueva var
```

Ningún secreto se hardcodea en código. Todas las referencias son a `process.env.VAR_NAME`.

### 7.3 RLS y aislamiento de tenants

- Todas las tablas nuevas tienen RLS habilitado.
- El patrón `auth.uid() = user_id` para tablas de usuario.
- El patrón `requester_org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid())` para tablas de auditoría B2B.
- El White-Label Service ya implementa aislamiento por `organization_id` — no se modifica ese contrato.

### 7.4 Validación de inputs

Todos los endpoints usan Zod para validar el body antes de procesar. Si `ZodError`, se retorna HTTP 400 con los campos inválidos (sin stack trace).

---

## 8. Correctness Properties

_Una propiedad es una característica o comportamiento que debe ser verdadero en todas las ejecuciones válidas del sistema — esencialmente, una afirmación formal sobre lo que el sistema debe hacer. Las propiedades sirven de puente entre especificaciones legibles por humanos y garantías de corrección verificables automáticamente._

---

### Property 1: Prorrateo no genera cobro negativo ni doble

_Para cualquier_ combinación de `(daysRemainingInPeriod, currentCyclePrice, newCyclePrice, totalDaysInPeriod)` con valores no negativos, el resultado de `calculateProrating` debe tener `credit >= 0`, `charge >= 0`, y `net >= 0`. El `net` nunca debe superar `newCyclePrice`.

**Validates: Requirements 1.5**

---

### Property 2: Límite de dispositivos se aplica para todos los usuarios en plan free

_Para cualquier_ usuario con plan `free` y `device_count >= FAMILY_PRICING.free.maxDevices`, el intento de registrar un dispositivo adicional debe retornar HTTP 402 con código `DEVICE_LIMIT_REACHED`.

**Validates: Requirements 1.2**

---

### Property 3: Notificación de trial se dispara para todos los días ≤ 3

_Para cualquier_ suscripción en trial con `days_remaining` en el rango `[0, 3]`, la función de evaluación de notificación debe indicar que debe enviarse; para `days_remaining > 3`, no debe dispararse.

**Validates: Requirements 1.3**

---

### Property 4: Tier corporativo asignado cubre todos los rangos de seats

_Para cualquier_ entero positivo de `seat_count`, la función `getCorporateTier(seat_count)` debe retornar exactamente el tier cuyo rango `[minSeats, maxSeats]` contiene ese valor, sin retornar `undefined` ni un tier incorrecto.

**Validates: Requirements 2.1, 2.2**

---

### Property 5: SSO habilitado para todos los tenants con plan enterprise o school

_Para cualquier_ configuración de tenant cuyo `plan_tier` sea `enterprise` o `school`, el campo `features.enterpriseSso` en `white_label_configs` debe ser `true`.

**Validates: Requirements 2.4**

---

### Property 6: Recompensa $BYE positiva para toda acción elegible

_Para cualquier_ `RewardReason` definido en el enum, la función `calculateRewardAmount(reason, rewardRates)` debe retornar un número estrictamente positivo cuando `rewardRates[reason] > 0`, y lanzar error explícito cuando la tasa no esté configurada.

**Validates: Requirements 3.2**

---

### Property 7: Staking reward proporcional al monto y al tiempo

_Para cualquier_ `(stakedAmount > 0, apyDecimal > 0, daysElapsed >= 30)`, el reward calculado por `calculateStakingReward` debe ser proporcional al monto y al tiempo: `reward = stakedAmount × (apyDecimal / 365) × daysElapsed`. Para `daysElapsed < 30`, el reward debe ser exactamente 0.

**Validates: Requirements 3.4**

---

### Property 8: Registro de consentimiento siempre tiene campos completos y revoked_at nulo

_Para cualquier_ usuario que active el opt-in de datos, el registro en `data_consent_records` debe contener `user_id`, `consented_at`, `consent_version`, `ip_address`, y `revoked_at == null`.

**Validates: Requirements 4.2**

---

### Property 9: Dispositivos en storage_mode local son inelegibles para opt-in

_Para cualquier_ dispositivo cuyo campo `storage_mode` en `devices_unified` sea `local`, la función `isDeviceEligibleForDataOptIn` debe retornar `false`.

**Validates: Requirements 4.6**

---

### Property 10: Distribución de rewards no supera el 60% del ingreso B2B

_Para cualquier_ `(b2b_revenue_usd >= 0, active_contributors > 0)`, la función `calculateDataRewardDistribution` debe retornar un `totalDistributed` que sea exactamente el 60% del ingreso, con `platformRetained = b2b_revenue * 0.4`, y la suma `totalDistributed + platformRetained` debe ser igual a `b2b_revenue_usd`.

**Validates: Requirements 4.5, 7.5**

---

### Property 11: Todo Data Package generado está libre de identificadores individuales

_Para cualquier_ Data Package construido por el sistema y procesado por `assertAnonymized`, los campos `user_id`, `device_id`, `email`, `name`, `ip_address` y `exact_location` deben estar ausentes. Si alguno está presente, la función debe lanzar error con código `DATA_ANONYMIZATION_VIOLATION`.

**Validates: Requirements 4.4, 7.1, 10.1**

---

### Property 12: Cohorte mínima de 100 usuarios se aplica a todos los Data Packages

_Para cualquier_ solicitud de Data Package donde el número de usuarios opt-in activos en la cohorte sea inferior a `MIN_COHORT_SIZE` (100), la función `calculatePackagePrice` debe lanzar error con código `COHORT_TOO_SMALL` y el package no debe ser generado.

**Validates: Requirements 7.1**

---

### Property 13: Acceso B2B solo con contrato DPA activo

_Para cualquier_ organización con `data_contracts.status != 'active'` o `dpa_signed_at IS NULL`, la función `validateB2BAccess` debe retornar `false`, y el endpoint debe responder HTTP 403.

**Validates: Requirements 7.2, 10.1**

---

### Property 14: Auditoría completa en data_access_audit para todo acceso a Data Package

_Para cualquier_ acceso exitoso a un Data Package, debe existir exactamente un registro en `data_access_audit` con `contract_id`, `requester_org_id`, `data_package_id`, `accessed_at`, y `rows_returned >= 0`.

**Validates: Requirements 7.3**

---

### Property 15: Precio de Data Package siempre positivo para parámetros válidos

_Para cualquier_ `(cohort_size >= 100, granularity_multiplier > 0, data_type_multiplier > 0, base_price > 0)`, el precio calculado por `calculatePackagePrice` debe ser estrictamente positivo.

**Validates: Requirements 7.4**

---

### Property 16: Tenant white-label resuelve al config correcto por dominio

_Para cualquier_ dominio registrado en `white_label_configs`, la función `getWhiteLabelConfigByDomain(domain)` debe retornar únicamente la configuración de ese tenant, nunca datos de otro tenant. Para dominios no registrados, debe retornar `null`.

**Validates: Requirements 8.2**

---

### Property 17: Límite de maxSeats se aplica a todos los registros nuevos en el tenant

_Para cualquier_ tenant con `current_seat_count >= max_seats`, el intento de registrar un nuevo usuario en ese tenant debe retornar HTTP 403. Para tenants con cuota disponible, el registro debe proceder.

**Validates: Requirements 8.3**

---

### Property 18: Tenant inactivo no expone datos de configuración interna

_Para cualquier_ tenant con `is_active = false`, todas las peticiones a su dominio deben recibir una respuesta de servicio no disponible, sin incluir en la respuesta campos de `white_label_configs` como `features`, `customCss`, `supportEmail` u otros datos internos.

**Validates: Requirements 8.5**

---

### Property 19: Acceso a Public API denegado para planes no elegibles

_Para cualquier_ API key cuya organización tenga un `plan_tier` distinto de `enterprise`, `reseller` o `gov`, el middleware `requireApiKey` debe retornar HTTP 403. Para claves inválidas o inexistentes, debe retornar HTTP 401.

**Validates: Requirements 9.1**

---

### Property 20: Aislamiento de datos entre organizaciones en Public API

_Para cualquier_ organización `A` autenticada con su API key, los endpoints de la Public API no deben retornar dispositivos, telemetría ni métricas pertenecientes a otra organización `B`.

**Validates: Requirements 9.2**

---

### Property 21: Rate limiting retorna 429 con Retry-After para toda request que supere el límite

_Para cualquier_ API key que haya alcanzado el límite de 1000 requests en la ventana de 3600 segundos, la siguiente request debe retornar HTTP 429 con el header `Retry-After` indicando el número de segundos hasta el reset.

**Validates: Requirements 9.3**

---

### Property 22: API key revocada rechazada en la siguiente validación sin reinicio

_Para cualquier_ API key revocada (`is_active = false` en `api_keys`), la función `validateApiKey` debe retornar `{ valid: false }` en la siguiente llamada, sin requerir reinicio del servidor.

**Validates: Requirements 9.5**

---

### Property 23: Wellness score es suma ponderada correcta

_Para cualquier_ vector de métricas `(screenTimeRatio, curfewAdherence, appDiversityIndex, co2ReductionPct)` en sus rangos válidos y pesos que sumen 1.0, la función `calculateWellnessScore` debe retornar un valor en `[0, 1]` igual a la suma ponderada normalizada de los componentes.

**Validates: Requirements 10.2**

---

### Property 24: Solicitud de datos individuales a insurance endpoint retorna 403 para toda organización

_Para cualquier_ request al endpoint de wellness score que incluya un `user_id` o `device_id` individual (en lugar de parámetros de cohorte), el sistema debe rechazarla con HTTP 403 y registrar el intento en `data_access_audit`.

**Validates: Requirements 10.3**

---

### Property 25: MRR calculado es la suma exacta de los montos mensuales activos

_Para cualquier_ conjunto de suscripciones activas con sus montos mensuales, la función `calculateMRR` debe retornar exactamente la suma aritmética de todos los `monthly_amount_usd` en ese conjunto, y `ARR = MRR * 12`.

**Validates: Requirements 11.2**

---

### Property 26: Alerta de MRR se dispara únicamente cuando la caída supera el 10%

_Para cualquier_ par `(mrr_prev, mrr_curr)`, la función `checkMRRDeclineAlert` debe retornar `true` si y solo si `mrr_curr < mrr_prev * 0.9`. Para cualquier caso donde `mrr_curr >= mrr_prev * 0.9` o `mrr_prev <= 0`, debe retornar `false`.

**Validates: Requirements 11.3**

---

### Property 27: Todo ingreso de cualquier vector genera un registro en revenue_events

_Para cualquier_ evento de ingreso procesado (suscripción, venta NFT, Data Package B2B, comisión marketplace), la función `recordRevenueEvent` debe insertar exactamente un registro en `revenue_events` con los campos `source`, `amount_usd`, `currency`, `event_type`, `reference_id`, y `created_at`.

**Validates: Requirements 11.1**
