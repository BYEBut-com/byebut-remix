/**
 * ESG Certification Service
 * ─────────────────────────
 * Supports revenue share model for ESG certifications
 *
 * Responsabilidades:
 *  - Calcular revenue share basado en ahorro anual
 *  - Generar certificaciones ESG
 *  - Gestionar renewals anuales
 *  - Validar certificaciones para auditoría
 *
 * Invariantes:
 *  - Revenue share = annual_savings * revenue_share_pct
 *  - Cliente siempre ahorra más de lo que paga por certificación
 *  - Certificación válida solo si issue_date <= hoy <= expiry_date
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';
import { ESG_PRICING, type ESGCertType } from '../config/pricingMultiModel.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Schema & Types
// ═══════════════════════════════════════════════════════════════════════════════

export const ESGCertificationSchema = z.object({
  id: z.string().uuid(),
  customer_id: z.string().uuid(),
  organization_id: z.string().uuid().nullable(),
  certification_type: z.enum(['basic', 'premium', 'enterprise']),
  certification_fee_usd: z.number().nonnegative(),
  annual_savings_usd: z.number().nonnegative(),
  revenue_share_pct: z.number().nonnegative(),
  revenue_share_usd: z.number().nonnegative(),
  issue_date: z.string().date(),
  expiry_date: z.string().date(),
  status: z.enum(['pending', 'active', 'suspended', 'expired', 'revoked']),
  certificate_url: z.string().url().nullable(),
  audit_report_url: z.string().url().nullable(),
  notes: z.string().nullable(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export type ESGCertification = z.infer<typeof ESGCertificationSchema>;

export const CreateCertificationSchema = z.object({
  customer_id: z.string().uuid(),
  organization_id: z.string().uuid().optional(),
  certification_type: z.enum(['basic', 'premium', 'enterprise']),
  annual_savings_usd: z.number().nonnegative(),
  issue_date: z.string().date().optional(),
});

export type CreateCertificationInput = z.infer<typeof CreateCertificationSchema>;

export const RenewalSchema = z.object({
  certification_id: z.string().uuid(),
  new_annual_savings_usd: z.number().nonnegative(),
});

export type RenewalInput = z.infer<typeof RenewalSchema>;

// ═══════════════════════════════════════════════════════════════════════════════
// Pure Functions - Cálculos
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula revenue share basado en ahorro anual
 *
 * Invariant: Revenue share = annual_savings * revenue_share_pct
 */
export function calculateRevenueShare(
  annualSavingsUSD: number,
  revenueSharePct: number
): number {
  return annualSavingsUSD * revenueSharePct;
}

/**
 * Calcula ROI del cliente para certificación
 *
 * Invariant: ROI = (annual_savings - total_cost) / total_cost * 100
 * Total cost = certification_fee + revenue_share
 */
export function calculateESGROI(
  annualSavingsUSD: number,
  certificationFeeUSD: number,
  revenueShareUSD: number
): number {
  const totalCost = certificationFeeUSD + revenueShareUSD;
  if (totalCost === 0) return 0;
  const roi = ((annualSavingsUSD - totalCost) / totalCost) * 100;
  return Math.round(roi * 100) / 100;
}

/**
 * Valida si una certificación está vigente
 *
 * Invariant: Válida si issue_date <= hoy <= expiry_date Y status = 'active'
 */
export function isCertificationValid(
  issueDate: string,
  expiryDate: string,
  status: string
): boolean {
  const today = new Date();
  const issue = new Date(issueDate);
  const expiry = new Date(expiryDate);

  return (
    status === 'active' &&
    issue <= today &&
    today <= expiry
  );
}

/**
 * Calcula fecha de expiración (1 año desde issue_date)
 */
