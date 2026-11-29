import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

const mocks = vi.hoisted(() => ({
  deviceQuery: vi.fn(),
  generateDeviceJWT: vi.fn(),
  auditLog: vi.fn(),
}));

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({ single: mocks.deviceQuery })),
      })),
      auth: { admin: {} },
    })),
  },
}));

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (request: any, _response: any, next: any) => {
    Object.assign(request, { user: { id: 'user-a', email: 'a@example.test' } });
    next();
  },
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

vi.mock('../lib/device-jwt.js', () => ({
  generateDeviceJWT: mocks.generateDeviceJWT,
}));

vi.mock('../services/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import authRouter from './auth.js';

const app = express();
app.use(express.json());
app.use('/api/auth', authRouter);

describe('POST /api/auth/device-token', () => {
  beforeEach(() => {
    mocks.deviceQuery.mockReset();
    mocks.generateDeviceJWT.mockReset().mockReturnValue('signed-device-token');
    mocks.auditLog.mockReset().mockResolvedValue(undefined);
  });

  it('signs a device token for the authenticated owner', async () => {
    mocks.deviceQuery.mockResolvedValueOnce({
      data: { id: 'uuid-a', device_id: 'device-a', owner_id: 'user-a' },
      error: null,
    });

    const response = await request(app)
      .post('/api/auth/device-token')
      .send({ device_id: 'device-a' });

    expect(response.status).toBe(200);
    expect(mocks.generateDeviceJWT).toHaveBeenCalledWith(
      { device_id: 'device-a', user_id: 'user-a', device_uuid: 'uuid-a' },
      expect.any(Number)
    );
  });

  it('rejects a body user_id that differs from the authenticated user', async () => {
    mocks.deviceQuery.mockResolvedValueOnce({
      data: { id: 'uuid-b', device_id: 'device-b', owner_id: 'user-b' },
      error: null,
    });

    const response = await request(app)
      .post('/api/auth/device-token')
      .send({ device_id: 'device-b', user_id: 'user-b' });

    expect(response.status).toBe(403);
    expect(response.body.error).toBe('FORBIDDEN');
    expect(mocks.deviceQuery).not.toHaveBeenCalled();
    expect(mocks.generateDeviceJWT).not.toHaveBeenCalled();
    expect(mocks.auditLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userId: 'user-a',
        eventType: 'device_token_unauthorized',
        success: false,
        failureReason: 'AUTHENTICATED_USER_MISMATCH',
      })
    );
  });
});
