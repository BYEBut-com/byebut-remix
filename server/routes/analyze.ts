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

import express, { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { optionalAuth, requireAdmin as requireAdminFull } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import {
  analyzeImageInterpretation,
  ImageInterpretationError,
  MAX_IMAGE_ANALYSIS_BYTES,
} from '../services/imageInterpretation.js';

const router = express.Router();
const isDevelopment = process.env.NODE_ENV === 'development';
router.use(isDevelopment ? optionalAuth : requireAdminFull);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB — screenshots/pdf pesados
});

const interpretationUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_ANALYSIS_BYTES, files: 1, fields: 2, fieldSize: 2048 },
});

const SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080';
const ANALYZE_TIMEOUT_MS = 60_000;

const ImageInterpretationRequestSchema = z
  .object({
    remote_processing_consent: z.literal('true'),
    context: z.string().max(2000).optional(),
  })
  .strict();

function imageInterpretationUpload(req: Request, res: Response, next: NextFunction): void {
  interpretationUpload.single('file')(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE' || error.code === 'LIMIT_FIELD_VALUE';
      res.status(tooLarge ? 413 : 400).json({
        success: false,
        error: tooLarge ? 'upload_too_large' : 'invalid_upload',
        code: error.code,
        ...(error.code === 'LIMIT_FILE_SIZE' ? { max_bytes: MAX_IMAGE_ANALYSIS_BYTES } : {}),
      });
      return;
    }
    next(error);
  });
}

function detectImageMime(bytes: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 12 &&
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

async function proxyAnalyze(req: Request, res: Response, kind: 'file' | 'image'): Promise<void> {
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
        ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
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

router.post('/file', upload.single('file'), (req, res) => proxyAnalyze(req, res, 'file'));
router.post('/image', upload.single('file'), (req, res) => proxyAnalyze(req, res, 'image'));
router.post('/image/interpret', imageInterpretationUpload, async (req, res) => {
  const file = (req as Request & { file?: Express.Multer.File }).file;
  if (!file) {
    res.status(400).json({ success: false, error: 'No file uploaded' });
    return;
  }

  if (req.body?.remote_processing_consent !== 'true') {
    res.status(403).json({
      success: false,
      error: 'remote_processing_consent_required',
      message:
        'Confirmá que autorizás enviar la imagen y el relato al proveedor visual configurado.',
    });
    return;
  }

  const request = ImageInterpretationRequestSchema.safeParse(req.body);
  if (!request.success) {
    res.status(400).json({
      success: false,
      error: 'Invalid image interpretation request',
      issues: request.error.issues,
    });
    return;
  }

  const mimeType = detectImageMime(file.buffer);
  if (!mimeType) {
    res.status(415).json({
      success: false,
      error: 'unsupported_or_invalid_image',
      message: 'Se aceptan imágenes PNG, JPEG o WebP válidas.',
    });
    return;
  }

  try {
    const result = await analyzeImageInterpretation({
      bytes: file.buffer,
      mimeType,
      userNarrative: request.data.context,
    });
    res.json({ success: true, ...result });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown image interpretation error';
    logger.error('IMAGE_INTERPRETATION_FAILED', error);
    const status =
      error instanceof ImageInterpretationError
        ? 502
        : /no API key|unavailable|ECONNREFUSED|fetch failed/i.test(message)
          ? 503
          : 502;
    res.status(status).json({
      success: false,
      error: 'image_interpretation_failed',
      message,
    });
  }
});

export default router;
