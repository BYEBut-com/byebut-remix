/**
 * OpenTimestamps Anchor — sello temporal descentralizado para eventos críticos.
 *
 * POSTea el SHA-256 del payload a calendarios públicos OTS. El calendario
 * devuelve una prueba pendiente que luego se ancla en Bitcoin. Aunque toda
 * la infraestructura local sea comprometida, el timestamp externo prueba
 * que el evento existía en ese momento y no fue alterado después.
 *
 * Calendarios por defecto (operados independientemente):
 *   - alice.btc.calendar.opentimestamps.org
 *   - bob.btc.calendar.opentimestamps.org
 *   - finney.calendar.eternitywall.com
 *
 * Best-effort: nunca lanza; devuelve null si todos los calendarios fallan.
 */

import { createHash } from 'node:crypto';
import { getRedisClient } from '../lib/redis.js';
import { logger } from './logger.js';

const DEFAULT_CALENDARS = [
  'https://alice.btc.calendar.opentimestamps.org/digest',
  'https://bob.btc.calendar.opentimestamps.org/digest',
  'https://finney.calendar.eternitywall.com/digest',
];

const REQUEST_TIMEOUT_MS = 10_000;
const REDIS_PREFIX = 'byebut:ots:';
const REDIS_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 días

export interface OtsStampResult {
  digest: string; // hex sha256 del payload
  proofs: Array<{
    calendar: string;
    proof_base64: string;
  }>;
  stamped_at: string;
}

function sha256(data: string | Buffer): Buffer {
  return createHash('sha256').update(data).digest();
}

async function submitToCalendar(calendarUrl: string, digest: Buffer): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const response = await fetch(calendarUrl, {
      method: 'POST',
      body: new Uint8Array(digest),
      signal: controller.signal,
      // No Content-Type: los calendarios públicos rechazan preflights CORS
      // y el body raw de 32 bytes es el contrato del protocolo.
    });
    clearTimeout(timeout);

    if (!response.ok) {
      logger.warn('[OTS] calendar rejected digest', {
        calendar: calendarUrl,
        status: response.status,
      });
      return null;
    }

    const proofBytes = Buffer.from(await response.arrayBuffer());
    return proofBytes.toString('base64');
  } catch (error) {
    logger.warn('[OTS] calendar request failed', {
      calendar: calendarUrl,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

async function storeProof(digestHex: string, result: OtsStampResult): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  try {
    await client.set(
      `${REDIS_PREFIX}${digestHex}`,
      JSON.stringify(result),
      'EX',
      REDIS_TTL_SECONDS
    );
  } catch (error) {
    logger.warn('[OTS] failed to store proof in Redis', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Sella un payload en los calendarios OTS configurados.
 * Devuelve el digest y las pruebas de cada calendario que respondió.
 */
export async function stampToCalendars(
  payload: string | Buffer,
  calendars: string[] = DEFAULT_CALENDARS
): Promise<OtsStampResult | null> {
  const digest = sha256(payload);
  const digestHex = digest.toString('hex');

  const results = await Promise.all(
    calendars.map(async (calendar) => {
      const proof = await submitToCalendar(calendar, digest);
      return proof ? { calendar, proof_base64: proof } : null;
    })
  );

  const proofs = results.filter((r): r is NonNullable<typeof r> => r !== null);
  if (proofs.length === 0) {
    logger.warn('[OTS] all calendars failed for digest', { digest: digestHex });
    return null;
  }

  const result: OtsStampResult = {
    digest: digestHex,
    proofs,
    stamped_at: new Date().toISOString(),
  };

  await storeProof(digestHex, result);
  logger.info('[OTS] stamped payload', {
    digest: digestHex,
    calendars: proofs.map((p) => p.calendar),
  });
  return result;
}

/** Recupera una prueba OTS previamente almacenada. */
export async function getOtsProof(digestHex: string): Promise<OtsStampResult | null> {
  const client = getRedisClient();
  if (!client) return null;
  try {
    const raw = await client.get(`${REDIS_PREFIX}${digestHex}`);
    return raw ? (JSON.parse(raw) as OtsStampResult) : null;
  } catch {
    return null;
  }
}
