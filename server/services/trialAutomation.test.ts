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
  });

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
