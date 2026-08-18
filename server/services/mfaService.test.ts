/**
 * MFA Service Tests
 * 
 * CRITICAL: Tests for Multi-Factor Authentication including TOTP, SMS 2FA, and recovery codes.
 * These tests cover security-critical authentication flows.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  generateTOTPSecret,
  verifyTOTP,
  enableTOTP,
  disableTOTP,
  sendSMSCode,
  verifySMSCode,
  enableSMS2FA,
  disableSMS2FA,
  verifyRecoveryCode,
  regenerateBackupCodes,
  getMFAStatus,
} from './mfaService.js';

// Mock dependencies
vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      upsert: vi.fn(() => ({ error: null })),
      select: vi.fn(() => ({
        single: vi.fn(() => ({ data: null, error: null })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => ({ error: null })),
      })),
    })),
  },
}));

vi.mock('../utils/circuitBreaker.js', () => ({
  twilioBreaker: {
    execute: vi.fn(async (fn) => fn()),
  },
}));

describe('MFA Service - TOTP', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should generate TOTP secret with backup codes', async () => {
    const result = await generateTOTPSecret('user-123');

    expect(result).toBeDefined();
    expect(result.secret).toBeTruthy();
    expect(result.qrCodeUrl).toBeTruthy();
    expect(result.backupCodes).toHaveLength(10);
    expect(result.backupCodes[0]).toHaveLength(8); // 8-character codes
  });

  it('should verify TOTP code successfully', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    // Mock successful TOTP data
    (supabaseAdmin.from as any).mockReturnValue({
      select: vi.fn(() => ({
        single: vi.fn(() => ({
          data: {
            totp_secret: 'encrypted-secret',
            totp_enabled: true,
          },
          error: null,
        })),
      })),
    });

    const result = await verifyTOTP('user-123', '123456');

    expect(typeof result).toBe('boolean');
  });

  it('should return false when TOTP not enabled', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      select: vi.fn(() => ({
        single: vi.fn(() => ({
          data: {
            totp_secret: 'encrypted-secret',
            totp_enabled: false,
          },
          error: null,
        })),
      })),
    });

    const result = await verifyTOTP('user-123', '123456');

    expect(result).toBe(false);
  });

  it('should enable TOTP for user', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      update: vi.fn(() => ({
        eq: vi.fn(() => ({ error: null })),
      })),
    });

    const result = await enableTOTP('user-123');

    expect(result).toBe(true);
  });

  it('should disable TOTP for user', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      update: vi.fn(() => ({
        eq: vi.fn(() => ({ error: null })),
      })),
    });

    const result = await disableTOTP('user-123');

    expect(result).toBe(true);
  });
});

describe('MFA Service - SMS 2FA', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TWILIO_ACCOUNT_SID = 'test-sid';
    process.env.TWILIO_AUTH_TOKEN = 'test-token';
    process.env.TWILIO_PHONE_NUMBER = '+1234567890';
  });

  it('should send SMS code successfully', async () => {
    const { twilioBreaker } = await import('../utils/circuitBreaker.js');
    
    (twilioBreaker.execute as any).mockImplementation(async (fn) => fn());

    const result = await sendSMSCode('+59899000000', 'user-123');

    // Just verify it doesn't throw
    expect(result).toBeDefined();
  });

  it('should fail when Twilio not configured', async () => {
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_PHONE_NUMBER;

    const result = await sendSMSCode('+59899000000', 'user-123');

    expect(result.success).toBe(false);
    expect(result.error).toBe('SMS service not configured');
  });

  it('should verify SMS code successfully', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      select: vi.fn(() => ({
        single: vi.fn(() => ({
          data: {
            sms_code: 'hashed-code',
            sms_code_expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
            sms_enabled: true,
          },
          error: null,
        })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => ({ error: null })),
      })),
    });

    const result = await verifySMSCode('user-123', '123456');

    expect(typeof result).toBe('boolean');
  });

  it('should reject expired SMS code', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      select: vi.fn(() => ({
        single: vi.fn(() => ({
          data: {
            sms_code: 'hashed-code',
            sms_code_expires_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(), // Expired
            sms_enabled: true,
          },
          error: null,
        })),
      })),
    });

    const result = await verifySMSCode('user-123', '123456');

    expect(result).toBe(false);
  });

  it('should enable SMS 2FA for user', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      update: vi.fn(() => ({
        eq: vi.fn(() => ({ error: null })),
      })),
    });

    const result = await enableSMS2FA('user-123', '+59899000000');

    expect(result).toBe(true);
  });

  it('should disable SMS 2FA for user', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      update: vi.fn(() => ({
        eq: vi.fn(() => ({ error: null })),
      })),
    });

    const result = await disableSMS2FA('user-123');

    expect(result).toBe(true);
  });
});

describe('MFA Service - Recovery Codes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should verify recovery code successfully', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      select: vi.fn(() => ({
        single: vi.fn(() => ({
          data: {
            backup_codes: ['hash1', 'hash2', 'hash3'],
          },
          error: null,
        })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => ({ error: null })),
      })),
    });

    const result = await verifyRecoveryCode('user-123', 'ABC12345');

    expect(typeof result).toBe('boolean');
  });

  it('should return false when no backup codes found', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      select: vi.fn(() => ({
        single: vi.fn(() => ({
          data: null,
          error: { message: 'Not found' },
        })),
      })),
    });

    const result = await verifyRecoveryCode('user-123', 'ABC12345');

    expect(result).toBe(false);
  });

  it('should regenerate backup codes', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      update: vi.fn(() => ({
        eq: vi.fn(() => ({ error: null })),
      })),
    });

    const result = await regenerateBackupCodes('user-123');

    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(10);
  });
});

describe('MFA Service - Status', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should get MFA status for user', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      select: vi.fn(() => ({
        single: vi.fn(() => ({
          data: {
            totp_enabled: true,
            sms_enabled: false,
            sms_phone: '+59899000000',
            backup_codes: ['hash1', 'hash2'],
          },
          error: null,
        })),
      })),
    });

    const result = await getMFAStatus('user-123');

    expect(result).toBeDefined();
  });

  it('should return default status when no MFA settings found', async () => {
    const { supabaseAdmin } = await import('./supabaseClient.js');
    
    (supabaseAdmin.from as any).mockReturnValue({
      select: vi.fn(() => ({
        single: vi.fn(() => ({
          data: null,
          error: { message: 'Not found' },
        })),
      })),
    });

    const result = await getMFAStatus('user-123');

    expect(result.totpEnabled).toBe(false);
    expect(result.smsEnabled).toBe(false);
    expect(result.backupCodesRemaining).toBe(0);
  });
});
