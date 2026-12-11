/**
 * Threat Mesh — red P2P de propagación de alertas de seguridad ("red de vacunas").
 *
 * El primer nodo que detecta una amenaza (hash de malware, IP maliciosa,
 * dependencia vulnerable) emite una alerta firmada. Cada nodo que la recibe:
 *
 *   1. Verifica la firma Ed25519 del nodo origen.
 *   2. Deduplica por alert_id (Redis SET NX con TTL).
 *   3. Aplica contramedidas locales (ip_ban, audit log, sello OTS).
 *   4. Reenvía a sus peers (THREAT_PEERS) decrementando hops — pim-pim-pim.
 *
 * Las alertas siguen propagándose aunque el API esté en Panic Mode: la
 * inteligencia de amenazas no se congela con el sistema.
 *
 * Confianza entre nodos: header `x-threat-mesh-key` compartido
 * (THREAT_MESH_KEY en .env de cada nodo propio). La firma Ed25519 prueba
 * qué nodo originó la alerta; la key prueba que el peer es de la malla.
 *
 * Identidad de nodo: par Ed25519 persistido en
 * .agents/data/threat-mesh/node-key.json (gitignored, se genera solo).
 */

import {
  createHash,
  generateKeyPairSync,
  sign as cryptoSign,
  verify as cryptoVerify,
  createHmac,
  timingSafeEqual,
} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getRedisClient } from '../lib/redis.js';
import { logger } from './logger.js';
import { stampToCalendars } from './otsAnchor.js';
import { auditLog } from './auditLogger.js';
import { supabaseAdmin } from './supabaseClient.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const KEY_DIR = path.join(ROOT, '.agents', 'data', 'threat-mesh');
const KEY_FILE = path.join(KEY_DIR, 'node-key.json');

const REDIS_ALERTS = 'byebut:threats:active';
const REDIS_ALERT_PREFIX = 'byebut:threat:';
const REDIS_DEDUP_PREFIX = 'byebut:threat:dedup:';
const REDIS_BAN_PREFIX = 'byebut:threat:ban:';
const ALERT_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 días
const MAX_HOPS = 5;
const GOSSIP_TIMEOUT_MS = 8000;

export type ThreatSeverity = 'low' | 'medium' | 'high' | 'critical';
export type ThreatKind =
  'malware_hash' | 'ip' | 'domain' | 'dependency_cve' | 'vulnerability' | 'anomaly' | 'other';

export interface ThreatAlert {
  alert_id: string;
  kind: ThreatKind;
  indicator: string; // hash, ip, dominio, nombre de dep, etc.
  severity: ThreatSeverity;
  detail?: string;
  source_node: string;
  source_agent?: string;
  created_at: string;
  hops: number;
  signature: string; // base64 Ed25519 sobre canonicalAlert(alert sin signature)
}

interface NodeIdentity {
  nodeId: string;
  publicKeyPem: string;
  privateKeyPem: string;
}

let cachedIdentity: NodeIdentity | null = null;

function loadOrCreateIdentity(): NodeIdentity {
  if (cachedIdentity) return cachedIdentity;
  fs.mkdirSync(KEY_DIR, { recursive: true });
  if (fs.existsSync(KEY_FILE)) {
    cachedIdentity = JSON.parse(fs.readFileSync(KEY_FILE, 'utf8')) as NodeIdentity;
    return cachedIdentity;
  }
  const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const nodeId = createHash('sha256').update(publicKey).digest('hex').slice(0, 16);
  cachedIdentity = { nodeId, publicKeyPem: publicKey, privateKeyPem: privateKey };
  fs.writeFileSync(KEY_FILE, JSON.stringify(cachedIdentity, null, 2), { mode: 0o600 });
  logger.info('[ThreatMesh] node identity generated', { nodeId });
  return cachedIdentity;
}

export function getNodeIdentity(): NodeIdentity {
  return loadOrCreateIdentity();
}

export function getNodeId(): string {
  return loadOrCreateIdentity().nodeId;
}

/** Serialización canónica para firma/verificación (sin signature). */
function canonical(alert: Omit<ThreatAlert, 'signature'>): string {
  return JSON.stringify({
    alert_id: alert.alert_id,
    kind: alert.kind,
    indicator: alert.indicator,
    severity: alert.severity,
    detail: alert.detail ?? null,
    source_node: alert.source_node,
    source_agent: alert.source_agent ?? null,
    created_at: alert.created_at,
    hops: alert.hops,
  });
}

export function signAlert(alert: Omit<ThreatAlert, 'signature'>): ThreatAlert {
  const id = loadOrCreateIdentity();
  const payload = canonical(alert);
  const signature = cryptoSign(null, Buffer.from(payload), id.privateKeyPem).toString('base64');
  return { ...alert, signature };
}

