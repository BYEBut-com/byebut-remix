/**
 * Consulting Service
 * ───────────────────
 * Supports professional services monetization (implementation, optimization, ESG, training)
 *
 * Responsabilidades:
 *  - Crear proyectos de consulting
 *  - Track horas entregadas
 *  - Generar invoices por proyecto
 *  - Gestionar retainer schedules
 *
 * Invariantes:
 *  - Hours remaining = estimated_hours - hours_delivered
 *  - Project puede completarse solo si hours_delivered >= estimated_hours
 *  - Invoice se genera solo cuando status = 'completed'
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';
import { CONSULTING_PRICING } from '../config/pricingMultiModel.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Schema & Types
// ═══════════════════════════════════════════════════════════════════════════════

export const ConsultingProjectSchema = z.object({
  id: z.string().uuid(),
  customer_id: z.string().uuid(),
  organization_id: z.string().uuid().nullable(),
  project_type: z.enum(['implementation', 'optimization', 'esg', 'training', 'retainer']),
  agreed_fee_usd: z.number().nonnegative(),
  estimated_hours: z.number().nonnegative(),
  hourly_rate_usd: z.number().nonnegative(),
  hours_delivered: z.number().nonnegative().default(0),
  hours_remaining: z.number().nonnegative(),
  status: z.enum(['pending', 'in_progress', 'completed', 'on_hold', 'cancelled']),
  start_date: z.string().date().nullable(),
  end_date: z.string().date().nullable(),
  completion_date: z.string().date().nullable(),
  invoice_id: z.string().uuid().nullable(),
  notes: z.string().nullable(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export type ConsultingProject = z.infer<typeof ConsultingProjectSchema>;

export const CreateProjectSchema = z.object({
  customer_id: z.string().uuid(),
  organization_id: z.string().uuid().optional(),
  project_type: z.enum(['implementation', 'optimization', 'esg', 'training', 'retainer']),
  agreed_fee_usd: z.number().nonnegative().optional(),
  estimated_hours: z.number().nonnegative().optional(),
  start_date: z.string().date().optional(),
  end_date: z.string().date().optional(),
  notes: z.string().optional(),
});

export type CreateProjectInput = z.infer<typeof CreateProjectSchema>;

export const TrackHoursSchema = z.object({
  project_id: z.string().uuid(),
  hours: z.number().nonnegative(),
  notes: z.string().optional(),
});

export type TrackHoursInput = z.infer<typeof TrackHoursSchema>;

export const CompleteProjectSchema = z.object({
  project_id: z.string().uuid(),
  actual_hours: z.number().nonnegative(),
  completion_notes: z.string().optional(),
});

export type CompleteProjectInput = z.infer<typeof CompleteProjectSchema>;

// ═══════════════════════════════════════════════════════════════════════════════
// Pure Functions - Cálculos
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula horas restantes
 *
 * Invariant: Hours remaining = estimated_hours - hours_delivered
 */
export function calculateHoursRemaining(
  estimatedHours: number,
  hoursDelivered: number
): number {
  return Math.max(0, estimatedHours - hoursDelivered);
}

/**
 * Calcula costo basado en horas entregadas
 *
 * Invariant: Cost = hours_delivered * hourly_rate
 */
export function calculateCostByHours(
  hoursDelivered: number,
  hourlyRateUSD: number
): number {
  return hoursDelivered * hourlyRateUSD;
}

/**
 * Valida si un proyecto puede completarse
 *
 * Invariant: Puede completarse si hours_delivered >= estimated_hours
 */
export function canCompleteProject(
  estimatedHours: number,
  hoursDelivered: number
): boolean {
  return hoursDelivered >= estimatedHours;
}

/**
 * Calcula completion percentage
 *
 * Invariant: Completion % = (hours_delivered / estimated_hours) * 100
 */
