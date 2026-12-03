/**
 * File & Image Analysis proxy — IDE agent console uploads.
 *
 * El frontend (ByeButAgentConsole) sube archivos a /api/v1/analyze/file|image.
 * El monolito rust-sidecar (:8080) ya implementa ambos endpoints multipart
 * (api/analysis.rs); este router solo reenvía el FormData con x-sidecar-key.
 *
 * Auth: mismo contrato que agent.ts — dev optionalAuth, prod requireAdmin
 * (superficie interna del IDE, nunca pública).
 */

import express, { Request, Response } from 'express';
import multer from 'multer';
import {
  optionalAuth,
  requireAdmin as requireAdminFull,
} from '../middleware/auth.js';

const router = express.Router();
const isDevelopment = process.env.NODE_ENV === 'development';
router.use(isDevelopment ? optionalAuth : requireAdminFull);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB — screenshots/pdf pesados
});

const SIDECAR_URL =
  process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080';
const ANALYZE_TIMEOUT_MS = 60_000;

async function proxyAnalyze(
  req: Request,
  res: Response,
  kind: 'file' | 'image'
): Promise<void> {
  const file = (req as Request & { file?: Express.Multer.File }).file;
  if (!file) {
    res.status(400).json({ success: false, error: 'No file uploaded' });
    return;
  }

  const form = new FormData();
  form.append(
    'file',
    new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }),
    file.originalname
  );

  try {
    const upstream = await fetch(`${SIDECAR_URL}/api/v1/analyze/${kind}`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(ANALYZE_TIMEOUT_MS),
      headers: {
        ...(process.env.SIDECAR_API_KEY
          ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY }
          : {}),
      },
    });
    const text = await upstream.text();
    res.status(upstream.status).type('application/json').send(text);
  } catch (error) {
    res.status(502).json({
      success: false,
      error: 'analyze_sidecar_unreachable',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

router.post('/file', upload.single('file'), (req, res) =>
  proxyAnalyze(req, res, 'file')
);
router.post('/image', upload.single('file'), (req, res) =>
  proxyAnalyze(req, res, 'image')
);

export default router;
