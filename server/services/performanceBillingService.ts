/**
 * Performance Billing Service
 * ────────────────────────────
 * Supports pay-per-kWh/ton CO2 billing models for Casino, Government, Retail segments
 *
 * Responsabilidades:
 *  - Calcular facturas basadas en ahorro de energía/CO2
 *  - Establecer baseline de consumo/emisiones
 *  - Track mediciones periódicas
 *  - Generar invoices con breakdown de costos
 *
 * Invariantes:
 *  - Cliente siempre ahorra más de lo que paga (ROI > 0)
 *  - Savings = baseline - current (si negative, no savings)
 *  - Performance fee = savings * per_unit_usd
 *  - Total bill = monthly_base + performance_fee
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';
import { PERFORMANCE_PRICING, type PerformanceSegment } from '../config/pricingMultiModel.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Schema & Types
// ═══════════════════════════════════════════════════════════════════════════════

export const PerformanceContractSchema = z.object({
  id: z.string().uuid(),
  customer_id: z.string().uuid(),
  organization_id: z.string().uuid().nullable(),
  segment: z.enum(['casino', 'government', 'retail']),
  setup_fee_usd: z.number().nonnegative(),
  monthly_base_usd: z.number().nonnegative(),
  per_unit_usd: z.number().nonnegative(),
  unit_type: z.enum(['kwh', 'ton_co2']),
  baseline_value: z.number().nullable(),
  current_value: z.number().nullable(),
  minimum_savings_pct: z.number().nonnegative(),
  status: z.enum(['pending', 'active', 'suspended', 'completed', 'cancelled']),
  contract_start: z.string().datetime(),
  contract_end: z.string().datetime().nullable(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export type PerformanceContract = z.infer<typeof PerformanceContractSchema>;

export const PerformanceMeasurementSchema = z.object({
  id: z.string().uuid(),
  contract_id: z.string().uuid(),
  measurement_date: z.string().date(),
  measurement_value: z.number(),
  baseline_value: z.number(),
  savings_value: z.number(),
  calculated_at: z.string().datetime(),
  notes: z.string().nullable(),
  created_at: z.string().datetime(),
});

export type PerformanceMeasurement = z.infer<typeof PerformanceMeasurementSchema>;

export const CreateContractSchema = z.object({
  customer_id: z.string().uuid(),
  organization_id: z.string().uuid().optional(),
  segment: z.enum(['casino', 'government', 'retail']),
  baseline_value: z.number().nonnegative(),
  contract_start: z.string().datetime(),
  contract_end: z.string().datetime().optional(),
});

export type CreateContractInput = z.infer<typeof CreateContractSchema>;

export const CreateMeasurementSchema = z.object({
  contract_id: z.string().uuid(),
  measurement_date: z.string().date(),
  measurement_value: z.number().nonnegative(),
  notes: z.string().optional(),
});

export type CreateMeasurementInput = z.infer<typeof CreateMeasurementSchema>;

export const BillCalculationSchema = z.object({
  contract_id: z.string().uuid(),
  period_start: z.string().date(),
  period_end: z.string().date(),
  setup_fee_applied: z.boolean().default(false),
});

export type BillCalculationInput = z.infer<typeof BillCalculationSchema>;

export const BillResultSchema = z.object({
  contract_id: z.string().uuid(),
  period_start: z.string().date(),
  period_end: z.string().date(),
  setup_fee: z.number().nonnegative(),
  monthly_base: z.number().nonnegative(),
  total_savings: z.number(),
  total_savings_units: z.number(), // kWh or ton CO2
  performance_fee: z.number().nonnegative(),
  total_bill: z.number().nonnegative(),
  client_roi_pct: z.number(),
  measurement_count: z.number().nonnegative(),
  calculated_at: z.string().datetime(),
});

export type BillResult = z.infer<typeof BillResultSchema>;

// ═══════════════════════════════════════════════════════════════════════════════
// Pure Functions - Cálculos
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula savings dado baseline y current value
 *
 * Invariant: Savings = baseline - current (si negative, return 0)
 */
export function calculateSavings(baseline: number, current: number): number {
  const savings = baseline - current;
  return Math.max(0, savings);
}

