/**
 * Findings Alerter — puente entre la Aduana (gateway :4040) y Threat Mesh.
 *
 * La Aduana escribe findings GUARDIAN en
 * `.agents/data/gateway/security-findings-<YYYY-MM-DD>.jsonl` (se rota por
 * día). Este servicio hace tail de esos archivos y, por cada finding
 * HIGH/CRITICAL, emite una alerta firmada vía threatMesh.emitAlert — así el
 * swarm se entera en tiempo real en vez de que el JSONL quede huérfano.
 *
 * Dedup por `request_id:rule` (el gateway puede escribir el mismo finding
 * una vez por request). Al arrancar procesa solo el tail de cada archivo
 * (los findings históricos ya fueron cubiertos por el soak offline).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from './logger.js';
import { emitAlert } from './threatMesh.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const GATEWAY_DIR = path.join(ROOT, '.agents', 'data', 'gateway');
const FINDINGS_GLOB = /^security-findings-\d{4}-\d{2}-\d{2}\.jsonl$/;

/** Severidades del scanner Rust que ameritan alerta inmediata. */
const ALERT_SEVERITIES = new Set(['HIGH', 'CRITICAL']);
/** Tope de dedup en memoria — los findings son de baja frecuencia. */
const DEDUP_CAP = 5000;
/** Bytes iniciales a saltear por archivo al primer tail (histórico). */
const TAIL_START_BYTES = 64 * 1024;

interface SecurityFinding {
  kind?: string;
  rule?: string;
  severity?: string;
  description?: string;
  method?: string;
  path?: string;
  upstream?: string;
  status?: number;
  request_id?: string;
  timestamp?: string;
}

const seen = new Set<string>();
const offsets = new Map<string, number>();
let watchers: fs.FSWatcher[] = [];
let started = false;

function dedupKey(f: SecurityFinding): string {
  return `${f.request_id ?? 'no-req'}:${f.rule ?? 'no-rule'}`;
}

function remember(key: string): boolean {
  if (seen.has(key)) return false;
  if (seen.size >= DEDUP_CAP) {
    // Set no es ordenado-evictable; limpieza simple por lote.
    seen.clear();
  }
  seen.add(key);
  return true;
}

async function handleLine(line: string, file: string): Promise<void> {
  const trimmed = line.trim();
  if (!trimmed) return;
  let finding: SecurityFinding;
  try {
    finding = JSON.parse(trimmed) as SecurityFinding;
  } catch {
    return; // línea parcial por tail — se reintenta en el próximo flush
  }
  if (finding.kind !== 'security_finding') return;
  const severity = (finding.severity ?? '').toUpperCase();
  if (!ALERT_SEVERITIES.has(severity)) return;
  if (!remember(dedupKey(finding))) return;

  const rule = finding.rule ?? 'UNKNOWN_RULE';
  const route = `${finding.method ?? '?'} ${finding.path ?? '?'}`;
  try {
    await emitAlert({
      kind: 'anomaly',
      indicator: `aduana:${rule}:${finding.path ?? 'unknown'}`.slice(0, 200),
      severity: severity === 'CRITICAL' ? 'critical' : 'high',
      detail:
        `Aduana GUARDIAN ${severity} en ${route} ` +
        `(upstream=${finding.upstream ?? '?'}, status=${finding.status ?? '?'}, ` +
        `req=${finding.request_id ?? '?'}, file=${path.basename(file)}): ` +
        (finding.description ?? ''),
      source_agent: 'aduana-guardian',
    });
    logger.warn('[FindingsAlerter] HIGH/CRITICAL finding alertado al threat mesh', {
      rule,
      severity,
      path: finding.path,
      request_id: finding.request_id,
    });
  } catch (e) {
    logger.warn('[FindingsAlerter] emitAlert failed', { error: String(e) });
  }
}

/** Lee desde el offset registrado (o tail corto en la primera pasada). */
async function drainFile(file: string): Promise<void> {
  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(file);
  } catch {
    return;
  }
  const size = stat.size;
  let offset = offsets.get(file);
  if (offset === undefined) {
    offset = Math.max(0, size - TAIL_START_BYTES);
    offsets.set(file, offset);
  }
  if (size < offset) {
    // Rotación/truncado: reinicia desde cero.
    offset = 0;
    offsets.set(file, 0);
  }
  if (size === offset) return;

  const fh = await fs.promises.open(file, 'r');
  try {
    const length = size - offset;
    const buf = Buffer.alloc(length);
    await fh.read(buf, 0, length, offset);
    offsets.set(file, size);
    const lines = buf.toString('utf8').split('\n');
    // La última línea puede estar incompleta (write en curso): la dejamos
    // para el próximo drain retrocediendo el offset una línea.
    const lastNl = buf.lastIndexOf(0x0a);
    const complete = lastNl >= 0 ? buf.subarray(0, lastNl + 1).toString('utf8') : '';
    if (lastNl >= 0) {
      // Re-procesar solo líneas completas; el offset ya quedó en `size`,
      // así que guardamos el offset real al último \n.
      offsets.set(file, offset + lastNl + 1);
    }
    for (const line of complete.split('\n')) {
      await handleLine(line, file);
    }
  } finally {
    await fh.close();
  }
}

async function drainAll(): Promise<void> {
  let entries: string[];
  try {
    entries = await fs.promises.readdir(GATEWAY_DIR);
  } catch {
    return;
  }
  for (const name of entries) {
    if (!FINDINGS_GLOB.test(name)) continue;
    await drainFile(path.join(GATEWAY_DIR, name));
  }
}

/**
 * Arranca el watcher. Idempotente. Escanea el directorio cada 30s para
 * recoger archivos de un nuevo día (la rotación es por fecha, no por
 * rename, así que fs.watch por archivo no alcanza).
 */
export function startFindingsAlerter(): void {
  if (started) return;
  started = true;
  if (!fs.existsSync(GATEWAY_DIR)) {
    fs.mkdirSync(GATEWAY_DIR, { recursive: true });
  }

  const tick = async () => {
    try {
      await drainAll();
    } catch (e) {
      logger.warn('[FindingsAlerter] drain failed', { error: String(e) });
    }
  };

  void tick();
  const interval = setInterval(() => void tick(), 5_000);
  interval.unref?.();

  // Watcher del directorio para drenar inmediato cuando el gateway escribe.
  try {
    const watcher = fs.watch(GATEWAY_DIR, () => void tick());
    watcher.unref?.();
    watchers.push(watcher);
  } catch (e) {
    logger.warn('[FindingsAlerter] fs.watch unavailable, polling only', {
      error: String(e),
    });
  }

  logger.info('[FindingsAlerter] watching', { dir: GATEWAY_DIR });
}

export function stopFindingsAlerter(): void {
  for (const w of watchers) {
    try {
      w.close();
    } catch {}
  }
  watchers = [];
  started = false;
}
