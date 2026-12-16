/**
 * Speech-to-Text API Routes
 *
 * Express proxy to Rust Sidecar speech endpoints
 *
 * Endpoints:
 * - POST /api/v1/speech/transcribe - Transcribe audio to text using Whisper
 * - POST /api/v1/speech/synthesize - Generate speech from text (TTS)
 */

import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  CircuitBreakerOpenError,
  RustSidecarBridge,
  SidecarDegradedError,
  SidecarTimeoutError,
  SidecarUnavailableError,
} from '../services/rustBridge.js';
import { isPiperAvailable, listPiperVoices, synthesizeWithPiper } from '../services/piperTts.js';
import { listVoicePacks } from '../services/voicePacks.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';

const router = Router();
const rustBridge = new RustSidecarBridge(process.env.RUST_SIDECAR_URL || 'http://localhost:8080');
const isDevelopment = process.env.NODE_ENV === 'development';

// ============================================================================
// ZOD SCHEMAS
// ============================================================================

const TranscribeSchema = z.object({
  samples: z.array(z.number()).min(1),
  sample_rate: z.number().min(8000).max(48000),
  channels: z.number().min(1).max(2),
});

const SynthesizeSchema = z.object({
  text: z.string().min(1).max(1000),
  config: z
    .object({
      voice_profile: z
        .object({
          gender: z.enum(['male', 'female', 'neutral']).optional(),
          accent: z.enum(['neutral', 'american', 'british', 'spanish']),
          voice_id: z.string().max(80).optional(),
          voice_pack: z.string().max(80).optional(),
        })
        .optional(),
      speed: z.number().min(0.5).max(2.0).optional(),
      pitch: z.number().min(0.5).max(2.0).optional(),
      design: z
        .object({
          pitch: z.number().min(0.8).max(1.3).optional(),
          tempo: z.number().min(0.8).max(1.3).optional(),
          eq_bass: z.number().min(-12).max(12).optional(),
          eq_treble: z.number().min(-12).max(12).optional(),
          presence: z.number().min(-12).max(12).optional(),
        })
        .optional(),
    })
    .optional(),
});

// ============================================================================
// TYPES
// ============================================================================

export interface TranscribeRequest {
  samples: number[];
  sample_rate: number;
  channels: number;
}

export interface TranscribeResponse {
  text: string;
  success: boolean;
  error?: string;
}

export interface SynthesizeRequest {
  text: string;
  config?: {
    voice_profile?: {
      gender?: 'male' | 'female' | 'neutral';
      accent: 'neutral' | 'american' | 'british' | 'spanish';
      voice_id?: string;
      voice_pack?: string;
    };
    speed?: number;
    pitch?: number;
    design?: {
      pitch?: number;
      tempo?: number;
      eq_bass?: number;
      eq_treble?: number;
      presence?: number;
    };
  };
}

export interface SynthesizeResponse {
  audio_base64: string;
  content_type: string;
  contract: string;
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

const handleError = (res: Response, error: unknown, endpoint: string): Response => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[${endpoint}] Error:`, message);

  if (error instanceof z.ZodError) {
    return res.status(400).json({
      error: 'Invalid speech request',
      issues: error.issues,
    });
  }

  if (
    error instanceof SidecarUnavailableError ||
    error instanceof SidecarTimeoutError ||
    error instanceof CircuitBreakerOpenError
  ) {
    return res.status(503).json({
      error: 'Speech sidecar unavailable',
      message,
    });
  }

  if (error instanceof SidecarDegradedError) {
    const degradedStatus = /^Rust sidecar degraded: (\d{3})$/.exec(message);
    const status = degradedStatus?.[1] === '501' ? 501 : 502;
    return res.status(status).json({
      error: status === 501 ? 'Speech operation not implemented' : 'Speech sidecar degraded',
      message,
      ...(degradedStatus ? { upstream_status: Number(degradedStatus[1]) } : {}),
    });
  }

  const upstreamStatus = /^Rust sidecar error: (\d{3})$/.exec(message);
  if (upstreamStatus) {
    const status = Number(upstreamStatus[1]);
    return res.status(status === 501 ? 501 : status === 404 ? 502 : status).json({
      error: status === 501 ? 'Speech operation not implemented' : 'Speech sidecar request failed',
      upstream_status: status,
    });
  }

  if (message.includes('Whisper') || message.includes('model')) {
    return res.status(503).json({
      error: 'Whisper model not available',
      message: 'Ensure Whisper model is downloaded and loaded',
    });
  }

  return res.status(500).json({ error: 'Internal server error' });
};

// ============================================================================
// ROUTES
// ============================================================================

// POST /api/v1/speech/transcribe — en desarrollo no requiere auth
router.post(
  '/transcribe',
  isDevelopment ? optionalAuth : requireAuth,
  async (req: Request, res: Response) => {
    try {
      const body = TranscribeSchema.parse(req.body);

      const data = await rustBridge.proxyRequest('POST', '/api/v1/speech/transcribe', body, 30000);

      res.json(data);
    } catch (error: any) {
      handleError(res, error, 'transcribe');
    }
  }
);

// GET /api/v1/speech/voices — catálogo de voces Piper disponibles.
router.get('/voices', (_req: Request, res: Response) => {
  res.json({
    contract: 'byebut.speech.voices.v1',
    voices: listPiperVoices(),
    voice_packs: listVoicePacks(),
  });
});

// POST /api/v1/speech/synthesize — TTS local/remoto: en desarrollo no requiere auth
router.post(
  '/synthesize',
  isDevelopment ? optionalAuth : requireAuth,
  async (req: Request, res: Response) => {
    try {
      const body = SynthesizeSchema.parse(req.body);

      // Voces en español: Piper local (tools/piper). Flite :8080 solo habla
      // inglés — mandar español ahí devuelve UnsupportedVoice.
      if (body.config?.voice_profile?.accent === 'spanish') {
        if (!isPiperAvailable()) {
          return res.status(503).json({
            error: 'Piper TTS no disponible en este entorno',
            contract: 'byebut.speech.synthesize.v1',
          });
        }
        try {
          const audio = await synthesizeWithPiper(body.text, body.config);
          return res.json({
            audio_base64: audio.toString('base64'),
            content_type: 'audio/wav',
            contract: 'byebut.speech.synthesize.v1',
          });
        } catch (error) {
          return handleError(res, error, 'synthesize-piper');
        }
      }

      const data = await rustBridge.proxyRequest('POST', '/api/v1/speech/synthesize', body, 10000);

      return res.json(data);
    } catch (error: any) {
      return handleError(res, error, 'synthesize');
    }
  }
);

export default router;
