/**
 * Reclaim Protocol Bridge — zkTLS real para ByeBut Sovereign Identity.
 *
 * Flujo (server-side callback, el proof NUNCA toca el browser):
 *   1. POST /me/attest/reclaim/session → ReclaimProofRequest con
 *      setAppCallbackUrl(<este Express>/api/v1/identity/reclaim/callback).
 *   2. El usuario abre request_url y completa el witness TLS en Reclaim.
 *   3. Reclaim POSTea el proof firmado a /reclaim/callback con header
 *      X-Reclaim-Session-Id → verifyProof() → issueReclaimVc en Rust.
 *
 * Requiere envs: RECLAIM_APP_ID, RECLAIM_APP_SECRET, y URLs públicas
 * alcanzables por los servidores de Reclaim (RECLAIM_CALLBACK_URL,
 * RECLAIM_REDIRECT_URL). Sin credenciales el módulo reporta configured=false.
 */

import crypto from 'node:crypto';
import type {
  Proof,
  ReclaimProofRequest,
  VerifyProofResult,
} from '@reclaimprotocol/js-sdk';

const SESSION_TTL_MS = 15 * 60 * 1000; // 15 min para completar el witness

interface ReclaimSession {
  userId: string;
  providerId: string;
  request: ReclaimProofRequest;
  createdAt: number;
  status: 'pending' | 'verified' | 'failed' | 'expired';
}

const sessions = new Map<string, ReclaimSession>();

function gcSessions(): void {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (now - s.createdAt > SESSION_TTL_MS) {
      sessions.set(id, { ...s, status: 'expired' });
      sessions.delete(id);
    }
  }
}

export function reclaimConfigured(): boolean {
  return Boolean(process.env.RECLAIM_APP_ID && process.env.RECLAIM_APP_SECRET);
}

function requireCredentials(): { appId: string; appSecret: string } {
  const appId = process.env.RECLAIM_APP_ID;
  const appSecret = process.env.RECLAIM_APP_SECRET;
  if (!appId || !appSecret) {
    throw new Error('RECLAIM_APP_ID / RECLAIM_APP_SECRET no configurados');
  }
  return { appId, appSecret };
}

function callbackUrl(): string {
  return (
    process.env.RECLAIM_CALLBACK_URL ||
    `http://localhost:${process.env.PORT || '3102'}/api/v1/identity/reclaim/callback`
  );
}

function redirectUrl(): string {
  return (
    process.env.RECLAIM_REDIRECT_URL ||
    `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard/identity`
  );
}

/**
 * Crea una sesión de attestation zkTLS. Devuelve la URL que el usuario
 * abre para completar el witness (firma wallet + fetch TLS notariado).
 */
export async function createReclaimSession(
  userId: string,
  providerId: string,
  params?: Record<string, string>
): Promise<{ session_id: string; request_url: string; status_url: string }> {
  const { appId, appSecret } = requireCredentials();
  gcSessions();

  const { ReclaimProofRequest } = await import('@reclaimprotocol/js-sdk');
  const request = await ReclaimProofRequest.init(appId, appSecret, providerId);

  request.setAppCallbackUrl(callbackUrl(), true); // JSON proof response
  request.setRedirectUrl(redirectUrl());
  if (params && Object.keys(params).length > 0) {
    request.setParams(params);
  }

  const sessionId = request.getSessionId();
  const requestUrl = await request.getRequestUrl();

  sessions.set(sessionId, {
    userId,
    providerId,
    request,
    createdAt: Date.now(),
    status: 'pending',
  });

  return {
    session_id: sessionId,
    request_url: requestUrl,
    status_url: request.getStatusUrl(),
  };
}

export interface VerifiedReclaimProof {
  session_id: string;
  user_id: string;
  provider_id: string;
  proof: Proof;
  claims: Record<string, unknown>;
  context: string;
  proof_hash: string;
  verify_result: VerifyProofResult;
}

function extractClaims(proof: Proof): { claims: Record<string, unknown>; context: string } {
  const claims: Record<string, unknown> = {};
  // extractedParameterValues: parámetros que el provider extrajo del HTTP response.
  if (proof.extractedParameterValues && typeof proof.extractedParameterValues === 'object') {
    Object.assign(claims, proof.extractedParameterValues);
  }
  // publicData puede traer campos adicionales del provider.
  if (proof.publicData && typeof proof.publicData === 'object') {
    for (const [k, v] of Object.entries(proof.publicData as Record<string, unknown>)) {
      if (!(k in claims)) claims[k] = v;
    }
  }
  // Metadata de provenance (no verificada criptográficamente pero firmada
  // por los attestors dentro del proof).
  claims._provider = proof.claimData.provider;
  claims._identifier = proof.claimData.identifier;
  claims._epoch = proof.claimData.epoch;
  claims._timestamp_s = proof.claimData.timestampS;

  return { claims, context: proof.claimData.context };
}

/**
 * Maneja el POST del proof desde Reclaim (callback público).
 * Verifica criptográficamente con verifyProof y devuelve los claims si es válido.
 */
export async function handleProofCallback(
  sessionIdHeader: string | undefined,
  body: unknown
): Promise<VerifiedReclaimProof> {
  gcSessions();
  const sessionId = sessionIdHeader?.trim();
  if (!sessionId) throw new Error('X-Reclaim-Session-Id header requerido');

  const session = sessions.get(sessionId);
  if (!session) throw new Error('Sesión desconocida o expirada');
  if (session.status !== 'pending') throw new Error(`Sesión en estado ${session.status}`);

  // El body puede ser { proof } | { proofs: [] } | proof directo.
  const raw = body as Record<string, unknown>;
  let proof: Proof | undefined;
  const candidate = (raw?.proof ?? raw?.proofs ?? raw) as unknown;
  if (Array.isArray(candidate)) {
    proof = candidate[0] as Proof | undefined;
  } else if (candidate && typeof candidate === 'object') {
    proof = candidate as Proof;
  }
  if (!proof?.claimData || !Array.isArray(proof.signatures)) {
    throw new Error('Payload de proof inválido');
  }

  const { verifyProof } = await import('@reclaimprotocol/js-sdk');
  const verifyResult = await verifyProof(proof, session.request.getProviderVersion());

  if (!verifyResult.isVerified) {
    session.status = 'failed';
    throw new Error(
      `verifyProof falló: ${(verifyResult as unknown as { error?: string }).error ?? 'invalid'}`
    );
  }

  const { claims, context } = extractClaims(proof);
  const proofHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(proof.claimData))
    .update(JSON.stringify(proof.extractedParameterValues ?? {}))
    .digest('hex');

  session.status = 'verified';

  return {
    session_id: sessionId,
    user_id: session.userId,
    provider_id: session.providerId,
    proof,
    claims,
    context,
    proof_hash: proofHash,
    verify_result: verifyResult,
  };
}

/** Marca una sesión como fallida/cancelada (callback de error de Reclaim). */
export function handleCancelCallback(sessionId: string | undefined): void {
  if (!sessionId) return;
  const session = sessions.get(sessionId);
  if (session && session.status === 'pending') session.status = 'failed';
}
