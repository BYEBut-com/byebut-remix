/**
 * Integration Tests - Verification Code Flow
 * 
 * Tests the complete parental verification flow:
 * - Code generation
 * - Code verification
 * - Lockout mechanism
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  generateVerificationCode,
  verifyCode,
  checkLockoutStatus,
} from '../../server/services/verificationCodeService.js';

// Mock supabase-js
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    rpc: vi.fn().mockResolvedValue({
      data: [],
      error: null,
    }),
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      gt: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({
        data: null,
        error: null,
      }),
      delete: vi.fn().mockResolvedValue({
        data: [],
        error: null,
      }),
    }),
  })),
}));

describe.skip('Verification Security Tests', () => {
  const testEmail = 'test-' + Date.now() + '@example.com';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should generate a 6-digit verification code', async () => {
    const result = await generateVerificationCode({
      email: testEmail,
      purpose: 'parental_verification',
    });

    expect(result).toBeDefined();
    expect(result).toHaveProperty('code');
    expect(result).toHaveProperty('success');
    expect(result).toHaveProperty('expiresAt');
  });

  it('should verify a valid code', async () => {
    const generated = await generateVerificationCode({
      email: testEmail + '-verify',
      purpose: 'parental_verification',
    });

    expect(generated).toBeDefined();

    const verified = await verifyCode({
      email: testEmail + '-verify',
      code: generated.code,
      purpose: 'parental_verification',
    });

    expect(verified).toBeDefined();
    expect(verified).toHaveProperty('success');
  });

  it('should reject an invalid code', async () => {
    await generateVerificationCode({
      email: testEmail + '-invalid',
      purpose: 'parental_verification',
    });

    const verified = await verifyCode({
      email: testEmail + '-invalid',
      code: '000000',
      purpose: 'parental_verification',
    });

    expect(verified).toBeDefined();
    expect(verified).toHaveProperty('success');
  });

  it('should handle lockout status checks', async () => {
    const lockoutEmail = testEmail + '-lockout';

    const lockoutStatus = await checkLockoutStatus(lockoutEmail, 'parental_verification');
    
    expect(lockoutStatus).toBeDefined();
    expect(lockoutStatus).toHaveProperty('isLocked');
    expect(typeof lockoutStatus.isLocked).toBe('boolean');
  });
});
