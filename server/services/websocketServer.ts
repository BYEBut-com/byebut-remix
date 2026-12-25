/**
 * WebSocket Server for Family Chat
 *
 * Real-time messaging for family chat (FASE 6)
 * Uses ws library for WebSocket server
 */

import { WebSocketServer, WebSocket } from 'ws';
import type { Server as HttpServer, IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { logger } from '../services/logger.js';
import { verifySupabaseToken } from './supabaseClient.js';
import { isRustWsProxyPath } from './rustWsProxy.js';
import { clientIp, inspectWsFrame, recordWsConnect, wsConnectAllowed } from './wsSecurity.js';

const WS_AUTH_TIMEOUT_MS = 10_000;
const DEFAULT_WS_PORT = 8082;

interface WebSocketMessage {
  type:
    | 'message'
    | 'typing'
    | 'read_receipt'
    | 'presence'
    | 'storage_migration'
    | 'metrics_update'
    | 'burnout_alert'
    | 'esg_update'
    | 'device_policy_update'
    | 'subscribe'
    | 'unsubscribe';
  conversation_id?: string;
  user_id?: string;
  organization_id?: string;
  data: any;
}

interface ClientInfo {
  userId: string;
  role?: string;
  conversationId?: string;
  organizationId?: string;
  ws: WebSocket;
  authenticated: boolean;
  authTimer: NodeJS.Timeout | null;
  topics: Set<string>;
}

class FamilyChatWebSocket {
  private wss: WebSocketServer;
  private clients: Map<string, ClientInfo> = new Map();
  private clientIdCounter = 0;
  private embedded = false;
  /** topic → clientIds suscriptos (ej. 'system.events'). */
  private topics: Map<string, Set<string>> = new Map();
  /** Topics que requieren rol admin/owner — telemetría interna. */
  private static readonly ADMIN_TOPICS = new Set(['system.events', 'system.logs']);

  /**
   * @param mode `number` → standalone server en ese puerto (legacy).
   *             `HttpServer` → embebido: comparte el puerto del API HTTP
   *             (single-port deploy; el upgrade se resuelve por path —
   *             `/rust-ws/*` queda reservado para el proxy al ws-server Rust).
   */
  constructor(mode: number | HttpServer = DEFAULT_WS_PORT) {
    if (typeof mode === 'number') {
      this.wss = new WebSocketServer({ port: mode });
    } else {
      this.embedded = true;
      this.wss = new WebSocketServer({ noServer: true });
      mode.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
        const pathname = (req.url || '').split('?')[0] ?? '/';
        // El proxy /rust-ws/* al ws-server Rust tiene prioridad; este
        // handler acepta cualquier otro path (contrato histórico).
        if (isRustWsProxyPath(pathname)) return;

        // Edge Aduana para WS: rate limit de connects por IP + registro
        // del connect en el traffic JSONL (antes invisible para el sensor).
        const ip = clientIp(req);
        if (!wsConnectAllowed(ip)) {
          logger.warn('WebSocket connect rate limit exceeded', { ip, path: pathname });
          socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
          socket.destroy();
          return;
        }
        recordWsConnect({ route: pathname || '/', upstream: 'express:ws' });

        this.wss.handleUpgrade(req, socket, head, (ws) => {
          this.wss.emit('connection', ws, req);
        });
      });
    }
    this.setupServer();
  }

  private setupServer() {
    this.wss.on('connection', (ws: WebSocket, req) => {
      const clientId = `client_${++this.clientIdCounter}`;

      const authTimer = setTimeout(() => {
        logger.warn('WebSocket auth timeout', { clientId });
        ws.close(1008, 'Authentication timeout');
      }, WS_AUTH_TIMEOUT_MS);

      // Initialize client placeholder — unauthenticated until JWT handshake
      this.clients.set(clientId, {
        userId: '',
        ws,
        authenticated: false,
        authTimer,
        topics: new Set(),
      });

      ws.on('message', (data: string) => {
        try {
          const client = this.clients.get(clientId);
          if (!client) return;

          // Scan Aduana del frame (audit): secretos/injection/traversal
          // quedan en security-findings JSONL → findingsAlerter alerta.
          inspectWsFrame({
            route: (req.url || '/').split('?')[0] || '/',
            upstream: 'express:ws',
            data,
          });

          const parsed = JSON.parse(data);

          // First message must be the auth handshake: { token, account_id? }
          if (!client.authenticated) {
            this.handleAuth(clientId, ws, parsed);
            return;
          }

          const message = parsed as WebSocketMessage;
          // Identity comes from the verified token, never from the client payload
          message.user_id = client.userId;
          this.handleMessage(clientId, message);
        } catch (error) {
          logger.error('WebSocket message parse error', { error, clientId });
        }
      });

      ws.on('close', () => {
        const client = this.clients.get(clientId);
        if (client?.authTimer) clearTimeout(client.authTimer);
        this.handleDisconnect(clientId);
      });

      ws.on('error', (error) => {
        logger.error('WebSocket error', { error, clientId });
      });

      logger.info('WebSocket client connected (pending auth)', { clientId });
    });

    this.wss.on('error', (error) => {
      logger.error('WebSocket server error', { error });
    });

    logger.info('WebSocket server started', {
      mode: this.embedded ? 'embedded' : 'standalone',
      port: this.embedded ? 'shared' : DEFAULT_WS_PORT,
    });
  }

  private async handleAuth(clientId: string, ws: WebSocket, payload: any) {
    const token = typeof payload?.token === 'string' ? payload.token : null;
    const fail = (reason: string) => {
      ws.send(JSON.stringify({ type: 'auth_error', message: reason }));
      ws.close(1008, 'Authentication failed');
    };

    if (!token) {
      fail('Missing token');
      return;
    }

    const user = await verifySupabaseToken(token);
    const client = this.clients.get(clientId);
    if (!client || !user) {
      fail('Invalid token');
      return;
    }

    if (client.authTimer) {
      clearTimeout(client.authTimer);
      client.authTimer = null;
    }
    client.authenticated = true;
    client.userId = user.id;
    client.role =
      (user.app_metadata as { role?: string } | undefined)?.role ??
      (user.user_metadata as { role?: string } | undefined)?.role;

    ws.send(JSON.stringify({ type: 'auth_ok', user_id: user.id }));
    logger.info('WebSocket client authenticated', { clientId, userId: user.id });
  }

  private handleMessage(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    if (!client || !client.authenticated) return;

    switch (message.type) {
      case 'message':
        this.handleNewMessage(clientId, message);
        break;
      case 'typing':
        this.handleTypingIndicator(clientId, message);
        break;
      case 'read_receipt':
        this.handleReadReceipt(clientId, message);
        break;
      case 'presence':
        this.handlePresence(clientId, message);
        break;
      case 'metrics_update':
        this.handleMetricsUpdate(clientId, message);
        break;
      case 'burnout_alert':
        this.handleBurnoutAlert(clientId, message);
        break;
      case 'esg_update':
        this.handleESGUpdate(clientId, message);
        break;
      case 'subscribe':
        this.handleSubscribe(clientId, message);
        break;
      case 'unsubscribe':
        this.handleUnsubscribe(clientId, message);
        break;
    }
  }

  private handleSubscribe(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    const topic = typeof message.data?.topic === 'string' ? message.data.topic : null;
    if (!client || !topic) return;

    if (FamilyChatWebSocket.ADMIN_TOPICS.has(topic)) {
      const role = (client.role ?? '').toLowerCase();
      if (!['admin', 'owner', 'super_admin'].includes(role)) {
        client.ws.send(
          JSON.stringify({ type: 'subscribe_error', topic, message: 'admin_required' })
        );
        return;
      }
    }

    if (!this.topics.has(topic)) this.topics.set(topic, new Set());
    this.topics.get(topic)!.add(clientId);
    client.topics.add(topic);
    client.ws.send(JSON.stringify({ type: 'subscribed', topic }));
    logger.info('WS topic subscribed', { clientId, topic });
  }

  private handleUnsubscribe(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    const topic = typeof message.data?.topic === 'string' ? message.data.topic : null;
    if (!client || !topic) return;
    this.topics.get(topic)?.delete(clientId);
    client.topics.delete(topic);
    client.ws.send(JSON.stringify({ type: 'unsubscribed', topic }));
  }

  /**
   * Broadcast a un topic suscripto (push server→cliente). Usado por el
   * systemEventBus para el event stream del observer en tiempo real.
   */
  public broadcastToTopic(topic: string, payload: unknown): number {
    const subs = this.topics.get(topic);
    if (!subs || subs.size === 0) return 0;
    const raw = JSON.stringify(payload);
    let sent = 0;
    subs.forEach((clientId) => {
      const client = this.clients.get(clientId);
      if (client && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(raw);
        sent++;
      }
    });
    return sent;
  }

  private handleNewMessage(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    if (!client || !message.conversation_id || !message.user_id) return;

    // Store client info
    client.conversationId = message.conversation_id;

    // Broadcast to all clients in the same conversation
    this.broadcastToConversation(
      message.conversation_id,
      {
        type: 'message',
        data: message.data,
        sender_id: client.userId,
        timestamp: new Date().toISOString(),
      },
      clientId
    );
  }

  private handleTypingIndicator(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    if (!client || !message.conversation_id) return;

    this.broadcastToConversation(
      message.conversation_id,
      {
        type: 'typing',
        user_id: message.user_id,
        is_typing: message.data.is_typing,
      },
      clientId
    );
  }

  private handleReadReceipt(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    if (!client || !message.conversation_id) return;

    this.broadcastToConversation(
      message.conversation_id,
      {
        type: 'read_receipt',
        user_id: message.user_id,
        message_id: message.data.message_id,
        read_at: new Date().toISOString(),
      },
      clientId
    );
  }

  private handlePresence(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.conversationId = message.conversation_id;

    // Broadcast presence to conversation
    if (message.conversation_id) {
      this.broadcastToConversation(
        message.conversation_id,
        {
          type: 'presence',
          user_id: message.user_id,
          status: message.data.status || 'online',
        },
        clientId
      );
    }
  }

  private broadcastToConversation(conversationId: string, data: any, excludeClientId?: string) {
    const message = JSON.stringify(data);

    this.clients.forEach((client, clientId) => {
      if (client.conversationId === conversationId && clientId !== excludeClientId) {
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(message);
        }
      }
    });
  }

  private handleMetricsUpdate(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    if (!client || !message.organization_id) return;

    // Register organization
    client.organizationId = message.organization_id;

    // Broadcast metrics update to all clients in the organization
    this.broadcastToOrganization(
      message.organization_id,
      {
        type: 'metrics_update',
        data: message.data,
        timestamp: new Date().toISOString(),
      },
      clientId
    );
  }

  private handleBurnoutAlert(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    if (!client || !message.organization_id) return;

    // Broadcast burnout alert to all clients in the organization
    this.broadcastToOrganization(message.organization_id, {
      type: 'burnout_alert',
      data: message.data,
      severity: message.data.severity || 'medium',
      timestamp: new Date().toISOString(),
    });
  }

  private handleESGUpdate(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    if (!client || !message.organization_id) return;

    // Broadcast ESG update to all clients in the organization
    this.broadcastToOrganization(message.organization_id, {
      type: 'esg_update',
      data: message.data,
      timestamp: new Date().toISOString(),
    });
  }

  private broadcastToOrganization(organizationId: string, data: any, excludeClientId?: string) {
    const message = JSON.stringify(data);

    this.clients.forEach((client, clientId) => {
      if (client.organizationId === organizationId && clientId !== excludeClientId) {
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(message);
        }
      }
    });
  }

  /**
   * Envía una señal o comando directamente a los sockets conectados de un usuario específico.
   * Retorna true si al menos un socket abierto recibió la señal.
   */
  public sendToUser(userId: string, payload: any): boolean {
    const message = JSON.stringify(payload);
    let sentCount = 0;

    this.clients.forEach((client) => {
      if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(message);
        sentCount++;
      }
    });

    logger.info(`[WebSocket] Envíada señal a usuario ${userId}: ${sentCount} sockets receptores.`);
    return sentCount > 0;
  }

  private handleDisconnect(clientId: string) {
    const client = this.clients.get(clientId);
    if (client) {
      // Broadcast user offline to conversation
      if (client.conversationId) {
        this.broadcastToConversation(client.conversationId, {
          type: 'presence',
          user_id: client.userId,
          status: 'offline',
        });
      }

      // Limpiar suscripciones a topics
      client.topics.forEach((topic) => this.topics.get(topic)?.delete(clientId));
      client.topics.clear();

      this.clients.delete(clientId);
      logger.info('WebSocket client disconnected', { clientId, userId: client.userId });
    }
  }

  public getClientsCount(): number {
    return this.clients.size;
  }

  public getConversationParticipants(conversationId: string): string[] {
    const participants: string[] = [];
    this.clients.forEach((client) => {
      if (client.conversationId === conversationId) {
        participants.push(client.userId);
      }
    });
    return [...new Set(participants)];
  }
}

// Singleton instance
let wsServer: FamilyChatWebSocket | null = null;

/**
 * Inicializa el WebSocket unificado.
 *
 * - Default: EMBEBIDO en el HTTP server de Express (`httpServer`) → mismo
 *   puerto público que la API REST. Requisito para deploy single-port
 *   (Vercel/Railway exponen un solo PORT).
 * - `WS_EMBED=off` o llamada sin `httpServer` → standalone en `WS_PORT`
 *   (default 8082), comportamiento legacy para dev local.
 */
export function initializeWebSocketServer(httpServer?: HttpServer): FamilyChatWebSocket {
  if (!wsServer) {
    const embed = process.env.WS_EMBED !== 'off' && httpServer != null;
    wsServer = embed
      ? new FamilyChatWebSocket(httpServer)
      : new FamilyChatWebSocket(Number(process.env.WS_PORT) || DEFAULT_WS_PORT);
  }
  return wsServer;
}

export function getWebSocketServer(): FamilyChatWebSocket | null {
  return wsServer;
}
