/**
 * Invoice Generation Service
 * ───────────────────────────
 * Generates invoices for all billing models
 *
 * Responsabilidades:
 *  - Generar invoices por modelo (subscription, performance, one-time)
 *  - Generar line items específicas por modelo
 *  - Soportar multi-currency (USD, EUR, ARS)
 *  - Integrar con Mercado Pago para cobro
 *
 * Invariantes:
 *  - Invoice total = suma de line items
 *  - Line items describen claramente el cargo
 *  - Currency conversion debe ser consistente
 *  - Invoice no puede ser negativa
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Schema & Types
// ═══════════════════════════════════════════════════════════════════════════════

export const BillingModelSchema = z.enum([
  'subscription',
  'performance',
  'one_time',
  'revenue_share',
  'data_analytics',
  'consulting',
]);

export type BillingModel = z.infer<typeof BillingModelSchema>;

export const CurrencySchema = z.enum(['USD', 'EUR', 'ARS', 'GBP', 'JPY']);

export type Currency = z.infer<typeof CurrencySchema>;

export const InvoiceLineItemSchema = z.object({
  id: z.string().uuid(),
  description: z.string(),
  quantity: z.number().nonnegative(),
  unit_price_usd: z.number().nonnegative(),
  total_usd: z.number().nonnegative(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type InvoiceLineItem = z.infer<typeof InvoiceLineItemSchema>;

export const InvoiceSchema = z.object({
  id: z.string().uuid(),
  customer_id: z.string().uuid(),
  organization_id: z.string().uuid().nullable(),
  billing_model: BillingModelSchema,
  currency: CurrencySchema.default('USD'),
  line_items: z.array(InvoiceLineItemSchema),
  subtotal_usd: z.number().nonnegative(),
  tax_usd: z.number().nonnegative().default(0),
  discount_usd: z.number().nonnegative().default(0),
  total_usd: z.number().nonnegative(),
  due_date: z.string().date(),
  status: z.enum(['draft', 'pending', 'paid', 'overdue', 'cancelled']),
  reference_id: z.string().optional(), // Contract ID, Subscription ID, etc.
  notes: z.string().optional(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export type Invoice = z.infer<typeof InvoiceSchema>;

export const CreateInvoiceSchema = z.object({
  customer_id: z.string().uuid(),
  organization_id: z.string().uuid().optional(),
  billing_model: BillingModelSchema,
  currency: CurrencySchema.optional(),
  line_items: z.array(
    z.object({
      description: z.string(),
      quantity: z.number().nonnegative(),
      unit_price_usd: z.number().nonnegative(),
      metadata: z.record(z.string(), z.unknown()).optional(),
    })
  ),
  due_date: z.string().date(),
  reference_id: z.string().optional(),
  notes: z.string().optional(),
  tax_pct: z.number().nonnegative().default(0),
  discount_usd: z.number().nonnegative().default(0),
});

export type CreateInvoiceInput = z.infer<typeof CreateInvoiceSchema>;

export const SendInvoiceSchema = z.object({
  invoice_id: z.string().uuid(),
  email: z.string().email(),
  payment_method: z.enum(['mercadopago', 'manual']),
});

export type SendInvoiceInput = z.infer<typeof SendInvoiceSchema>;

// ═══════════════════════════════════════════════════════════════════════════════
// Pure Functions - Cálculos
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula total de line items
 *
 * Invariant: Total = sum(quantity * unit_price)
 */
export function calculateLineItemTotal(quantity: number, unitPriceUSD: number): number {
  return quantity * unitPriceUSD;
}

/**
 * Calcula subtotal de invoice
 *
 * Invariant: Subtotal = sum de todos los line items
 */
export function calculateSubtotal(lineItems: InvoiceLineItem[]): number {
  return lineItems.reduce((sum, item) => sum + item.total_usd, 0);
}

/**
 * Calcula tax
 *
 * Invariant: Tax = subtotal * tax_pct / 100
 */
export function calculateTax(subtotalUSD: number, taxPct: number): number {
  return (subtotalUSD * taxPct) / 100;
}

/**
 * Calcula total de invoice
 *
 * Invariant: Total = subtotal + tax - discount
 */
export function calculateInvoiceTotal(
  subtotalUSD: number,
  taxUSD: number,
  discountUSD: number
): number {
  const total = subtotalUSD + taxUSD - discountUSD;
  return Math.max(0, total);
}

/**
 * Genera UUID v4 (simple implementation)
 */
function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Convierte USD a otra currency (placeholder - usar API real en producción)
 *
 * Invariant: Amount = amount_usd * exchange_rate
 */
