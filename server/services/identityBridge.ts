/**
 * Sovereign Identity Bridge — TypeScript/Node.js → Rust Sidecar /api/identity/*
 *
 * Capa de identidad soberana: DIDs, personas, selective disclosure,
 * auth-requests (ZK-SSO), recovery (Shamir + escrow timelock) y
 * atestaciones web reales (HTTPS fetch + claims + VC firmada).
 *
 * Mismo patrón que vcBridge: axios con x-sidecar-key, errores explícitos,
 * sin datos fabricados.
 */

import axios, { AxiosInstance } from 'axios';

export class IdentityUnavailableError extends Error {
  constructor(message = 'Identity service unavailable') {
    super(message);
    this.name = 'IdentityUnavailableError';
  }
}

export class IdentityTimeoutError extends Error {
  constructor(message = 'Identity service timeout') {
    super(message);
    this.name = 'IdentityTimeoutError';
  }
}

export class IdentityApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'IdentityApiError';
  }
}

const REQUEST_TIMEOUT_MS = 30_000;
// attest/web hace fetch HTTPS real a terceros: timeout más amplio.
const ATTEST_TIMEOUT_MS = 60_000;

class IdentityBridge {
  private axiosInstance: AxiosInstance;
  private attestInstance: AxiosInstance;

  constructor() {
    const baseURL = (process.env.RUST_SIDECAR_URL || 'http://localhost:8080').replace(
      /\/+$/,
      ''
    );
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
    };
    this.axiosInstance = axios.create({
      baseURL,
      timeout: REQUEST_TIMEOUT_MS,
      headers,
    });
    this.attestInstance = axios.create({
      baseURL,
      timeout: ATTEST_TIMEOUT_MS,
      headers,
    });
  }

  private async call<T>(promise: Promise<{ data: T }>): Promise<T> {
    try {
      const response = await promise;
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
          throw new IdentityTimeoutError();
        }
        if (!error.response) {
          throw new IdentityUnavailableError();
        }
        const body = error.response.data as { error?: string; message?: string } | undefined;
        throw new IdentityApiError(
          body?.message || `Identity API error ${error.response.status}`,
          error.response.status,
          body?.error
        );
      }
      throw error;
    }
  }

  // ---- Identity lifecycle ----

  setupIdentity(userId: string, recovery?: { threshold: number; total: number }) {
    return this.call(
      this.axiosInstance.post('/api/identity/setup', {
        user_id: userId,
        recovery: recovery ?? null,
      })
    );
  }

  getIdentity(userId: string) {
    return this.call(this.axiosInstance.get(`/api/identity/${userId}`));
  }

  getUserDid(userId: string) {
    return this.call(this.axiosInstance.get(`/api/identity/${userId}/did`));
  }

  createPersona(userId: string, alias: string, purpose?: string) {
    return this.call(
      this.axiosInstance.post(`/api/identity/${userId}/personas`, {
        user_id: userId,
        alias,
        purpose: purpose ?? 'general',
      })
    );
  }

  listPersonas(userId: string) {
    return this.call(this.axiosInstance.get(`/api/identity/${userId}/personas`));
  }

  // ---- Selective disclosure / ZK-SSO ----

  createPresentation(
    userId: string,
    vcId: string,
    disclosedFields: string[],
    domain: string,
    nonce?: string
  ) {
    return this.call(
      this.axiosInstance.post('/api/identity/presentations', {
        user_id: userId,
        vc_id: vcId,
        disclosed_fields: disclosedFields,
        domain,
        nonce: nonce ?? null,
      })
    );
  }

  /** Público: verifica una presentation y devuelve el holder nullifier. */
  verifyPresentation(presentation: unknown) {
    return this.call(
      this.axiosInstance.post('/api/identity/presentations/verify', { presentation })
    );
  }

  createAuthRequest(appName: string, domain: string, requiredClaims: string[]) {
    return this.call(
      this.axiosInstance.post('/api/identity/auth-requests', {
        app_name: appName,
        domain,
        required_claims: requiredClaims,
      })
    );
  }

  /** Público: la relying party consulta estado/resultado del request. */
  getAuthRequest(requestId: string) {
    return this.call(this.axiosInstance.get(`/api/identity/auth-requests/${requestId}`));
  }

  respondAuthRequest(requestId: string, userId: string) {
    return this.call(
      this.axiosInstance.post(`/api/identity/auth-requests/${requestId}/respond`, {
        user_id: userId,
      })
    );
  }

  // ---- Recovery ----

  escrowShares(userId: string, shares: unknown[], delaySecs: number) {
    return this.call(
      this.axiosInstance.post('/api/identity/recovery/escrow', {
        user_id: userId,
        shares,
        delay_secs: delaySecs,
      })
    );
  }

  claimEscrow(userId: string) {
    return this.call(
      this.axiosInstance.post('/api/identity/recovery/escrow/claim', { user_id: userId })
    );
  }

  reconstructVaultSeed(packageData: unknown, shares: unknown[]) {
    return this.call(
      this.axiosInstance.post('/api/identity/recovery/reconstruct', {
        package: packageData,
        shares,
      })
    );
  }

  // ---- Web attestation (zkTLS roadmap: HTTPS real + VC) ----

  attestTemplates() {
    return this.call(this.axiosInstance.get('/api/identity/attest/templates'));
  }

  attestWeb(userId: string, templateId: string, params: Record<string, string>, issueVc = true) {
    return this.call(
      this.attestInstance.post('/api/identity/attest/web', {
        user_id: userId,
        template_id: templateId,
        params,
        issue_vc: issueVc,
      })
    );
  }

  /**
   * Emite VC ZkTLSAttestation desde un proof Reclaim ya verificado.
   * Solo llamar después de verifyProof() exitoso en reclaimBridge.
   */
  issueReclaimVc(
    userId: string,
    providerId: string,
    claims: Record<string, unknown>,
    sessionId: string,
    proofHash: string,
    context: string
  ) {
    return this.call(
      this.axiosInstance.post('/api/identity/attest/reclaim', {
        user_id: userId,
        provider_id: providerId,
        claims,
        session_id: sessionId,
        proof_hash: proofHash,
        context,
      })
    );
  }

  healthCheck() {
    return this.call(this.axiosInstance.get('/api/identity/health'));
  }
}

let identityBridgeInstance: IdentityBridge | null = null;

export function getIdentityBridge(): IdentityBridge {
  if (!identityBridgeInstance) {
    identityBridgeInstance = new IdentityBridge();
  }
  return identityBridgeInstance;
}

export default getIdentityBridge;
