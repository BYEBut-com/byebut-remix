/**
 * Glyph Service — protocolo de credenciales visuales densas ("BYEGlyph").
 *
 * Un glyph es un string compacto `BYG1.<payload_b64url>.<sig_b64url>` que
 * porta una credencial verificable: la imagen/código ES el significado,
 * no un puntero a él. Diseñado para circular por QR, pantallas, logs,
 * eventos Nervio y delegación swarm sin transferir el payload completo.
 *
 * Propiedades (ver docs/GLYPH_PROTOCOL.md para la spec completa):
 *  - Firma Ed25519 sobre el segmento payload (integridad + autenticidad).
 *  - `su` (single_use): burn atómico en Redis SET NX — replay imposible
 *    mientras haya testigo (Redis o memoria single-process degradada).
 *  - `iat/exp`: ventana de validez (base de glifos rotatorios).
 *  - `ph` (payload hash) + payload store: capa 2 lazy — el glyph lleva
 *    el hash, el payload completo vive server-side y solo se materializa
 *    cuando alguien lo pide.
 *  - `cp` (chain_prev): enlace opcional al glifo anterior (rotación por
 *    cadena, análogo al hash_chain del evolution ledger).
 *
 * Regla del `id`: id = sha256(JSON.stringify(claims con id="0"*32))[:32].
 * Es determinístico y verificable offline: cualquiera con el glyph puede
 * recomputar el id sin consultar nada.
 *
 * Identidad del emisor: par Ed25519 persistido en
 * .agents/data/glyph/issuer-key.json (gitignored vía .agents/*, se genera
 * solo — mismo patrón que threat-mesh/node-key.json).
 */

import {
  createHash,
  generateKeyPairSync,
  sign as cryptoSign,
  verify as cryptoVerify,
} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getRedisClient } from '../lib/redis.js';
import { logger } from './logger.js';
import { auditLog } from './auditLogger.js';
import { supabaseAdmin } from './supabaseClient.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const KEY_DIR = path.join(ROOT, '.agents', 'data', 'glyph');
const KEY_FILE = path.join(KEY_DIR, 'issuer-key.json');

const GLYPH_PREFIX = 'BYG1';
const ZERO_ID = '0'.repeat(32);
const REDIS_PAYLOAD_PREFIX = 'byebut:glyph:payload:';
const REDIS_META_PREFIX = 'byebut:glyph:meta:';
const REDIS_BURN_PREFIX = 'byebut:glyph:burn:';
const REDIS_CONSUMED_PREFIX = 'byebut:glyph:consumed:';
/** Cuánto vive el payload/meta store más allá del exp del glifo. */
const STORE_GRACE_SECONDS = 24 * 60 * 60;
/** Límite de payload inline (capa 2 embebida en el propio glyph). */
const INLINE_PAYLOAD_LIMIT = 384;
/** TTL máximo permitido para un glifo (30 días). */
const MAX_TTL_SECONDS = 30 * 24 * 60 * 60;

// ── tipos ──────────────────────────────────────────────────────────

export type GlyphKind =
  | 'delegation' // autoriza UNA acción de un agente (swarm)
  | 'credential' // credencial portable reutilizable (certificados, badges)
  | 'attestation' // declaración firmada de un hecho
  | 'payment_auth' // autorización de pago (futuro ByeBut Chain)
  | 'presence'; // prueba de co-presencia física (escaneo por cámara)

export interface GlyphClaims {
  v: 1;
  id: string; // sha256 del segmento con id zeroed, 32 hex
  kind: GlyphKind;
  scope: string; // p.ej. 'subagents:execute', 'devices:enroll'
  issuer: string; // nodeId del emisor
  iat: number; // unix seconds
  exp: number; // unix seconds (0 = sin expiración)
  su: boolean; // single_use — requiere burn witness para consumirse
  sm?: string; // summary — capa 1 semántica legible (~140 chars)
  ph?: string; // sha256 hex del payload completo serializado
  p?: unknown; // payload inline (solo si entra en INLINE_PAYLOAD_LIMIT)
  pr?: 'store'; // payload remoto — fetch via getPayload(id)
  cp?: string; // chain_prev — id del glifo anterior (rotación encadenada)
}

