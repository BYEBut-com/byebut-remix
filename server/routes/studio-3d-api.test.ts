import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Mock de auth: inyecta un usuario fake sin pegarle a Supabase/JWT
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = { id: 'test-user-id', email: 'test@byebut.local' };
    next();
  },
}));

import studio3dApiRouter from './studio-3d-api.js';

const app = express();
app.use(express.json());
app.use('/api/v1/studio-3d', studio3dApiRouter);

// Error handler mínimo para que ZodError/errores no cuelguen el test
// (el global de errorHandler.ts mapea AppError; acá basta un 500 default)
app.use((err: any, _req: any, res: any, _next: any) => {
  res.status(err.statusCode || 500).json({ error: err.message });
});

describe('Studio 3D Public API — /api/v1/studio-3d', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('POST /parse-prompt', () => {
    it('compila un prompt reconocible a spec Pipe', async () => {
      const res = await request(app)
        .post('/api/v1/studio-3d/parse-prompt')
        .send({ prompt: 'un engranaje de 20 dientes' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.spec).toContain('units(');
      expect(res.body.shape).toBeTruthy();
      expect(res.body.unit).toBe('mm');
    });

    it('devuelve 422 con error_code cuando no reconoce el prompt', async () => {
      const res = await request(app)
        .post('/api/v1/studio-3d/parse-prompt')
        .send({ prompt: 'xqzjv kwplm ñandú sintético' });

      expect(res.status).toBe(422);
      expect(res.body.error_code).toBe('PROMPT_NOT_UNDERSTOOD');
      expect(res.body.hint).toBeTruthy();
    });

    it('devuelve 400 sin prompt', async () => {
      const res = await request(app).post('/api/v1/studio-3d/parse-prompt').send({});

      expect(res.status).toBe(400);
    });

    it('devuelve 400 con prompt vacío', async () => {
      const res = await request(app).post('/api/v1/studio-3d/parse-prompt').send({ prompt: '' });

      expect(res.status).toBe(400);
    });

    it('devuelve 400 con prompt no-string', async () => {
      const res = await request(app).post('/api/v1/studio-3d/parse-prompt').send({ prompt: 42 });

      expect(res.status).toBe(400);
    });

    it('devuelve 400 con prompt >2000 chars', async () => {
      const res = await request(app)
        .post('/api/v1/studio-3d/parse-prompt')
        .send({ prompt: 'a'.repeat(2001) });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /templates', () => {
    it('devuelve el catálogo de templates', async () => {
      const res = await request(app).get('/api/v1/studio-3d/templates');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.count).toBeGreaterThanOrEqual(8);
      expect(Array.isArray(res.body.templates)).toBe(true);
    });

    it('cada template tiene spec con placeholders y params declarados', async () => {
      const res = await request(app).get('/api/v1/studio-3d/templates');

      for (const t of res.body.templates) {
        expect(t.id).toBeTruthy();
        expect(t.name).toBeTruthy();
        expect(t.spec).toContain('units(');
        expect(Array.isArray(t.params)).toBe(true);
        // Cada {{param}} del spec debe estar declarado en params
        const placeholders = [...t.spec.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
        for (const p of placeholders) {
          expect(t.params.map((pp: any) => pp.name)).toContain(p);
        }
      }
    });

    it('incluye templates de engranaje y texto 3D', async () => {
      const res = await request(app).get('/api/v1/studio-3d/templates');
      const ids = res.body.templates.map((t: any) => t.id);

      expect(ids).toContain('gear');
      expect(ids).toContain('text3d');
      expect(ids).toContain('box');
    });
  });

  describe('GET /textures', () => {
    it('devuelve presets de material PBR', async () => {
      const res = await request(app).get('/api/v1/studio-3d/textures');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.count).toBeGreaterThanOrEqual(10);
      expect(Array.isArray(res.body.presets)).toBe(true);
      expect(res.body.categories.length).toBeGreaterThan(0);
    });

    it('cada preset tiene material con color/metallic/roughness válidos', async () => {
      const res = await request(app).get('/api/v1/studio-3d/textures');

      for (const p of res.body.presets) {
        expect(p.id).toBeTruthy();
        expect(p.category).toBeTruthy();
        expect(p.material.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
        expect(p.material.metallic).toBeGreaterThanOrEqual(0);
        expect(p.material.metallic).toBeLessThanOrEqual(1);
        expect(p.material.roughness).toBeGreaterThanOrEqual(0);
        expect(p.material.roughness).toBeLessThanOrEqual(1);
      }
    });
  });

  describe('Auth (vía mock)', () => {
    it('los endpoints sensibles responden (auth mockeada inyecta user)', async () => {
      // Con requireAuth mockeado, todos los endpoints deben responder 200/4xx
      // de validación, nunca 401/500 por auth.
      const res = await request(app).get('/api/v1/studio-3d/templates');
      expect(res.status).not.toBe(401);
    });
  });

  describe('POST /export (contrato #S3D-004)', () => {
    const validOptions = {
      resolution: 'high',
      applyTransforms: true,
      includeMaterials: true,
      bakeAnimation: false,
      tolerance: 0.01,
      angleTolerances: 0.5,
      optimizeGeometry: true,
      embedTextures: true,
      fileName: '{name}_{date}',
    };

    it('devuelve 501 honesto para formato DXF aún no soportado', async () => {
      const res = await request(app)
        .post('/api/v1/studio-3d/export')
        .send({ format: 'dxf', format_options: validOptions });

      expect(res.status).toBe(501);
      expect(res.body.error_code).toBe('FORMAT_NOT_SUPPORTED');
      expect(res.body.unsupportedFormats).toContain('dxf');
      expect(res.body.supportedFormats).toContain('glb');
    });

    it('devuelve 422 cuando format_options tiene tolerancia fuera de rango', async () => {
      const res = await request(app)
        .post('/api/v1/studio-3d/export')
        .send({
          format: 'stl',
          modelId: 'abcdef012345',
          format_options: { ...validOptions, tolerance: 0 },
        });

      expect(res.status).toBe(422);
      expect(res.body.error_code).toBe('INVALID_FORMAT_OPTIONS');
      expect(Array.isArray(res.body.details)).toBe(true);
    });

    it('devuelve 422 cuando format_options tiene angleTolerances inválido o resolution desconocida', async () => {
      const res = await request(app)
        .post('/api/v1/studio-3d/export')
        .send({
          format: 'step',
          modelId: 'abcdef012345',
          format_options: { resolution: 'ultra', angleTolerances: 90 },
        });

      expect(res.status).toBe(422);
      expect(res.body.error_code).toBe('INVALID_FORMAT_OPTIONS');
    });

    it('devuelve 422 cuando format_options contiene claves desconocidas (strict)', async () => {
      const res = await request(app)
        .post('/api/v1/studio-3d/export')
        .send({
          format: 'glb',
          modelId: 'abcdef012345',
          format_options: { unknownFlag: true },
        });

      expect(res.status).toBe(422);
      expect(res.body.error_code).toBe('INVALID_FORMAT_OPTIONS');
    });

    it('devuelve 422 para formato desconocido', async () => {
      const res = await request(app)
        .post('/api/v1/studio-3d/export')
        .send({ format: 'fbx', format_options: validOptions });

      expect(res.status).toBe(422);
      expect(res.body.error_code).toBe('VALIDATION_ERROR');
    });

    it('devuelve 400 cuando faltan modelId y spec', async () => {
      const res = await request(app)
        .post('/api/v1/studio-3d/export')
        .send({ format: 'glb', format_options: validOptions });

      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe('MISSING_SOURCE');
    });

    it('devuelve 422 honesto cuando llega spec sin modelId', async () => {
      const res = await request(app).post('/api/v1/studio-3d/export').send({
        format: 'glb',
        spec: 'units("mm")\nbox(10,10,10)',
        format_options: validOptions,
      });

      expect(res.status).toBe(422);
      expect(res.body.error_code).toBe('SPEC_EXPORT_NOT_AVAILABLE');
    });

    it('devuelve 404 cuando modelId válido no existe en disco', async () => {
      const res = await request(app).post('/api/v1/studio-3d/export').send({
        format: 'stl',
        modelId: 'deadbeef0000',
        format_options: validOptions,
      });

      expect(res.status).toBe(404);
      expect(res.body.error_code).toBe('MODEL_NOT_FOUND');
    });
  });
});
