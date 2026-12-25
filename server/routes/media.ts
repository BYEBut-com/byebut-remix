/**
 * Unified Media Studio Proxy — /api/v1/media/*
 *
 * Exposes all 16 media capabilities backed by rust-media-sidecar (:8083)
 * with JWT authentication, payload validation, and bounded timeouts.
 */
import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const MEDIA_SIDECAR_URL = process.env.MEDIA_SIDECAR_URL || 'http://127.0.0.1:8083';
const PROXY_TIMEOUT_MS = 30_000;

export const MEDIA_CAPABILITIES = [
  {
    id: '3d-generate',
    path: '/3d-generate',
    sidecarPath: '/api/v1/media/3d-generate',
    label: '3D Generation',
  },
  {
    id: 'background-swap',
    path: '/background-swap',
    sidecarPath: '/api/v1/media/background-swap',
    label: 'Background Swap',
  },
  {
    id: 'burst-mode',
    path: '/burst-mode',
    sidecarPath: '/api/v1/media/burst-mode',
    label: 'Burst Mode',
  },
  {
    id: 'character-swap',
    path: '/character-swap',
    sidecarPath: '/api/v1/media/character-swap',
    label: 'Character Swap',
  },
  {
    id: 'font-generate',
    path: '/font-generate',
    sidecarPath: '/api/v1/media/font-generate',
    label: 'Font Generation',
  },
  {
    id: 'ic-light',
    path: '/ic-light',
    sidecarPath: '/api/v1/media/ic-light',
    label: 'IC-Light Relighting',
  },
  { id: 'inpaint', path: '/inpaint', sidecarPath: '/api/v1/media/inpaint', label: 'Inpainting' },
  {
    id: 'outpaint',
    path: '/outpaint',
    sidecarPath: '/api/v1/media/outpaint',
    label: 'Outpainting',
  },
  {
    id: 'luts-apply',
    path: '/luts/apply',
    sidecarPath: '/api/v1/media/luts/apply',
    label: 'LUTs Color Grading',
  },
  { id: 'mockup', path: '/mockup', sidecarPath: '/api/v1/media/mockup', label: 'Mockup Generator' },
  { id: 'music', path: '/music', sidecarPath: '/api/v1/media/music', label: 'Music Generation' },
  {
    id: 'outfit-anyone',
    path: '/outfit-anyone',
    sidecarPath: '/api/v1/media/outfit-anyone',
    label: 'OutfitAnyone Try-On',
  },
  {
    id: 'stock-ingest',
    path: '/stock/ingest',
    sidecarPath: '/api/v1/media/stock/ingest',
    label: 'Stock Library',
  },
  {
    id: 'style-transfer',
    path: '/style-transfer',
    sidecarPath: '/api/v1/media/style-transfer',
    label: 'Style Transfer',
  },
  {
    id: 'super-resolution',
    path: '/super-resolution',
    sidecarPath: '/api/v1/media/super-resolution',
    label: 'Super-Resolution',
  },
  {
    id: 'templates',
    path: '/templates',
    sidecarPath: '/api/v1/media/templates',
    label: 'Templates Generation',
  },
  { id: 'tts', path: '/tts', sidecarPath: '/api/v1/media/tts', label: 'Text-to-Speech (TTS)' },
] as const;

router.get('/capabilities', (_req: Request, res: Response) => {
  res.json({
    success: true,
    total: MEDIA_CAPABILITIES.length,
    capabilities: MEDIA_CAPABILITIES,
  });
});

async function forwardToMediaSidecar(sidecarPath: string, body: unknown, res: Response) {
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'INVALID_PAYLOAD', message: 'JSON object body required' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);

  try {
    const upstream = await fetch(`${MEDIA_SIDECAR_URL}${sidecarPath}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const text = await upstream.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }

    return res.status(upstream.status).json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Media sidecar unreachable';
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return res.status(isAbort ? 504 : 502).json({
      error: isAbort ? 'MEDIA_SIDECAR_TIMEOUT' : 'MEDIA_SIDECAR_UNAVAILABLE',
      message,
    });
  } finally {
    clearTimeout(timer);
  }
}

for (const cap of MEDIA_CAPABILITIES) {
  router.post(cap.path, requireAuth, (req: Request, res: Response) => {
    void forwardToMediaSidecar(cap.sidecarPath, req.body, res);
  });
}

export default router;