export function convertCurrency(
  amountUSD: number,
  toCurrency: Currency
): { amount: number; currency: Currency; rate: number } {
  // Placeholder exchange rates - en producción usar API de forex
  const exchangeRates: Record<Currency, number> = {
    USD: 1.0,
    EUR: 0.92,
    ARS: 950.0,
    GBP: 0.79,
    JPY: 149.5,
  };

  const rate = exchangeRates[toCurrency] || 1.0;
  const amount = amountUSD * rate;

  return { amount, currency: toCurrency, rate };
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions - Invoice Management
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Crea una nueva invoice
 */
export async function createInvoice(input: CreateInvoiceInput): Promise<Invoice> {
  const validated = CreateInvoiceSchema.parse(input);

  // Calcular line items con totales
  const lineItemsWithTotals = validated.line_items.map((item) => ({
    id: generateUUID(),
    description: item.description,
    quantity: item.quantity,
    unit_price_usd: item.unit_price_usd,
    total_usd: calculateLineItemTotal(item.quantity, item.unit_price_usd),
    metadata: item.metadata,
  }));

  // Calcular totals
  const subtotalUSD = calculateSubtotal(lineItemsWithTotals);
  const taxUSD = calculateTax(subtotalUSD, validated.tax_pct);
  const totalUSD = calculateInvoiceTotal(subtotalUSD, taxUSD, validated.discount_usd);

  const { data, error } = await supabaseAdmin
    .from('invoices')
    .insert({
      customer_id: validated.customer_id,
      organization_id: validated.organization_id || null,
      billing_model: validated.billing_model,
      currency: validated.currency || 'USD',
      line_items: lineItemsWithTotals,
      subtotal_usd: subtotalUSD,
      tax_usd: taxUSD,
      discount_usd: validated.discount_usd,
      total_usd: totalUSD,
      due_date: validated.due_date,
      reference_id: validated.reference_id || null,
      notes: validated.notes || null,
      status: 'draft',
    })
    .select()
    .single();

  if (error) {
    logger.error('[InvoiceGenerationService] Failed to create invoice', error, { input });
    throw new Error(`Failed to create invoice: ${error.message}`);
  }

  logger.info('[InvoiceGenerationService] Invoice created', {
    invoiceId: data.id,
    customerId: validated.customer_id,
    billingModel: validated.billing_model,
    totalUSD,
  });

  return InvoiceSchema.parse(data);
}

/**
 * Obtiene una invoice por ID
 */
export async function getInvoice(invoiceId: string): Promise<Invoice> {
  const { data, error } = await supabaseAdmin
    .from('invoices')
    .select('*')
    .eq('id', invoiceId)
    .single();

  if (error) {
    logger.error('[InvoiceGenerationService] Failed to get invoice', error, { invoiceId });
    throw new Error(`Failed to get invoice: ${error.message}`);
  }

  return InvoiceSchema.parse(data);
}

/**
 * Genera invoice de subscription
 */
export async function generateSubscriptionInvoice(
  customerId: string,
  subscriptionId: string,
  periodStart: string,
  periodEnd: string,
  monthlyPriceUSD: number
): Promise<Invoice> {
  const lineItems = [
    {
      description: `Subscription (${periodStart} to ${periodEnd})`,
      quantity: 1,
      unit_price_usd: monthlyPriceUSD,
      metadata: {
        subscription_id: subscriptionId,
        period_start: periodStart,
        period_end: periodEnd,
      },
    },
  ];

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 7); // 7 días para pagar

  return createInvoice({
    customer_id: customerId,
    billing_model: 'subscription',
    line_items: lineItems,
    due_date: dueDate.toISOString().slice(0, 10),
    reference_id: subscriptionId,
    notes: 'Monthly subscription',
    tax_pct: 0,
    discount_usd: 0,
  });
}

/**
 * Genera invoice de performance billing
 */