export function calculateCompletionPercentage(
  hoursDelivered: number,
  estimatedHours: number
): number {
  if (estimatedHours === 0) return 0;
  const pct = (hoursDelivered / estimatedHours) * 100;
  return Math.min(100, Math.round(pct * 100) / 100);
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions - Project Management
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Crea un nuevo proyecto de consulting
 */
export async function createConsultingProject(
  input: CreateProjectInput
): Promise<ConsultingProject> {
  const validated = CreateProjectSchema.parse(input);

  // Obtener pricing config del tipo de proyecto
  // Las keys de CONSULTING_PRICING son nombres de paquete (esgConsulting,
  // trainingPerDay…), no project_type — matchear por el campo projectType.
  const pricing = Object.values(CONSULTING_PRICING).find(
    (p) => p.projectType === validated.project_type
  );
  if (!pricing) {
    throw new Error(`No pricing configuration found for project type: ${validated.project_type}`);
  }

  // Usar valores del pricing si no se especifican
  const agreedFeeUSD = validated.agreed_fee_usd || pricing.agreedFeeUSD;
  const estimatedHoursVal = validated.estimated_hours || pricing.estimatedHours;
  const hourlyRateUSD = pricing.hourlyRateUSD;

  const { data, error } = await supabaseAdmin
    .from('consulting_projects')
    .insert({
      customer_id: validated.customer_id,
      organization_id: validated.organization_id || null,
      project_type: validated.project_type,
      agreed_fee_usd: agreedFeeUSD,
      estimated_hours: estimatedHoursVal,
      hourly_rate_usd: hourlyRateUSD,
      hours_delivered: 0,
      start_date: validated.start_date || null,
      end_date: validated.end_date || null,
      notes: validated.notes || null,
      status: 'pending',
    })
    .select()
    .single();

  if (error) {
    logger.error('[ConsultingService] Failed to create project', error, { input });
    throw new Error(`Failed to create consulting project: ${error.message}`);
  }

  logger.info('[ConsultingService] Consulting project created', {
    projectId: data.id,
    projectType: validated.project_type,
    customerId: validated.customer_id,
    agreedFeeUSD,
  });

  return ConsultingProjectSchema.parse(data);
}

/**
 * Obtiene un proyecto por ID
 */
export async function getConsultingProject(
  projectId: string
): Promise<ConsultingProject> {
  const { data, error } = await supabaseAdmin
    .from('consulting_projects')
    .select('*')
    .eq('id', projectId)
    .single();

  if (error) {
    logger.error('[ConsultingService] Failed to get project', error, { projectId });
    throw new Error(`Failed to get consulting project: ${error.message}`);
  }

  return ConsultingProjectSchema.parse(data);
}

/**
 * Inicia un proyecto (pending → in_progress)
 */
export async function startConsultingProject(projectId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('consulting_projects')
    .update({
      status: 'in_progress',
      start_date: new Date().toISOString().split('T')[0],
      updated_at: new Date().toISOString(),
    })
    .eq('id', projectId);

  if (error) {
    logger.error('[ConsultingService] Failed to start project', error, { projectId });
    throw new Error(`Failed to start consulting project: ${error.message}`);
  }

  logger.info('[ConsultingService] Consulting project started', { projectId });
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions - Hours Tracking
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Track horas entregadas para un proyecto
 */
export async function trackHoursDelivered(
  input: TrackHoursInput
): Promise<ConsultingProject> {
  const validated = TrackHoursSchema.parse(input);

  // Primero obtener valor actual
  const { data: currentData } = await supabaseAdmin
    .from('consulting_projects')
    .select('hours_delivered')
    .eq('id', validated.project_id)
    .single();

  const currentHours = currentData?.hours_delivered || 0;
  const newHours = currentHours + validated.hours;

  const { data, error } = await supabaseAdmin
    .from('consulting_projects')
    .update({
      hours_delivered: newHours,
      updated_at: new Date().toISOString(),
    })
    .eq('id', validated.project_id)
    .select()
    .single();

  if (error) {
    logger.error('[ConsultingService] Failed to track hours', error, { input });
    throw new Error(`Failed to track hours delivered: ${error.message}`);
  }

  logger.info('[ConsultingService] Hours tracked', {
    projectId: validated.project_id,
    hours: validated.hours,
    notes: validated.notes,
  });

  return ConsultingProjectSchema.parse(data);
}

/**
 * Completa un proyecto
 */
export async function completeConsultingProject(
  input: z.infer<typeof CompleteProjectSchema>
): Promise<ConsultingProject> {
  const validated = CompleteProjectSchema.parse(input);

  // Actualizar horas finales si se proporcionan
  const updateData: Record<string, unknown> = {
    status: 'completed',
    completion_date: new Date().toISOString().split('T')[0],
    updated_at: new Date().toISOString(),
  };

  if (validated.actual_hours !== undefined) {
    updateData.hours_delivered = validated.actual_hours;
  }

  const { data, error } = await supabaseAdmin
    .from('consulting_projects')
    .update(updateData)
    .eq('id', validated.project_id)
    .select()
    .single();

  if (error) {
    logger.error('[ConsultingService] Failed to complete project', error, { input });
    throw new Error(`Failed to complete consulting project: ${error.message}`);
  }

  logger.info('[ConsultingService] Consulting project completed', {
    projectId: validated.project_id,
    actualHours: validated.actual_hours,
    completionNotes: validated.completion_notes,
  });

  return ConsultingProjectSchema.parse(data);
}

/**
 * Genera invoice por proyecto (marca como facturado)
 */
export async function generateProjectInvoice(
  projectId: string
): Promise<{
  projectId: string;
  invoiceId: string;
  amountUSD: number;
  hoursDelivered: number;
  hourlyRateUSD: number;
}> {
  const project = await getConsultingProject(projectId);

  if (project.status !== 'completed') {
    throw new Error(`Project ${projectId} must be completed before invoicing`);
  }

  // Calcular costo real basado en horas entregadas
  const actualCostUSD = calculateCostByHours(project.hours_delivered, project.hourly_rate_usd);

  // Generar invoice ID (placeholder - en implementación real integraría con billing ledger)
  const invoiceId = crypto.randomUUID();

  const { error } = await supabaseAdmin
    .from('consulting_projects')
    .update({
      invoice_id: invoiceId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', projectId);

  if (error) {
    logger.error('[ConsultingService] Failed to generate invoice', error, { projectId });
    throw new Error(`Failed to generate project invoice: ${error.message}`);
  }

  logger.info('[ConsultingService] Project invoice generated', {
    projectId,
    invoiceId,
    amountUSD: actualCostUSD,
  });

  return {
    projectId,
    invoiceId,
    amountUSD: actualCostUSD,
    hoursDelivered: project.hours_delivered,
    hourlyRateUSD: project.hourly_rate_usd,
  };
}

/**
 * Gestiona retainer schedule (recurring project)
 */
export async function manageRetainerSchedule(
  customerId: string,
  hoursPerMonth: number,
  monthlyFeeUSD: number
): Promise<ConsultingProject> {
  // Crear proyecto de tipo retainer (project_type propio, no 'training')
  const project = await createConsultingProject({
    customer_id: customerId,
    project_type: 'retainer',
    agreed_fee_usd: monthlyFeeUSD,
    estimated_hours: hoursPerMonth,
    notes: 'Retainer schedule - recurring monthly',
  });

  logger.info('[ConsultingService] Retainer schedule created', {
    projectId: project.id,
    customerId,
    hoursPerMonth,
    monthlyFeeUSD,
  });

  return project;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Exports
// ═══════════════════════════════════════════════════════════════════════════════

export default {
  calculateHoursRemaining,
  calculateCostByHours,
  canCompleteProject,
  calculateCompletionPercentage,
  createConsultingProject,
  getConsultingProject,
  startConsultingProject,
  trackHoursDelivered,
  completeConsultingProject,
  generateProjectInvoice,
  manageRetainerSchedule,
};
