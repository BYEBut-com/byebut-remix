import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

const RevenueConversionEventSchema = z.object({
  provider: z.literal('mercadopago'),
  provider_payment_id: z.string().min(1),
  external_reference: z.string().min(1),
  event_type: z.literal('first_paid_conversion'),
  plan_id: z.string().min(1),
  billing_cycle: z.enum(['monthly', 'annual']).nullable(),
  amount: z.number().positive(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  occurred_at: z.string().datetime(),
});

export type RevenueConversionEvent = z.infer<typeof RevenueConversionEventSchema>;

export async function recordRevenueConversionEvent(
  event: RevenueConversionEvent
): Promise<void> {
  const validatedEvent = RevenueConversionEventSchema.parse(event);
  const { error } = await supabaseAdmin
    .from('revenue_conversion_events')
    .upsert(validatedEvent, {
      onConflict: 'external_reference,event_type',
      ignoreDuplicates: true,
    });

  if (error) {
    logger.error('[RevenueConversion] Failed to record paid conversion', {
      error: error.message,
      providerPaymentId: validatedEvent.provider_payment_id,
      externalReference: validatedEvent.external_reference,
    });
    throw new Error(`revenue_conversion_events upsert failed: ${error.message}`);
  }
}
