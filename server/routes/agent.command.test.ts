import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  runAgentCommand: vi.fn(),
  proxyAgentRequest: vi.fn(),
  getAgentStatus: vi.fn(),
}));

vi.mock('../index.js', () => ({
  rustBridge: {
    runAgentCommand: mocks.runAgentCommand,
    proxyAgentRequest: mocks.proxyAgentRequest,
    getAgentStatus: mocks.getAgentStatus,
  },
}));

// Replica la semántica real de requireAdmin (auth.ts / adminAuth.ts):
// 401 sin req.user, 403 si el rol no es admin/super_admin/owner.
// El test inyecta req.user vía header x-test-role antes de montar el router.
const adminGuard = vi.hoisted(() => (req: any, res: any, next: () => void) => {
  const user = req.user;
  if (!user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const role =
    user.app_metadata?.role ?? user.role ?? user.metadata?.role ?? user.user_metadata?.role;
  if (!['admin', 'super_admin', 'owner'].includes(role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  next();
});

vi.mock('../middleware/auth.js', () => ({
  optionalAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAdmin: adminGuard,
}));

vi.mock('../middleware/adminAuth.js', () => ({
  requireAdmin: adminGuard,
}));

import agentRouter from './agent.js';

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  const role = req.header('x-test-role');
  if (role) {
    Object.assign(req, { user: { id: 'test-user', role } });
  }
  next();
});
app.use('/api/agent', agentRouter);

describe('Agent command authorization', () => {
  beforeEach(() => {
    mocks.runAgentCommand.mockReset().mockResolvedValue({
      success: true,
      auto_executed: false,
    });
    mocks.proxyAgentRequest.mockReset();
    mocks.getAgentStatus.mockReset();
  });

  it('rejects unauthenticated and non-admin requests before invoking the bridge', async () => {
    const payload = { command_type: 'improve', parameters: { target: 'src/example.rs' } };

    const unauthenticated = await request(app).post('/api/agent/command').send(payload);
    const nonAdmin = await request(app)
      .post('/api/agent/command')
      .set('x-test-role', 'user')
      .send(payload);

    expect(unauthenticated.status).toBe(401);
    expect(nonAdmin.status).toBe(403);
    expect(mocks.runAgentCommand).not.toHaveBeenCalled();
  });

  it('requires a boolean approval flag and forwards explicit approval for admins', async () => {
    const unapproved = await request(app)
      .post('/api/agent/command')
      .set('x-test-role', 'admin')
      .send({
        command_type: 'improve',
        parameters: { target: 'src/example.rs' },
      });

    expect(unapproved.status).toBe(200);
    expect(mocks.runAgentCommand).toHaveBeenCalledWith(
      'improve',
      { target: 'src/example.rs' },
      {},
      false
    );
    mocks.runAgentCommand.mockClear();

    const invalid = await request(app)
      .post('/api/agent/command')
      .set('x-test-role', 'admin')
      .send({
        command_type: 'improve',
        parameters: { target: 'src/example.rs' },
        approval_granted: 'yes',
      });

    expect(invalid.status).toBe(400);
    expect(mocks.runAgentCommand).not.toHaveBeenCalled();

    const approved = await request(app)
      .post('/api/agent/command')
      .set('x-test-role', 'admin')
      .send({
        command_type: 'improve',
        parameters: { target: 'src/example.rs' },
        approval_granted: true,
      });

    expect(approved.status).toBe(200);
    expect(mocks.runAgentCommand).toHaveBeenCalledWith(
      'improve',
      { target: 'src/example.rs' },
      {},
      true
    );
  });

  it('rejects unauthenticated and non-admin access to privileged agent routes', async () => {
    const privilegedRoutes = [
      '/api/agent/shell/execute',
      '/api/agent/file/read',
      '/api/agent/file/write',
      '/api/agent/integrity-audit',
      '/api/agent/inspect',
      '/api/agent/apply-fix',
      '/api/agent/sentry/kill-switch',
    ];

    for (const route of privilegedRoutes) {
      const unauthenticated = await request(app).post(route).send({});
      const nonAdmin = await request(app).post(route).set('x-test-role', 'user').send({});

      expect(unauthenticated.status, `${route} unauthenticated`).toBe(401);
      expect(nonAdmin.status, `${route} non-admin`).toBe(403);
    }

    expect(mocks.proxyAgentRequest).not.toHaveBeenCalled();
    expect(mocks.runAgentCommand).not.toHaveBeenCalled();
  });

  it('proxies status and capabilities to the Rust sidecar', async () => {
    mocks.getAgentStatus.mockResolvedValue({ agent_active: true });
    mocks.proxyAgentRequest.mockResolvedValue({
      agent: 'rust-sidecar',
      capabilities: ['chat'],
    });

    // Fuera de NODE_ENV=development todo el router /api/agent exige admin.
    const status = await request(app).get('/api/agent/status').set('x-test-role', 'admin');
    const capabilities = await request(app)
      .get('/api/agent/capabilities')
      .set('x-test-role', 'admin');

    expect(status.status).toBe(200);
    expect(status.body).toEqual({ agent_active: true });
    expect(mocks.getAgentStatus).toHaveBeenCalledOnce();
    expect(capabilities.status).toBe(200);
    expect(capabilities.body).toEqual({
      agent: 'rust-sidecar',
      capabilities: ['chat'],
    });
    expect(mocks.proxyAgentRequest).toHaveBeenCalledWith(
      'GET',
      '/api/agent/capabilities',
      'dev-mode-jwt'
    );
  });

  it('returns degraded status when the Rust sidecar is unavailable for status', async () => {
    mocks.getAgentStatus.mockRejectedValue(new Error('connection refused'));
    const status = await request(app).get('/api/agent/status').set('x-test-role', 'admin');

    expect(status.status).toBe(200);
    expect(status.body.status).toBe('degraded');
    expect(status.body.sidecarAvailable).toBe(false);
  });

  it('requires an admin role before proxying codebase scans outside development', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    mocks.proxyAgentRequest.mockResolvedValue({
      success: true,
      scan_result: { scan_id: 'scan-1' },
      error: null,
    });

    try {
      const denied = await request(app)
        .post('/api/agent/imperial-intelligence/scan')
        .send({ force_rescan: true });
      const forbidden = await request(app)
        .post('/api/agent/imperial-intelligence/scan')
        .set('x-test-role', 'user')
        .send({ force_rescan: true });
      const allowed = await request(app)
        .post('/api/agent/imperial-intelligence/scan')
        .set('x-test-role', 'admin')
        .send({ force_rescan: true });

      expect(denied.status).toBe(401);
      expect(forbidden.status).toBe(403);
      expect(allowed.status).toBe(200);
      expect(mocks.proxyAgentRequest).toHaveBeenCalledWith(
        'POST',
        '/api/imperial-intelligence/scan',
        'dev-mode-jwt',
        { force_rescan: true },
        120000
      );
    } finally {
      if (previousNodeEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousNodeEnv;
      }
    }
  });
});
