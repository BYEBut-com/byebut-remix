import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface AgroEvent {
  id?: string;
  event_type: string;
  occurred_at: string;
  notes?: string;
  data?: Record<string, unknown>;
}

export interface LotSummary {
  lot_code: string;
  org_id: string;
  events: AgroEvent[];
}

export interface AgroAttestation {
  alg: 'Ed25519';
  pubkey_b64: string;
  signature_b64: string;
  lot_hash: string;
  issued_at: string;
  event_count: number;
}

const KEY_DIR = path.resolve(process.cwd(), '.agents', 'data');
const KEY_FILE = path.join(KEY_DIR, 'agro-attest-key.json');

/**
 * Obtiene o genera el par de claves Ed25519 para la atestación agro.
 * Si existe la variable de entorno AGRO_ATTEST_PRIVATE_KEY, se usa.
 * Si no, intenta leer de .agents/data/agro-attest-key.json o lo genera y persiste (solo en dev/local).
 */
export function getOrCreateKeyPair(): {
  privateKey: crypto.KeyObject;
  publicKey: crypto.KeyObject;
} {
  const envKey = process.env.AGRO_ATTEST_PRIVATE_KEY;
  if (envKey) {
    try {
      const pem = envKey.includes('-----BEGIN')
        ? envKey
        : Buffer.from(envKey, 'base64').toString('utf8');
      const privateKey = crypto.createPrivateKey(pem);
      const publicKey = crypto.createPublicKey(privateKey);
      return { privateKey, publicKey };
    } catch (err) {
      throw new Error(`Error al procesar AGRO_ATTEST_PRIVATE_KEY: ${(err as Error).message}`);
    }
  }

  // Intentar leer de archivo persistente local
  if (fs.existsSync(KEY_FILE)) {
    try {
      const content = fs.readFileSync(KEY_FILE, 'utf8');
      const data = JSON.parse(content) as { privateKeyPem: string };
      const privateKey = crypto.createPrivateKey(data.privateKeyPem);
      const publicKey = crypto.createPublicKey(privateKey);
      return { privateKey, publicKey };
    } catch {
      // Si falla la lectura, regeneramos
    }
  }

  // En producción estricta, si no hay env, fallamos
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AGRO_ATTEST_PRIVATE_KEY es obligatoria en producción.');
  }

  // Generar nuevo par Ed25519
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519', {
    privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
    publicKeyEncoding: { format: 'pem', type: 'spki' },
  });

  try {
    if (!fs.existsSync(KEY_DIR)) {
      fs.mkdirSync(KEY_DIR, { recursive: true });
    }
    fs.writeFileSync(KEY_FILE, JSON.stringify({ privateKeyPem: privateKey }, null, 2), 'utf8');
  } catch (err) {
    console.error('No se pudo persistir la clave privada local de agro:', (err as Error).message);
  }

  return {
    privateKey: crypto.createPrivateKey(privateKey),
    publicKey: crypto.createPublicKey(publicKey),
  };
}

/**
 * Ordena recursivamente las claves de un objeto para asegurar JSON canónico determinista.
 */
function sortObjectKeys(obj: unknown): unknown {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(sortObjectKeys);
  }
  const sortedKeys = Object.keys(obj as Record<string, unknown>).sort();
  const result: Record<string, unknown> = {};
  for (const key of sortedKeys) {
    result[key] = sortObjectKeys((obj as Record<string, unknown>)[key]);
  }
  return result;
}

/**
 * Genera un resumen canónico determinista del lote y calcula su SHA-256 (lot_hash).
 */
