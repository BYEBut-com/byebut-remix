/**
 * Webhook Event Logger - Persists webhook events to database for audit trail
 *
 * Handles idempotency through UNIQUE constraint on webhook_event_id.
 * All webhook events are logged (even duplicates) for compliance.
 */

import { v4 as uuidv4 } from 'uuid';
import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';

export interface WebhookEventPayload {
  webhook_event_id: string; // x-request-id from Mercado Pago
  provider: 'mercadopago' | 'stripe';
  topic: string; // 'payment', 'plan', 'invoice'
  resource_id: string; // Payment ID, etc.
  action: string; // 'created', 'updated', 'payment.approved'
  raw_body: Record<string, any>; // Full payload (JSONB)
  source: 'webhook' | 'reconciliation' | 'manual';
  ip_address?: string;
  signature_valid: boolean;
  timestamp_valid: boolean;
  received_at: Date;
}

/**
 * Log a webhook event to the database
 *
 * Handles idempotency: if webhook_event_id already exists, returns existing record.
 */
export async function logWebhookEvent(
  event: WebhookEventPayload
): Promise<{ id: string; logged_at: Date }> {
  try {
    // First, check if event already exists
    const { data: existingEvent, error: queryError } = await supabaseAdmin
      .from('webhook_events')
      .select('id, created_at')
      .eq('webhook_event_id', event.webhook_event_id)
      .single();

    if (!queryError) {
      // Event already logged, return existing
      logger.debug('[WebhookEventLogger] Duplicate webhook event detected (idempotent)', {
        webhook_event_id: event.webhook_event_id,
        existing_id: existingEvent?.id,
      });

      return {
        id: existingEvent.id,
        logged_at: new Date(existingEvent.created_at),
      };
    }

    if (queryError && queryError.code !== 'PGRST116') {
      // Some other error occurred
      throw queryError;
    }

    // Event does not exist, insert it
    const { data, error } = await supabaseAdmin
      .from('webhook_events')
      .insert({
        webhook_event_id: event.webhook_event_id,
        provider: event.provider,
        topic: event.topic,
        resource_id: event.resource_id,
        action: event.action,
        raw_body: event.raw_body,
        source: event.source,
        ip_address: event.ip_address,
        signature_valid: event.signature_valid,
        timestamp_valid: event.timestamp_valid,
        received_at: event.received_at.toISOString(),
      })
      .select('id, created_at')
      .single();

    if (error) {
      if (error.code === '23505') {
        // UNIQUE constraint violation (duplicate webhook_event_id)
        // This can happen in race conditions. Return the existing record.
        logger.warn('[WebhookEventLogger] Race condition: duplicate webhook_event_id', {
          webhook_event_id: event.webhook_event_id,
        });

        const { data: race, error: raceError } = await supabaseAdmin
          .from('webhook_events')
          .select('id, created_at')
          .eq('webhook_event_id', event.webhook_event_id)
          .single();

        if (raceError) throw raceError;

        return {
          id: race.id,
          logged_at: new Date(race.created_at),
        };
      }

      throw error;
    }

    logger.info('[WebhookEventLogger] Webhook event logged', {
      webhook_event_id: event.webhook_event_id,
      provider: event.provider,
      topic: event.topic,
      action: event.action,
      id: data.id,
    });

    return {
      id: data.id,
      logged_at: new Date(data.created_at),
    };
  } catch (error) {
    logger.error('[WebhookEventLogger] Error logging webhook event', {
      webhook_event_id: event.webhook_event_id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

/**
 * Get a webhook event by ID
 */
export async function getWebhookEvent(
  webhookEventId: string
): Promise<WebhookEventPayload | null> {
  try {
    const { data, error } = await supabaseAdmin
      .from('webhook_events')
      .select('*')
      .eq('webhook_event_id', webhookEventId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return null;
      }
      throw error;
    }

    return {
      webhook_event_id: data.webhook_event_id,
      provider: data.provider,
      topic: data.topic,
      resource_id: data.resource_id,
      action: data.action,
      raw_body: data.raw_body,
      source: data.source,
      ip_address: data.ip_address,
      signature_valid: data.signature_valid,
      timestamp_valid: data.timestamp_valid,
      received_at: new Date(data.received_at),
    };
  } catch (error) {
    logger.error('[WebhookEventLogger] Error fetching webhook event', {
      webhookEventId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

/**
 * Check if a webhook event has been processed
 */
export async function isWebhookProcessed(webhookEventId: string): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from('webhook_events')
      .select('processed')
      .eq('webhook_event_id', webhookEventId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return false;
      }
      throw error;
    }

    return data?.processed ?? false;
  } catch (error) {
    logger.error('[WebhookEventLogger] Error checking webhook processed status', {
      webhookEventId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

/**
 * Mark a webhook event as processed
 */
export async function markWebhookEventAsProcessed(webhookEventId: string): Promise<void> {
  try {
    const { error } = await supabaseAdmin
      .from('webhook_events')
      .update({
        processed: true,
        processed_at: new Date().toISOString(),
      })
      .eq('webhook_event_id', webhookEventId);

    if (error) {
      throw error;
    }

    logger.debug('[WebhookEventLogger] Webhook event marked as processed', {
      webhookEventId,
    });
  } catch (error) {
    logger.error('[WebhookEventLogger] Error marking webhook as processed', {
      webhookEventId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

/**
 * Record a webhook processing error
 */
export async function recordWebhookError(
  webhookEventId: string,
  errorMessage: string
): Promise<void> {
  try {
    const { error } = await supabaseAdmin
      .from('webhook_events')
      .update({
        processing_error: errorMessage,
      })
      .eq('webhook_event_id', webhookEventId);

    if (error) {
      throw error;
    }

    logger.debug('[WebhookEventLogger] Webhook error recorded', {
      webhookEventId,
      errorMessage,
    });
  } catch (error) {
    logger.error('[WebhookEventLogger] Error recording webhook error', {
      webhookEventId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}
