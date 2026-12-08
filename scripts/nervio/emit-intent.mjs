import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const BASE_URL = (process.env.BYEBUT_NERVIO_URL || process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');
const SIDECAR_KEY = process.env.SIDECAR_API_KEY || '';

async function emitEvent({ from, kind, task, paths, note }) {
  const response = await fetch(`${BASE_URL}/api/swarm/nervio/event`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(SIDECAR_KEY ? { 'X-Sidecar-Key': SIDECAR_KEY } : {}),
    },
    body: JSON.stringify({ from, kind, task, paths, note }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.status !== 'ok' || !Array.isArray(body.decisions)) {
    throw new Error(`Nervio ${kind} falló: HTTP ${response.status}${body?.error ? ` — ${body.error}` : ''}`);
  }
  const rejected = body.decisions.filter((decision) => decision.kind === 'reject');
  if (rejected.length) {
    throw new Error(`Nervio rechazó ${kind}: ${rejected.map((decision) => (decision.reasons || []).join(', ')).join('; ')}`);
  }
}

function workspacePaths(paths) {
  if (!Array.isArray(paths) || paths.length === 0) throw new TypeError('Nervio requiere al menos un path');
  return paths.map((value) => {
    const absolute = path.resolve(ROOT, value);
    const relative = path.relative(ROOT, absolute);
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new Error(`Path fuera del workspace: ${value}`);
    }
    return relative.split(path.sep).join('/');
  });
}

export async function withNervioWrite({ task, paths, note, write, from = 'scripts' }) {
  if (typeof write !== 'function') throw new TypeError('write debe ser una función');
  const declaredPaths = workspacePaths(paths);
  await emitEvent({ from, kind: 'write_intent', task, paths: declaredPaths, note });
  try {
    await write();
  } catch (writeError) {
    try {
      await emitEvent({
        from,
        kind: 'custom:agent:execute',
        task,
        paths: declaredPaths,
        note: `write_failed: ${writeError.message}`,
      });
    } catch (releaseError) {
      throw new AggregateError([writeError, releaseError], 'Write falló y Nervio no pudo liberar el intent');
    }
    throw writeError;
  }
  await emitEvent({ from, kind: 'implement', task, paths: declaredPaths, note });
  await emitEvent({
    from,
    kind: 'custom:agent:handoff',
    task,
    paths: declaredPaths,
    note: 'from_agent:scripts;to_agent:reviewer',
  });
}