interface IssuerIdentity {
  nodeId: string;
  publicKeyPem: string;
  privateKeyPem: string;
}

export interface IssueInput {
  kind: GlyphKind;
  scope: string;
  summary?: string;
  payload?: unknown;
  ttlSeconds?: number; // default por kind; 0 explícito = sin expiración
  singleUse?: boolean; // default: true para todos menos credential
  chainPrev?: string; // id del glifo anterior (rotación encadenada)
  // NOTA: claims.issuer es SIEMPRE el nodeId de la clave firmante — es la
  // identidad criptográfica usada para verificar. Una etiqueta legible va
  // en `summary`, no acá (issuer custom = glyph imposible de verificar).
}

export interface VerifyResult {
  valid: boolean;
  reason?: string;
  claims?: GlyphClaims;
  glyphId?: string;
  consumed?: boolean;
  expired?: boolean;
  usable?: boolean;
}

export interface ConsumeResult {
  consumed: boolean;
  reason?: string;
  claims?: GlyphClaims;
}

export interface GlyphMeta {
  id: string;
  kind?: GlyphKind;
  scope?: string;
  issuer?: string;
  summary?: string;
  iat?: number;
  exp?: number;
  single_use?: boolean;
  has_remote_payload?: boolean;
  consumed?: boolean;
  status: 'active' | 'consumed' | 'expired' | 'unknown';
}

// ── identidad del emisor ───────────────────────────────────────────

let cachedIdentity: IssuerIdentity | null = null;

function loadOrCreateIdentity(): IssuerIdentity {
  if (cachedIdentity) return cachedIdentity;
  fs.mkdirSync(KEY_DIR, { recursive: true });
  if (fs.existsSync(KEY_FILE)) {
    cachedIdentity = JSON.parse(fs.readFileSync(KEY_FILE, 'utf8')) as IssuerIdentity;
    return cachedIdentity;
  }
  const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const nodeId = createHash('sha256').update(publicKey).digest('hex').slice(0, 16);
  cachedIdentity = { nodeId, publicKeyPem: publicKey, privateKeyPem: privateKey };
  fs.writeFileSync(KEY_FILE, JSON.stringify(cachedIdentity, null, 2), { mode: 0o600 });
  logger.info('[Glyph] issuer identity generated', { nodeId });
  return cachedIdentity;
}

export function getGlyphIssuer(): { nodeId: string; publicKeyPem: string } {
  const id = loadOrCreateIdentity();
  return { nodeId: id.nodeId, publicKeyPem: id.publicKeyPem };
}

/**
 * Directorio de emisores confiables para verificar glifos de TERCEROS.
 * GLYPH_TRUSTED_PUBKEYS='{"<nodeId>":"<publicKeyPem>",...}' — mismo patrón
 * que THREAT_MESH_PUBKEYS. Vacío = solo glifos de este nodo verifican.
 */
