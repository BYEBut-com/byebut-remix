/**
 * Sovereign Identity SDK — cliente tipado para /api/v1/identity/*
 *
 * Capa de identidad soberana ByeBut (did:web + VC Ed25519 reales,
 * selective disclosure, ZK-SSO auth-requests, recovery Shamir+timelock,
 * atestaciones web HTTPS→VC). El backend es Express → rust-sidecar :8080.
 *
 * Uso: las funciones autenticadas usan `request` (Bearer automático);
 * las públicas (verify, auth-request polling) usan fetch directo.
 */

import { request, authenticatedFetch, type ApiResponse } from '../api';

const BASE = '/api/v1/identity';

// Express devuelve { success, data } — request() expone el body crudo.
function unwrap<T>(res: ApiResponse<unknown>, fallback: string): T {
  if (res.error) throw new Error(res.error);
  const body = res.data as { success?: boolean; data?: T; error?: string } | null;
  if (body && typeof body === 'object' && 'data' in body) {
    if (body.data === undefined || body.data === null) {
      throw new Error(body.error || fallback);
    }
    return body.data;
  }
  if (body === null || body === undefined) throw new Error(fallback);
  return body as T;
}

// ─── Types ──────────────────────────────────────────────────────────────────

export interface IdentitySetupResult {
  identity: {
    user_id: string;
    did: string;
    vault_seed?: string; // solo en el response de setup (una sola vez)
    created_at: string;
  };
  recovery_package?: unknown;
  shares?: { index: number; share: string }[];
  [key: string]: unknown;
}

export interface IdentityState {
  identity: {
    user_id: string;
    did: string;
    created_at: string;
    [key: string]: unknown;
  };
  personas: Persona[];
}

export interface Persona {
  id: string;
  alias: string;
  purpose: string;
  did?: string;
  created_at?: string;
  [key: string]: unknown;
}

export interface DidDocument {
  id: string;
  verification_method?: { id: string; public_key_hex?: string; [k: string]: unknown }[];
  [key: string]: unknown;
}

export interface PresentationResult {
  presentation?: unknown;
  jws?: string;
  [key: string]: unknown;
}

