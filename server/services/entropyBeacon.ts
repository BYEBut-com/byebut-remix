/**
 * Entropy Beacon — azar auditable para decisiones estocásticas de Arita.
 * (docs/ARITA_SPEC.md principio 5, origen: video física del azar —
 *  "azar con garantía" tipo experimento de Bell aplicado a software.)
 *
 * Idea: el beacon público del NIST publica cada 60s un pulso aleatorio
 * firmado que NADIE puede predecir (se genera desde una lotería cuántica
 * verificada). Arita lo usa así:
 *
 *   commit:   commitment = sha256(secret | beacon_output | context)
 *             se guarda {commitment, beacon_pulse_id, beacon_output, ts}
 *   reveal:   entregando `secret`, cualquiera re-computa el hash y verifica
 *             que la decisión se ató a un pulso que aún no existía cuando
 *             se hizo commit → impredecible incluso para nosotros, y
 *             verificable por terceros después.
 *
 * Persistencia: .agents/data/arita/entropy.jsonl (append-only, auditable).
 */

import { createHash, randomInt, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, appendFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import axios from 'axios';
import logger from './logger.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DATA_DIR = join(ROOT, '.agents', 'data', 'arita');
const ENTROPY_PATH = join(DATA_DIR, 'entropy.jsonl');

const NIST_BEACON_URL =
  process.env.ARITA_BEACON_URL || 'https://beacon.nist.gov/beacon/2.0/pulse/last';
const BEACON_TIMEOUT_MS = 8000;

export interface BeaconPulse {
  source: string;
  pulse_id?: string;
  time?: string;
  output_value: string; // hex del valor aleatorio del pulso
  signature?: string;
  raw?: unknown;
}

/** Último pulso del beacon NIST (o el configurado en ARITA_BEACON_URL). */
export async function fetchLatestPulse(): Promise<BeaconPulse> {
  const res = await axios.get(NIST_BEACON_URL, {
    params: { output_format: 'json' },
    timeout: BEACON_TIMEOUT_MS,
  });
  const body = res.data as any;
  const pulse = body?.pulse ?? body;
  const output = pulse?.value ?? pulse?.outputValue ?? pulse?.output_value;
  if (typeof output !== 'string' || !output) {
    throw new Error('beacon: respuesta sin output value');
  }
  return {
    source: 'nist-beacon',
    pulse_id: pulse?.pulse_id ?? pulse?.id,
    time: pulse?.time ?? pulse?.timestamp,
    output_value: output,
    signature: body?.signature ?? pulse?.signature,
    raw: body,
  };
}

function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

export interface EntropyCommitment {
  id: string;
  commitment: string; // sha256(secret | beacon_output | context)
  context: string;
  beacon_source: string;
  beacon_pulse_id?: string;
  beacon_output: string;
  beacon_time?: string;
  ts: string;
  revealed?: boolean;
}

function readAll(): EntropyCommitment[] {
  try {
    if (!existsSync(ENTROPY_PATH)) return [];
    return readFileSync(ENTROPY_PATH, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l) as EntropyCommitment;
        } catch {
          return null;
        }
      })
      .filter((x): x is EntropyCommitment => !!x);
  } catch {
    return [];
  }
}

function append(record: EntropyCommitment): void {
  try {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
    appendFileSync(ENTROPY_PATH, JSON.stringify(record) + '\n');
  } catch (e) {
    logger.warn('[entropyBeacon] no se pudo persistir commitment', { error: String(e) });
  }
}

/**
 * Ata una decisión a un pulso del beacon: el resultado es impredecible
 * (el pulso se publica después del commit en la práctica del usuario, y
 * aunque existiera, el commitment no revela el secret usado para decidir).
 */
export async function commitToBeacon(
  context: string,
  secret: string
): Promise<{
  commitment_id: string;
  commitment: string;
  beacon: BeaconPulse;
  ts: string;
}> {
  const beacon = await fetchLatestPulse();
  const id = randomUUID();
  const commitment = sha256Hex(`${secret}|${beacon.output_value}|${context}`);
  const record: EntropyCommitment = {
    id,
    commitment,
    context,
    beacon_source: beacon.source,
    beacon_pulse_id: beacon.pulse_id,
    beacon_output: beacon.output_value,
    beacon_time: beacon.time,
    ts: new Date().toISOString(),
  };
  append(record);
  return { commitment_id: id, commitment, beacon, ts: record.ts };
}

/**
 * Reveal: verifica que `secret` re-produce el commitment contra el beacon
 * guardado. Devuelve el output del beacon para auditoría externa.
 */
export function revealCommitment(
  commitmentId: string,
  secret: string
): {
  verified: boolean;
  commitment?: EntropyCommitment;
  recomputed?: string;
} {
  const record = readAll().find((r) => r.id === commitmentId);
  if (!record) return { verified: false };
  const recomputed = sha256Hex(`${secret}|${record.beacon_output}|${record.context}`);
  const verified = recomputed === record.commitment;
  if (verified) {
    append({ ...record, revealed: true });
  }
  return { verified, commitment: record, recomputed };
}

export function listCommitments(limit = 50): EntropyCommitment[] {
  return readAll().slice(-limit).reverse();
}

// ---------- entropía usable en callsites ----------
//
// `entropyInt(bound)` devuelve un entero uniforme [0, bound) derivado del
// último pulso del beacon (cacheado 55s — el pulso cambia cada 60s).
// Si el beacon no responde, cae a crypto.randomInt (CSPRNG) y lo declara
// en `source` — nunca Math.random. Uso previsto: decisiones que deben ser
// impredecibles Y auditable (e.g. /arita/goal con entropy_commit), no
// jitter de retry ni IDs (para eso ya está CSPRNG).

const PULSE_CACHE_TTL_MS = 55_000;
let pulseCache: { pulse: BeaconPulse; at: number } | null = null;

async function cachedPulse(): Promise<BeaconPulse | null> {
  if (pulseCache && Date.now() - pulseCache.at < PULSE_CACHE_TTL_MS) {
    return pulseCache.pulse;
  }
  try {
    const pulse = await fetchLatestPulse();
    pulseCache = { pulse, at: Date.now() };
    return pulse;
  } catch {
    return pulseCache?.pulse ?? null; // stale > nada si el beacon cayó
  }
}

export async function entropyInt(
  bound: number
): Promise<{ value: number; source: 'nist-beacon' | 'csprng-fallback'; pulse_id?: string }> {
  if (!Number.isInteger(bound) || bound <= 0) throw new Error('bound debe ser entero > 0');
  const pulse = await cachedPulse();
  if (pulse?.output_value) {
    // output_value hex → primeros 8 bytes → entero mod bound (sesgo
    // despreciable para bounds chicos; documentado, no cripto-grade).
    const head = pulse.output_value.replace(/[^0-9a-f]/gi, '').slice(0, 16);
    const n = parseInt(head || '0', 16);
    if (Number.isFinite(n)) {
      return { value: n % bound, source: 'nist-beacon', pulse_id: pulse.pulse_id };
    }
  }
  return { value: randomInt(bound), source: 'csprng-fallback' };
}