export async function generatePerformanceInvoice(
  customerId: string,
  contractId: string,
  periodStart: string,
  periodEnd: string,
  setupFeeUSD: number,
  monthlyBaseUSD: number,
  performanceFeeUSD: number,
  savingsUnits: number,
  unitType: string
): Promise<Invoice> {
  const lineItems = [
    {
      description: 'Monthly base fee',
      quantity: 1,
      unit_price_usd: monthlyBaseUSD,
      metadata: { contract_id: contractId },
    },
    {
      description: `Performance fee (${savingsUnits} ${unitType} saved)`,
      quantity: 1,
      unit_price_usd: performanceFeeUSD,
      metadata: { contract_id: contractId, savings_units: savingsUnits, unit_type: unitType },
    },
  ];

  // Agregar setup fee solo si > 0
  if (setupFeeUSD > 0) {
    lineItems.push({
      description: 'One-time setup fee',
      quantity: 1,
      unit_price_usd: setupFeeUSD,
      metadata: { contract_id: contractId },
    });
  }

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 30); // 30 días para pagar

  return createInvoice({
    customer_id: customerId,
    billing_model: 'performance',
    line_items: lineItems,
    due_date: dueDate.toISOString().slice(0, 10),
    reference_id: contractId,
    notes: 'Performance-based billing',
    tax_pct: 0,
    discount_usd: 0,
  });
}

/**
 * Genera invoice de ESG certification
 */
export async function generateESGCertificationInvoice(
  customerId: string,
  certificationId: string,
  certificationFeeUSD: number,
  revenueShareUSD: number
): Promise<Invoice> {
  const lineItems = [
    {
      description: 'ESG Certification fee',
      quantity: 1,
      unit_price_usd: certificationFeeUSD,
      metadata: { certification_id: certificationId },
    },
    {
      description: 'Revenue share (25% of annual savings)',
      quantity: 1,
      unit_price_usd: revenueShareUSD,
      metadata: { certification_id: certificationId },
    },
  ];

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 14); // 14 días para pagar

  return createInvoice({
    customer_id: customerId,
    billing_model: 'revenue_share',
    line_items: lineItems,
    due_date: dueDate.toISOString().slice(0, 10),
    reference_id: certificationId,
    notes: 'ESG certification with revenue share',
    tax_pct: 0,
    discount_usd: 0,
  });
}

/**
 * Genera invoice de consulting project
 */
export async function generateConsultingInvoice(
  customerId: string,
  projectId: string,
  agreedFeeUSD: number,
  hoursDelivered: number,
  hourlyRateUSD: number
): Promise<Invoice> {
  const lineItems = [
    {
      description: `Consulting services (${hoursDelivered} hours delivered)`,
      quantity: hoursDelivered,
      unit_price_usd: hourlyRateUSD,
      metadata: { project_id: projectId, hours_delivered: hoursDelivered },
    },
  ];

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 30); // 30 días para pagar

  return createInvoice({
    customer_id: customerId,
    billing_model: 'consulting',
    line_items: lineItems,
    due_date: dueDate.toISOString().slice(0, 10),
    reference_id: projectId,
    notes: 'Professional services',
    tax_pct: 0,
    discount_usd: 0,
  });
}

/**
 * Envía invoice para cobro (placeholder - integración real con Mercado Pago)
 */
export async function sendInvoiceForPayment(input: SendInvoiceInput): Promise<{
  invoiceId: string;
  paymentMethod: string;
  paymentLink: string;
  status: string;
}> {
  const validated = SendInvoiceSchema.parse(input);

  // Placeholder: En implementación real, esto crearía payment link en Mercado Pago
  const paymentLink = `https://payment.byebut.com/invoice/${validated.invoice_id}`;

  logger.info('[InvoiceGenerationService] Invoice sent for payment', {
    invoiceId: validated.invoice_id,
    email: validated.email,
    paymentMethod: validated.payment_method,
    paymentLink,
  });

  return {
    invoiceId: validated.invoice_id,
    paymentMethod: validated.payment_method,
    paymentLink,
    status: 'pending',
  };
}

/**
 * Marca invoice como pagada
 */
export async function markInvoiceAsPaid(invoiceId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('invoices')
    .update({ status: 'paid', updated_at: new Date().toISOString() })
    .eq('id', invoiceId);

  if (error) {
    logger.error('[InvoiceGenerationService] Failed to mark invoice as paid', error, { invoiceId });
    throw new Error(`Failed to mark invoice as paid: ${error.message}`);
  }

  logger.info('[InvoiceGenerationService] Invoice marked as paid', { invoiceId });
}

// ═══════════════════════════════════════════════════════════════════════════════
// Exports
// ═══════════════════════════════════════════════════════════════════════════════

export default {
  calculateLineItemTotal,
  calculateSubtotal,
  calculateTax,
  calculateInvoiceTotal,
  convertCurrency,
  createInvoice,
  getInvoice,
  generateSubscriptionInvoice,
  generatePerformanceInvoice,
  generateESGCertificationInvoice,
  generateConsultingInvoice,
  sendInvoiceForPayment,
  markInvoiceAsPaid,
};
