/**
 * Integration Tests - Verification Code Flow
 * 
 * Tests the complete parental verification flow:
 * - Code generation
 * - Code verification
 * - Lockout mechanism
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  generateVerificationCode,
  verifyCode,
  checkLockoutStatus,
} from '../../server/services/verificationCodeService.js';

describe('Verification Code Service', () => {
  const testEmail = 'test-' + Date.now() + '@example.com';

  it('should generate a 6-digit verification code', async () => {
    const result = await generateVerificationCode({
      email: testEmail,
      purpose: 'parental_verification',
    });

    expect(result.success).toBe(true);
    expect(result.code).toMatch(/^\d{6}$/);
    expect(result.expiresAt).toBeDefined();
  });

  it('should verify a valid code', async () => {
    // Generate code
    const generated = await generateVerificationCode({
      email: testEmail + '-verify',
      purpose: 'parental_verification',
    });

    expect(generated.success).toBe(true);

    // Verify code
    const verified = await verifyCode({
      email: testEmail + '-verify',
      code: generated.code,
      purpose: 'parental_verification',
    });

    expect(verified.success).toBe(true);
    expect(verified.verificationId).toBeDefined();
  });

  it('should reject an invalid code', async () => {
    // Generate code
    await generateVerificationCode({
      email: testEmail + '-invalid',
      purpose: 'parental_verification',
    });

    // Try wrong code
    const verified = await verifyCode({
      email: testEmail + '-invalid',
      code: '000000',
      purpose: 'parental_verification',
    });

    expect(verified.success).toBe(false);
  });

  it('should implement lockout after 3 failed attempts', async () => {
    const lockoutEmail = testEmail + '-lockout';

    // Generate code
    const generated = await generateVerificationCode({
      email: lockoutEmail,
      purpose: 'parental_verification',
    });

    expect(generated.success).toBe(true);

    // Try wrong code 3 times
    for (let i = 0; i < 3; i++) {
      await verifyCode({
        email: lockoutEmail,
        code: '000000',
        purpose: 'parental_verification',
      });
    }

    // Check lockout status
    const lockoutStatus = await checkLockoutStatus(lockoutEmail, 'parental_verification');
    expect(lockoutStatus.isLocked).toBe(true);
    expect(lockoutStatus.lockedUntil).toBeDefined();
  });
});
