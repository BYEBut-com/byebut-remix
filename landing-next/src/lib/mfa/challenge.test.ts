import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  consumePendingSession,
  createMfaChallenge,
  isMfaChallengeConfigured,
  peekPendingSession,
  verifyMfaChallengeToken,
} from './challenge';

const SECRET = 'test-mfa-challenge-secret-0123456789';

function makeParams(userId = 'user-1') {
  return {
    session: {
      access_token: 'access-token-abc',
      refresh_token: 'refresh-token-xyz',
      expires_at: 1893456000,
    },
    user: {
      id: userId,
      email: `${userId}@example.com`,
      user_metadata: { displayName: 'Test User', user_type: 'family' },
    },
    methods: ['totp', 'recovery'] as Array<'totp' | 'sms' | 'recovery'>,
  };
}

describe('mfa challenge lifecycle', () => {
  beforeEach(() => {
    vi.stubEnv('MFA_CHALLENGE_SECRET', SECRET);
    vi.stubEnv('DEVICE_JWT_SECRET', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('isMfaChallengeConfigured refleja las env vars', () => {
    expect(isMfaChallengeConfigured()).toBe(true);
    vi.stubEnv('MFA_CHALLENGE_SECRET', '');
    vi.stubEnv('DEVICE_JWT_SECRET', '');
    expect(isMfaChallengeConfigured()).toBe(false);
  });

  it('create → verify → peek → consume (una sola vez)', () => {
    const { mfaToken, methods } = createMfaChallenge(makeParams());
    expect(methods).toEqual(['totp', 'recovery']);
    expect(typeof mfaToken).toBe('string');

    const verified = verifyMfaChallengeToken(mfaToken);
    expect(verified).not.toBeNull();
    expect(verified!.userId).toBe('user-1');

    const peeked = peekPendingSession(verified!.jti);
    expect(peeked?.accessToken).toBe('access-token-abc');
    expect(peeked?.displayName).toBe('Test User');

    // Peek no consume: sigue disponible.
    expect(peekPendingSession(verified!.jti)).not.toBeNull();

    const consumed = consumePendingSession(verified!.jti);
    expect(consumed?.refreshToken).toBe('refresh-token-xyz');

    // Segunda vez: ya no existe (una sola vez).
    expect(consumePendingSession(verified!.jti)).toBeNull();
    expect(peekPendingSession(verified!.jti)).toBeNull();
  });

  it('rechaza token con firma inválida o purpose distinto', async () => {
    const jwt = await import('jsonwebtoken');
    const bad = jwt.sign({ purpose: 'other', sub: 'user-1', jti: 'x' }, 'wrong-secret');
    expect(verifyMfaChallengeToken(bad)).toBeNull();

    const wrongPurpose = jwt.sign(
      { purpose: 'mfa_challenge', sub: 'user-1', jti: 'x' },
      'wrong-secret'
    );
    expect(verifyMfaChallengeToken(wrongPurpose)).toBeNull();

    expect(verifyMfaChallengeToken('not-a-jwt')).toBeNull();
    expect(verifyMfaChallengeToken('')).toBeNull();
  });

  it('createMfaChallenge lanza sin secreto (caller debe degradar)', () => {
    vi.stubEnv('MFA_CHALLENGE_SECRET', '');
    vi.stubEnv('DEVICE_JWT_SECRET', '');
    expect(() => createMfaChallenge(makeParams('user-no-secret'))).toThrow(/MFA_CHALLENGE_SECRET/);
  });

  it('consumePendingSession con jti inexistente devuelve null', () => {
    expect(consumePendingSession('jti-que-no-existe')).toBeNull();
  });
});