export function calculateExpiryDate(issueDate: string): string {
  const issue = new Date(issueDate);
  const expiry = new Date(issue);
  expiry.setFullYear(expiry.getFullYear() + 1);
  return expiry.toISOString().split('T')[0];
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions - Certification Management
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Crea una nueva certificación ESG
 */
export async function createESGCertification(
  input: CreateCertificationInput
): Promise<ESGCertification> {
  const validated = CreateCertificationSchema.parse(input);

  // Obtener pricing config del tipo de certificación
  const pricing = ESG_PRICING[validated.certification_type as ESGCertType];
  if (!pricing) {
    throw new Error(`No pricing configuration found for certification type: ${validated.certification_type}`);
  }

  // Validar que el ahorro anual cumpla con el mínimo
  if (validated.annual_savings_usd < pricing.minSavingsForCertification) {
    throw new Error(
      `Annual savings (${validated.annual_savings_usd}) below minimum required (${pricing.minSavingsForCertification})`
    );
  }

  // Calcular revenue share
  const revenueShareUSD = calculateRevenueShare(
    validated.annual_savings_usd,
    pricing.revenueSharePercent
  );

  // Calcular issue y expiry dates
  const issueDate = validated.issue_date || new Date().toISOString().split('T')[0];
  const expiryDate = calculateExpiryDate(issueDate);

  const { data, error } = await supabaseAdmin
    .from('esg_certifications')
    .insert({
      customer_id: validated.customer_id,
      organization_id: validated.organization_id || null,
      certification_type: validated.certification_type,
      certification_fee_usd: pricing.certificationFeeUSD,
      annual_savings_usd: validated.annual_savings_usd,
      revenue_share_pct: pricing.revenueSharePercent,
      issue_date: issueDate,
      expiry_date: expiryDate,
      status: 'pending',
    })
    .select()
    .single();

  if (error) {
    logger.error('[ESGCertificationService] Failed to create certification', error, { input });
    throw new Error(`Failed to create ESG certification: ${error.message}`);
  }

  logger.info('[ESGCertificationService] ESG certification created', {
    certificationId: data.id,
    type: validated.certification_type,
    customerId: validated.customer_id,
    revenueShareUSD,
  });

  return ESGCertificationSchema.parse(data);
}

/**
 * Obtiene una certificación por ID
 */
export async function getESGCertification(
  certificationId: string
): Promise<ESGCertification> {
  const { data, error } = await supabaseAdmin
    .from('esg_certifications')
    .select('*')
    .eq('id', certificationId)
    .single();

  if (error) {
    logger.error('[ESGCertificationService] Failed to get certification', error, { certificationId });
    throw new Error(`Failed to get ESG certification: ${error.message}`);
  }

  return ESGCertificationSchema.parse(data);
}

/**
 * Activa una certificación (emite certificate)
 */
export async function issueESGCertification(
  certificationId: string,
  certificateUrl: string
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('esg_certifications')
    .update({
      status: 'active',
      certificate_url: certificateUrl,
      updated_at: new Date().toISOString(),
    })
    .eq('id', certificationId);

  if (error) {
    logger.error('[ESGCertificationService] Failed to issue certification', error, { certificationId });
    throw new Error(`Failed to issue ESG certification: ${error.message}`);
  }

  logger.info('[ESGCertificationService] ESG certification issued', {
    certificationId,
    certificateUrl,
  });
}

/**
 * Renueva una certificación expirada
 */
export async function renewESGCertification(
  input: RenewalInput
): Promise<ESGCertification> {
  const validated = RenewalSchema.parse(input);

  // Obtener certificación existente
  const existing = await getESGCertification(validated.certification_id);

  // Obtener pricing config
  const pricing = ESG_PRICING[existing.certification_type as ESGCertType];
  if (!pricing) {
    throw new Error(`No pricing configuration found for certification type: ${existing.certification_type}`);
  }

  // Calcular nuevo revenue share
  const newRevenueShareUSD = calculateRevenueShare(
    validated.new_annual_savings_usd,
    pricing.revenueSharePercent
  );

  // Calcular nuevas fechas
  const issueDate = new Date().toISOString().split('T')[0];
  const expiryDate = calculateExpiryDate(issueDate);

  const { data, error } = await supabaseAdmin
    .from('esg_certifications')
    .update({
      annual_savings_usd: validated.new_annual_savings_usd,
      revenue_share_usd: newRevenueShareUSD,
      issue_date: issueDate,
      expiry_date: expiryDate,
      status: 'active',
      updated_at: new Date().toISOString(),
    })
    .eq('id', validated.certification_id)
    .select()
    .single();

  if (error) {
    logger.error('[ESGCertificationService] Failed to renew certification', error, { input });
    throw new Error(`Failed to renew ESG certification: ${error.message}`);
  }

  logger.info('[ESGCertificationService] ESG certification renewed', {
    certificationId: validated.certification_id,
    newAnnualSavings: validated.new_annual_savings_usd,
    newRevenueShare: newRevenueShareUSD,
  });

  return ESGCertificationSchema.parse(data);
}

/**
 * Valida una certificación para auditoría
 */
export async function validateCertificateForAudit(
  certificationId: string
): Promise<{
  valid: boolean;
  certification: ESGCertification;
  roi: number;
  daysUntilExpiry: number;
}> {
  const certification = await getESGCertification(certificationId);

  const valid = isCertificationValid(
    certification.issue_date,
    certification.expiry_date,
    certification.status
  );

  const roi = calculateESGROI(
    certification.annual_savings_usd,
    certification.certification_fee_usd,
    certification.revenue_share_usd
  );

  const today = new Date();
  const expiry = new Date(certification.expiry_date);
  const daysUntilExpiry = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  logger.info('[ESGCertificationService] Certificate validated for audit', {
    certificationId,
    valid,
    roi,
    daysUntilExpiry,
  });

  return {
    valid,
    certification,
    roi,
    daysUntilExpiry,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// Exports
// ═══════════════════════════════════════════════════════════════════════════════

export default {
  calculateRevenueShare,
  calculateESGROI,
  isCertificationValid,
  calculateExpiryDate,
  createESGCertification,
  getESGCertification,
  issueESGCertification,
  renewESGCertification,
  validateCertificateForAudit,
};