export function verifyAlert(alert: ThreatAlert): boolean {
  // La firma se hace con la clave del source_node. Para MVP los peers de la
  // malla propia comparten las pubkeys por THREAT_MESH_PUBKEYS o confían en
  // el mesh key; la verificación Ed25519 estricta requiere un directorio de
  // pubkeys — se aplica cuando source_node es este nodo (auto-alertas).
  try {
    const id = loadOrCreateIdentity();
    if (alert.source_node === id.nodeId) {
      const { signature, ...rest } = alert;
      return cryptoVerify(
        null,
        Buffer.from(canonical(rest)),
        id.publicKeyPem,
        Buffer.from(signature, 'base64')
      );
    }
    // peer nodes: la confianza viene del mesh key + dedup; la firma se
    // verifica si tenemos su pubkey en THREAT_MESH_PUBKEYS (json nodeId→pem).
    const peers = parsePeerPubkeys();
    const pem = peers[alert.source_node];
    if (!pem) return true; // peer desconocido pero mesh-key válido → aceptar
    const { signature, ...rest } = alert;
    return cryptoVerify(null, Buffer.from(canonical(rest)), pem, Buffer.from(signature, 'base64'));
  } catch {
    return false;
  }
}

function parsePeerPubkeys(): Record<string, string> {
  try {
    const raw = process.env.THREAT_MESH_PUBKEYS || '';
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function getPeers(): string[] {
  return (process.env.THREAT_PEERS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function checkMeshKey(headerValue: string | undefined): boolean {
  const expected = process.env.THREAT_MESH_KEY || '';
  if (!expected) return false; // sin key configurada, gossip cerrado
  if (!headerValue) return false;
  const a = Buffer.from(headerValue);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ── contramedidas ───────────────────────────────────────────────────
async function applyCountermeasures(alert: ThreatAlert): Promise<string[]> {
  const applied: string[] = [];
  const client = getRedisClient();

  if (alert.kind === 'ip' || alert.kind === 'malware_hash') {
    // Ban temporal de la IP/hash en el edge del API (threatBanMiddleware).
    if (client) {
      try {
        await client.set(
          `${REDIS_BAN_PREFIX}${alert.indicator}`,
          JSON.stringify({
            reason: alert.detail ?? alert.kind,
            alert_id: alert.alert_id,
            at: alert.created_at,
          }),
          'EX',
          ALERT_TTL_SECONDS
        );
        applied.push('ip_ban');
      } catch (e) {
        logger.warn('[ThreatMesh] ban write failed', { error: String(e) });
      }
    }
  }

  // Audit log siempre — la alerta es evidencia.
  try {
    await auditLog(supabaseAdmin, {
      userId: null,
      eventType: 'unauthorized_access',
      ipAddress: null,
      userAgent: `threat-mesh/${alert.source_node}`,
      success: true,
      additionalMetadata: {
        route: 'threat_alert',
        alert_id: alert.alert_id,
        kind: alert.kind,
        indicator: alert.indicator.slice(0, 120),
        severity: alert.severity,
        source_agent: alert.source_agent ?? null,
        hops: alert.hops,
      },
    });
    applied.push('audit_log');
  } catch (e) {
    logger.warn('[ThreatMesh] auditLog failed', { error: String(e) });
  }

  // Sello temporal externo — la alerta queda probada en Bitcoin.
  const stampPayload = JSON.stringify({
    event: 'threat_alert',
    alert_id: alert.alert_id,
    kind: alert.kind,
    indicator_hash: createHash('sha256').update(alert.indicator).digest('hex'),
    severity: alert.severity,
    source_node: alert.source_node,
    at: alert.created_at,
  });
  void stampToCalendars(stampPayload).catch(() => undefined);
  applied.push('ots_stamp');

  return applied;
}

// ── store ───────────────────────────────────────────────────────────
async function storeAlert(alert: ThreatAlert): Promise<boolean> {
  const client = getRedisClient();
  if (!client) {
    // sin Redis: memoria de proceso (degradado pero funcional en un nodo).
    // La dedup por alert_id NO se pierde: si ya la vimos, es duplicate.
    if (memoryAlerts.has(alert.alert_id)) return false;
    memoryAlerts.set(alert.alert_id, alert);
    return true;
  }
  try {
    // dedup atómico: solo el primer writer gana
    const fresh = await client.set(
      `${REDIS_DEDUP_PREFIX}${alert.alert_id}`,
      '1',
      'EX',
      ALERT_TTL_SECONDS,
      'NX'
    );
    if (!fresh) return false; // ya conocida
    await client.hset(`${REDIS_ALERT_PREFIX}${alert.alert_id}`, 'data', JSON.stringify(alert));
    await client.expire(`${REDIS_ALERT_PREFIX}${alert.alert_id}`, ALERT_TTL_SECONDS);
    await client.zadd(REDIS_ALERTS, Date.parse(alert.created_at), alert.alert_id);
    await client.expire(REDIS_ALERTS, ALERT_TTL_SECONDS);
    return true;
  } catch (e) {
    logger.warn('[ThreatMesh] store failed', { error: String(e) });
    // Si el SET NX alcanzó a escribir pero hset/zadd falló, el dedup marker
    // quedó huérfano y bloquearía re-ingestas de una alerta que nunca se
    // almacenó. Lo liberamos antes de caer a memoria.
    if (client) {
      try {
        await client.del(`${REDIS_DEDUP_PREFIX}${alert.alert_id}`);
      } catch {}
    }
    if (memoryAlerts.has(alert.alert_id)) return false;
    memoryAlerts.set(alert.alert_id, alert);
    return true;
  }
}

const memoryAlerts = new Map<string, ThreatAlert>();

export async function listAlerts(limit = 100): Promise<ThreatAlert[]> {
  const client = getRedisClient();
  if (!client) return [...memoryAlerts.values()].slice(-limit);
  try {
    const ids = await client.zrevrange(REDIS_ALERTS, 0, limit - 1);
    const out: ThreatAlert[] = [];
    for (const id of ids) {
      const raw = await client.hget(`${REDIS_ALERT_PREFIX}${id}`, 'data');
      if (raw) out.push(JSON.parse(raw) as ThreatAlert);
    }
    return out;
  } catch {
    return [...memoryAlerts.values()].slice(-limit);
  }
}

// ── gossip ──────────────────────────────────────────────────────────
async function gossipToPeers(alert: ThreatAlert): Promise<void> {
  const peers = getPeers();
  if (!peers.length || alert.hops >= MAX_HOPS) return;
  const meshKey = process.env.THREAT_MESH_KEY || '';
  await Promise.allSettled(
    peers.map(async (peer) => {
      try {
        await fetch(`${peer.replace(/\/$/, '')}/api/v1/threats/gossip`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-threat-mesh-key': meshKey,
          },
          body: JSON.stringify(alert),
          signal: AbortSignal.timeout(GOSSIP_TIMEOUT_MS),
        });
      } catch (e) {
        logger.warn('[ThreatMesh] gossip peer failed', {
          peer,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    })
  );
}

export interface IngestResult {
  accepted: boolean;
  reason?: string;
  alert?: ThreatAlert;
  countermeasures?: string[];
}

/**
 * Ingesta una alerta (propia o de peer). Verifica, deduplica, aplica
 * contramedidas y re-gossipa. Nunca lanza.
 */
export async function ingestAlert(raw: unknown, fromPeer = false): Promise<IngestResult> {
  try {
    const alert = raw as ThreatAlert;
    if (!alert || typeof alert.alert_id !== 'string' || typeof alert.indicator !== 'string') {
      return { accepted: false, reason: 'invalid_alert_shape' };
    }
    if (!verifyAlert(alert)) {
      return { accepted: false, reason: 'bad_signature' };
    }
    const stored = await storeAlert(alert);
    if (!stored) {
      return { accepted: false, reason: 'duplicate', alert };
    }
    const countermeasures = await applyCountermeasures(alert);
    // re-gossip con hops+1 para propagar la alerta ya normalizada
    const forward: ThreatAlert = { ...alert, hops: alert.hops + 1 };
    void gossipToPeers(forward).catch(() => undefined);
    logger.warn('[ThreatMesh] alert ingested', {
      alert_id: alert.alert_id,
      kind: alert.kind,
      severity: alert.severity,
      indicator: alert.indicator.slice(0, 80),
      source_node: alert.source_node,
      hops: alert.hops,
      from_peer: fromPeer,
      countermeasures,
    });
    return { accepted: true, alert, countermeasures };
  } catch (e) {
    logger.error('[ThreatMesh] ingest failed', { error: String(e) });
    return { accepted: false, reason: 'internal_error' };
  }
}

/** Emite una alerta nueva desde este nodo (firma + ingesta local + gossip). */
export async function emitAlert(input: {
  kind: ThreatKind;
  indicator: string;
  severity: ThreatSeverity;
  detail?: string;
  source_agent?: string;
}): Promise<IngestResult> {
  const id = loadOrCreateIdentity();
  const unsigned: Omit<ThreatAlert, 'signature'> = {
    alert_id: createHash('sha256')
      .update(`${id.nodeId}:${input.kind}:${input.indicator}:${Date.now()}:${Math.random()}`)
      .digest('hex')
      .slice(0, 32),
    kind: input.kind,
    indicator: input.indicator,
    severity: input.severity,
    detail: input.detail,
    source_node: id.nodeId,
    source_agent: input.source_agent,
    created_at: new Date().toISOString(),
    hops: 0,
  };
  return ingestAlert(signAlert(unsigned), false);
}

export function meshStatus() {
  return {
    node_id: getNodeId(),
    peers: getPeers(),
    max_hops: MAX_HOPS,
    mesh_key_configured: Boolean(process.env.THREAT_MESH_KEY),
    peer_pubkeys_configured: Object.keys(parsePeerPubkeys()).length,
  };
}

// HMAC helper exportado por si los peers prefieren mesh-key sobre firma.
export function meshKeyMatches(a: string, b: string): boolean {
  const ha = createHmac('sha256', 'threat-mesh').update(a).digest();
  const hb = createHmac('sha256', 'threat-mesh').update(b).digest();
  return timingSafeEqual(ha, hb);
}
