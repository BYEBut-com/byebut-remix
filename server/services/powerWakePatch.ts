/**
 * Power wake patch — cobertura GLOBAL de wake-on-demand para Express.
 *
 * En vez de tocar los ~50 archivos que pegan directo a sidecars, se
 * interceptan las tres vías de salida HTTP del proceso:
 *
 * 1. `globalThis.fetch` — todos los callers fetch (routes, services).
 * 2. `axios.create()` — todo axios instance creado DESPUÉS de importar
 *    este módulo (va primero en index.ts). Cada instance hereda un
 *    request interceptor que hace `powerEnsure` del servicio destino.
 * 3. `axios.interceptors` de la instancia default — cubre
 *    `axios.get/post/...` top-level sin create().
 *
 * Reglas:
 * - Solo actúa sobre puertos gobernados (8080/8083/8087/8090/8091/8092/
 *   4040). Resto del tráfico (Supabase, Mercado Pago, etc.) pasa igual.
 * - NUNCA intercepta al propio governor (:8084) — si lo hiciera, el
 *   `powerEnsure` interno (que usa fetch) entraría en recursión infinita.
 * - Si el governor (:8084) está caído, `powerEnsure` devuelve null y
 *   todo sigue como antes del power governor (degradación honesta).
 * - En modo `monitor`/`off` del governor nada duerme realmente, así que
 *   el ensure extra es ~1-3ms de overhead por request a sidecar.
 *
 * NO cubre: axios instances creados antes de este import (ninguno —
 * index.ts lo importa primero) ni http.request crudo (no hay uso
 * directo en server/ salvo tests).
 */

import axios from 'axios';
import { powerEnsure, powerServiceForUrl } from './powerGovernor.js';

const GOVERNOR_SERVICE = 'rust-autonomous-sidecar';
/** Header que marca tráfico de fondo/sonda: observe, no wake ni touch. */
export const POWER_BG_HEADER = 'x-byebut-power-bg';

/** true si el request se declaró background (sonda, cron, health check). */
function isBackgroundRequest(headers: unknown): boolean {
  if (!headers) return false;
  const h = headers as Record<string, unknown> | Headers;
  if (typeof (h as Headers).get === 'function') {
    return Boolean((h as Headers).get(POWER_BG_HEADER));
  }
  const rec = h as Record<string, unknown>;
  return Object.keys(rec).some((k) => k.toLowerCase() === POWER_BG_HEADER && Boolean(rec[k]));
}

declare global {
  var __byebutPowerWakePatched: boolean | undefined;
}

function isConnectError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const cause = (err as { cause?: { code?: string } }).cause;
  const code = cause?.code ?? '';
  return /ECONNREFUSED|ECONNRESET|EPIPE|ETIMEDOUT|socket hang up|fetch failed|network/i.test(
    `${err.message} ${code}`
  );
}

/** ensure previo + un retry si el primer intento fue error de conexión. */
async function ensureAndMaybeRetry<T>(service: string, fn: () => Promise<T>): Promise<T> {
  await powerEnsure(service);
  try {
    return await fn();
  } catch (err) {
    if (isConnectError(err)) {
      await powerEnsure(service);
      return await fn();
    }
    throw err;
  }
}

function governedServiceForHttpUrl(url: string): string | null {
  const service = powerServiceForUrl(url);
  return service === GOVERNOR_SERVICE ? null : service;
}

if (!globalThis.__byebutPowerWakePatched) {
  globalThis.__byebutPowerWakePatched = true;

  // ── 1. fetch global ──────────────────────────────────────────────
  const origFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const service = governedServiceForHttpUrl(url);
    if (!service) return origFetch(input, init);
    // Tráfico de fondo declarado (x-byebut-power-bg): ni ensure ni touch —
    // una sonda no es demanda y no debe despertar al servicio.
    if (isBackgroundRequest(init?.headers)) return origFetch(input, init);
    return ensureAndMaybeRetry(service, () => origFetch(input, init));
  }) as typeof fetch;

  // ── 2. axios.create — intercepta instancias futuras ──────────────
  const origCreate = axios.create.bind(axios);
  const patchedCreate = ((config?: Parameters<typeof axios.create>[0]) => {
    const instance = origCreate(config);
    const base = typeof config?.baseURL === 'string' ? config.baseURL : undefined;
    const service = base ? governedServiceForHttpUrl(base) : null;
    if (service) {
      instance.interceptors.request.use(async (reqConfig) => {
        if (!isBackgroundRequest(reqConfig.headers)) await powerEnsure(service);
        return reqConfig;
      });
    }
    return instance;
  }) as typeof axios.create;
  axios.create = patchedCreate;

  // ── 3. axios default instance (axios.get/post top-level) ─────────
  axios.interceptors.request.use(async (config) => {
    const base =
      typeof config.baseURL === 'string'
        ? config.baseURL
        : typeof axios.defaults.baseURL === 'string'
          ? axios.defaults.baseURL
          : '';
    const absolute =
      typeof config.url === 'string' && /^https?:\/\//.test(config.url) ? config.url : '';
    const service = governedServiceForHttpUrl(absolute || base);
    if (service && !isBackgroundRequest(config.headers)) await powerEnsure(service);
    return config;
  });
}
