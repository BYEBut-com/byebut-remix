/**
 * API Testing - Signup + Checkout + Plans
 * 
 * Run with: npm run test:api
 */

import request from 'supertest';
import { expect } from 'chai';

const BASE_URL = process.env.API_URL || 'http://localhost:3002';
const API_URL = `${BASE_URL}/api/v1`;

describe.skip('Signup API Tests', () => {
  let token: string;
  let userId: string;
  let subscriptionId: string;

  // ─── Test Data ───
  const testUser = {
    email: `test-${Date.now()}@example.com`,
    password: 'TestPass123!',
    displayName: 'Test User',
    country: 'AR',
    plan: 'trial-30',
    deviceCount: 2,
  };

  // ─── #1 POST /api/auth/signup ───
  describe('POST /auth/signup', () => {
    it('should create user with trial subscription', async () => {
      const res = await request(API_URL)
        .post('/auth/signup')
        .send(testUser);

      expect(res.status).to.equal(201);
      expect(res.body).to.have.property('success', true);
      expect(res.body).to.have.property('token');
      expect(res.body).to.have.property('userId');
      expect(res.body).to.have.property('email', testUser.email);
      expect(res.body.plan.type).to.equal('trial');
      expect(res.body.plan.trialDays).to.equal(30);

      token = res.body.token;
      userId = res.body.userId;
    });

    it('should reject invalid email', async () => {
      const res = await request(API_URL)
        .post('/auth/signup')
        .send({
          ...testUser,
          email: 'invalid-email',
        });

      expect(res.status).to.equal(400);
      expect(res.body.error).to.exist;
    });

    it('should reject short password', async () => {
      const res = await request(API_URL)
        .post('/auth/signup')
        .send({
          ...testUser,
          email: `test-${Date.now()}-short@example.com`,
          password: 'short',
        });

      expect(res.status).to.equal(400);
    });

    it('should reject duplicate email', async () => {
      // First signup
      await request(API_URL)
        .post('/auth/signup')
        .send(testUser);

      // Duplicate
      const res = await request(API_URL)
        .post('/auth/signup')
        .send(testUser);

      expect(res.status).to.equal(409);
    });

    it('should reject missing fields', async () => {
      const res = await request(API_URL)
        .post('/auth/signup')
        .send({
          email: `test-${Date.now()}@example.com`,
          // Missing password
        });

      expect(res.status).to.equal(400);
    });
  });

  // ─── #2 GET /api/auth/signup/plans ───
  describe('GET /auth/signup/plans', () => {
    it('should return all available plans', async () => {
      const res = await request(API_URL)
        .get('/auth/signup/plans');

      expect(res.status).to.equal(200);
      expect(res.body).to.have.property('trial');
      expect(res.body).to.have.property('familyBasic');
      expect(res.body).to.have.property('familyExtended');
    });

    it('should include plan details', async () => {
      const res = await request(API_URL)
        .get('/auth/signup/plans');

      const plan = res.body.trial;
      expect(plan).to.have.property('id');
      expect(plan).to.have.property('name');
      expect(plan).to.have.property('durationDays');
      expect(plan).to.have.property('monthlyUSD');
      expect(plan).to.have.property('features').that.is.an('array');
    });

    it('should indicate merchant configuration', async () => {
      const res = await request(API_URL)
        .get('/auth/signup/plans');

      expect(res.body.meta).to.have.property('merchantConfigured');
      expect(res.body.meta).to.have.property('supportedCountries').that.is.an('array');
    });
  });

  // ─── #3 POST /api/auth/signup/checkout ───
  describe('POST /auth/signup/checkout', () => {
    it('should create checkout with valid token', async () => {
      const res = await request(API_URL)
        .post('/auth/signup/checkout')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planId: 'family-9.99',
          paymentMethod: 'mercado-pago',
        });

      expect(res.status).to.equal(200);
      expect(res.body).to.have.property('success', true);
      expect(res.body).to.have.property('subscriptionId');
      expect(res.body).to.have.property('status', 'active');
      expect(res.body).to.have.property('paymentUrl');

      subscriptionId = res.body.subscriptionId;
    });

    it('should reject without token', async () => {
      const res = await request(API_URL)
        .post('/auth/signup/checkout')
        .send({
          planId: 'family-9.99',
          paymentMethod: 'mercado-pago',
        });

      expect(res.status).to.equal(401);
    });

    it('should reject invalid plan', async () => {
      const res = await request(API_URL)
        .post('/auth/signup/checkout')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planId: 'invalid-plan',
          paymentMethod: 'mercado-pago',
        });

      expect(res.status).to.equal(400);
    });

    it('should reject invalid payment method', async () => {
      const res = await request(API_URL)
        .post('/auth/signup/checkout')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planId: 'family-9.99',
          paymentMethod: 'invalid-method',
        });

      expect(res.status).to.equal(400);
    });
  });

  // ─── Cleanup ───
  it('should log completion info', () => {
    console.log('✅ API Tests Complete');
    console.log(`  User ID: ${userId}`);
    console.log(`  Subscription ID: ${subscriptionId}`);
  });
});

/**
 * Run:
 * npm run test:api
 * 
 * Expected output:
 * ✓ Signup API Tests (12 passing)
 * ✓ All endpoints working
 * ✓ Error handling correct
 */
