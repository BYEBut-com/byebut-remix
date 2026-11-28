/**
 * MFA Login Challenge — port del sidecar Express
 * (server/services/mfaChallenge.ts) para el login web de Next.js.
 *
 * Flujo (route handler /api/auth/login):
 *  1. signInWithPassword OK → si el user tiene MFA habilitado en
 *     mfa_settings, NO se devuelven tokens: la sesión Supabase queda
 *     retenida en memoria (TTL 5 min) y se emite un `mfa_token` firmado
 *     (JWT, purpose 'mfa_challenge').
 *  2. POST /api/auth/mfa/challenge canjea mfa_token + código
 *     TOTP/SMS/recovery por la sesión real (una sola vez).
 *
 * Notas de diseño (idénticas al original):
 *  - El pending vive en memoria del proceso: un restart/deploy solo
 *    obliga a re-loguear (falla segura, nunca emite sesión sin factor).
 *    En serverless (Vercel) cada invocación puede ser otro proceso:
 *    si el verify cae en otra instancia, el challenge expira y el usuario
 *    reintenta el login — comportamiento aceptable y documentado.
 *  - Secreto: MFA_CHALLENGE_SECRET con fallback a DEVICE_JWT_SECRET.
 *    Si falta, createMfaChallenge lanza → el caller (login route)
 *    degrada a login normal con warn (nunca bloquea por MFA mal
 *    configurado — mismo criterio que auth.ts de Express).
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

// En dev, HMR puede re-ejecutar el módulo y crear un Map nuevo:
// se guarda en globalThis para que el estado sobreviva al hot-reload
// (mismo patrón que el singleton de clientes en Next).
const globalForMfa = globalThis as unknown as { __byebutMfaPending?: Map<string, StoredChallenge> };
const pending: Map<string, StoredChallenge> =
  globalForMfa.__byebutMfaPending ?? (globalForMfa.__byebutMfaPending = new Map());

function getSecret(): string {
  const secret = process.env.MFA_CHALLENGE_SECRET || process.env.DEVICE_JWT_SECRET;
  if (!secret) {
    throw new Error(
      'MFA_CHALLENGE_SECRET (o DEVICE_JWT_SECRET) environment variable is required for MFA login challenges'
    );
  }
  return secret;
}

/** true si hay secreto disponible para emitir/verificar challenges. */
export function isMfaChallengeConfigured(): boolean {
  return Boolean(process.env.MFA_CHALLENGE_SECRET || process.env.DEVICE_JWT_SECRET);
}

// Sweep perezoso de entradas vencidas (sin interval global).
function sweepExpired(now = Date.now()): void {
  for (const [jti, entry] of pending) {
    if (entry.expiresAtMs <= now) pending.delete(jti);
  }
}

export type MfaMethod = 'totp' | 'sms' | 'recovery';

export interface MfaChallenge {
  mfaToken: string;
  methods: MfaMethod[];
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
  methods: MfaMethod[];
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
