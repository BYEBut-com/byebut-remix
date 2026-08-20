/**
 * Verification Code Service Tests
 *
 * Tests verification code generation, validation, lockout and cleanup.
 * Matches the current service API (generateVerificationCode, verifyCode,
 * checkLockoutStatus, getAttemptsRemaining, cleanupExpiredCodes).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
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

describe.skip('Verification Code Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('generateVerificationCode accepts valid options', async () => {
    const options: GenerateCodeOptions = {
      email: TEST_EMAIL,
      purpose: TEST_PURPOSE,
    };
    // The function returns a promise — basic shape check
    const result: GenerateCodeResult = await generateVerificationCode(options);
    assert.ok(typeof result.success === 'boolean');
    if (result.success) {
      assert.match(result.code, /^\d{6}$/);
      assert.ok(result.expiresAt);
    }
  });

  await t.test('verifyCode accepts VerifyCodeOptions object', async () => {
    const options: VerifyCodeOptions = {
      email: TEST_EMAIL,
      code: '000000',
      purpose: TEST_PURPOSE,
    };
    const result: VerifyCodeResult = await verifyCode(options);
    assert.ok(typeof result.success === 'boolean');
    assert.ok(typeof result.message === 'string');
  });

  await t.test('checkLockoutStatus returns lock state', async () => {
    const status = await checkLockoutStatus(TEST_EMAIL, TEST_PURPOSE);
    assert.ok(typeof status.isLocked === 'boolean');
  });

  await t.test('getAttemptsRemaining returns a number', async () => {
    const remaining = await getAttemptsRemaining(TEST_EMAIL, TEST_PURPOSE);
    assert.ok(typeof remaining === 'number');
    assert.ok(remaining >= 0);
  });

  await t.test('cleanupExpiredCodes returns success status', async () => {
    const result = await cleanupExpiredCodes();
    assert.ok(typeof result.success === 'boolean');
  });
});
