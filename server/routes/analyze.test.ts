// @vitest-environment node

import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const routeMocks = vi.hoisted(() => ({
  analyzeImageInterpretation: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock('../middleware/auth.js', () => ({
  optionalAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock('../services/logger.js', () => ({
  logger: { error: routeMocks.loggerError },
}));

vi.mock('../services/imageInterpretation.js', () => ({
  analyzeImageInterpretation: routeMocks.analyzeImageInterpretation,
  ImageInterpretationError: class ImageInterpretationError extends Error {},
  MAX_IMAGE_ANALYSIS_BYTES: 8 * 1024 * 1024,
}));

import { analyzeImageInterpretation } from '../services/imageInterpretation.js';
import analyzeRoutes from './analyze.js';

const mockAnalyzeImageInterpretation = vi.mocked(analyzeImageInterpretation);
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('POST /image/interpret', () => {
  const app = express().use('/analyze', analyzeRoutes);

  beforeEach(() => {
    vi.clearAllMocks();
    mockAnalyzeImageInterpretation.mockResolvedValue({
      analysis: {
        schema_version: 'byebut.image-interpretation.v1',
        summary: 'Dos lecturas posibles.',
        observations: [],
        visible_text: [],
        narrative_alignment: {
          supported_by_visual: [],
          plausible_not_confirmed: [],
          not_deducible_from_image: [],
        },
        hypotheses: [],
        unknowns: [],
        next_actions: [],
        narration_text: 'Dos lecturas posibles.',
        user_narrative: 'Relato de prueba.',
        confidence_calibrated: false,
      },
      model: 'visual-test-model',
      elapsed_ms: 50,
      input_bytes: pngSignature.length,
      provider_kind: 'remote_multimodal',
    });
  });

  it('requires explicit consent before calling a remote visual model', async () => {
    const response = await request(app)
      .post('/analyze/image/interpret')
      .attach('file', pngSignature, { filename: 'test.png', contentType: 'image/png' });

    expect(response.status).toBe(403);
    expect(response.body.error).toBe('remote_processing_consent_required');
    expect(mockAnalyzeImageInterpretation).not.toHaveBeenCalled();
  });

  it('rejects file content that is not a supported image format', async () => {
    const response = await request(app)
      .post('/analyze/image/interpret')
      .field('remote_processing_consent', 'true')
      .attach('file', Buffer.from('not an image'), {
        filename: 'test.png',
        contentType: 'image/png',
      });

    expect(response.status).toBe(415);
    expect(mockAnalyzeImageInterpretation).not.toHaveBeenCalled();
  });

  it('rejects images larger than the configured upload limit', async () => {
    const response = await request(app)
      .post('/analyze/image/interpret')
      .field('remote_processing_consent', 'true')
      .attach('file', Buffer.alloc(8 * 1024 * 1024 + 1), {
        filename: 'large.png',
        contentType: 'image/png',
      });

    expect(response.status).toBe(413);
    expect(response.body.error).toBe('upload_too_large');
    expect(mockAnalyzeImageInterpretation).not.toHaveBeenCalled();
  });

  it('passes validated image bytes and the user narrative to interpretation', async () => {
    const response = await request(app)
      .post('/analyze/image/interpret')
      .field('remote_processing_consent', 'true')
      .field('context', '¿Qué otras lecturas puede tener?')
      .attach('file', pngSignature, { filename: 'test.png', contentType: 'image/png' });

    expect(response.status).toBe(200);
    expect(response.body.analysis.summary).toBe('Dos lecturas posibles.');
    expect(mockAnalyzeImageInterpretation).toHaveBeenCalledWith(
      expect.objectContaining({
        mimeType: 'image/png',
        userNarrative: '¿Qué otras lecturas puede tener?',
      })
    );
  });
});
