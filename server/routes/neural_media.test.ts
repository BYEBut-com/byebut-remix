// @vitest-environment node

import express from 'express';
import { createServer, type Server } from 'node:http';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('neural media proxy errors', () => {
  let upstream: Server | undefined;
  const originalMediaUrl = process.env.RUST_MEDIA_SIDECAR_URL;

  afterEach(async () => {
    if (upstream?.listening) {
      await new Promise<void>((resolve, reject) => {
        upstream?.close((error) => (error ? reject(error) : resolve()));
      });
    }

    if (originalMediaUrl === undefined) {
      delete process.env.RUST_MEDIA_SIDECAR_URL;
    } else {
      process.env.RUST_MEDIA_SIDECAR_URL = originalMediaUrl;
    }

    vi.resetModules();
  });

  it('preserves an upstream 501 response', async () => {
    upstream = createServer((_req, res) => {
      res.writeHead(501).end();
    });
    await new Promise<void>((resolve, reject) => {
      upstream?.once('error', reject).listen(0, '127.0.0.1', resolve);
    });

    const address = upstream.address();
    if (!address || typeof address === 'string') {
      throw new Error('Media test upstream did not bind to a TCP port');
    }

    process.env.RUST_MEDIA_SIDECAR_URL = `http://127.0.0.1:${address.port}`;
    vi.resetModules();
    const { default: router } = await import('./neural_media.js');
    const app = express().use(router);

    const response = await request(app).get('/templates');

    expect(response.status).toBe(501);
    expect(response.body).toMatchObject({
      error: 'Media operation not implemented',
      upstream_status: 501,
    });
  });

  it('returns 503 when the media sidecar does not respond', async () => {
    upstream = createServer((_req, res) => {
      res.destroy();
    });
    await new Promise<void>((resolve, reject) => {
      upstream?.once('error', reject).listen(0, '127.0.0.1', resolve);
    });

    const address = upstream.address();
    if (!address || typeof address === 'string') {
      throw new Error('Media test upstream did not bind to a TCP port');
    }

    process.env.RUST_MEDIA_SIDECAR_URL = `http://127.0.0.1:${address.port}`;
    vi.resetModules();
    const { default: router } = await import('./neural_media.js');
    const app = express().use(router);

    const response = await request(app).get('/templates');

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      error: 'Media sidecar unavailable',
    });
  });
});