export function buildLotSummary(
  events: AgroEvent[],
  lotCode: string,
  orgId: string
): { summaryJson: string; lotHash: string } {
  if (!events || events.length === 0) {
    throw new Error('No se pueden construir eventos vacíos para el lote.');
  }

  // Ordenar eventos de forma determinista por occurred_at y luego id o event_type
  const sortedEvents = [...events].sort((a, b) => {
    const timeCompare = a.occurred_at.localeCompare(b.occurred_at);
    if (timeCompare !== 0) return timeCompare;
    const idA = a.id || '';
    const idB = b.id || '';
    if (idA !== idB) return idA.localeCompare(idB);
    return a.event_type.localeCompare(b.event_type);
  });

  const normalizedEvents = sortedEvents.map((ev) => ({
    data: sortObjectKeys(ev.data || {}),
    event_type: ev.event_type,
    notes: ev.notes || '',
    occurred_at: ev.occurred_at,
  }));

  const canonicalPayload = {
    events: normalizedEvents,
    lot_code: lotCode,
    org_id: orgId,
  };

  const summaryJson = JSON.stringify(sortObjectKeys(canonicalPayload));
  const lotHash = crypto.createHash('sha256').update(summaryJson, 'utf8').digest('hex');

  return { summaryJson, lotHash };
}

/**
 * Firma el hash del lote utilizando la clave privada Ed25519.
 */
export function attestLot(
  events: AgroEvent[],
  lotCode: string,
  orgId: string,
  privateKey?: crypto.KeyObject
): AgroAttestation {
  const keys = privateKey
    ? { privateKey, publicKey: crypto.createPublicKey(privateKey) }
    : getOrCreateKeyPair();
  const { lotHash } = buildLotSummary(events, lotCode, orgId);

  const signature = crypto.sign(null, Buffer.from(lotHash, 'hex'), keys.privateKey);
  const pubkeyDer = keys.publicKey.export({ format: 'der', type: 'spki' });

  return {
    alg: 'Ed25519',
    pubkey_b64: Buffer.from(pubkeyDer).toString('base64'),
    signature_b64: signature.toString('base64'),
    lot_hash: lotHash,
    issued_at: new Date().toISOString(),
    event_count: events.length,
  };
}

/**
 * Verifica una atestación contra los eventos del lote y la clave pública provista.
 */
export function verifyAttestation(
  events: AgroEvent[],
  lotCode: string,
  orgId: string,
  attestation: AgroAttestation,
  pubkeyB64?: string
): boolean {
  try {
    const { lotHash } = buildLotSummary(events, lotCode, orgId);
    if (lotHash !== attestation.lot_hash) {
      return false;
    }

    const targetPubkeyB64 = pubkeyB64 || attestation.pubkey_b64;
    const pubkeyBuffer = Buffer.from(targetPubkeyB64, 'base64');
    const publicKey = crypto.createPublicKey({
      key: pubkeyBuffer,
      format: 'der',
      type: 'spki',
    });

    const signatureBuffer = Buffer.from(attestation.signature_b64, 'base64');
    const hashBuffer = Buffer.from(attestation.lot_hash, 'hex');

    return crypto.verify(null, hashBuffer, publicKey, signatureBuffer);
  } catch {
    return false;
  }
}

/**
 * Consulta los eventos de un lote desde Supabase usando cliente administrativo.
 */
export async function fetchLotEvents(
  supabaseAdmin: any,
  orgId: string,
  lotCode: string
): Promise<AgroEvent[]> {
  const { data, error } = await supabaseAdmin
    .from('agro_trace_events')
    .select('id, event_type, occurred_at, notes, data')
    .eq('org_id', orgId)
    .eq('lot_code', lotCode)
    .order('occurred_at', { ascending: true });

  if (error) {
    throw new Error(`Error al consultar eventos del lote en Supabase: ${error.message}`);
  }

  return (data || []) as AgroEvent[];
}

/**
 * Obtiene el nombre público de la organización desde Supabase.
 */
export async function getOrgPublicName(supabaseAdmin: any, orgId: string): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from('organizations')
    .select('name')
    .eq('id', orgId)
    .single();

  if (error || !data) {
    return 'Organización Agropecuaria';
  }

  return (data as { name?: string }).name || 'Organización Agropecuaria';
}