export interface PresentationVerification {
  is_valid: boolean;
  holder_nullifier?: string;
  disclosed_claims?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface AuthRequestResult {
  request_id: string;
  nonce: string;
  status: string;
  expires_at: string;
  status_url?: string;
}

export interface AuthRequestStatus {
  id: string;
  app_name: string;
  domain: string;
  required_claims: string[];
  status: 'pending' | 'completed' | 'expired' | 'failed' | string;
  result?: { presentation?: unknown; holder_nullifier?: string } | null;
  expires_at?: string;
  [key: string]: unknown;
}

export interface AttestationTemplate {
  id: string;
  name: string;
  description?: string;
  url_template?: string;
  claims?: { claim: string; path: string; transform: string }[];
}

export interface AttestationResult {
  attestation: {
    template_id: string;
    claims: Record<string, unknown>;
    source_url: string;
    source_hash: string;
    fetched_at: string;
    http_status: number;
  };
  credential?: unknown;
}

// ─── Autenticados ───────────────────────────────────────────────────────────

export async function setupIdentity(
  recovery?: { threshold: number; total: number }
): Promise<IdentitySetupResult> {
  const res = await request('POST', `${BASE}/setup`, {
    recovery: recovery ?? null,
  });
  return unwrap<IdentitySetupResult>(res, 'setup failed');
}

export async function getIdentity(): Promise<IdentityState> {
  const res = await request('GET', `${BASE}/me`, undefined, { cache: false });
  return unwrap<IdentityState>(res, 'identity not found');
}

export async function getUserDid(): Promise<DidDocument> {
  const res = await request('GET', `${BASE}/me/did`, undefined, { cache: false });
  return unwrap<DidDocument>(res, 'did not found');
}

export async function createPersona(alias: string, purpose?: string): Promise<Persona> {
  const res = await request('POST', `${BASE}/me/personas`, {
    alias,
    purpose: purpose ?? 'general',
  });
  return unwrap<Persona>(res, 'create persona failed');
}

export async function listPersonas(): Promise<Persona[]> {
  const res = await request('GET', `${BASE}/me/personas`, undefined, {
    cache: false,
  });
  return unwrap<{ personas: Persona[] }>(res, 'list personas failed').personas;
}

export async function createPresentation(
  vcId: string,
  disclosedFields: string[],
  domain: string,
  nonce?: string
): Promise<PresentationResult> {
  const res = await request('POST', `${BASE}/me/presentations`, {
    vc_id: vcId,
    disclosed_fields: disclosedFields,
    domain,
    nonce: nonce ?? null,
  });
  return unwrap<PresentationResult>(res, 'presentation failed');
}

/** Crea un auth-request (lado relying party / app que solicita claims). */
export async function createAuthRequest(
  appName: string,
  domain: string,
  requiredClaims: string[]
): Promise<AuthRequestResult> {
  const res = await request('POST', `${BASE}/auth-requests`, {
    app_name: appName,
    domain,
    required_claims: requiredClaims,
  });
  return unwrap<AuthRequestResult>(res, 'auth-request failed');
}

export async function respondAuthRequest(requestId: string): Promise<unknown> {
  const res = await request('POST', `${BASE}/me/auth-requests/${requestId}/respond`);
  return unwrap<unknown>(res, 'respond failed');
}

export async function escrowShares(
  shares: unknown[],
  delaySecs: number
): Promise<unknown> {
  const res = await request('POST', `${BASE}/me/recovery/escrow`, {
    shares,
    delay_secs: delaySecs,
  });
  return unwrap<unknown>(res, 'escrow failed');
}

export async function claimEscrow(): Promise<unknown> {
  const res = await request('POST', `${BASE}/me/recovery/escrow/claim`);
  return unwrap<unknown>(res, 'claim failed');
}

export async function reconstructVaultSeed(
  pkg: unknown,
  shares: unknown[]
): Promise<{ vault_seed: string; [k: string]: unknown }> {
  const res = await request('POST', `${BASE}/recovery/reconstruct`, {
    package: pkg,
    shares,
  });
  return unwrap<{ vault_seed: string }>(res, 'reconstruct failed');
}

export async function attestTemplates(): Promise<AttestationTemplate[]> {
  const res = await request('GET', `${BASE}/attest/templates`, undefined, {
    cache: true,
    cacheTTL: 300_000,
  });
  return unwrap<{ templates: AttestationTemplate[] }>(res, 'templates failed').templates;
}

export async function attestWeb(
  templateId: string,
  params: Record<string, string>,
  issueVc = true
): Promise<AttestationResult> {
  const res = await request('POST', `${BASE}/me/attest/web`, {
    template_id: templateId,
    params,
    issue_vc: issueVc,
  });
  return unwrap<AttestationResult>(res, 'attestation failed');
}

// ─── zkTLS (Reclaim Protocol) ───────────────────────────────────────────────

export interface ReclaimStatus {
  configured: boolean;
  provider: string;
  note?: string;
}

export interface ReclaimSession {
  session_id: string;
  request_url: string;
  status_url: string;
}

export async function reclaimStatus(): Promise<ReclaimStatus> {
  const res = await request<ReclaimStatus>('GET', `${BASE}/me/attest/reclaim/status`, undefined, {
    cache: false,
  });
  return unwrap<ReclaimStatus>(res, 'reclaim status failed');
}

/**
 * Inicia una sesión zkTLS con Reclaim: devuelve request_url que el usuario
 * abre para completar el witness. El proof vuelve server-side por callback;
 * la VC ZkTLSAttestation se emite automáticamente al verificarse.
 */
export async function createReclaimSession(
  providerId: string,
  params?: Record<string, string>
): Promise<ReclaimSession> {
  const res = await request<ReclaimSession>('POST', `${BASE}/me/attest/reclaim/session`, {
    provider_id: providerId,
    params: params ?? null,
  });
  return unwrap<ReclaimSession>(res, 'reclaim session failed');
}

// ─── Públicos (sin sesión) ───────────────────────────────────────────────────

/** Verifica una presentation y devuelve holder nullifier + claims. */
export async function verifyPresentationPublic(
  presentation: unknown
): Promise<PresentationVerification> {
  const res = await fetch(`${BASE}/presentations/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ presentation }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error || `verify failed (${res.status})`);
  }
  return json.data as PresentationVerification;
}

/** Polling del estado de un auth-request (lado relying party). */
export async function getAuthRequestPublic(
  requestId: string
): Promise<AuthRequestStatus> {
  const res = await fetch(`${BASE}/auth-requests/${requestId}`, {
    credentials: 'include',
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error || `auth-request lookup failed (${res.status})`);
  }
  return json.data as AuthRequestStatus;
}

/** Verifica una VC cruda vía el endpoint público existente /api/v1/vc/verify. */
export async function verifyCredentialPublic(vc: unknown): Promise<{
  is_valid: boolean;
  revocation_status?: string;
  verification_details?: string;
  [k: string]: unknown;
}> {
  const response = await authenticatedFetch('/api/v1/vc/verify', {
    method: 'POST',
    body: JSON.stringify({ verifiable_credential: vc }),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    throw new Error(json?.error || `vc verify failed (${response.status})`);
  }
  return json.data;
}
