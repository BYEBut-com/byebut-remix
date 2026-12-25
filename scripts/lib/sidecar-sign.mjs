/**
 * sidecar-sign.mjs — firma HMAC para scripts .mjs fuera del proceso API.
 *
 * El API (server/services/sidecarAuth.ts) auto-firma fetch/axios dentro de
 * su proceso. Los scripts CLI (swarm, keep-honest, debates, benchmarks)
 * corren en otro proceso y necesitan firmar a mano. Este helper hace lo
 * mismo: si el request lleva `x-sidecar-key`, agrega `x-sidecar-ts` +
 * `x-sidecar-sig` (HMAC-SHA256 de SIDECAR_API_KEY sobre "METHOD\nPATH\nTS").
 *
 * Uso:
 *   import { signedFetch } from '../lib/sidecar-sign.mjs';
 *   const res = await signedFetch(url, { method: 'POST', headers, body });
 *
 * PATH = pathname sin query ni host (lo que ve req.path() del guard).
 * Sin SIDECAR_API_KEY es no-op (mismo comportamiento que los sidecars).
 */

import { createHmac } from 'node:crypto';

function pathOf(input) {
  const raw = typeof input === 'string' ? input : input?.url;
  try {
    return new URL(raw).pathname;
  } catch {
    // URL relativa: pathname = todo menos query string.
    return String(raw ?? '/').split('?')[0] || '/';
  }
}

function hasSidecarKey(headers) {
  if (!headers) return false;
  const h = headers instanceof Headers ? headers : new Headers(headers);
  return h.has('x-sidecar-key');
}

/**
 * Wrapper de fetch: delega al fetch global y firma los requests que
 * ya lleven `x-sidecar-key`. El resto pasa intacto.
 */
export async function signedFetch(input, init = {}) {
  const headers = new Headers(init.headers ?? (typeof input === 'object' && input?.headers) ?? {});
  const key = process.env.SIDECAR_API_KEY;
  if (!key || !hasSidecarKey(headers)) {
    return fetch(input, { ...init, headers });
  }
  const method = (init.method ?? (typeof input === 'object' ? input?.method : undefined) ?? 'GET').toUpperCase();
  const ts = String(Math.floor(Date.now() / 1000));
  const path = pathOf(input);
  const sig = createHmac('sha256', key).update(`${method}\n${path}\n${ts}`).digest('hex');
  headers.set('x-sidecar-ts', ts);
  headers.set('x-sidecar-sig', sig);
  return fetch(input, { ...init, headers });
}

/**
 * Firma a bajo nivel para clientes que NO son fetch (node:http.request,
 * etc.). Devuelve { 'x-sidecar-ts', 'x-sidecar-sig' } o {} si no hay
 * SIDECAR_API_KEY. Mergear sobre headers que ya incluyan x-sidecar-key.
 *
 *   const opts = { hostname, path, method, headers: { 'x-sidecar-key': k } };
 *   Object.assign(opts.headers, sidecarSignatureHeaders('GET', opts.path));
 */
export function sidecarSignatureHeaders(method, urlOrPath, key = process.env.SIDECAR_API_KEY) {
  if (!key) return {};
  const ts = String(Math.floor(Date.now() / 1000));
  const path = pathOf(urlOrPath);
  const sig = createHmac('sha256', key)
    .update(`${String(method).toUpperCase()}\n${path}\n${ts}`)
    .digest('hex');
  return { 'x-sidecar-ts': ts, 'x-sidecar-sig': sig };
}
