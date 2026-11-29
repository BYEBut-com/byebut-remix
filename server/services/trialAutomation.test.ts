/**
 * Trial Automation Service Tests
 *
 * Tests para:
 * - Detección de trials por expirar
 * - Envío de emails de advertencia
 * - Procesamiento de trial expiration
 * - Auto-charge (placeholder)
 * - Conversión a free plan
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getTrialsExpiringSoon,
  getExpiredTrials,
  sendTrialExpiringWarning,
  processExpiredTrial,
  runTrialAutomationJob,
} from './trialAutomation.js';
import { supabaseAdmin } from './supabaseClient.js';
import { sendEmail } from './emailService.js';
import { findAuthorizedPreapprovalByEmail } from './mercadoPago.js';

// Mock dependencies
vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          lte: vi.fn(() => ({
            gt: vi.fn(() => ({
              then: vi.fn(),
            })),
          })),
          lt: vi.fn(() => ({
            then: vi.fn(),
          })),
        })),
        update: vi.fn(() => ({
          eq: vi.fn(() => ({
            error: null,
          })),
        })),
      })),
    })),
  },
}));

vi.mock('./emailService.js', () => ({
  sendEmail: vi.fn(() => Promise.resolve(true)),
  getTrialExpiringEmailTemplate: vi.fn(() => ({ to: '', subject: '', htmlContent: '' })),
  getTrialExpiredEmailTemplate: vi.fn((userName: string, checkoutLink?: string) => ({
    to: '',
    subject: '',
    htmlContent: '',
    checkoutLink,
  })),
}));

describe('Trial Automation Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default del mock global (vitest.setup.ts): sin preapproval autorizado.
    vi.mocked(findAuthorizedPreapprovalByEmail).mockResolvedValue(null);
  });

  /**
   * Mock de supabaseAdmin.from('subscriptions') que soporta tanto el update
   * de conversión a free (.update().eq() awaited) como el de auto-charge
   * (.update().eq().eq().select() awaited). `updateResult` aplica a TODOS
   * los updates — los tests que necesitan distinción usan updateSpy.
   */
  function mockSubscriptionUpdates(updateResult: { data: any; error: any }) {
    const updateSpy = vi.fn(() => {
      const eqNode: any = {
        eq: vi.fn(() => eqNode),
        select: vi.fn(() => Promise.resolve(updateResult)),
        then: (onFulfilled: any, onRejected: any) =>
          Promise.resolve({ error: updateResult.error }).then(onFulfilled, onRejected),
      };
      return { eq: vi.fn(() => eqNode) };
    });
    vi.mocked(supabaseAdmin.from).mockImplementation(() => ({ update: updateSpy }) as any);
    return updateSpy;
  }

  describe('getTrialsExpiringSoon', () => {
    it('should fetch trials expiring within specified days', async () => {
      const mockData = [
        {
          id: 'sub-1',
          user_id: 'user-1',
          plan_type: 'family',
          status: 'trial',
          trial_ends_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          external_reference: 'BB-FAM-123',
          payment_provider: 'mercadopago',
          profiles: {
            email: 'test@example.com',
            full_name: 'Test User',
          },
        },
      ];

      vi.mocked(supabaseAdmin.from).mockReturnValue({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            lte: vi.fn(() => ({
              gt: vi.fn(() => ({
                then: vi.fn((callback) => callback({ data: mockData, error: null })),
              })),
            })),
          })),
        })),
      } as any);

      const trials = await getTrialsExpiringSoon(3);

      expect(trials).toHaveLength(1);
      expect(trials[0].user_email).toBe('test@example.com');
      expect(trials[0].user_name).toBe('Test User');
    });

    it('should handle database errors', async () => {
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            lte: vi.fn(() => ({
              gt: vi.fn(() => ({
                then: vi.fn((callback) => callback({ data: null, error: new Error('DB Error') })),
              })),
            })),
          })),
        })),
      } as any);

      await expect(getTrialsExpiringSoon(3)).rejects.toThrow('DB Error');
    });
  });

  describe('getExpiredTrials', () => {
    it('should fetch trials that have already expired', async () => {
      const mockData = [
        {
          id: 'sub-2',
          user_id: 'user-2',
          plan_type: 'family',
          status: 'trial',
          trial_ends_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          external_reference: 'BB-FAM-456',
          payment_provider: 'mercadopago',
          profiles: {
            email: 'expired@example.com',
            full_name: 'Expired User',
          },
        },
      ];

      vi.mocked(supabaseAdmin.from).mockReturnValue({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            lt: vi.fn(() => ({
              then: vi.fn((callback) => callback({ data: mockData, error: null })),
            })),
          })),
        })),
      } as any);

      const trials = await getExpiredTrials();

      expect(trials).toHaveLength(1);
      expect(trials[0].user_email).toBe('expired@example.com');
    });
  });

  describe('sendTrialExpiringWarning', () => {
    it('should send warning email for trial expiring soon', async () => {
      const trial = {
        id: 'sub-1',
        user_id: 'user-1',
        plan_type: 'family',
        status: 'trial',
        trial_ends_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
        user_email: 'test@example.com',
        user_name: 'Test User',
        external_reference: 'BB-FAM-123',
        payment_provider: 'mercadopago',
      };

      const sent = await sendTrialExpiringWarning(trial);

      expect(sent).toBe(true);
      expect(sendEmail).toHaveBeenCalled();
    });

    it('should return false if no email is available', async () => {
      const trial = {
        id: 'sub-1',
        user_id: 'user-1',
        plan_type: 'family',
        status: 'trial',
        trial_ends_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
        user_email: undefined,
        user_name: 'Test User',
        external_reference: 'BB-FAM-123',
        payment_provider: 'mercadopago',
      };

      const sent = await sendTrialExpiringWarning(trial);

      expect(sent).toBe(false);
      expect(sendEmail).not.toHaveBeenCalled();
    });
  });

  describe('processExpiredTrial', () => {
    it('should convert expired trial to free plan', async () => {
      const trial = {
        id: 'sub-2',
        user_id: 'user-2',
        plan_type: 'family',
        status: 'trial',
        trial_ends_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        user_email: 'expired@example.com',
        user_name: 'Expired User',
        external_reference: 'BB-FAM-456',
        payment_provider: 'mercadopago',
      };

      vi.mocked(supabaseAdmin.from).mockReturnValue({
        update: vi.fn(() => ({
          eq: vi.fn(() => ({
            error: null,
          })),
        })),
      } as any);

      const result = await processExpiredTrial(trial);

      expect(result.autoCharged).toBe(false);
      expect(result.convertedToFree).toBe(true);
      expect(result.emailSent).toBe(true);
      expect(result.checkoutLink).toBeDefined();
      expect(result.checkoutLink).toContain('/checkout');
      expect(result.checkoutLink).toContain('trial_expired=true');
      expect(supabaseAdmin.from).toHaveBeenCalledWith('subscriptions');
    });

    it('should not send email if user_email is missing', async () => {
      const trial = {
        id: 'sub-2',
        user_id: 'user-2',
        plan_type: 'family',
        status: 'trial',
        trial_ends_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        user_email: undefined,
        user_name: 'Expired User',
        external_reference: 'BB-FAM-456',
        payment_provider: 'mercadopago',
      };

      vi.mocked(supabaseAdmin.from).mockReturnValue({
        update: vi.fn(() => ({
          eq: vi.fn(() => ({
            error: null,
          })),
        })),
      } as any);

      const result = await processExpiredTrial(trial);

      expect(result.autoCharged).toBe(false);
      expect(result.convertedToFree).toBe(true);
      expect(result.emailSent).toBe(false);
    });

    it('should handle database update errors', async () => {
      const trial = {
        id: 'sub-2',
        user_id: 'user-2',
        plan_type: 'family',
        status: 'trial',
        trial_ends_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        user_email: 'expired@example.com',
        user_name: 'Expired User',
        external_reference: 'BB-FAM-456',
        payment_provider: 'mercadopago',
      };

      vi.mocked(supabaseAdmin.from).mockReturnValue({
        update: vi.fn(() => ({
          eq: vi.fn(() => ({
            error: new Error('Update failed'),
          })),
        })),
      } as any);

      await expect(processExpiredTrial(trial)).rejects.toThrow('Update failed');
    });
  });

  describe('attemptAutoCharge (via processExpiredTrial)', () => {
    const baseTrial = {
      id: 'sub-9',
      user_id: 'user-9',
      plan_type: 'family',
      status: 'trial',
      trial_ends_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      user_email: 'payer@example.com',
      user_name: 'Payer',
      external_reference: 'signup-user-9-family-9.99-123',
      payment_provider: 'mercadopago',
      mercado_pago_id: 'plan-abc-123',
    };

    it('auto-charges when MP returns an authorized preapproval matched by plan id', async () => {
      vi.mocked(findAuthorizedPreapprovalByEmail).mockResolvedValue({
        id: 'preapproval-1',
        status: 'authorized',
        preapproval_plan_id: 'plan-abc-123',
      });
      const updateSpy = mockSubscriptionUpdates({ data: [{ id: 'sub-9' }], error: null });

      const result = await processExpiredTrial(baseTrial);

      expect(result.autoCharged).toBe(true);
      expect(result.convertedToFree).toBe(false);
      expect(result.emailSent).toBe(false);
      // Se pasan AMBAS keys: external_reference y el plan id (mercado_pago_id)
      // — MP no documenta external_reference en preapproval_plan, el link
      // verificable es preapproval_plan_id.
      expect(findAuthorizedPreapprovalByEmail).toHaveBeenCalledWith(
        'payer@example.com',
        'signup-user-9-family-9.99-123',
        'plan-abc-123'
      );
      // Update de activación: status active + mp_preapproval_id, con guard
      // .eq('status','trial') para no pisar una fila ya reconciliada.
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'active',
          mp_preapproval_id: 'preapproval-1',
        })
      );
    });

    it('does not convert to free when the trial row was already reconciled (0 rows updated)', async () => {
      vi.mocked(findAuthorizedPreapprovalByEmail).mockResolvedValue({
        id: 'preapproval-1',
        status: 'authorized',
      });
      // Guard .eq('status','trial') no matchea → webhook ya activó la fila.
      mockSubscriptionUpdates({ data: [], error: null });

      const result = await processExpiredTrial(baseTrial);

      // success=true ⇒ processExpiredTrial NO convierte a free ni envía email.
      expect(result.autoCharged).toBe(true);
      expect(result.convertedToFree).toBe(false);
      expect(result.emailSent).toBe(false);
      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('does not call MP search when neither external_reference nor plan id exist', async () => {
      const trial = { ...baseTrial, external_reference: undefined, mercado_pago_id: undefined };
      mockSubscriptionUpdates({ data: [{ id: 'sub-9' }], error: null });

      const result = await processExpiredTrial(trial);

      expect(findAuthorizedPreapprovalByEmail).not.toHaveBeenCalled();
      expect(result.autoCharged).toBe(false);
      expect(result.convertedToFree).toBe(true);
    });

    it('converts to free when MP has no authorized preapproval', async () => {
      vi.mocked(findAuthorizedPreapprovalByEmail).mockResolvedValue(null);
      mockSubscriptionUpdates({ data: [{ id: 'sub-9' }], error: null });

      const result = await processExpiredTrial(baseTrial);

      expect(result.autoCharged).toBe(false);
      expect(result.convertedToFree).toBe(true);
      expect(result.checkoutLink).toContain('trial_expired=true');
    });
  });

  describe('runTrialAutomationJob', () => {
    it('should process expiring and expired trials', async () => {
      const expiringTrials = [
        {
          id: 'sub-1',
          user_id: 'user-1',
          plan_type: 'family',
          status: 'trial',
          trial_ends_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          external_reference: 'BB-FAM-123',
          payment_provider: 'mercadopago',
          profiles: { email: 'test@example.com', full_name: 'Test User' },
        },
      ];

      const expiredTrials = [
        {
          id: 'sub-2',
          user_id: 'user-2',
          plan_type: 'family',
          status: 'trial',
          trial_ends_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          external_reference: 'BB-FAM-456',
          payment_provider: 'mercadopago',
          profiles: { email: 'expired@example.com', full_name: 'Expired User' },
        },
      ];

      // Mock getTrialsExpiringSoon
      vi.mocked(supabaseAdmin.from).mockImplementation((table: string) => {
        if (table === 'subscriptions') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                lte: vi.fn(() => ({
                  gt: vi.fn(() => ({
                    then: vi.fn((callback) => callback({ data: expiringTrials, error: null })),
                  })),
                })),
                lt: vi.fn(() => ({
                  then: vi.fn((callback) => callback({ data: expiredTrials, error: null })),
                })),
              })),
            })),
            update: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({ error: null }),
            })),
          } as any;
        }
        return {} as any;
      });

      const result = await runTrialAutomationJob();

      expect(result.warningsSent).toBe(1);
      expect(result.expiredProcessed).toBe(1);
      expect(result.conversionsToFree).toBe(1);
      expect(result.errors).toBe(0);
    });

    it('should handle errors gracefully and continue processing', async () => {
      const expiringTrials = [
        {
          id: 'sub-1',
          user_id: 'user-1',
          plan_type: 'family',
          status: 'trial',
          trial_ends_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          external_reference: 'BB-FAM-123',
          payment_provider: 'mercadopago',
          profiles: { email: 'test@example.com', full_name: 'Test User' },
        },
      ];

      vi.mocked(sendEmail).mockRejectedValueOnce(new Error('Email delivery failed'));

      vi.mocked(supabaseAdmin.from).mockReturnValue({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            lte: vi.fn(() => ({
              gt: vi.fn(() => ({
                then: vi.fn((callback) => callback({ data: expiringTrials, error: null })),
              })),
            })),
            lt: vi.fn(() => ({
              then: vi.fn((callback) => callback({ data: [], error: null })),
            })),
          })),
        })),
      } as any);

      const result = await runTrialAutomationJob();

      expect(result.warningsSent).toBe(0);
      expect(result.errors).toBe(1);
    });
  });
});
