/**
 * Firma HMAC por request para el canal service-to-service (Gap: TOFU).
 *
 * Espejo TS de `rust-shared-modules/src/sidecar_auth.rs`:
 *   x-sidecar-sig = hex(HMAC-SHA256(SIDECAR_API_KEY, "METHOD\nPATH\nTS"))
 *   x-sidecar-ts  = unix seconds
 *
 * Los guards de los sidecars verifican la firma siempre que venga, y la
 * exigen cuando `SIDECAR_REQUIRE_HMAC=1` está seteado en el sidecar.
 * Sin la env, los requests legacy (solo `x-sidecar-key`) siguen pasando.
 */

import { createHmac } from 'crypto';
import axios from 'axios';

const SECRET = () => process.env.SIDECAR_API_KEY;

/** Extrae el path (sin query) de una URL absoluta o relativa. */
function pathOf(url: string | undefined): string {
  if (!url) return '/';
  try {
    // URL absoluta → pathname; relativa → separar query manualmente.
    if (/^https?:\/\//i.test(url)) return new URL(url).pathname;
    return url.split('?')[0] || '/';
  } catch {
    return url.split('?')[0] || '/';
  }
}

/**
 * Devuelve los headers de firma para un request a un sidecar.
 * `method` = verbo HTTP, `url` = path relativo o URL absoluta.
 * Sin SIDECAR_API_KEY configurada devuelve {} (mismo comportamiento
 * que el header estático: si no hay key, el guard es no-op).
 */
export function sidecarSignatureHeaders(
  method: string | undefined,
  url: string | undefined
): Record<string, string> {
  const key = SECRET();
  if (!key) return {};
  const ts = Math.floor(Date.now() / 1000).toString();
  const path = pathOf(url);
  const canonical = `${(method || 'GET').toUpperCase()}\n${path}\n${ts}`;
  const sig = createHmac('sha256', key).update(canonical).digest('hex');
  return { 'x-sidecar-ts': ts, 'x-sidecar-sig': sig };
}

/**
 * Headers completos para un caller service-to-service: la key estática
 * (compat con guards legacy) + ts + sig. Usar en vez de setear
 * `x-sidecar-key` a mano.
 */
export function signedSidecarHeaders(
  method: string | undefined,
  url: string | undefined
): Record<string, string> {
  const key = SECRET();
  if (!key) return {};
  return {
    'x-sidecar-key': key,
    ...sidecarSignatureHeaders(method, url),
  };
}

/**
 * Interceptor axios: firma automáticamente TODO request que ya lleve
 * `x-sidecar-key` (sea axios o config.headers pelado). Cubre los ~80
 * callers legacy sin tocar cada archivo — migración gradual honesta:
 * el guard del sidecar verifica la firma siempre que venga y la exige
 * solo con SIDECAR_REQUIRE_HMAC=1.
 *
 * Idempotente: si el caller ya firmó (x-sidecar-sig presente) no toca nada.
 */
let interceptorInstalled = false;

/** Extrae el valor de un header case-insensitive de Headers|object|array. */
function headerValue(headers: unknown, name: string): string | undefined {
  if (!headers) return undefined;
  if (headers instanceof Headers) return headers.get(name) ?? undefined;
  if (Array.isArray(headers)) {
    const hit = headers.find(([k]) => String(k).toLowerCase() === name);
    return hit ? String(hit[1]) : undefined;
  }
  if (typeof headers === 'object') {
    for (const [k, v] of Object.entries(headers as Record<string, unknown>)) {
      if (k.toLowerCase() === name && v) return String(v);
    }
  }
  return undefined;
}

/** fetch global wrapper: firma requests que ya lleven x-sidecar-key.
 *  Cubre los callers fetch() del proceso API sin tocarlos. */
function installFetchSigner(): void {
  const original = globalThis.fetch;
  if ((original as any).__sidecarSigned) return;
  const wrapped = async (input: any, init?: RequestInit): Promise<Response> => {
    try {
      const method = (init?.method || (input as Request)?.method || 'GET').toString();
      const url = typeof input === 'string' ? input : (input as Request)?.url;
      const headers = init?.headers ?? (input as Request)?.headers;
      const hasKey = !!headerValue(headers, 'x-sidecar-key');
      const alreadySigned = !!headerValue(headers, 'x-sidecar-sig');
      if (hasKey && !alreadySigned && SECRET()) {
        const sig = sidecarSignatureHeaders(method, url);
        const ts = sig['x-sidecar-ts'];
        const sg = sig['x-sidecar-sig'];
        if (ts && sg) {
          const merged = new Headers(headers as HeadersInit);
          merged.set('x-sidecar-ts', ts);
          merged.set('x-sidecar-sig', sg);
          init = { ...(init || {}), headers: merged };
        }
      }
    } catch {
      /* ante la duda, dejar pasar el request original */
    }
    return original(input, init);
  };
  (wrapped as any).__sidecarSigned = true;
  globalThis.fetch = wrapped as typeof fetch;
}

export function installSidecarAxiosInterceptor(): void {
  if (interceptorInstalled) return;
  interceptorInstalled = true;
  installFetchSigner();
  axios.interceptors.request.use((config) => {
    if (!config.headers) config.headers = {} as any;
    const headers = config.headers as unknown as Record<string, unknown>;
    const hasKey = Object.keys(headers).some(
      (h) => h.toLowerCase() === 'x-sidecar-key' && headers[h]
    );
    const alreadySigned = Object.keys(headers).some(
      (h) => h.toLowerCase() === 'x-sidecar-sig' && headers[h]
    );
    if (!hasKey || alreadySigned) return config;
    const method = (config.method || 'get').toString();
    // path que ve el guard: pathname del request completo (baseURL+url).
    const rawUrl = `${config.baseURL || ''}${config.url || ''}`;
    const sigHeaders = sidecarSignatureHeaders(method, rawUrl);
    for (const [k, v] of Object.entries(sigHeaders)) {
      // axiosHeaders puede ser AxiosHeaders — usar set si existe.
      const anyHeaders = headers as any;
      if (typeof anyHeaders.set === 'function') anyHeaders.set(k, v);
      else headers[k] = v;
    }
    return config;
  });
}
