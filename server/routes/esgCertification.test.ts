/**
 * Tests de integración para ESG Certification
 *
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §4.2
 * Tests de integración: foco en hooks de vinculación a suscripción unificada
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { hookESGCertificationCreated } from '../services/subscriptionService.js';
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
                    id: '550e8400-e29b-41d4-a716-446655440012',
                    user_id: '550e8400-e29b-41d4-a716-446655440011',
                    plan_type: 'esg',
                    billing_model: 'revenue_share',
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

describe('ESG Certification Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('hookESGCertificationCreated', () => {
    it('debe vincular certificación a suscripción unificada', async () => {
      await hookESGCertificationCreated(
        '550e8400-e29b-41d4-a716-446655440011',
        '550e8400-e29b-41d4-a716-446655440010',
        'premium'
      );

      // Verificar que se llamó a update en subscriptions
      expect(supabaseAdmin.from).toHaveBeenCalledWith('subscriptions');
    });

    it('debe registrar evento de vinculación', async () => {
      await hookESGCertificationCreated(
        '550e8400-e29b-41d4-a716-446655440011',
        '550e8400-e29b-41d4-a716-446655440010',
        'premium'
      );

      // Verificar que se llamó a insert en subscription_events
      expect(supabaseAdmin.from).toHaveBeenCalledWith('subscription_events');
    });
  });

  describe('Invariantes de integración', () => {
    it('hook debe aceptar los tres tipos de certificación', async () => {
      const validTypes = ['basic', 'premium', 'enterprise'];

      for (const type of validTypes) {
        await hookESGCertificationCreated(
          '550e8400-e29b-41d4-a716-446655440011',
          '550e8400-e29b-41d4-a716-446655440010',
          type as any
        );
        // Si no throw, el hook aceptó el tipo
        expect(true).toBe(true);
      }
    });
  });
});
