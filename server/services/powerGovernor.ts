/**
 * Power Governor client — wake-on-demand para servicios dormibles.
 *
 * El cerebro del stack es `rust-autonomous-sidecar` (:8084), que corre el
 * `power.rs` governor: tabla de servicios, `pm2 stop` al idle, `pm2 start`
 * + health poll al wake. Este módulo es el lado Express del contrato:
 *
 * - `powerEnsure(service)` → POST /api/v1/power/ensure (idempotente, ~1ms
 *   en caliente). En modo monitor/off del governor reporta honestamente
 *   sin despertar — y nada duerme realmente en esos modos.
 * - `powerTouch(service)` → POST /api/v1/power/touch (tráfico observado).
 * - `powerServiceForUrl(url)` → mapea `http://127.0.0.1:PORT/...` al
 *   nombre canónico del servicio (los puertos son la clave estable).
 * - `withPowerWake(url, fn)` → ensure previo + un retry ante error de
 *   conexión (el camino completo: servicio asleep → wake → request).
 *
 * Nunca bloquea el request más de lo que tarda el propio ensure; si el
 * governor está caído, todo degrada a "sin wake" (comportamiento previo).
 */

import { resolveAutonomousSidecarUrl } from './activeSidecar.js';

// Blue-green: resolver por llamada — el slot activo puede ser :9084.
const GOVERNOR_URL = () => resolveAutonomousSidecarUrl();
const POWER_TIMEOUT_MS = 35_000; // wake_timeout default del governor es 30s
const GOVERNOR_PROBE_TIMEOUT_MS = 1_500;
const GOVERNOR_STANDBY_URL = 'http://127.0.0.1:8084';
// Si ningún governor candidato responde, los ensures siguientes fallan
// instantáneo durante la ventana — un solo stall de 35s por ventana en
// vez de uno por request (el slot activo puede colgar intermitentemente
// bajo saturación del host y el standby corre el mismo governor).
const GOVERNOR_CIRCUIT_COOLDOWN_MS = 15_000;
let governorCircuitOpenUntil = 0;
// Memoria corta por candidato: un slot colgado se salta sin pagar el
// probe en cada request; se re-prueba solo al expirar el TTL.
const GOVERNOR_DEAD_TTL_MS = 10_000;
const governorDeadUntil = new Map<string, number>();

const PORT_TO_SERVICE: Record<number, string> = {
  8080: 'byebut-sidecar',
  8083: 'rust-media-sidecar',
  8084: 'rust-autonomous-sidecar',
  8085: 'ws-server',
  8087: 'rust-prediction-sidecar',
  8090: 'rust-game-dev-sidecar',
  8091: 'rust-sidecar-core',
  8092: 'rust-llm-sidecar',
  4040: 'rust-dev-core-gateway',
};

export interface PowerEnsureResult {
  ok: boolean;
  service?: string;
  state?: string;
  woke?: boolean;
  error?: string;
}

/** Extrae el puerto de una URL http(s) — null si no tiene puerto explícito. */
export function portOf(url: string): number | null {
  try {
    const u = new URL(url);
    return u.port ? parseInt(u.port, 10) : null;
  } catch {
    return null;
  }
}

/** Puerto → nombre canónico del servicio gobernable (null = no gobernado). */
export function powerServiceForUrl(url: string): string | null {
  const port = portOf(url);
  return port === null ? null : (PORT_TO_SERVICE[port] ?? null);
}

function sidecarHeaders(): Record<string, string> {
  const key = process.env.SIDECAR_API_KEY;
  return key ? { 'x-sidecar-key': key } : {};
}

/** Candidatos a governor: slot activo (blue-green) + standby :8084. */
function governorCandidates(): string[] {
  const urls = [resolveAutonomousSidecarUrl(), GOVERNOR_STANDBY_URL];
  return Array.from(new Set(urls.map((u) => u.replace(/\/$/, ''))));
}

