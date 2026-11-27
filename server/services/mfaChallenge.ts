/**
 * MFA Login Challenge — puente entre "password OK" y "sesión emitida".
 *
 * Flujo (Express `/api/v1/auth/login`):
 *  1. Login valida password vía Supabase → si el user tiene MFA habilitado,
 *     NO se devuelven tokens: se guarda la sesión Supabase en memoria
 *     (TTL 5 min) y se emite un `mfa_token` firmado (JWT, purpose
 *     'mfa_challenge').
 *  2. `POST /api/v1/auth/mfa/challenge/verify` canjea mfa_token + código
 *     TOTP/SMS/recovery por la sesión real (una sola vez — el pending se
 *     consume al verificar el factor).
 *
 * Notas de diseño:
 *  - El pending vive en memoria del proceso: un restart solo obliga a
 *    re-loguear (falla segura, nunca emite sesión sin factor).
 *  - La sesión Supabase subyacente NO se revoca al crear el challenge: los
 *    tokens nunca salen del servidor hasta verificar el segundo factor.
 *  - Secreto: MFA_CHALLENGE_SECRET con fallback a DEVICE_JWT_SECRET (misma
 *    clave que device-jwt). Si falta, createMfaChallenge lanza → el login
 *    falla cerrado (no emite sesión) para usuarios con MFA.
 */

import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';

const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutos
const CHALLENGE_PURPOSE = 'mfa_challenge';

export interface PendingAuthSession {
  userId: string;
  email: string | null;
  displayName: string | null;
  accessToken: string;
  refreshToken: string;
  expiresAt: number | null; // unix seconds
  user: unknown; // Supabase user object, devuelto tal cual al completar
}

interface StoredChallenge {
  session: PendingAuthSession;
  expiresAtMs: number;
}

const pending = new Map<string, StoredChallenge>();

function getSecret(): string {
  const secret = process.env.MFA_CHALLENGE_SECRET || process.env.DEVICE_JWT_SECRET;
  if (!secret) {
    throw new Error(
      'MFA_CHALLENGE_SECRET (o DEVICE_JWT_SECRET) environment variable is required for MFA login challenges'
    );
  }
  return secret;
}

// Sweep perezoso de entradas vencidas (sin interval global).
function sweepExpired(now = Date.now()): void {
  for (const [jti, entry] of pending) {
    if (entry.expiresAtMs <= now) pending.delete(jti);
  }
}

export interface MfaChallenge {
  mfaToken: string;
  methods: Array<'totp' | 'sms' | 'recovery'>;
}

/**
 * Crea un challenge MFA para una sesión ya autenticada por password.
 * `methods` refleja los factores realmente habilitados en mfa_settings.
 */
export function createMfaChallenge(params: {
  session: {
    access_token: string;
    refresh_token: string;
    expires_at?: number;
  };
  user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> | null };
  methods: Array<'totp' | 'sms' | 'recovery'>;
}): MfaChallenge {
  sweepExpired();
  const jti = randomUUID();
  const expiresAtMs = Date.now() + CHALLENGE_TTL_MS;

  const meta = params.user.user_metadata ?? {};
  pending.set(jti, {
    session: {
      userId: params.user.id,
      email: params.user.email ?? null,
      displayName:
        (meta['displayName'] as string | undefined) ??
        (meta['full_name'] as string | undefined) ??
        null,
      accessToken: params.session.access_token,
      refreshToken: params.session.refresh_token,
      expiresAt: params.session.expires_at ?? null,
      user: params.user,
    },
    expiresAtMs,
  });

  const mfaToken = jwt.sign({ purpose: CHALLENGE_PURPOSE, sub: params.user.id, jti }, getSecret(), {
    expiresIn: '5m',
  });

  return { mfaToken, methods: params.methods };
}

export interface VerifiedChallenge {
  jti: string;
  userId: string;
}

/** Valida firma/expiración del mfa_token. NO consume el pending. */
export function verifyMfaChallengeToken(mfaToken: string): VerifiedChallenge | null {
  try {
    const payload = jwt.verify(mfaToken, getSecret()) as jwt.JwtPayload;
    if (payload.purpose !== CHALLENGE_PURPOSE || typeof payload.sub !== 'string') {
      return null;
    }
    return { jti: String(payload.jti ?? ''), userId: payload.sub };
  } catch {
    return null;
  }
}

/**
 * Devuelve el pending session SIN consumirlo (para verificar el factor;
 * el consumo real ocurre recién en el éxito vía consumePendingSession).
 */
export function peekPendingSession(jti: string): PendingAuthSession | null {
  sweepExpired();
  return pending.get(jti)?.session ?? null;
}

/**
 * Consume el pending session (una sola vez). Devuelve null si no existe o
 * venció — el caller debe pedir re-login.
 */
export function consumePendingSession(jti: string): PendingAuthSession | null {
  sweepExpired();
  const entry = pending.get(jti);
  if (!entry) return null;
  pending.delete(jti);
  return entry.session;
}

/** Solo para tests. */
export function _pendingCountForTests(): number {
  return pending.size;
}
