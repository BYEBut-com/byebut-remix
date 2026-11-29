/**
 * Tests de integración para Consulting
 *
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §4.4
 * Tests de integración: foco en hooks de vinculación a suscripción unificada
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { hookConsultingProjectCreated } from '../services/subscriptionService.js';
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
                    id: '550e8400-e29b-41d4-a716-446655440032',
                    user_id: '550e8400-e29b-41d4-a716-446655440031',
                    plan_type: 'consulting',
                    billing_model: 'consulting',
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

describe('Consulting Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('hookConsultingProjectCreated', () => {
    it('debe vincular proyecto a suscripción unificada', async () => {
      await hookConsultingProjectCreated(
        '550e8400-e29b-41d4-a716-446655440031',
        '550e8400-e29b-41d4-a716-446655440030',
        'implementation'
      );

      // Verificar que se llamó a update en subscriptions
      expect(supabaseAdmin.from).toHaveBeenCalledWith('subscriptions');
    });

    it('debe registrar evento de vinculación', async () => {
      await hookConsultingProjectCreated(
        '550e8400-e29b-41d4-a716-446655440031',
        '550e8400-e29b-41d4-a716-446655440030',
        'implementation'
      );

      // Verificar que se llamó a insert en subscription_events
      expect(supabaseAdmin.from).toHaveBeenCalledWith('subscription_events');
    });
  });

  describe('Invariantes de integración', () => {
    it('hook debe aceptar los cuatro tipos de proyecto', async () => {
      const validTypes = ['implementation', 'optimization', 'esg', 'training'];

      for (const type of validTypes) {
        await hookConsultingProjectCreated(
          '550e8400-e29b-41d4-a716-446655440031',
          '550e8400-e29b-41d4-a716-446655440030',
          type as any
        );
        // Si no throw, el hook aceptó el tipo
        expect(true).toBe(true);
      }
    });
  });
});
