/**
 * Resolución de URLs WebSocket para el frontend.
 *
 * Deploy single-port: el WS unificado vive EMBEBIDO en el mismo puerto que
 * la API Express (`server/services/websocketServer.ts`), y el ws-server Rust
 * (:8085) se alcanza vía proxy `/rust-ws/*` en ese mismo puerto
 * (`server/services/rustWsProxy.ts`).
 *
 * Orden de precedencia:
 *  1. `NEXT_PUBLIC_WS_URL` / `NEXT_PUBLIC_BACKEND_WS_URL` explícitas (override).
 *  2. `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_BACKEND_URL` absolutas → mismo
 *     host con scheme ws(s)://.
 *  3. Mismo origen que la página (window.location).
 *  4. Fallback local.
 */

function toWsBase(url: string): string {
  return url.replace(/^http/i, 'ws').replace(/\/+$/, '');
}

function apiHttpUrl(): string | undefined {
  const url = process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_BACKEND_URL;
  return url && /^https?:\/\//i.test(url) ? url : undefined;
}

function sameOriginWsBase(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}`;
}

/**
 * Base del WS unificado de Express (family chat, device_policy_update,
 * swarm_decision, sendToUser). Sin path — cada consumidor agrega el suyo.
 */
export function resolveApiWsBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_WS_URL || process.env.NEXT_PUBLIC_BACKEND_WS_URL;
  if (explicit) return explicit.replace(/\/+$/, '');

  const apiUrl = apiHttpUrl();
  if (apiUrl) return toWsBase(apiUrl);

  return sameOriginWsBase() || 'ws://localhost:3002';
}

/**
 * Endpoint completo (`.../ws`) del ws-server Rust (dashboard realtime por
 * cuenta: DeviceStatusUpdate, CarbonUpdate, ChallengeProgress, NFTPurchased).
 *
 * - `NEXT_PUBLIC_RUST_SIDECAR_WS_URL` seteada → acceso directo (dev local).
 * - Si no → proxy `/rust-ws` en el puerto de la API (prod single-port).
 */
export function resolveRustWsEndpoint(): string {
  const explicit = process.env.NEXT_PUBLIC_RUST_SIDECAR_WS_URL;
  if (explicit) return `${explicit.replace(/\/+$/, '')}/ws`;

  const apiUrl = apiHttpUrl();
  if (apiUrl) return `${toWsBase(apiUrl)}/rust-ws/ws`;

  const origin = sameOriginWsBase();
  if (origin) return `${origin}/rust-ws/ws`;

  return 'ws://localhost:8085/ws';
}
