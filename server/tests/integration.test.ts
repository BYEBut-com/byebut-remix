/**
 * Enterprise-Grade Integration Tests
 *
 * Comprehensive integration test suite covering:
 * - Authentication (multi-scenario, security, edge cases)
 * - Device Management (concurrency, state transitions)
 * - Payments (webhooks, transaction states)
 * - Security (rate limiting, auth bypass, injection)
 * - Performance (load testing)
 * - Error Handling (graceful degradation)
 *
 * Requiere: servidor backend corriendo en localhost:3002
 * Run with: npm run test:integration
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import axios, { AxiosInstance } from 'axios';

const API_URL = process.env.E2E_BACKEND_URL || 'http://localhost:3002';

// Test helper with timeout and retry
const createApiClient = (baseURL: string, timeout = 10000): AxiosInstance => {
  return axios.create({
    baseURL,
    timeout,
    validateStatus: () => true, // Don't throw on any status code
  });
};

const api = createApiClient(API_URL);

// Test data factory
const generateTestEmail = () =>
  `test-${Date.now()}-${Math.random().toString(36).substring(7)}@example.com`;
const generateTestPassword = () => `Test${Math.random().toString(36).substring(7)}123!`;

describe('AUTHENTICATION - Enterprise Tests', () => {
  let testUserId: string;
  let testToken: string;
  let refreshToken: string;
  const testEmail = generateTestEmail();
  const testPassword = generateTestPassword();

  describe('Happy Path', () => {
    it('POST /api/auth/register - should register with valid data', async () => {
      const response = await api.post('/api/auth/register', {
        email: testEmail,
        password: testPassword,
        displayName: 'Enterprise Test User',
      });

      expect(response.status).toBe(201);
      expect(response.data).toHaveProperty('userId');
      expect(response.data).toHaveProperty('email', testEmail);
      expect(response.data).toHaveProperty('token');
      expect(response.data.token).toMatch(/^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+$/);
      testUserId = response.data.userId;
      testToken = response.data.token;
    });

    it('POST /api/auth/login - should authenticate with correct credentials', async () => {
      const response = await api.post('/api/auth/login', {
        email: testEmail,
        password: testPassword,
      });

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('token');
      expect(response.data).toHaveProperty('user');
      expect(response.data.user).toHaveProperty('id', testUserId);
      expect(response.data.user).toHaveProperty('email', testEmail);
      testToken = response.data.token;
    });

    it('GET /api/auth/me - should return user profile with valid JWT', async () => {
      const response = await api.get('/api/auth/me', {
        headers: { Authorization: `Bearer ${testToken}` },
      });

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('id', testUserId);
      expect(response.data).toHaveProperty('email', testEmail);
      expect(response.data).not.toHaveProperty('password');
    });

    it('POST /api/auth/refresh - should refresh access token', async () => {
      const response = await api.post('/api/auth/refresh', {
        refreshToken: testToken,
      });

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('token');
      expect(response.data.token).not.toBe(testToken);
      testToken = response.data.token;
    });

    it('POST /api/auth/logout - should invalidate session', async () => {
      const response = await api.post(
        '/api/auth/logout',
        {},
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(200);
    });
  });

  describe('Security - Input Validation', () => {
    it('POST /api/auth/register - should reject invalid email format', async () => {
      const response = await api.post('/api/auth/register', {
        email: 'invalid-email',
        password: testPassword,
      });

      expect(response.status).toBe(400);
      expect(response.data).toHaveProperty('error', 'VALIDATION_ERROR');
    });

    it('POST /api/auth/register - should reject weak password (<8 chars)', async () => {
      const response = await api.post('/api/auth/register', {
        email: generateTestEmail(),
        password: 'short',
      });

      expect(response.status).toBe(400);
      expect(response.data).toHaveProperty('error', 'VALIDATION_ERROR');
    });

    it('POST /api/auth/register - should reject missing required fields', async () => {
      const response = await api.post('/api/auth/register', {
        email: generateTestEmail(),
        // password missing
      });

      expect(response.status).toBe(400);
      expect(response.data).toHaveProperty('error', 'VALIDATION_ERROR');
    });

    it('POST /api/auth/register - should reject SQL injection attempt', async () => {
      const response = await api.post('/api/auth/register', {
        email: "test' OR '1'='1@example.com",
        password: testPassword,
      });

      expect(response.status).toBe(400);
      expect(response.data).toHaveProperty('error', 'VALIDATION_ERROR');
    });

    it('POST /api/auth/register - should reject XSS attempt', async () => {
      const response = await api.post('/api/auth/register', {
        email: generateTestEmail(),
        password: testPassword,
        displayName: '<script>alert("xss")</script>',
      });

      expect(response.status).toBe(201); // Should sanitize, not reject
      expect(response.data.displayName).not.toContain('<script>');
    });
  });

  describe('Security - Authentication Bypass', () => {
    it('GET /api/auth/me - should reject request without token', async () => {
      const response = await api.get('/api/auth/me');

      expect(response.status).toBe(401);
      expect(response.data).toHaveProperty('error', 'UNAUTHORIZED');
    });

    it('GET /api/auth/me - should reject invalid JWT format', async () => {
      const response = await api.get('/api/auth/me', {
        headers: { Authorization: 'Bearer invalid-token' },
      });

      expect(response.status).toBe(401);
      expect(response.data).toHaveProperty('error', 'UNAUTHORIZED');
    });

    it('GET /api/auth/me - should reject expired token', async () => {
      const expiredToken =
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyLCJleHAiOjE1MTYyMzkwMjJ9.invalid';
      const response = await api.get('/api/auth/me', {
        headers: { Authorization: `Bearer ${expiredToken}` },
      });

      expect(response.status).toBe(401);
      expect(response.data).toHaveProperty('error', 'UNAUTHORIZED');
    });

    it('GET /api/auth/me - should reject malformed Authorization header', async () => {
      const response = await api.get('/api/auth/me', {
        headers: { Authorization: 'InvalidFormat token' },
      });

      expect(response.status).toBe(401);
    });
  });

  describe('Security - Rate Limiting', () => {
    it('POST /api/auth/login - should enforce rate limit on repeated failed attempts', async () => {
      const failedLogin = async () => {
        return await api.post('/api/auth/login', {
          email: testEmail,
          password: 'wrong-password',
        });
      };

      // Attempt 5 failed logins
      const results = await Promise.all([
        failedLogin(),
        failedLogin(),
        failedLogin(),
        failedLogin(),
        failedLogin(),
      ]);

      // First 4 should be 401, 5th should be 429 (rate limited)
      expect(results[0].status).toBe(401);
      expect(results[1].status).toBe(401);
      expect(results[2].status).toBe(401);
      expect(results[3].status).toBe(401);
      expect(results[4].status).toBe(429);
    });
  });

  describe('Concurrency', () => {
    it('POST /api/auth/register - should handle concurrent registrations', async () => {
      const concurrentRegistrations = Array.from({ length: 10 }, () =>
        api.post('/api/auth/register', {
          email: generateTestEmail(),
          password: generateTestPassword(),
          displayName: 'Concurrent User',
        })
      );

      const responses = await Promise.all(concurrentRegistrations);

      responses.forEach((response) => {
        expect([201, 409]).toContain(response.status); // 201 = success, 409 = duplicate (unlikely)
      });
    });
  });
});

describe('DEVICE MANAGEMENT - Enterprise Tests', () => {
  let testUserId: string;
  let testToken: string;
  let testDeviceId: string;
  let testDeviceId2: string;
  const testEmail = generateTestEmail();
  const testPassword = generateTestPassword();

  beforeAll(async () => {
    const registerResponse = await api.post('/api/auth/register', {
      email: testEmail,
      password: testPassword,
      displayName: 'Device Test User',
    });
    testUserId = registerResponse.data.userId;
    testToken = registerResponse.data.token;
  });

  describe('Device Lifecycle', () => {
    it('POST /api/devices/register - should register device with valid data', async () => {
      const response = await api.post(
        '/api/devices/register',
        {
          device_id: `device-${Date.now()}`,
          device_name: 'Test Desktop',
          device_type: 'desktop',
        },
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(201);
      expect(response.data).toHaveProperty('device_id');
      expect(response.data).toHaveProperty('device_name', 'Test Desktop');
      expect(response.data).toHaveProperty('device_type', 'desktop');
      expect(response.data).toHaveProperty('status', 'active');
      testDeviceId = response.data.device_id;
    });

    it('POST /api/devices/register - should update existing device (idempotent)', async () => {
      const response = await api.post(
        '/api/devices/register',
        {
          device_id: testDeviceId,
          device_name: 'Updated Device Name',
          device_type: 'desktop',
        },
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(200);
      expect(response.data.device_name).toBe('Updated Device Name');
    });

    it('GET /api/devices - should list all user devices', async () => {
      const response = await api.get('/api/devices', {
        headers: { Authorization: `Bearer ${testToken}` },
      });

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('devices');
      expect(Array.isArray(response.data.devices)).toBe(true);
      expect(response.data.devices.length).toBeGreaterThanOrEqual(1);
    });

    it('GET /api/devices/:id - should get specific device details', async () => {
      const response = await api.get(`/api/devices/${testDeviceId}`, {
        headers: { Authorization: `Bearer ${testToken}` },
      });

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('device_id', testDeviceId);
    });

    it('PUT /api/devices/:id - should update device metadata', async () => {
      const response = await api.put(
        `/api/devices/${testDeviceId}`,
        {
          device_name: 'Updated Name',
          device_type: 'desktop',
        },
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(200);
      expect(response.data.device_name).toBe('Updated Name');
    });
  });

  describe('Device State Transitions', () => {
    it('POST /api/devices/:id/pause - should transition to paused state', async () => {
      const response = await api.post(
        `/api/devices/${testDeviceId}/pause`,
        {},
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('status', 'paused');
      expect(response.data).toHaveProperty('paused_at');
    });

    it('POST /api/devices/:id/pause - should be idempotent (already paused)', async () => {
      const response = await api.post(
        `/api/devices/${testDeviceId}/pause`,
        {},
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('status', 'paused');
    });

    it('POST /api/devices/:id/resume - should transition back to active', async () => {
      const response = await api.post(
        `/api/devices/${testDeviceId}/resume`,
        {},
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('status', 'active');
    });

    it('POST /api/devices/:id/resume - should be idempotent (already active)', async () => {
      const response = await api.post(
        `/api/devices/${testDeviceId}/resume`,
        {},
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('status', 'active');
    });
  });

  describe('Device Enforcement', () => {
    it('POST /api/devices/:id/heartbeat - should accept valid heartbeat', async () => {
      const response = await api.post(
        `/api/devices/${testDeviceId}/heartbeat`,
        {
          timestamp: Date.now(),
          status: 'online',
          battery_level: 85,
        },
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('unlock_token');
    });

    it('POST /api/devices/:id/heartbeat - should reject heartbeat without auth', async () => {
      const response = await api.post(`/api/devices/${testDeviceId}/heartbeat`, {
        timestamp: Date.now(),
        status: 'online',
      });

      expect(response.status).toBe(401);
    });

    it('POST /api/devices/:id/commands - should create device command', async () => {
      const response = await api.post(
        `/api/devices/${testDeviceId}/commands`,
        {
          command_type: 'pause',
          parameters: { duration_minutes: 30 },
        },
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(201);
      expect(response.data).toHaveProperty('command_id');
      expect(response.data).toHaveProperty('status', 'pending');
    });

    it('GET /api/devices/:id/commands - should list device commands', async () => {
      const response = await api.get(`/api/devices/${testDeviceId}/commands`, {
        headers: { Authorization: `Bearer ${testToken}` },
      });

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('commands');
      expect(Array.isArray(response.data.commands)).toBe(true);
    });
  });

  describe('Security - Device Access Control', () => {
    let otherUserId: string;
    let otherToken: string;

    beforeAll(async () => {
      const registerResponse = await api.post('/api/auth/register', {
        email: generateTestEmail(),
        password: generateTestPassword(),
        displayName: 'Other User',
      });
      otherUserId = registerResponse.data.userId;
      otherToken = registerResponse.data.token;
    });

    it('GET /api/devices/:id - should prevent access to other user device', async () => {
      const response = await api.get(`/api/devices/${testDeviceId}`, {
        headers: { Authorization: `Bearer ${otherToken}` },
      });

      expect(response.status).toBe(403);
      expect(response.data).toHaveProperty('error', 'FORBIDDEN');
    });

    it('PUT /api/devices/:id - should prevent modification of other user device', async () => {
      const response = await api.put(
        `/api/devices/${testDeviceId}`,
        {
          device_name: 'Hacked Name',
        },
        {
          headers: { Authorization: `Bearer ${otherToken}` },
        }
      );

      expect(response.status).toBe(403);
    });

    it('POST /api/devices/:id/pause - should prevent pause of other user device', async () => {
      const response = await api.post(
        `/api/devices/${testDeviceId}/pause`,
        {},
        {
          headers: { Authorization: `Bearer ${otherToken}` },
        }
      );

      expect(response.status).toBe(403);
    });
  });

  describe('Concurrency - Device Operations', () => {
    it('POST /api/devices/register - should handle concurrent device registrations', async () => {
      const concurrentRegistrations = Array.from({ length: 5 }, (_, i) =>
        api.post(
          '/api/devices/register',
          {
            device_id: `concurrent-device-${Date.now()}-${i}`,
            device_name: `Concurrent Device ${i}`,
            device_type: 'desktop',
          },
          {
            headers: { Authorization: `Bearer ${testToken}` },
          }
        )
      );

      const responses = await Promise.all(concurrentRegistrations);

      responses.forEach((response) => {
        expect([200, 201]).toContain(response.status);
      });
    });

    it('POST /api/devices/:id/heartbeat - should handle concurrent heartbeats', async () => {
      const concurrentHeartbeats = Array.from({ length: 10 }, () =>
        api.post(
          `/api/devices/${testDeviceId}/heartbeat`,
          {
            timestamp: Date.now(),
            status: 'online',
            battery_level: Math.floor(Math.random() * 100),
          },
          {
            headers: { Authorization: `Bearer ${testToken}` },
          }
        )
      );

      const responses = await Promise.all(concurrentHeartbeats);

      responses.forEach((response) => {
        expect(response.status).toBe(200);
      });
    });
  });
});

describe('PAYMENTS - Enterprise Tests', () => {
  let testUserId: string;
  let testToken: string;
  let subscriptionId: string;
  const testEmail = generateTestEmail();
  const testPassword = generateTestPassword();

  beforeAll(async () => {
    const registerResponse = await api.post('/api/auth/register', {
      email: testEmail,
      password: testPassword,
      displayName: 'Payment Test User',
    });
    testUserId = registerResponse.data.userId;
    testToken = registerResponse.data.token;
  });

  describe('Payment Configuration', () => {
    it('GET /api/payments/config - should return public configuration', async () => {
      const response = await api.get('/api/payments/config');

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('configured');
      expect(response.data).toHaveProperty('tiers');
      expect(response.data).toHaveProperty('familyPlans');
      expect(response.data).toHaveProperty('supportedCurrencies');
      expect(response.data).not.toHaveProperty('secret_keys');
    });

    it('GET /api/payments/config - should validate tier structure', async () => {
      const response = await api.get('/api/payments/config');

      expect(response.data.tiers).toBeInstanceOf(Array);
      expect(response.data.tiers.length).toBeGreaterThan(0);
      expect(response.data.tiers[0]).toHaveProperty('minSeats');
      expect(response.data.tiers[0]).toHaveProperty('monthlyPerSeatUSD');
    });
  });

  describe('Enterprise Subscriptions', () => {
    it('POST /api/payments/subscription-plan - should create starter tier subscription', async () => {
      const response = await api.post(
        '/api/payments/subscription-plan',
        {
          reason: 'Enterprise Subscription Test',
          payerEmail: testEmail,
          seats: 10,
          amountPerSeat: 8.0,
          totalAmount: 80.0,
          currency: 'USD',
          billingCycle: 'monthly',
          clientName: 'Test Enterprise',
          segment: 'enterprise',
          taxId: 'UY12345678',
        },
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(201);
      expect(response.data).toHaveProperty('plan');
      expect(response.data.plan).toHaveProperty('init_point');
      expect(response.data.plan).toHaveProperty('external_reference');
      subscriptionId = response.data.plan.id;
    });

    it('POST /api/payments/subscription-plan - should validate pricing calculation', async () => {
      const response = await api.post(
        '/api/payments/subscription-plan',
        {
          reason: 'Pricing Validation',
          payerEmail: testEmail,
          seats: 100,
          amountPerSeat: 6.5,
          totalAmount: 650.0,
          currency: 'USD',
          billingCycle: 'annual',
          clientName: 'Pricing Test Co',
          segment: 'enterprise',
        },
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(201);
      expect(response.data.pricing.total).toBe(650.0 * 12); // Annual
    });

    it('POST /api/payments/subscription-plan - should reject invalid tier configuration', async () => {
      const response = await api.post(
        '/api/payments/subscription-plan',
        {
          reason: 'Invalid Tier',
          payerEmail: testEmail,
          seats: 5, // Below minimum
          amountPerSeat: 8.0,
          totalAmount: 40.0,
          currency: 'USD',
          billingCycle: 'monthly',
          clientName: 'Invalid Co',
          segment: 'enterprise',
        },
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(400);
      expect(response.data).toHaveProperty('error', 'VALIDATION_ERROR');
    });
  });

  describe('Family Subscriptions', () => {
    it('POST /api/payments/family-subscription - should create premium family plan', async () => {
      const response = await api.post(
        '/api/payments/family-subscription',
        {
          payerEmail: testEmail,
          planType: 'premium',
          billingCycle: 'monthly',
        },
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(201);
      expect(response.data).toHaveProperty('preferenceId');
      expect(response.data).toHaveProperty('init_point');
    });

    it('POST /api/payments/family-subscription - should support annual billing', async () => {
      const response = await api.post(
        '/api/payments/family-subscription',
        {
          payerEmail: testEmail,
          planType: 'premium',
          billingCycle: 'annual',
        },
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(201);
      expect(response.data).toHaveProperty('preferenceId');
    });
  });

  describe('Webhook Security', () => {
    it('POST /api/payments/webhook - should reject webhook without signature', async () => {
      const response = await api.post('/api/payments/webhook', {
        type: 'payment',
        data: { payment_id: '123' },
      });

      expect(response.status).toBe(401);
      expect(response.data).toHaveProperty('error', 'WEBHOOK_SIGNATURE_INVALID');
    });

    it('POST /api/payments/webhook - should reject invalid signature', async () => {
      const response = await api.post(
        '/api/payments/webhook',
        {
          type: 'payment',
          data: { payment_id: '123' },
        },
        {
          headers: { 'x-signature': 'invalid-signature' },
        }
      );

      expect(response.status).toBe(401);
    });
  });

  describe('Security - Payment Access Control', () => {
    it('POST /api/payments/subscription-plan - should require authentication', async () => {
      const response = await api.post('/api/payments/subscription-plan', {
        reason: 'Unauthorized Test',
        payerEmail: testEmail,
        seats: 10,
        amountPerSeat: 8.0,
        totalAmount: 80.0,
        currency: 'USD',
        billingCycle: 'monthly',
      });

      expect(response.status).toBe(401);
    });
  });
});

describe('SECURITY - Enterprise Tests', () => {
  let testToken: string;

  beforeAll(async () => {
    const registerResponse = await api.post('/api/auth/register', {
      email: generateTestEmail(),
      password: generateTestPassword(),
      displayName: 'Security Test User',
    });
    testToken = registerResponse.data.token;
  });

  describe('CORS Configuration', () => {
    it('OPTIONS /api/auth/me - should handle preflight request', async () => {
      const response = await api.options('/api/auth/me', {
        headers: {
          Origin: 'http://localhost:3000',
          'Access-Control-Request-Method': 'GET',
        },
      });

      expect(response.status).toBe(204);
      expect(response.headers['access-control-allow-origin']).toBeDefined();
    });

    it('GET /api/auth/me - should reject unauthorized origin', async () => {
      const response = await api.get('/api/auth/me', {
        headers: {
          Origin: 'http://malicious-site.com',
        },
      });

      expect(response.status).toBe(401);
    });
  });

  describe('Security Headers', () => {
    it('GET /api/health - should include security headers', async () => {
      const response = await api.get('/api/health');

      expect(response.headers['x-frame-options']).toBeDefined();
      expect(response.headers['x-content-type-options']).toBeDefined();
      expect(response.headers['strict-transport-security']).toBeDefined();
    });
  });

  describe('Rate Limiting - Global', () => {
    it('GET /api/ping - should enforce global rate limit', async () => {
      const requests = Array.from({ length: 100 }, () => api.get('/api/ping'));
      const responses = await Promise.all(requests);

      const rateLimitedCount = responses.filter((r) => r.status === 429).length;
      expect(rateLimitedCount).toBeGreaterThan(0);
    });
  });

  describe('Input Sanitization', () => {
    it('POST /api/organizations - should sanitize organization name', async () => {
      const response = await api.post(
        '/api/organizations',
        {
          name: '<script>alert("xss")</script>',
          segment: 'enterprise',
        },
        {
          headers: { Authorization: `Bearer ${testToken}` },
        }
      );

      expect(response.status).toBe(201);
      expect(response.data.organization.name).not.toContain('<script>');
    });
  });

  describe('SQL Injection Prevention', () => {
    it('GET /api/devices - should sanitize query parameters', async () => {
      const response = await api.get("/api/devices?search=1' OR '1'='1", {
        headers: { Authorization: `Bearer ${testToken}` },
      });

      expect(response.status).toBe(200);
      // Should not return all devices (SQL injection failed)
      expect(response.data.devices.length).toBeLessThan(1000);
    });
  });
});

describe('PERFORMANCE - Enterprise Tests', () => {
  let testToken: string;

  beforeAll(async () => {
    const registerResponse = await api.post('/api/auth/register', {
      email: generateTestEmail(),
      password: generateTestPassword(),
      displayName: 'Performance Test User',
    });
    testToken = registerResponse.data.token;
  });

  describe('Response Time SLA', () => {
    it('GET /api/health - should respond within 100ms', async () => {
      const start = Date.now();
      const response = await api.get('/api/health');
      const duration = Date.now() - start;

      expect(response.status).toBe(200);
      expect(duration).toBeLessThan(100);
    });

    it('GET /api/auth/me - should respond within 200ms', async () => {
      const start = Date.now();
      const response = await api.get('/api/auth/me', {
        headers: { Authorization: `Bearer ${testToken}` },
      });
      const duration = Date.now() - start;

      expect(response.status).toBe(200);
      expect(duration).toBeLessThan(200);
    });

    it('GET /api/devices - should respond within 300ms', async () => {
      const start = Date.now();
      const response = await api.get('/api/devices', {
        headers: { Authorization: `Bearer ${testToken}` },
      });
      const duration = Date.now() - start;

      expect(response.status).toBe(200);
      expect(duration).toBeLessThan(300);
    });
  });

  describe('Load Testing - Concurrent Requests', () => {
    it('GET /api/health - should handle 50 concurrent requests', async () => {
      const start = Date.now();
      const requests = Array.from({ length: 50 }, () => api.get('/api/health'));
      const responses = await Promise.all(requests);
      const duration = Date.now() - start;

      const successCount = responses.filter((r) => r.status === 200).length;
      expect(successCount).toBe(50);
      expect(duration).toBeLessThan(1000); // All requests within 1s
    });

    it('GET /api/auth/me - should handle 25 concurrent authenticated requests', async () => {
      const start = Date.now();
      const requests = Array.from({ length: 25 }, () =>
        api.get('/api/auth/me', {
          headers: { Authorization: `Bearer ${testToken}` },
        })
      );
      const responses = await Promise.all(requests);
      const duration = Date.now() - start;

      const successCount = responses.filter((r) => r.status === 200).length;
      expect(successCount).toBe(25);
      expect(duration).toBeLessThan(2000);
    });
  });
});

describe('ERROR HANDLING - Enterprise Tests', () => {
  describe('Graceful Degradation', () => {
    it('GET /api/health/redis - should handle Redis unavailability gracefully', async () => {
      const response = await api.get('/api/health/redis');

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('status');
      // Should not crash, should report degraded state
    });

    it('GET /api/health/r2 - should handle R2 unavailability gracefully', async () => {
      const response = await api.get('/api/health/r2');

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('status');
    });
  });

  describe('Error Response Format', () => {
    it('GET /api/nonexistent - should return consistent error format', async () => {
      const response = await api.get('/api/nonexistent');

      expect(response.status).toBe(404);
      expect(response.data).toHaveProperty('error');
      expect(response.data).toHaveProperty('message');
    });

    it('POST /api/auth/register - should return validation error details', async () => {
      const response = await api.post('/api/auth/register', {
        email: 'invalid',
      });

      expect(response.status).toBe(400);
      expect(response.data).toHaveProperty('error', 'VALIDATION_ERROR');
      expect(response.data).toHaveProperty('message');
    });
  });
});

describe('HEALTH CHECKS - Enterprise Tests', () => {
  it('GET /health - should return basic health status', async () => {
    const response = await api.get('/health');

    expect(response.status).toBe(200);
    expect(response.data).toHaveProperty('status', 'ok');
  });

  it('GET /api/health - should return detailed health status', async () => {
    const response = await api.get('/api/health');

    expect(response.status).toBe(200);
    expect(response.data).toHaveProperty('status');
    expect(response.data).toHaveProperty('timestamp');
    expect(response.data).toHaveProperty('uptime');
  });

  it('GET /api/health - should remain healthy when the optional Rust sidecar is down', async () => {
    const response = await api.get('/api/health');

    expect(response.status).toBe(200);
    expect(response.data.status).toMatch(/healthy|degraded/);
    expect(response.data.services).toHaveProperty('database');
    expect(response.data.services).toHaveProperty('rust');
  });

  it('GET /api/health/admin - should require admin token', async () => {
    const response = await api.get('/api/health/admin');

    expect(response.status).toBe(401);
  });

  it('GET /api/ping - should return pong quickly', async () => {
    const start = Date.now();
    const response = await api.get('/api/ping');
    const duration = Date.now() - start;

    expect(response.status).toBe(200);
    expect(response.data).toHaveProperty('message', 'pong');
    expect(duration).toBeLessThan(50);
  });

  it('GET /api/metrics - should return metrics', async () => {
    const response = await api.get('/api/metrics');

    expect(response.status).toBe(200);
    expect(response.data).toHaveProperty('request_count');
    expect(response.data).toHaveProperty('error_count');
  });
});
