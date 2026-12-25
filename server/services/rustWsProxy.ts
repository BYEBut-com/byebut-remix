/**
 * Reverse proxy WebSocket → rust-sidecar ws-server (:8085).
 *
 * El ws-server Rust (Axum) sirve el realtime del dashboard unificado:
 * `/ws` (auth por cuenta, broadcasts DeviceStatusUpdate/CarbonUpdate/etc.),
 * `/landing/ws` (métricas públicas) y `/broadcast` (POST interno — ese sigue
 * yendo server-to-server por routes/broadcast.ts, no pasa por acá).
 *
 * En deploy single-port (Vercel/Railway exponen un solo PORT) el frontend no
 * puede alcanzar :8085 directamente. Este proxy expone esos endpoints bajo
 * el prefijo `/rust-ws` en el MISMO puerto HTTP de Express:
 *
 *   wss://api.example.com/rust-ws/ws          → ws://127.0.0.1:8085/ws
 *   wss://api.example.com/rust-ws/landing/ws  → ws://127.0.0.1:8085/landing/ws
 *
 * La autenticación es por mensaje (primer frame `{token, account_id}`), así
 * que el pipe es transparente: no se inspeccionan ni reescriben frames.
 */

import type { Server as HttpServer, IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import { logger } from './logger.js';
import { clientIp, inspectWsFrame, recordWsConnect, wsConnectAllowed } from './wsSecurity.js';

export const RUST_WS_PROXY_PREFIX = '/rust-ws';

const handleUpgradeWss = new WebSocketServer({ noServer: true });

export function isRustWsProxyPath(pathname: string): boolean {
  return pathname === RUST_WS_PROXY_PREFIX || pathname.startsWith(RUST_WS_PROXY_PREFIX + '/');
}

function getUpstreamBase(): string {
  const base =
    process.env.RUST_WS_UPSTREAM_URL ||
    process.env.RUST_WS_URL ||
    (process.env.NODE_ENV === 'production' ? 'http://rust-ws:8085' : 'http://127.0.0.1:8085');
  return base.replace(/^http/, 'ws').replace(/\/+$/, '');
}

function proxyConnection(client: WebSocket, targetUrl: string, route: string): void {
  const upstream = new WebSocket(targetUrl);
  const pending: Array<() => void> = [];
  let upstreamOpen = false;
  let closed = false;

  // La conexión ya fue registrada en el upgrade handler (recordWsConnect).
  // Acá solo inspeccionamos frames client→upstream: la Aduana escanea
  // payloads WS con las mismas reglas que el body HTTP (audit mode).
  const scanClientFrame = (data: WebSocket.RawData, isBinary: boolean) => {
    if (isBinary) return;
    inspectWsFrame({ route, upstream: 'ws:8085', data });
  };

  const closeBoth = (code = 1011, reason = 'proxy error') => {
    if (closed) return;
    closed = true;
    try {
      client.close(code, reason);
    } catch {}
    try {
      upstream.close();
    } catch {}
  };

  client.on('message', (data: WebSocket.RawData, isBinary: boolean) => {
    scanClientFrame(data, isBinary);
    const send = () => {
      if (!closed && upstream.readyState === WebSocket.OPEN) {
        upstream.send(data, { binary: isBinary });
      }
    };
    if (upstreamOpen) send();
    else pending.push(send);
  });

  client.on('close', (code: number, reason: Buffer) => {
    closed = true;
    try {
      upstream.close(code === 1000 || code === 1001 ? code : 1000);
    } catch {}
  });

  client.on('error', () => closeBoth());

  upstream.on('open', () => {
    upstreamOpen = true;
    for (const fn of pending.splice(0)) fn();
  });

  upstream.on('message', (data: WebSocket.RawData, isBinary: boolean) => {
    if (!closed && client.readyState === WebSocket.OPEN) {
      client.send(data, { binary: isBinary });
    }
  });

  upstream.on('close', (code: number, reason: Buffer) => {
    if (!closed) {
      closed = true;
      try {
        client.close(code === 1000 || code === 1001 ? code : 1011, reason?.toString());
      } catch {}
    }
  });

  upstream.on('error', (err) => {
    logger.warn('[rust-ws-proxy] upstream error', { error: String(err), targetUrl });
    closeBoth();
  });
}

/**
 * Registra el handler de `upgrade` en el HTTP server de Express.
 * Solo intercepta paths bajo `/rust-ws`; el resto lo maneja el WS unificado
 * (websocketServer.ts) u otro listener.
 */
export function attachRustWsProxy(server: HttpServer): void {
  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const rawUrl = req.url || '/';
    const pathname = rawUrl.split('?')[0] ?? '/';
    if (!isRustWsProxyPath(pathname)) return;

    const ip = clientIp(req);
    if (!wsConnectAllowed(ip)) {
      logger.warn('[rust-ws-proxy] WS connect rate limit exceeded', { ip, path: pathname });
      socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    // /rust-ws/ws → /ws ; /rust-ws/landing/ws → /landing/ws
    const upstreamPath = pathname.slice(RUST_WS_PROXY_PREFIX.length) || '/';
    const search = rawUrl.includes('?') ? rawUrl.slice(rawUrl.indexOf('?')) : '';
    const targetUrl = `${getUpstreamBase()}${upstreamPath}${search}`;

    // Observabilidad: la conexión WS queda en el traffic JSONL de la
    // Aduana (method="WS") — antes era invisible para el sensor.
    recordWsConnect({ route: pathname, upstream: 'ws:8085' });

    handleUpgradeWss.handleUpgrade(req, socket, head, (client) => {
      proxyConnection(client, targetUrl, pathname);
    });
  });

  logger.info('[rust-ws-proxy] attached', { prefix: RUST_WS_PROXY_PREFIX });
}
