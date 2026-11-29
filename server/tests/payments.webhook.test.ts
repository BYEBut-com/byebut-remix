/**
 * Payment Webhook Tests
 *
 * Tests for state machine, idempotency, and webhook processing
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock hermético de Supabase: webhookEventLogger es CRUD puro sobre
// `webhook_events`. Sin este mock los tests pegaban a la Supabase real.
const webhookStore = vi.hoisted(() => ({ rows: new Map<string, Record<string, unknown>>() }));

vi.mock('../services/supabaseClient.js', () => {
  const from = () => {
    let mode: 'select' | 'insert' | 'update' = 'select';
    let payload: Record<string, unknown> | null = null;
    const filters: Record<string, unknown> = {};

    const match = (row: Record<string, unknown>) =>
      Object.entries(filters).every(([k, v]) => row[k] === v);

    const exec = async (single: boolean) => {
      if (mode === 'insert') {
        const row = {
          id: `evt-${webhookStore.rows.size + 1}`,
          created_at: new Date().toISOString(),
          processed: false,
          ...payload,
        };
        if (webhookStore.rows.has(row.webhook_event_id as string)) {
          return { data: null, error: { code: '23505', message: 'duplicate' } };
        }
        webhookStore.rows.set(row.webhook_event_id as string, row);
        return { data: row, error: null };
      }
      if (mode === 'update') {
        for (const row of webhookStore.rows.values()) {
          if (match(row)) Object.assign(row, payload);
        }
        return { data: null, error: null };
      }
      const found = [...webhookStore.rows.values()].filter(match);
      if (single) {
        return found.length
          ? { data: found[0], error: null }
          : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
      }
      return { data: found, error: null };
    };

    const builder: Record<string, unknown> = {
      select: () => builder,
      eq: (k: string, v: unknown) => {
        filters[k] = v;
        return builder;
      },
      insert: (row: Record<string, unknown>) => {
        mode = 'insert';
        payload = row;
        return builder;
      },
      update: (row: Record<string, unknown>) => {
        mode = 'update';
        payload = row;
        return builder;
      },
      single: () => exec(true),
      maybeSingle: () => exec(true),
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
        exec(false).then(res, rej),
    };
    return builder;
  };
  return { supabaseAdmin: { from } };
});

import { stateEngine, PaymentState } from '../services/paymentStateEngine';
import {
  logWebhookEvent,
  getWebhookEvent,
  isWebhookProcessed,
  markWebhookEventAsProcessed,
} from '../services/webhookEventLogger';
import { mapMpStatusToState } from '../services/webhookPaymentProcessor';

beforeEach(() => webhookStore.rows.clear());

describe('Payment State Engine', () => {
  describe('isTransitionAllowed', () => {
    it('should allow PENDING → APPROVED transition', () => {
      const result = stateEngine.isTransitionAllowed('PENDING', 'APPROVED');
      expect(result).toBe(true);
    });

    it('should allow APPROVED → ACTIVE transition', () => {
      const result = stateEngine.isTransitionAllowed('APPROVED', 'ACTIVE');
      expect(result).toBe(true);
    });

    it('should allow APPROVED → PENDING for provider reconciliation', () => {
      // Legal desde que existe SYNCED_FROM_PROVIDER: un pago aprobado que el
      // provider reporta distinto vuelve a PENDING para re-procesar webhook.
      const result = stateEngine.isTransitionAllowed('APPROVED', 'PENDING');
      expect(result).toBe(true);
    });

    it('should reject ACTIVE → APPROVED transition (illegal)', () => {
      const result = stateEngine.isTransitionAllowed('ACTIVE', 'APPROVED');
      expect(result).toBe(false);
    });

    it('should reject REJECTED → APPROVED transition (terminal state)', () => {
      const result = stateEngine.isTransitionAllowed('REJECTED', 'APPROVED');
      expect(result).toBe(false);
    });

    it('should allow idempotent PENDING → PENDING transition', () => {
      const result = stateEngine.isTransitionAllowed('PENDING', 'PENDING');
      expect(result).toBe(true);
    });

    it('should allow ACTIVE → CANCELLED transition', () => {
      const result = stateEngine.isTransitionAllowed('ACTIVE', 'CANCELLED');
      expect(result).toBe(true);
    });

    it('should allow ACTIVE → REFUNDED transition', () => {
      const result = stateEngine.isTransitionAllowed('ACTIVE', 'REFUNDED');
      expect(result).toBe(true);
    });

    it('should reject CANCELLED → ACTIVE transition (terminal state)', () => {
      const result = stateEngine.isTransitionAllowed('CANCELLED', 'ACTIVE');
      expect(result).toBe(false);
    });
  });

  describe('State transition matrix validation', () => {
    const legalTransitions: Record<PaymentState, PaymentState[]> = {
      PENDING: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
      APPROVED: ['ACTIVE', 'REFUNDED', 'CANCELLED', 'PENDING'],
      ACTIVE: ['CANCELLED', 'REFUNDED'],
      REJECTED: [],
      CANCELLED: [],
      REFUNDED: [],
      EXPIRED: [],
      MISSING_AT_PROVIDER: [],
      SYNCED_FROM_PROVIDER: ['PENDING'],
    };

    it('should enforce complete state transition matrix', () => {
      for (const [from, allowedTo] of Object.entries(legalTransitions)) {
        for (const to of Object.keys(legalTransitions) as PaymentState[]) {
          const isAllowed = stateEngine.isTransitionAllowed(from as PaymentState, to);
          const shouldBeAllowed = allowedTo.includes(to);
          expect(isAllowed).toBe(shouldBeAllowed);
        }
      }
    });
  });
});

describe('Webhook Event Logger', () => {
  describe('logWebhookEvent', () => {
    it('should log a webhook event and return ID', async () => {
      const webhookId = `test-${Date.now()}`;
      const result = await logWebhookEvent({
        webhook_event_id: webhookId,
        provider: 'mercadopago',
        topic: 'payment',
        resource_id: 'MP12345',
        action: 'payment.created',
        raw_body: { id: 'MP12345', status: 'approved' },
        source: 'webhook',
        signature_valid: true,
        timestamp_valid: true,
        received_at: new Date(),
      });

      expect(result.id).toBeDefined();
      expect(result.logged_at).toBeInstanceOf(Date);
    });

    it('should handle idempotent duplicate webhook events', async () => {
      const webhookId = `test-idempotent-${Date.now()}`;
      const event = {
        webhook_event_id: webhookId,
        provider: 'mercadopago' as const,
        topic: 'payment',
        resource_id: 'MP12345',
        action: 'payment.created',
        raw_body: { id: 'MP12345', status: 'approved' },
        source: 'webhook' as const,
        signature_valid: true,
        timestamp_valid: true,
        received_at: new Date(),
      };

      const result1 = await logWebhookEvent(event);
      const result2 = await logWebhookEvent(event);

      // Both should succeed and return the same ID (idempotent)
      expect(result1.id).toBe(result2.id);
    });
  });

  describe('getWebhookEvent', () => {
    it('should retrieve a logged webhook event', async () => {
      const webhookId = `test-get-${Date.now()}`;
      const logged = await logWebhookEvent({
        webhook_event_id: webhookId,
        provider: 'mercadopago',
        topic: 'payment',
        resource_id: 'MP12345',
        action: 'payment.approved',
        raw_body: { id: 'MP12345', status: 'approved' },
        source: 'webhook',
        signature_valid: true,
        timestamp_valid: true,
        received_at: new Date(),
      });

      const retrieved = await getWebhookEvent(webhookId);
      expect(retrieved).toBeDefined();
      expect(retrieved?.webhook_event_id).toBe(webhookId);
      expect(retrieved?.action).toBe('payment.approved');
    });

    it('should return null for non-existent webhook event', async () => {
      const webhookId = `non-existent-${Date.now()}`;
      const result = await getWebhookEvent(webhookId);
      expect(result).toBeNull();
    });
  });

  describe('isWebhookProcessed', () => {
    it('should return false for non-processed webhook', async () => {
      const webhookId = `test-unprocessed-${Date.now()}`;
      await logWebhookEvent({
        webhook_event_id: webhookId,
        provider: 'mercadopago',
        topic: 'payment',
        resource_id: 'MP12345',
        action: 'payment.created',
        raw_body: { id: 'MP12345' },
        source: 'webhook',
        signature_valid: true,
        timestamp_valid: true,
        received_at: new Date(),
      });

      const isProcessed = await isWebhookProcessed(webhookId);
      expect(isProcessed).toBe(false);
    });

    it('should return true after marking webhook as processed', async () => {
      const webhookId = `test-mark-processed-${Date.now()}`;
      await logWebhookEvent({
        webhook_event_id: webhookId,
        provider: 'mercadopago',
        topic: 'payment',
        resource_id: 'MP12345',
        action: 'payment.created',
        raw_body: { id: 'MP12345' },
        source: 'webhook',
        signature_valid: true,
        timestamp_valid: true,
        received_at: new Date(),
      });

      await markWebhookEventAsProcessed(webhookId);
      const isProcessed = await isWebhookProcessed(webhookId);
      expect(isProcessed).toBe(true);
    });
  });
});

describe('Webhook Payment Processor', () => {
  describe('mapMpStatusToState', () => {
    it('should map "pending" to PENDING', () => {
      expect(mapMpStatusToState('pending')).toBe('PENDING');
    });

    it('should map "approved" to APPROVED', () => {
      expect(mapMpStatusToState('approved')).toBe('APPROVED');
    });

    it('should map "rejected" to REJECTED', () => {
      expect(mapMpStatusToState('rejected')).toBe('REJECTED');
    });

    it('should map "cancelled" to CANCELLED', () => {
      expect(mapMpStatusToState('cancelled')).toBe('CANCELLED');
    });

    it('should map "refunded" to REFUNDED', () => {
      expect(mapMpStatusToState('refunded')).toBe('REFUNDED');
    });

    it('should map "in_process" to PENDING', () => {
      expect(mapMpStatusToState('in_process')).toBe('PENDING');
    });

    it('should map "authorized" to PENDING', () => {
      expect(mapMpStatusToState('authorized')).toBe('PENDING');
    });

    it('should map "charged_back" to REJECTED', () => {
      expect(mapMpStatusToState('charged_back')).toBe('REJECTED');
    });

    it('should default unknown status to PENDING', () => {
      expect(mapMpStatusToState('unknown_status')).toBe('PENDING');
    });

    it('should be case-insensitive', () => {
      expect(mapMpStatusToState('APPROVED')).toBe('APPROVED');
      expect(mapMpStatusToState('ApProVeD')).toBe('APPROVED');
    });
  });
});
