/**
 * Tests para rutas de suscripción
 * 
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §3.1
 * Endpoints testeados:
 *  - GET  /api/v1/subscriptions/status
 *  - POST /api/v1/subscriptions/change-cycle
 *  - POST /api/v1/subscriptions/cancel
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express, { Express } from 'express';
import subscriptionsRouter from './subscriptions.js';
import * as subscriptionService from '../services/subscriptionService.js';

/**
 * Mock del middleware de autenticación
 */
const mockAuthMiddleware = (req: any, res: any, next: any) => {
  // Simular usuario autenticado para tests
  req.user = {
    id: 'test-user-123',
    email: 'test@example.com',
  };
  req.jwt = 'test-jwt-token';
  next();
};

/**
 * Setup de la aplicación Express para tests
 */
function setupTestApp(): Express {
  const app = express();
  app.use(express.json());
  
  // Inyectar middleware mock
  app.use('/subscriptions', mockAuthMiddleware);
  app.use('/subscriptions', subscriptionsRouter);
  
  return app;
}

describe('Subscriptions Router', () => {
  let app: Express;

  beforeEach(() => {
    app = setupTestApp();
    // Limpiar mocks
    vi.clearAllMocks();
  });

  // ─────────────────────────────────────────────────────────────────────────
  // TEST 1: GET /subscriptions/status
  // ─────────────────────────────────────────────────────────────────────────

  describe('GET /subscriptions/status', () => {
    it('debe retornar 200 con estado de suscripción válido', async () => {
      const response = await request(app)
        .get('/subscriptions/status')
        .set('Authorization', 'Bearer test-jwt-token')
        .expect(200);

      // Validar estructura de respuesta
      expect(response.body).toHaveProperty('plan');
      expect(response.body).toHaveProperty('deviceCount');
      expect(response.body).toHaveProperty('trialStatus');
      expect(response.body).toHaveProperty('subscriptionId');

      // Validar tipos
      expect(typeof response.body.plan).toBe('string');
      expect(typeof response.body.deviceCount).toBe('number');
      expect(response.body.deviceCount).toBeGreaterThanOrEqual(0);
      expect(typeof response.body.trialStatus.isActive).toBe('boolean');
    });

    it('debe retornar 401 sin JWT válido', async () => {
      const response = await request(app)
        .get('/subscriptions/status')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('debe incluir daysRemaining cuando el trial está activo', async () => {
      const response = await request(app)
        .get('/subscriptions/status')
        .set('Authorization', 'Bearer test-jwt-token')
        .expect(200);

      if (response.body.trialStatus.isActive) {
        expect(response.body.trialStatus).toHaveProperty('daysRemaining');
        expect(typeof response.body.trialStatus.daysRemaining).toBe('number');
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // TEST 2: POST /subscriptions/change-cycle
  // ─────────────────────────────────────────────────────────────────────────

  describe('POST /subscriptions/change-cycle', () => {
    it('debe retornar 200 con prorrateo válido al cambiar ciclo', async () => {
      const response = await request(app)
        .post('/subscriptions/change-cycle')
        .set('Authorization', 'Bearer test-jwt-token')
        .send({ newCycle: 'annual' })
        .expect(200);

      // Validar estructura de respuesta
      expect(response.body).toHaveProperty('newPlan');
      expect(response.body).toHaveProperty('credit');
      expect(response.body).toHaveProperty('charge');
      expect(response.body).toHaveProperty('net');
      expect(response.body).toHaveProperty('effectiveDate');

      // Validar que los montos no son negativos
      expect(response.body.credit).toBeGreaterThanOrEqual(0);
      expect(response.body.charge).toBeGreaterThanOrEqual(0);
      expect(response.body.net).toBeGreaterThanOrEqual(0);

      // Validar invariante: net <= charge (no doble cobro)
      expect(response.body.net).toBeLessThanOrEqual(response.body.charge);
    });

    it('debe retornar 400 con body inválido', async () => {
      const response = await request(app)
        .post('/subscriptions/change-cycle')
        .set('Authorization', 'Bearer test-jwt-token')
        .send({ newCycle: 'invalid_cycle' })
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body).toHaveProperty('code');
    });

    it('debe retornar 400 cuando el body no contiene newCycle', async () => {
      const response = await request(app)
        .post('/subscriptions/change-cycle')
        .set('Authorization', 'Bearer test-jwt-token')
        .send({})
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('debe retornar 401 sin JWT válido', async () => {
      const response = await request(app)
        .post('/subscriptions/change-cycle')
        .send({ newCycle: 'annual' })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // TEST 3: POST /subscriptions/cancel
  // ─────────────────────────────────────────────────────────────────────────

  describe('POST /subscriptions/cancel', () => {
    it('debe retornar 200 con estado de cancelación válido', async () => {
      const response = await request(app)
        .post('/subscriptions/cancel')
        .set('Authorization', 'Bearer test-jwt-token')
        .send({})
        .expect(200);

      // Validar estructura de respuesta
      expect(response.body).toHaveProperty('status');
      expect(response.body).toHaveProperty('effectiveDate');

      // Validar valores
      expect(response.body.status).toBe('pending_cancellation');
      expect(typeof response.body.effectiveDate).toBe('string');
    });

    it('debe aceptar body opcional con razón de cancelación', async () => {
      const response = await request(app)
        .post('/subscriptions/cancel')
        .set('Authorization', 'Bearer test-jwt-token')
        .send({ reason: 'Too expensive' })
        .expect(200);

      expect(response.body.status).toBe('pending_cancellation');
    });

    it('debe retornar 400 cuando reason no es string', async () => {
      const response = await request(app)
        .post('/subscriptions/cancel')
        .set('Authorization', 'Bearer test-jwt-token')
        .send({ reason: 123 })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('debe retornar 401 sin JWT válido', async () => {
      const response = await request(app)
        .post('/subscriptions/cancel')
        .send({})
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // TESTS DE CONTRATOS (Invariantes)
  // ─────────────────────────────────────────────────────────────────────────

  describe('Invariantes de contrato', () => {
    it('todos los endpoints deben requerir JWT', async () => {
      // GET /status sin JWT
      const statusRes = await request(app)
        .get('/subscriptions/status')
        .expect(401);
      expect(statusRes.body).toHaveProperty('error');

      // POST /change-cycle sin JWT
      const changeCycleRes = await request(app)
        .post('/subscriptions/change-cycle')
        .send({ newCycle: 'annual' })
        .expect(401);
      expect(changeCycleRes.body).toHaveProperty('error');

      // POST /cancel sin JWT
      const cancelRes = await request(app)
        .post('/subscriptions/cancel')
        .send({})
        .expect(401);
      expect(cancelRes.body).toHaveProperty('error');
    });

    it('prorrateo siempre debe cumplir: credit >= 0, charge >= 0, net >= 0, net <= charge', async () => {
      // Esta prueba valida la lógica de calculateProrating
      const credit = subscriptionService.calculateProrating(10, 49.99, 5.99, 365);

      expect(credit.credit).toBeGreaterThanOrEqual(0);
      expect(credit.charge).toBeGreaterThanOrEqual(0);
      expect(credit.net).toBeGreaterThanOrEqual(0);
      expect(credit.net).toBeLessThanOrEqual(credit.charge);
    });
  });
});
