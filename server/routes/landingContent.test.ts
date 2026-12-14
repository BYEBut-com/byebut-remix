import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/dbPool.js', () => ({
  pool: {
    query: vi.fn(),
  },
}));

import { pool } from '../services/dbPool.js';
import landingContentRouter from './landingContent.js';

describe('GET /api/v1/landing/content', () => {
  beforeEach(() => {
    vi.mocked(pool.query).mockReset();
  });

  it('lets segment-specific fields override global fallbacks', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({
      command: 'SELECT',
      rowCount: 2,
      oid: 0,
      fields: [],
      rows: [
        {
          section_id: 'faq',
          segment: 'enterprise',
          fields: {
            faqs: [{ question: 'Respuesta específica' }],
            title: 'Título específico',
          },
          version: 3,
          updated_at: '2026-12-13T00:00:00.000Z',
        },
        {
          section_id: 'faq',
          segment: '*',
          fields: {
            faqs: [{ question: 'Respuesta global' }],
            subtitle: 'Subtítulo global',
          },
          version: 1,
          updated_at: '2026-12-12T00:00:00.000Z',
        },
      ],
    });

    const app = express();
    app.use('/api/v1/landing/content', landingContentRouter);

    const response = await request(app)
      .get('/api/v1/landing/content?segment=enterprise&locale=es')
      .expect(200);

    expect(response.body.sections.faq).toEqual({
      faqs: [{ question: 'Respuesta específica' }],
      title: 'Título específico',
      subtitle: 'Subtítulo global',
    });
    expect(response.body.meta.faq).toMatchObject({
      segment: 'enterprise',
      version: 3,
    });
  });
});