function trustedPubkeys(): Record<string, string> {
  try {
    const raw = process.env.GLYPH_TRUSTED_PUBKEYS || '';
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** PEM público con el que verificar la firma de un glifo según su issuer. */
function issuerPubkeyPem(issuerNodeId: string): string | null {
  const local = loadOrCreateIdentity();
  if (issuerNodeId === local.nodeId) return local.publicKeyPem;
  return trustedPubkeys()[issuerNodeId] ?? null;
}

/**
 * Lista los emisores que ESTE nodo acepta al verificar: el emisor local
 * más los de GLYPH_TRUSTED_PUBKEYS. Endpoint /issuers — un verificador
 * externo puede descubrir a quién confiar sin configuración manual.
 */
export function listTrustedIssuers(): {
  node_id: string;
  public_key_pem: string;
  local: boolean;
}[] {
  const local = loadOrCreateIdentity();
  const issuers = [
    { node_id: local.nodeId, public_key_pem: local.publicKeyPem, local: true },
    ...Object.entries(trustedPubkeys()).map(([nodeId, pem]) => ({
      node_id: nodeId,
      public_key_pem: pem,
      local: false,
    })),
  ];
  return issuers;
}

// ── codec ──────────────────────────────────────────────────────────

function b64urlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function b64urlDecode(input: string): Buffer {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

function defaultTtl(kind: GlyphKind): number {
  switch (kind) {
    case 'delegation':
      return 15 * 60; // 15 min — una delegación no vive más
    case 'payment_auth':
      return 10 * 60;
    case 'presence':
      return 5 * 60;
    case 'attestation':
      return 24 * 60 * 60;
    case 'credential':
      return 90 * 24 * 60 * 60;
  }
}

function defaultSingleUse(kind: GlyphKind): boolean {
  // Attestations y credentials son evidencia reusable — nunca se queman.
  // Single-use aplica a autorización: delegación, pago, presencia.
  return kind === 'delegation' || kind === 'payment_auth' || kind === 'presence';
}

/** id = sha256(JSON de claims con id=ZERO_ID) — determinístico, offline. */
function computeGlyphId(claims: GlyphClaims): string {
  const zeroed = b64urlEncode(JSON.stringify({ ...claims, id: ZERO_ID }));
  return createHash('sha256').update(zeroed).digest('hex').slice(0, 32);
}

// ── stores (capa 2 + burn) — Redis con fallback memoria ────────────

const memoryPayloads = new Map<string, { payload: unknown; expiresAt: number }>();
const memoryMeta = new Map<string, GlyphMeta & { expiresAt: number }>();
const memoryBurns = new Set<string>();
const memoryRotChain = new Map<string, { head: string; expiresAt: number }>();

// Si Redis está caído/reconectando, ioredis encola comandos indefinidamente.
// Timeout corto → fallback a memoria (single-process) en vez de colgar requests.
const REDIS_OP_TIMEOUT_MS = 800;
function withTimeout<T>(p: Promise<T>, fallback: T): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), REDIS_OP_TIMEOUT_MS)),
  ]);
}

async function redisSet(key: string, value: string, exSeconds: number): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false;
  try {
    return (await withTimeout(client.set(key, value, 'EX', exSeconds), null)) === 'OK';
  } catch (e) {
    logger.warn('[Glyph] redis set failed', { key, error: String(e) });
    return false;
  }
}

async function redisGet(key: string): Promise<string | null> {
  const client = getRedisClient();
  if (!client) return null;
  try {
    return await withTimeout(client.get(key), null);
  } catch {
    return null;
  }
}

async function storePayload(glyphId: string, payload: unknown, ttlSeconds: number): Promise<void> {
  const ex = Math.min(ttlSeconds + STORE_GRACE_SECONDS, MAX_TTL_SECONDS + STORE_GRACE_SECONDS);
  const ok = await redisSet(`${REDIS_PAYLOAD_PREFIX}${glyphId}`, JSON.stringify({ payload }), ex);
  if (!ok) {
    memoryPayloads.set(glyphId, { payload, expiresAt: Date.now() + ex * 1000 });
  }
}

export async function getPayload(glyphId: string): Promise<unknown | null> {
  const raw = await redisGet(`${REDIS_PAYLOAD_PREFIX}${glyphId}`);
  if (raw) {
    try {
      return (JSON.parse(raw) as { payload: unknown }).payload;
    } catch {
      return null;
    }
  }
  const mem = memoryPayloads.get(glyphId);
  if (mem && mem.expiresAt > Date.now()) return mem.payload;
  return null;
}

async function storeMeta(meta: GlyphMeta, ttlSeconds: number): Promise<void> {
  const ex = Math.min(ttlSeconds + STORE_GRACE_SECONDS, MAX_TTL_SECONDS + STORE_GRACE_SECONDS);
  const ok = await redisSet(`${REDIS_META_PREFIX}${meta.id}`, JSON.stringify(meta), ex);
  if (!ok) {
    memoryMeta.set(meta.id, { ...meta, expiresAt: Date.now() + ex * 1000 });
  }
}

// ── burn / consumo single-use ──────────────────────────────────────

