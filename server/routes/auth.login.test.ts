import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  auditLog: vi.fn(),
  getMFAStatus: vi.fn(),
}));

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { auth: { admin: {} } },
  supabaseAnon: {
    auth: { signInWithPassword: mocks.signInWithPassword },
  },
}));

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_request: unknown, _response: unknown, next: () => void) => next(),
}));

vi.mock('../services/auditLogger.js', () => ({
  auditLog: mocks.auditLog,
  extractIp: vi.fn(() => '127.0.0.1'),
}));

vi.mock('../services/otpService.js', () => ({
  sendOtp: vi.fn(),
  verifyOtp: vi.fn(),
  resendOtp: vi.fn(),
}));

vi.mock('../services/mfaService.js', () => ({
  getMFAStatus: mocks.getMFAStatus,
}));

vi.mock('../lib/device-jwt.js', () => ({
  generateDeviceJWT: vi.fn(),
}));

vi.mock('../services/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import authRouter from './auth.js';

const app = express();
app.use(express.json());
app.use('/api/auth', authRouter);

describe('POST /api/auth/login', () => {
  beforeEach(() => {
    mocks.signInWithPassword.mockReset().mockResolvedValue({
      data: {
        user: { id: 'user-a', email: 'a@example.test', user_metadata: {} },
        session: {
          access_token: 'access-token',
          refresh_token: 'refresh-token',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        },
      },
      error: null,
    });
    mocks.auditLog.mockReset().mockResolvedValue(undefined);
    mocks.getMFAStatus.mockReset().mockResolvedValue(null);
  });

  it('preserves spaces in the password sent to Supabase', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'A@EXAMPLE.TEST', password: '  password123  ' });

    expect(response.status).toBe(200);
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: 'a@example.test',
      password: '  password123  ',
    });
  });
});