/** Sonda barata: el governor colgado acepta TCP pero nunca responde. */
async function governorAlive(base: string): Promise<boolean> {
  try {
    const res = await fetch(`${base}/health`, {
      signal: AbortSignal.timeout(GOVERNOR_PROBE_TIMEOUT_MS),
      headers: sidecarHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Asegura que el servicio esté despierto. Devuelve el resultado del
 * governor o null si ningún governor responde (degradación honesta:
 * el caller sigue como antes del power governor).
 *
 * Orden: slot activo primero (es el que conoce el flip blue-green),
 * standby :8084 como respaldo — ambos corren el mismo `power.rs`.
 * Antes de pagar el timeout completo de wake (35s) se sondea /health:
 * un slot colgado se descarta en ~1.5s y se prueba el siguiente.
 */
export async function powerEnsure(service: string): Promise<PowerEnsureResult | null> {
  if (Date.now() < governorCircuitOpenUntil) return null;
  let anyAlive = false;
  for (const base of governorCandidates()) {
    if (Date.now() < (governorDeadUntil.get(base) ?? 0)) continue;
    if (!(await governorAlive(base))) {
      governorDeadUntil.set(base, Date.now() + GOVERNOR_DEAD_TTL_MS);
      continue;
    }
    anyAlive = true;
    try {
      const res = await fetch(`${base}/api/v1/power/ensure`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...sidecarHeaders() },
        body: JSON.stringify({ service }),
        signal: AbortSignal.timeout(POWER_TIMEOUT_MS),
      });
      if (res.ok) {
        governorDeadUntil.delete(base);
        return (await res.json()) as PowerEnsureResult;
      }
      governorDeadUntil.set(base, Date.now() + GOVERNOR_DEAD_TTL_MS);
    } catch {
      governorDeadUntil.set(base, Date.now() + GOVERNOR_DEAD_TTL_MS);
      // governor vivo pero ensure falló — probar el siguiente candidato
    }
  }
  if (!anyAlive) governorCircuitOpenUntil = Date.now() + GOVERNOR_CIRCUIT_COOLDOWN_MS;
  return null;
}

/**
 * Observe puro: reporta el estado del servicio SIN wake-on-demand y
 * SIN registrar uso. Para sondas y loops de fondo — un probe no es
 * demanda (misma regla que `skipped_asleep` del smoke del sidecar).
 * Devuelve null si el governor no responde.
 */
export async function powerPeek(service: string): Promise<PowerEnsureResult | null> {
  try {
    const res = await fetch(`${GOVERNOR_URL()}/api/v1/power/ensure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...sidecarHeaders() },
      body: JSON.stringify({ service, observe: true }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as PowerEnsureResult;
  } catch {
    return null;
  }
}

/** Registra actividad observada sobre un servicio (fire-and-forget). */
export function powerTouch(service: string): void {
  fetch(`${GOVERNOR_URL()}/api/v1/power/touch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...sidecarHeaders() },
    body: JSON.stringify({ service }),
    signal: AbortSignal.timeout(3_000),
  }).catch(() => {});
}

/** touch por URL — para proxies que conocen el destino pero no el nombre. */
export function powerTouchUrl(url: string): void {
  const service = powerServiceForUrl(url);
  if (service) powerTouch(service);
}

/**
 * Ejecuta `fn` contra un servicio gobernable con wake-on-demand:
 * 1. `ensure` previo (despierta si está asleep en modo `on`).
 * 2. Si `fn` falla por error de conexión y el ensure no había despertado,
 *    un segundo ensure + retry (cubre la carrera "ensure dijo active
 *    pero el proceso está reiniciando").
 *
 * `isConnectError` permite inyectar el detector de axios/fetch; por
 * defecto detecta ECONNREFUSED/ECONNRESET/timeout de socket.
 */
export async function withPowerWake<T>(
  url: string,
  fn: () => Promise<T>,
  isConnectError?: (err: unknown) => boolean
): Promise<T> {
  const service = powerServiceForUrl(url);
  if (service) await powerEnsure(service);
  try {
    return await fn();
  } catch (err) {
    const connect =
      isConnectError?.(err) ??
      (err instanceof Error &&
        /ECONNREFUSED|ECONNRESET|EPIPE|socket hang up|network|timeout/i.test(err.message));
    if (service && connect) {
      const retry = await powerEnsure(service);
      if (retry?.ok || retry?.state === 'active' || retry?.woke) {
        return await fn();
      }
    }
    throw err;
  }
}