async function burnGlyph(glyphId: string, ttlSeconds: number): Promise<boolean> {
  const client = getRedisClient();
  if (client) {
    try {
      const burnKey = `${REDIS_BURN_PREFIX}${glyphId}`;
      const fresh = await withTimeout(
        client.set(burnKey, '1', 'EX', Math.max(ttlSeconds, 60), 'NX'),
        null
      );
      if (fresh === 'OK') return true;
      if (fresh === null) {
        // Ambiguo: NX-null (ya existía) o timeout. exists acotado desempata;
        // si también cuelga, cae al fallback de memoria (modo degradado).
        const ex = await withTimeout(client.exists(burnKey), null);
        if (ex === 1) return false;
      } else {
        // fresh !== 'OK' y !== null no debería ocurrir; conservador: no consumir.
        return false;
      }
    } catch (e) {
      logger.warn('[Glyph] burn redis failed, memory fallback', { error: String(e) });
    }
  }
  // Degradado single-process: memoria. NO es single-use real multi-instancia.
  if (memoryBurns.has(glyphId)) return false;
  memoryBurns.add(glyphId);
  return true;
}

async function markConsumed(
  glyphId: string,
  actor: string | null,
  ttlSeconds: number
): Promise<void> {
  const record = JSON.stringify({ actor, at: new Date().toISOString() });
  const ok = await redisSet(`${REDIS_CONSUMED_PREFIX}${glyphId}`, record, Math.max(ttlSeconds, 60));
  if (!ok) {
    memoryBurns.add(glyphId);
  }
}

export async function isConsumed(glyphId: string): Promise<boolean> {
  const client = getRedisClient();
  if (client) {
    try {
      const res = await withTimeout(
        Promise.all([
          client.exists(`${REDIS_BURN_PREFIX}${glyphId}`),
          client.exists(`${REDIS_CONSUMED_PREFIX}${glyphId}`),
        ]),
        null as number[] | null
      );
      if (res) {
        const [burned, consumed] = res;
        if (burned !== undefined && consumed !== undefined) {
          return burned > 0 || consumed > 0;
        }
      }
    } catch {
      /* fallback memoria */
    }
  }
  return memoryBurns.has(glyphId);
}

// ── API pública ────────────────────────────────────────────────────

/**
 * Emite un glyph firmado. Devuelve el string compacto `BYG1.…` y los claims.
 */
export async function issueGlyph(
  input: IssueInput
): Promise<{ glyph: string; claims: GlyphClaims }> {
  const id = loadOrCreateIdentity();
  const now = Math.floor(Date.now() / 1000);
  const ttl = input.ttlSeconds === 0 ? 0 : (input.ttlSeconds ?? defaultTtl(input.kind));
  const su = input.singleUse ?? defaultSingleUse(input.kind);
  const exp = ttl === 0 ? 0 : now + Math.min(ttl, MAX_TTL_SECONDS);

  // Capa 2: inline si entra en el límite; si no, va al store y solo queda ph.
  let ph: string | undefined;
  let p: unknown | undefined;
  let pr: 'store' | undefined;
  if (input.payload !== undefined) {
    const serialized = JSON.stringify(input.payload);
    ph = createHash('sha256').update(serialized).digest('hex');
    if (Buffer.byteLength(serialized, 'utf8') <= INLINE_PAYLOAD_LIMIT) {
      p = input.payload;
    } else {
      pr = 'store';
    }
  }

  // Base con id=ZERO_ID → id determinístico → segmento final firmado.
  const base: GlyphClaims = {
    v: 1,
    id: ZERO_ID,
    kind: input.kind,
    scope: input.scope,
    issuer: id.nodeId,
    iat: now,
    exp,
    su,
    sm: input.summary?.slice(0, 140),
    ph,
    p,
    pr,
    cp: input.chainPrev,
  };
  const glyphId = computeGlyphId(base);
  const claims: GlyphClaims = { ...base, id: glyphId };
  const segment = b64urlEncode(JSON.stringify(claims));
  const signature = cryptoSign(null, Buffer.from(segment, 'utf8'), id.privateKeyPem);
  const glyph = `${GLYPH_PREFIX}.${segment}.${b64urlEncode(signature)}`;

  if (pr === 'store' && input.payload !== undefined) {
    await storePayload(glyphId, input.payload, exp === 0 ? MAX_TTL_SECONDS : exp - now);
  }
  await storeMeta(
    {
      id: glyphId,
      kind: claims.kind,
      scope: claims.scope,
      issuer: claims.issuer,
      summary: claims.sm,
      iat: claims.iat,
      exp: claims.exp,
      single_use: claims.su,
      has_remote_payload: pr === 'store',
      status: 'active',
    },
    exp === 0 ? MAX_TTL_SECONDS : exp - now
  );

  return { glyph, claims };
}

