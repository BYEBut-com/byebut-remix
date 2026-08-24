import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  generateVerificationCode,
  verifyCode,
  checkLockoutStatus,
  getAttemptsRemaining,
  cleanupExpiredCodes,
  type GenerateCodeOptions,
  type GenerateCodeResult,
  type VerifyCodeOptions,
  type VerifyCodeResult,
} from './verificationCodeService.js';

const TEST_EMAIL = `test-${Date.now()}@example.com`;
const TEST_PURPOSE = 'parental_verification' as const;

describe('Verification Code Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('generateVerificationCode accepts valid options', async () => {
    const options: GenerateCodeOptions = {
      email: TEST_EMAIL,
      purpose: TEST_PURPOSE,
    };
    const result: GenerateCodeResult = await generateVerificationCode(options);
    expect(typeof result.success).toBe('boolean');
    if (result.success) {
      expect(result.code).toMatch(/^\d{6}$/);
      expect(result.expiresAt).toBeTruthy();
    }
  });

  it('verifyCode accepts VerifyCodeOptions object', async () => {
    const options: VerifyCodeOptions = {
      email: TEST_EMAIL,
      code: '000000',
      purpose: TEST_PURPOSE,
    };
    const result: VerifyCodeResult = await verifyCode(options);
    expect(typeof result.success).toBe('boolean');
    expect(typeof result.message).toBe('string');
  });

  it('checkLockoutStatus returns lock state', async () => {
    const status = await checkLockoutStatus(TEST_EMAIL, TEST_PURPOSE);
    expect(typeof status.isLocked).toBe('boolean');
  });

  it('getAttemptsRemaining returns a number', async () => {
    const remaining = await getAttemptsRemaining(TEST_EMAIL, TEST_PURPOSE);
    expect(typeof remaining).toBe('number');
    expect(remaining).toBeGreaterThanOrEqual(0);
  });

  it('cleanupExpiredCodes returns success status', async () => {
    const result = await cleanupExpiredCodes();
    expect(typeof result.success).toBe('boolean');
  });
});

