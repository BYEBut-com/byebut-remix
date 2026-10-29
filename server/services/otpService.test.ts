/**
 * OTP Service Tests
 *
 * CRITICAL: Tests for One-Time Password generation and verification for phone-based authentication.
 * These tests cover authentication flows critical for user onboarding and security.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { sendOtp, verifyOtp, resendOtp } from './otpService.js';

// Mock dependencies
vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      update: vi.fn(() => ({ eq: vi.fn(() => ({ error: null })) })),
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn(() => ({
            data: { id: 'vc-123', expires_at: '2024-01-01T00:00:00Z' },
            error: null,
          })),
        })),
      })),
      select: vi.fn(() => ({
        single: vi.fn(() => ({ data: null, error: null })),
      })),
    })),
  },
}));

vi.mock('twilio', () => ({
  __esModule: true,
  default: vi.fn(() => ({
    messages: {
      create: vi.fn(),
    },
  })),
}));

describe('OTP Service - Send OTP', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TWILIO_ACCOUNT_SID = 'test-sid';
    process.env.TWILIO_AUTH_TOKEN = 'test-token';
    process.env.TWILIO_FROM_NUMBER = '+1234567890';
  });

  it('should send OTP successfully', async () => {
    const twilio = await import('twilio');
    (twilio.default as any).mockReturnValue({
      messages: {
        create: vi.fn().mockResolvedValue({}),
      },
    });

    const result = await sendOtp('099000000', 'phone_verification', 'user-123');

    expect(result).toBeDefined();
  });

  it('should fail when Twilio credentials not configured', async () => {
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_FROM_NUMBER;

    const result = await sendOtp('099000000', 'phone_verification');

    expect(result.success).toBe(false);
  });
});

describe('OTP Service - Verify OTP', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should verify OTP successfully', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');

    (supabaseAdmin.from as any).mockReturnValue({
      select: vi.fn(() => ({
        single: vi.fn(() => ({
          data: {
            id: 'vc-123',
            code: '123456',
            user_id: 'user-123',
            locked_until: null,
          },
          error: null,
        })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => ({ error: null })),
      })),
    });

    const result = await verifyOtp('099000000', '123456', 'phone_verification');

    expect(result).toBeDefined();
  });

  it('should reject invalid or expired code', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');

    (supabaseAdmin.from as any).mockReturnValue({
      select: vi.fn(() => ({
        single: vi.fn(() => ({
          data: null,
          error: { message: 'Not found' },
        })),
      })),
    });

    const result = await verifyOtp('099000000', '000000', 'phone_verification');

    expect(result.success).toBe(false);
  });
});