/**
 * Emite un glifo rotatorio: válido solo durante la ventana temporal
 * actual (estilo TOTP pero asimétrico — firma Ed25519, sin seed
 * compartido). Cada emisión se encadena al head previo del scope
 * (`cp`), produciendo una secuencia auditable de credenciales
 * efímeras — análogo al hash_chain del evolution ledger.
 */
export async function issueRotatingGlyph(input: {
  scope: string;
  kind?: GlyphKind;
  summary?: string;
  payload?: unknown;
  windowSecs?: number; // default 30, clamp 5..300
  singleUse?: boolean;
}): Promise<{ glyph: string; claims: GlyphClaims; windowStart: number; windowEnd: number }> {
  const windowSecs = Math.min(Math.max(Math.floor(input.windowSecs ?? 30), 5), 300);
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % windowSecs);
  const windowEnd = windowStart + windowSecs;

  const chainKey = `byebut:glyph:rotchain:${input.scope}`;
  let prev: string | undefined;
  const rawPrev = await redisGet(chainKey);
  if (rawPrev) {
    prev = rawPrev;
  } else {
    const mem = memoryRotChain.get(chainKey);
    if (mem && mem.expiresAt > Date.now()) prev = mem.head;
  }

  const { glyph, claims } = await issueGlyph({
    kind: input.kind ?? 'credential',
    scope: input.scope,
    summary: input.summary,
    payload: input.payload,
    ttlSeconds: Math.max(windowEnd - now, 1),
    singleUse: input.singleUse,
    chainPrev: prev,
  });

  // Nuevo head de la cadena del scope (vive 2 ventanas por si hay skew).
  const ex = windowSecs * 4;
  const ok = await redisSet(chainKey, claims.id, ex);
  if (!ok) {
    memoryRotChain.set(chainKey, { head: claims.id, expiresAt: Date.now() + ex * 1000 });
  }

  return { glyph, claims, windowStart, windowEnd };
}

/**
 * Verifica un glyph: formato, id, firma Ed25519, ventana temporal y estado
 * de consumo. NO consume el glifo.
 */
export async function verifyGlyph(glyph: string): Promise<VerifyResult> {
  const parsed = parseGlyph(glyph);
  if (!parsed.ok) return { valid: false, reason: parsed.reason };
  const { claims, segment, signature } = parsed;

  if (claims.id !== computeGlyphId(claims)) {
    return { valid: false, reason: 'id_mismatch', claims };
  }

  // Firma: el firmante es claims.issuer (nodeId). Local primero; si es un
  // nodo de la malla, GLYPH_TRUSTED_PUBKEYS aporta su pubkey.
  const pem = issuerPubkeyPem(claims.issuer);
  if (!pem) {
    return { valid: false, reason: 'unknown_issuer', claims };
  }
  const sigOk = cryptoVerify(null, Buffer.from(segment, 'utf8'), pem, signature);
  if (!sigOk) {
    return { valid: false, reason: 'bad_signature', claims };
  }

  const now = Math.floor(Date.now() / 1000);
  if (claims.iat > now + 300) {
    return { valid: false, reason: 'not_yet_valid', claims, expired: false };
  }
  const expired = claims.exp !== 0 && claims.exp <= now;
  const consumed = await isConsumed(claims.id);

  // `valid` = firma + claims + ventana temporal (NO considera consumo).
  // `usable` = válido y no quemado — los gates (consume/payload/delegación)
  // deben chequear `usable`. Un glyph consumido reporta
  // valid:true, consumed:true, usable:false (mejor UX en /g/).
  return {
    valid: !expired,
    usable: !expired && !(claims.su && consumed),
    reason: expired ? 'expired' : claims.su && consumed ? 'already_consumed' : undefined,
    claims,
    glyphId: claims.id,
    consumed,
    expired,
  };
}

