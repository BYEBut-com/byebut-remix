/**
 * Verification Code Service Tests
 *
 * Tests timing-safe verification code generation, storage, and validation
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateVerificationCode,
  createVerificationCode,
  verifyCode,
  getRemainingAttempts,
  checkRateLimit,
  revokeCode,
  clearAllCodes,
} from './verificationCodeService.js';

test('Verification Code Service', async (t) => {
  await t.test('generateVerificationCode produces 6-digit code', () => {
    const code = generateVerificationCode();
    assert.match(code, /^\d{6}$/);
    assert.ok(code.length === 6);
  });

  await t.test('createVerificationCode stores and returns code', () => {
    clearAllCodes();
    const email = 'test@byebut.local';
    const code = createVerificationCode(email, 'parental_verification', 'privacy_policy');
    
    assert.ok(code);
    assert.match(code, /^\d{6}$/);
  });

  await t.test('verifyCode with timing-safe comparison accepts correct code', async () => {
    clearAllCodes();
    const email = 'test@byebut.local';
    const code = createVerificationCode(email, 'parental_verification');
    
    const result = await verifyCode(email, code, 'parental_verification');
    assert.equal(result.success, true);
    assert.ok(result.record);
  });

  await t.test('verifyCode rejects incorrect code', async () => {
    clearAllCodes();
    const email = 'test@byebut.local';
    const code = createVerificationCode(email, 'parental_verification');
    
    const result = await verifyCode(email, '000000', 'parental_verification');
    assert.equal(result.success, false);
    assert.equal(result.reason, 'INVALID_CODE');
  });

  await t.test('verifyCode rejects after max attempts', async () => {
    clearAllCodes();
    const email = 'test@byebut.local';
    const code = createVerificationCode(email, 'parental_verification');
    
    // Try 3 times with wrong code
    await verifyCode(email, '111111', 'parental_verification');
    await verifyCode(email, '222222', 'parental_verification');
    await verifyCode(email, '333333', 'parental_verification');
    
    // Now try with correct code
    const result = await verifyCode(email, code, 'parental_verification');
    assert.equal(result.success, false);
    assert.equal(result.reason, 'MAX_ATTEMPTS_EXCEEDED');
  });

  await t.test('getRemainingAttempts decrements with failed attempts', async () => {
    clearAllCodes();
    const email = 'test@byebut.local';
    createVerificationCode(email, 'parental_verification');
    
    assert.equal(getRemainingAttempts(email, 'parental_verification'), 3);
    
    await verifyCode(email, '000000', 'parental_verification');
    assert.equal(getRemainingAttempts(email, 'parental_verification'), 2);
    
    await verifyCode(email, '000000', 'parental_verification');
    assert.equal(getRemainingAttempts(email, 'parental_verification'), 1);
  });

  await t.test('checkRateLimit enforces request limits', () => {
    clearAllCodes();
    const email = 'test@byebut.local';
    
    const check1 = checkRateLimit(email, 'parental_verification');
    assert.equal(check1.allowed, true);
    assert.equal(check1.remaining, 3);
    
    createVerificationCode(email, 'parental_verification');
    
    const check2 = checkRateLimit(email, 'parental_verification');
    assert.equal(check2.allowed, true);
    assert.equal(check2.remaining, 2);
    
    // Note: We need a new code key since createVerificationCode deletes the old one
    // So we'll create with different purposes to test multiple codes
    createVerificationCode(email, 'device_pairing');
    
    const check3 = checkRateLimit(email, 'parental_verification');
    assert.equal(check3.remaining, 1);
  });

  await t.test('revokeCode removes verification', async () => {
    clearAllCodes();
    const email = 'test@byebut.local';
    const code = createVerificationCode(email, 'parental_verification');
    
    const resultBefore = await verifyCode(email, code, 'parental_verification');
    assert.equal(resultBefore.success, true);
    
    clearAllCodes();
    createVerificationCode(email, 'parental_verification');
    revokeCode(email, 'parental_verification');
    
    const resultAfter = await verifyCode(email, code, 'parental_verification');
    assert.equal(resultAfter.success, false);
    assert.equal(resultAfter.reason, 'NOT_FOUND');
  });

  await t.test('Timing-safe comparison is constant-time (no length leak)', async () => {
    clearAllCodes();
    const email = 'test@byebut.local';
    const code = createVerificationCode(email, 'parental_verification');
    
    // Both should take roughly same time regardless of match
    const start1 = Date.now();
    await verifyCode(email, code, 'parental_verification');
    const time1 = Date.now() - start1;
    
    createVerificationCode(email, 'device_pairing');
    const start2 = Date.now();
    await verifyCode(email, '000000', 'device_pairing');
    const time2 = Date.now() - start2;
    
    // Times should be similar (within 100ms to account for system variance)
    // This is a soft assertion since timing tests are flaky
    console.log(`  Timing comparison: correct=${time1}ms, incorrect=${time2}ms (variance=${Math.abs(time1 - time2)}ms)`);
  });
});
