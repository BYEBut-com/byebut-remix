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
