/**
 * Tests de integración para Data Analytics
 *
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §4.3
 * Tests de integración: foco en hooks de vinculación a suscripción unificada
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { hookDataSubscriptionCreated } from '../services/subscriptionService.js';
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
                    id: '550e8400-e29b-41d4-a716-446655440022',
                    user_id: '550e8400-e29b-41d4-a716-446655440021',
                    plan_type: 'data_analytics',
                    billing_model: 'data_analytics',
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

describe('Data Analytics Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('hookDataSubscriptionCreated', () => {
    it('debe vincular suscripción de datos a suscripción unificada', async () => {
      await hookDataSubscriptionCreated(
        '550e8400-e29b-41d4-a716-446655440021',
        '550e8400-e29b-41d4-a716-446655440020',
        'analytics'
      );

      // Verificar que se llamó a update en subscriptions
      expect(supabaseAdmin.from).toHaveBeenCalledWith('subscriptions');
    });

    it('debe registrar evento de vinculación', async () => {
      await hookDataSubscriptionCreated(
        '550e8400-e29b-41d4-a716-446655440021',
        '550e8400-e29b-41d4-a716-446655440020',
        'analytics'
      );

      // Verificar que se llamó a insert en subscription_events
      expect(supabaseAdmin.from).toHaveBeenCalledWith('subscription_events');
    });
  });

  describe('Invariantes de integración', () => {
    it('hook debe aceptar los cuatro tipos de servicio', async () => {
      const validTypes = ['analytics', 'benchmarking', 'insights', 'api'];

      for (const type of validTypes) {
        await hookDataSubscriptionCreated(
          '550e8400-e29b-41d4-a716-446655440021',
          '550e8400-e29b-41d4-a716-446655440020',
          type as any
        );
        // Si no throw, el hook aceptó el tipo
        expect(true).toBe(true);
      }
    });
  });
});