/**
 * Calcula performance fee basado en savings
 *
 * Invariant: Performance fee = savings * per_unit_usd
 */
export function calculatePerformanceFee(savings: number, perUnitUSD: number): number {
  return savings * perUnitUSD;
}

/**
 * Calcula ROI del cliente
 *
 * Invariant: ROI = (client_savings - total_bill) / total_bill * 100
 * Si client_savings es 0, ROI es 0
 */
export function calculateClientROI(
  clientSavingsUSD: number,
  totalBillUSD: number
): number {
  if (totalBillUSD === 0) return 0;
  const roi = ((clientSavingsUSD - totalBillUSD) / totalBillUSD) * 100;
  return Math.round(roi * 100) / 100;
}

/**
 * Valida que el contrato cumpla con el mínimo de ahorro garantizado
 *
 * Invariant: Si savings_pct < minimum_savings_pct, return false
 */
export function validateMinimumSavings(
  baseline: number,
  current: number,
  minimumSavingsPct: number
): boolean {
  const savings = calculateSavings(baseline, current);
  const savingsPct = baseline > 0 ? (savings / baseline) * 100 : 0;
  return savingsPct >= minimumSavingsPct;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions - Contract Management
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Crea un nuevo contrato performance-based
 */
export async function createPerformanceContract(
  input: CreateContractInput
): Promise<PerformanceContract> {
  const validated = CreateContractSchema.parse(input);

  // Obtener pricing config del segmento
  const pricing = PERFORMANCE_PRICING[validated.segment as PerformanceSegment];
  if (!pricing) {
    throw new Error(`No pricing configuration found for segment: ${validated.segment}`);
  }

  const { data, error } = await supabaseAdmin
    .from('performance_based_contracts')
    .insert({
      customer_id: validated.customer_id,
      organization_id: validated.organization_id || null,
      segment: validated.segment,
      setup_fee_usd: pricing.setupFeeUSD,
      monthly_base_usd: pricing.monthlyBaseUSD,
      per_unit_usd: pricing.perUnitUSD,
      unit_type: pricing.unitType,
      baseline_value: validated.baseline_value,
      contract_start: validated.contract_start,
      contract_end: validated.contract_end || null,
      status: 'pending',
    })
    .select()
    .single();

  if (error) {
    logger.error('[PerformanceBillingService] Failed to create contract', error, { input });
    throw new Error(`Failed to create performance contract: ${error.message}`);
  }

  logger.info('[PerformanceBillingService] Performance contract created', {
    contractId: data.id,
    segment: validated.segment,
    customerId: validated.customer_id,
  });

  return PerformanceContractSchema.parse(data);
}

/**
 * Obtiene un contrato por ID
 */
export async function getPerformanceContract(
  contractId: string
): Promise<PerformanceContract> {
  const { data, error } = await supabaseAdmin
    .from('performance_based_contracts')
    .select('*')
    .eq('id', contractId)
    .single();

  if (error) {
    logger.error('[PerformanceBillingService] Failed to get contract', error, { contractId });
    throw new Error(`Failed to get performance contract: ${error.message}`);
  }

  return PerformanceContractSchema.parse(data);
}

/**
 * Activa un contrato (desde pending a active)
 */
export async function activatePerformanceContract(contractId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('performance_based_contracts')
    .update({ status: 'active', updated_at: new Date().toISOString() })
    .eq('id', contractId);

  if (error) {
    logger.error('[PerformanceBillingService] Failed to activate contract', error, { contractId });
    throw new Error(`Failed to activate performance contract: ${error.message}`);
  }

  logger.info('[PerformanceBillingService] Performance contract activated', { contractId });
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions - Measurement Tracking
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Registra una medición de performance
 */
export async function trackPerformanceMeasurement(
  input: CreateMeasurementInput
): Promise<PerformanceMeasurement> {
  const validated = CreateMeasurementSchema.parse(input);

  // Obtener contrato para obtener baseline
  const contract = await getPerformanceContract(validated.contract_id);
  if (!contract.baseline_value) {
    throw new Error(`Contract ${validated.contract_id} has no baseline value set`);
  }

  const { data, error } = await supabaseAdmin
    .from('performance_measurements')
    .insert({
      contract_id: validated.contract_id,
      measurement_date: validated.measurement_date,
      measurement_value: validated.measurement_value,
      baseline_value: contract.baseline_value,
      notes: validated.notes || null,
    })
    .select()
    .single();

  if (error) {
    logger.error('[PerformanceBillingService] Failed to track measurement', error, { input });
    throw new Error(`Failed to track performance measurement: ${error.message}`);
  }

  logger.info('[PerformanceBillingService] Performance measurement tracked', {
    measurementId: data.id,
    contractId: validated.contract_id,
    savings: data.savings_value,
  });

  return PerformanceMeasurementSchema.parse(data);
}

/**
 * Obtiene mediciones para un contrato en un periodo
 */
export async function getMeasurementsForPeriod(
  contractId: string,
  periodStart: string,
  periodEnd: string
): Promise<PerformanceMeasurement[]> {
  const { data, error } = await supabaseAdmin
    .from('performance_measurements')
    .select('*')
    .eq('contract_id', contractId)
    .gte('measurement_date', periodStart)
    .lte('measurement_date', periodEnd)
    .order('measurement_date', { ascending: true });

  if (error) {
    logger.error('[PerformanceBillingService] Failed to get measurements', error, {
      contractId,
      periodStart,
      periodEnd,
    });
    throw new Error(`Failed to get performance measurements: ${error.message}`);
  }

  return data.map((m) => PerformanceMeasurementSchema.parse(m));
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions - Bill Calculation
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula la factura de un contrato para un periodo
 */
export async function calculatePerformanceBill(
  input: BillCalculationInput
): Promise<BillResult> {
  const validated = BillCalculationSchema.parse(input);

  // Obtener contrato
  const contract = await getPerformanceContract(validated.contract_id);

  // Obtener mediciones del periodo
  const measurements = await getMeasurementsForPeriod(
    validated.contract_id,
    validated.period_start,
    validated.period_end
  );

  if (measurements.length === 0) {
    logger.warn('[PerformanceBillingService] No measurements found for period', {
      contractId: validated.contract_id,
      periodStart: validated.period_start,
      periodEnd: validated.period_end,
    });
  }

  // Calcular savings totales
  const totalSavingsUnits = measurements.reduce((sum, m) => sum + m.savings_value, 0);
  const totalSavingsUSD = totalSavingsUnits * 0.15; // Asumiendo $0.15/kWh o valor equivalente

  // Calcular performance fee
  const performanceFee = calculatePerformanceFee(totalSavingsUnits, contract.per_unit_usd);

  // Calcular setup fee (solo primera vez)
  const setupFee = validated.setup_fee_applied ? 0 : contract.setup_fee_usd;

  // Calcular total
  const totalBill = contract.monthly_base_usd + performanceFee + setupFee;

  // Calcular ROI del cliente
  const clientROI = calculateClientROI(totalSavingsUSD, totalBill);

  const result: BillResult = {
    contract_id: validated.contract_id,
    period_start: validated.period_start,
    period_end: validated.period_end,
    setup_fee: setupFee,
    monthly_base: contract.monthly_base_usd,
    total_savings: totalSavingsUSD,
    total_savings_units: totalSavingsUnits,
    performance_fee: performanceFee,
    total_bill: totalBill,
    client_roi_pct: clientROI,
    measurement_count: measurements.length,
    calculated_at: new Date().toISOString(),
  };

  logger.info('[PerformanceBillingService] Performance bill calculated', {
    contractId: validated.contract_id,
    totalBill,
    performanceFee,
    clientROI,
    measurementCount: measurements.length,
  });

  return BillResultSchema.parse(result);
}

// ═══════════════════════════════════════════════════════════════════════════════
// Exports
// ═══════════════════════════════════════════════════════════════════════════════

export default {
  calculateSavings,
  calculatePerformanceFee,
  calculateClientROI,
  validateMinimumSavings,
  createPerformanceContract,
  getPerformanceContract,
  activatePerformanceContract,
  trackPerformanceMeasurement,
  getMeasurementsForPeriod,
  calculatePerformanceBill,
};
