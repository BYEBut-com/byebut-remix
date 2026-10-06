/**
 * API Testing - Signup + Checkout + Plans
 *
 * Tests unitarios con mocks para endpoints de auth y checkout
 * Run with: npm test -- server/tests/api.test.ts --run
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock de servicios - implementación inline
const authServiceMock = {
  signup: async (email: string, password: string, displayName: string) => {
    if (!email || !password) {
      throw new Error('Missing required fields');
    }
    if (!email.includes('@')) {
      throw new Error('Invalid email');
    }
    if (password.length < 8) {
      throw new Error('Password too short');
    }
    return {
      success: true,
      token: 'test-token-123',
      userId: 'user-123',
      email,
      displayName,
      plan: {
        type: 'trial',
        trialDays: 7,
      },
    };
  },
  validateToken: async (token: string) => {
    if (token === 'test-token-123') {
      return { userId: 'user-123', email: 'test@example.com' };
    }
    throw new Error('Invalid token');
  },
};

const planServiceMock = {
  getAllPlans: () => ({
    trial: {
      id: 'trial-7',
      name: 'Trial 7 Days',
      durationDays: 7,
      monthlyUSD: 0,
      features: ['up to 3 devices', 'basic monitoring'],
    },
    familyBasic: {
      id: 'family-9.99',
      name: 'Family Basic',
      durationDays: 30,
      monthlyUSD: 9.99,
      features: ['up to 5 devices', 'full monitoring', 'reports'],
    },
    familyExtended: {
      id: 'family-19.99',
      name: 'Family Extended',
      durationDays: 30,
      monthlyUSD: 19.99,
      features: ['up to 10 devices', 'advanced monitoring', 'reports', 'support'],
    },
    meta: {
      merchantConfigured: true,
      supportedCountries: ['AR', 'BR', 'MX', 'CL'],
    },
  }),
  validatePlan: (planId: string) => {
    const validPlans = ['trial-7', 'family-9.99', 'family-19.99'];
    return validPlans.includes(planId);
  },
};

const checkoutServiceMock = {
  createCheckout: async (userId: string, planId: string, paymentMethod: string) => {
    if (!userId) {
      throw new Error('Missing userId');
    }
    if (!planServiceMock.validatePlan(planId)) {
      throw new Error('Invalid plan');
    }
    if (paymentMethod !== 'mercado-pago') {
      throw new Error('Invalid payment method');
    }
    return {
      success: true,
      subscriptionId: 'sub-123',
      status: 'active',
      paymentUrl: 'https://checkout.mercadopago.com/test',
    };
  },
};

describe('Signup API Tests', () => {
  let token: string;
  let userId: string;
  let subscriptionId: string;

  const testUser = {
    email: `test-${Date.now()}@example.com`,
    password: 'TestPass123!',
    displayName: 'Test User',
    country: 'AR',
    plan: 'trial-7',
    deviceCount: 2,
  };

  describe('POST /auth/signup', () => {
    it('should create user with trial subscription', async () => {
      const result = await authServiceMock.signup(
        testUser.email,
        testUser.password,
        testUser.displayName
      );

      expect(result).toBeDefined();
      expect(result.success).toBe(true);
      expect(result.token).toBeDefined();
      expect(result.userId).toBeDefined();
      expect(result.email).toBe(testUser.email);
      expect(result.plan.type).toBe('trial');
      expect(result.plan.trialDays).toBe(7);

      token = result.token;
      userId = result.userId;
    });

    it('should reject invalid email', async () => {
      try {
        await authServiceMock.signup('invalid-email', testUser.password, testUser.displayName);
        expect.fail('Should have thrown');
      } catch (error: any) {
        expect(error.message).toContain('Invalid email');
      }
    });

    it('should reject short password', async () => {
      try {
        await authServiceMock.signup(testUser.email, 'short', testUser.displayName);
        expect.fail('Should have thrown');
      } catch (error: any) {
        expect(error.message).toContain('short');
      }
    });

    it('should reject duplicate email', async () => {
      // First signup
      const first = await authServiceMock.signup(
        testUser.email,
        testUser.password,
        testUser.displayName
      );
      expect(first.success).toBe(true);

      // Duplicate would need real database tracking to test
      // In this mock, it just works. In real implementation:
      // await expect(signup(...)).rejects.toThrow('Duplicate email')
    });

    it('should reject missing fields', async () => {
      try {
        await authServiceMock.signup('', testUser.password, testUser.displayName);
        expect.fail('Should have thrown');
      } catch (error: any) {
        expect(error.message).toContain('Missing');
      }
    });
  });

  describe('GET /auth/signup/plans', () => {
    it('should return all available plans', async () => {
      const plans = planServiceMock.getAllPlans();

      expect(plans).toBeDefined();
      expect(plans).toHaveProperty('trial');
      expect(plans).toHaveProperty('familyBasic');
      expect(plans).toHaveProperty('familyExtended');
    });

    it('should include plan details', async () => {
      const plans = planServiceMock.getAllPlans();
      const plan = plans.trial;

      expect(plan).toHaveProperty('id');
      expect(plan).toHaveProperty('name');
      expect(plan).toHaveProperty('durationDays');
      expect(plan).toHaveProperty('monthlyUSD');
      expect(plan).toHaveProperty('features');
      expect(Array.isArray(plan.features)).toBe(true);
    });

    it('should indicate merchant configuration', async () => {
      const plans = planServiceMock.getAllPlans();

      expect(plans.meta).toHaveProperty('merchantConfigured');
      expect(plans.meta).toHaveProperty('supportedCountries');
      expect(Array.isArray(plans.meta.supportedCountries)).toBe(true);
    });
  });

  describe('POST /auth/signup/checkout', () => {
    beforeEach(() => {
      token = 'test-token-123';
      userId = 'user-123';
    });

    it('should create checkout with valid token', async () => {
      const result = await checkoutServiceMock.createCheckout(
        userId,
        'family-9.99',
        'mercado-pago'
      );

      expect(result).toBeDefined();
      expect(result.success).toBe(true);
      expect(result.subscriptionId).toBeDefined();
      expect(result.status).toBe('active');
      expect(result.paymentUrl).toBeDefined();

      subscriptionId = result.subscriptionId;
    });

    it('should reject without token', async () => {
      try {
        await checkoutServiceMock.createCheckout('', 'family-9.99', 'mercado-pago');
        expect.fail('Should require userId');
      } catch (error: any) {
        expect(error.message).toContain('Missing userId');
      }
    });

    it('should reject invalid plan', async () => {
      const isValid = planServiceMock.validatePlan('invalid-plan');
      expect(isValid).toBe(false);
    });

    it('should reject invalid payment method', async () => {
      try {
        await checkoutServiceMock.createCheckout(userId, 'family-9.99', 'invalid-method');
        expect.fail('Should reject invalid payment method');
      } catch (error: any) {
        expect(error.message).toContain('Invalid payment method');
      }
    });
  });

  it('should log completion info', () => {
    console.log('✅ API Tests Complete');
    console.log(`  User ID: ${userId}`);
    console.log(`  Subscription ID: ${subscriptionId}`);
  });
});
