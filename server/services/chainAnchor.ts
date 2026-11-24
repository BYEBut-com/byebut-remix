/**
 * Chain Anchor Service — anclaje verificable en ByeBut Chain L1.
 *
 * Wrapper fino sobre `POST /api/v1/blockchain-l1/anchor` del rust-sidecar
 * (:8080). Persiste {kind, ref_id, sha256(payload)} en la tabla
 * `attestations` del StateDb — ledger verificable de un solo nodo.
 *
 * Contrato de uso:
 *  - `anchorOnChain` NUNCA lanza: devuelve null si el sidecar está caído o
 *    el circuit breaker está abierto. Los flujos de usuario no se rompen.
 *  - La respuesta incluye `attestation.hash` y `attestation.anchor_id`
 *    para persistir la referencia en Supabase.
 *  - Idempotente del lado del sidecar: mismo payload → mismo hash → misma
 *    attestation (INSERT OR IGNORE).
 */

import { RustSidecarBridge } from './rustBridge.js';
import { logger } from './logger.js';
import { auditLog, extractIp } from './auditLogger.js';
import { supabaseAdmin } from './supabaseClient.js';
import type { Request } from 'express';

export interface AnchorAttestation {
  anchor_id: string;
  kind: string;
  ref_id: string;
  hash: string;
  payload: unknown;
  created_at: number;
  finality: string;
  note?: string;
}

export interface AnchorResult {
  anchored: boolean;
  attestation: AnchorAttestation;
}

export interface AnchorParams {
  kind: string;
  ref_id: string;
  payload: Record<string, unknown>;
}

const ANCHOR_TIMEOUT_MS = 5000;
const ANCHOR_PATH = '/api/v1/blockchain-l1/anchor';
const ANCHOR_VERIFY_PATH = '/api/v1/blockchain-l1/anchor/verify';

let bridge: RustSidecarBridge | null = null;
function getBridge(): RustSidecarBridge {
  if (!bridge) bridge = new RustSidecarBridge();
  return bridge;
}

/**
 * Ancla un payload verificable en la L1. Devuelve null ante cualquier fallo
 * (sidecar caído, timeout, payload inválido) — el caller decide si reintenta.
 */
export async function anchorOnChain(params: AnchorParams): Promise<AnchorResult | null> {
  try {
    const result = await getBridge().proxyRequest<AnchorResult>(
      'POST',
      ANCHOR_PATH,
      {
        kind: params.kind,
        ref_id: params.ref_id,
        payload: params.payload,
      },
      ANCHOR_TIMEOUT_MS
    );
    if (result?.anchored && result.attestation?.hash) {
      return result;
    }
    logger.warn('[ChainAnchor] sidecar respondió sin attestation', {
      kind: params.kind,
      ref_id: params.ref_id,
    });
    return null;
  } catch (error) {
    logger.warn('[ChainAnchor] anclaje falló (no bloquea flujo)', {
      kind: params.kind,
      ref_id: params.ref_id,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/**
 * Variante con audit log: registra el intento de anclaje para trazabilidad.
 * Pensada para endpoints HTTP donde hay req disponible.
 */
export async function anchorOnChainAudited(
  params: AnchorParams & { userId?: string },
  req?: Request
): Promise<AnchorResult | null> {
  const result = await anchorOnChain(params);
  try {
    await auditLog(supabaseAdmin, {
      userId: params.userId ?? null,
      eventType: result ? 'chain_anchor_success' : 'chain_anchor_failed',
      ipAddress: req ? extractIp(req) : null,
      userAgent: req?.headers['user-agent'] ?? null,
      success: !!result,
      failureReason: result ? null : 'SIDECAR_UNAVAILABLE_OR_INVALID',
      additionalMetadata: {
        route: 'chainAnchor',
        kind: params.kind,
        ref_id: params.ref_id,
        anchor_id: result?.attestation?.anchor_id ?? null,
        hash: result?.attestation?.hash ?? null,
      },
    });
  } catch (auditError) {
    // El audit es best-effort: nunca rompe el flujo principal.
    logger.warn('[ChainAnchor] auditLog falló', {
      error: auditError instanceof Error ? auditError.message : String(auditError),
    });
  }
  return result;
}

/** Consulta attestations por (kind, ref_id). Devuelve null si falla. */
export async function getAnchor(
  kind: string,
  refId: string
): Promise<{ kind: string; ref_id: string; count: number; attestations: AnchorAttestation[] } | null> {
  try {
    return await getBridge().proxyRequest(
      'GET',
      `${ANCHOR_PATH}/${encodeURIComponent(kind)}/${encodeURIComponent(refId)}`,
      undefined,
      ANCHOR_TIMEOUT_MS
    );
  } catch (error) {
    logger.warn('[ChainAnchor] getAnchor falló', {
      kind,
      ref_id: refId,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/** Verifica un attestation por hash canónico. Devuelve null si falla. */
export async function verifyAnchor(hash: string): Promise<{
  valid: boolean;
  attestation: AnchorAttestation;
} | null> {
  try {
    return await getBridge().proxyRequest(
      'GET',
      `${ANCHOR_VERIFY_PATH}/${encodeURIComponent(hash)}`,
      undefined,
      ANCHOR_TIMEOUT_MS
    );
  } catch (error) {
    logger.warn('[ChainAnchor] verifyAnchor falló', {
      hash,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
