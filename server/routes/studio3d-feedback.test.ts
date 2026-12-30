/**
 * Tests para Studio 3D Feedback
 *
 * Verifica:
 * - Feedback válido es registrado
 * - Email opcional funciona
 * - Rating opcional funciona
 * - Tipos de feedback (bug, feature_request, general)
 */

import request from 'supertest';
import express from 'express';
import { studio3dFeedbackRouter } from './studio3d-feedback';

const app = express();
app.use(express.json());
app.use('/api/v1/feedback', studio3dFeedbackRouter);

describe('Studio 3D Feedback', () => {
  describe('POST /api/v1/feedback/studio-3d', () => {
    it('should accept general feedback', async () => {
      const response = await request(app).post('/api/v1/feedback/studio-3d').send({
        feedback_type: 'general',
        description: 'Studio 3D es excelente, sugerencia de mejora en la UI',
      });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('created_at');
      expect(response.body.status).toBe('received');
    });

    it('should accept bug reports with error details', async () => {
      const response = await request(app).post('/api/v1/feedback/studio-3d').send({
        feedback_type: 'bug',
        description: 'Crash al exportar a STL con modelos grandes',
        email: 'user@example.com',
        session_id: crypto.getRandomUUID(),
      });

      expect(response.status).toBe(201);
      expect(response.body.status).toBe('received');
    });

    it('should accept feature requests', async () => {
      const response = await request(app).post('/api/v1/feedback/studio-3d').send({
        feedback_type: 'feature_request',
        description: 'Me gustaría poder colaborar en tiempo real con otros usuarios',
        email: 'user@example.com',
      });

      expect(response.status).toBe(201);
      expect(response.body.status).toBe('received');
    });

    it('should accept optional rating', async () => {
      const response = await request(app).post('/api/v1/feedback/studio-3d').send({
        feedback_type: 'general',
        description: 'Excelente herramienta para diseño 3D con IA',
        rating: 5,
      });

      expect(response.status).toBe(201);
      expect(response.body.status).toBe('received');
    });

    it('should accept optional screenshot URL', async () => {
      const response = await request(app).post('/api/v1/feedback/studio-3d').send({
        feedback_type: 'bug',
        description: 'El botón export está cortado en mobile',
        screenshot_url: 'data:image/png;base64,iVBORw0KGgo...',
      });

      expect(response.status).toBe(201);
      expect(response.body.status).toBe('received');
    });

    it('should include metadata like browser and resolution', async () => {
      const response = await request(app)
        .post('/api/v1/feedback/studio-3d')
        .send({
          feedback_type: 'general',
          description: 'Feedback de prueba con metadata',
          metadata: {
            browser: 'Chrome',
            viewport_width: 1024,
            viewport_height: 768,
          },
        });

      expect(response.status).toBe(201);
      expect(response.body.status).toBe('received');
    });

    it('should reject feedback shorter than 10 characters', async () => {
      const response = await request(app).post('/api/v1/feedback/studio-3d').send({
        feedback_type: 'general',
        description: 'Too short',
      });

      expect(response.status).toBe(400);
    });

    it('should reject feedback longer than 2000 characters', async () => {
      const longText = 'a'.repeat(2001);
      const response = await request(app).post('/api/v1/feedback/studio-3d').send({
        feedback_type: 'general',
        description: longText,
      });

      expect(response.status).toBe(400);
    });

    it('should reject invalid email', async () => {
      const response = await request(app).post('/api/v1/feedback/studio-3d').send({
        feedback_type: 'bug',
        description: 'Feedback con email inválido',
        email: 'not-an-email',
      });

      expect(response.status).toBe(400);
    });

    it('should reject invalid feedback type', async () => {
      const response = await request(app).post('/api/v1/feedback/studio-3d').send({
        feedback_type: 'invalid_type',
        description: 'Feedback con tipo inválido',
      });

      expect(response.status).toBe(400);
    });

    it('should reject rating outside 1-5 range', async () => {
      const response = await request(app).post('/api/v1/feedback/studio-3d').send({
        feedback_type: 'general',
        description: 'Feedback con rating inválido',
        rating: 10,
      });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/v1/feedback/studio-3d (admin only)', () => {
    it('should return 401 without authentication', async () => {
      const response = await request(app).get('/api/v1/feedback/studio-3d');

      expect(response.status).toBe(401);
    });

    // Nota: Tests de admin requieren mock de autenticación
    // Ver stub en server/middleware/auth.test.ts
  });
});