/**
 * Consume un glifo single-use: burn atómico + registro de auditoría.
 * Devuelve consumed:false si ya fue usado o no es single-use.
 */
export async function consumeGlyph(glyph: string, actor?: string): Promise<ConsumeResult> {
  const v = await verifyGlyph(glyph);
  if (!v.usable || !v.claims) {
    return { consumed: false, reason: v.reason ?? 'invalid_glyph', claims: v.claims };
  }
  const claims = v.claims;
  if (!claims.su) {
    return { consumed: false, reason: 'not_single_use', claims };
  }
  const ttl = claims.exp === 0 ? 3600 : Math.max(claims.exp - Math.floor(Date.now() / 1000), 60);
  const fresh = await burnGlyph(claims.id, ttl);
  if (!fresh) {
    return { consumed: false, reason: 'already_consumed', claims };
  }
  await markConsumed(claims.id, actor ?? null, ttl);

  try {
    await auditLog(supabaseAdmin, {
      userId: null,
      eventType: 'glyph_consumed',
      ipAddress: null,
      userAgent: `glyph/${claims.kind}`,
      success: true,
      additionalMetadata: {
        route: 'glyph_consume',
        glyph_id: claims.id,
        kind: claims.kind,
        scope: claims.scope,
        issuer: claims.issuer,
        actor: actor ?? null,
      },
    });
  } catch (e) {
    logger.warn('[Glyph] auditLog failed', { error: String(e) });
  }

  return { consumed: true, claims };
}

// ── helpers ────────────────────────────────────────────────────────

function parseGlyph(
  glyph: string
):
  | { ok: true; claims: GlyphClaims; segment: string; signature: Buffer }
  | { ok: false; reason: string } {
  if (typeof glyph !== 'string' || !glyph.startsWith(`${GLYPH_PREFIX}.`)) {
    return { ok: false, reason: 'bad_prefix' };
  }
  const parts = glyph.split('.');
  if (parts.length !== 3 || !parts[1] || !parts[2]) {
    return { ok: false, reason: 'bad_format' };
  }
  let claims: GlyphClaims;
  try {
    claims = JSON.parse(b64urlDecode(parts[1]).toString('utf8')) as GlyphClaims;
  } catch {
    return { ok: false, reason: 'bad_payload_encoding' };
  }
  if (
    claims.v !== 1 ||
    typeof claims.id !== 'string' ||
    typeof claims.scope !== 'string' ||
    typeof claims.issuer !== 'string'
  ) {
    return { ok: false, reason: 'bad_claims' };
  }
  return { ok: true, claims, segment: parts[1], signature: b64urlDecode(parts[2]) };
}

/** Metadata pública por id — sin payload ni firma. */
export async function getGlyphMeta(glyphId: string): Promise<GlyphMeta | null> {
  const raw = await redisGet(`${REDIS_META_PREFIX}${glyphId}`);
  let meta: GlyphMeta | null = null;
  if (raw) {
    try {
      meta = JSON.parse(raw) as GlyphMeta;
    } catch {
      meta = null;
    }
  }
  if (!meta) {
    const mem = memoryMeta.get(glyphId);
    if (mem && mem.expiresAt > Date.now()) {
      const { expiresAt: _e, ...rest } = mem;
      meta = rest;
    }
  }
  if (!meta) return null;

  const consumed = await isConsumed(glyphId);
  const now = Math.floor(Date.now() / 1000);
  const expired = meta.exp !== undefined && meta.exp !== 0 && meta.exp <= now;
  return {
    ...meta,
    consumed,
    status: consumed ? 'consumed' : expired ? 'expired' : 'active',
  };
}
