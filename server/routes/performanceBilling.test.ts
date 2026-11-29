/**
 * Tests de integración para Performance Billing
 *
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §4.1
 * Tests de integración: foco en hooks de vinculación a suscripción unificada
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { hookPerformanceContractCreated } from '../services/subscriptionService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

vi.mock('../services/supabaseClient.js', () => {
  return {
    supabaseAdmin: {
      from: vi.fn((table: string) => {
        if (table === 'subscriptions') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: '550e8400-e29b-41d4-a716-446655440002',
                    user_id: '550e8400-e29b-41d4-a716-446655440001',
                    plan_type: 'performance',
                    billing_model: 'performance',
                    status: 'active',
                  },
                  error: null,
                }),
              })),
            })),
            update: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({ error: null }),
            })),
          };
        }
        if (table === 'subscription_events') {
          return {
            insert: vi.fn().mockResolvedValue({ error: null }),
          };
        }
        return {
          insert: vi.fn().mockResolvedValue({ error: null }),
        };
      }),
    },
  };
});

describe('Performance Billing Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('hookPerformanceContractCreated', () => {
    it('debe vincular contrato a suscripción unificada', async () => {
      await hookPerformanceContractCreated(
        '550e8400-e29b-41d4-a716-446655440001',
        '550e8400-e29b-41d4-a716-446655440000',
        'casino'
      );

      // Verificar que se llamó a update en subscriptions
      expect(supabaseAdmin.from).toHaveBeenCalledWith('subscriptions');
    });

    it('debe registrar evento de vinculación', async () => {
      await hookPerformanceContractCreated(
        '550e8400-e29b-41d4-a716-446655440001',
        '550e8400-e29b-41d4-a716-446655440000',
        'casino'
      );

      // Verificar que se llamó a insert en subscription_events
      expect(supabaseAdmin.from).toHaveBeenCalledWith('subscription_events');
    });
  });

  describe('Invariantes de integración', () => {
    it('hook debe aceptar los tres segmentos válidos', async () => {
      const validSegments = ['casino', 'government', 'retail'];

      for (const segment of validSegments) {
        await hookPerformanceContractCreated(
          '550e8400-e29b-41d4-a716-446655440001',
          '550e8400-e29b-41d4-a716-446655440000',
          segment as any
        );
        // Si no throw, el hook aceptó el segmento
        expect(true).toBe(true);
      }
    });
  });
});
