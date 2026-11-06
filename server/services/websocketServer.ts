/**
 * WebSocket Server for Family Chat
 *
 * Real-time messaging for family chat (FASE 6)
 * Uses ws library for WebSocket server
 */

import { WebSocketServer, WebSocket } from 'ws';
import { logger } from '../services/logger.js';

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
    | 'device_policy_update';
  conversation_id?: string;
  user_id?: string;
  organization_id?: string;
  data: any;
}

interface ClientInfo {
  userId: string;
  conversationId?: string;
  organizationId?: string;
  ws: WebSocket;
}

class FamilyChatWebSocket {
  private wss: WebSocketServer;
  private clients: Map<string, ClientInfo> = new Map();
  private clientIdCounter = 0;

  constructor(port: number = 8082) {
    this.wss = new WebSocketServer({ port });
    this.setupServer();
  }

  private setupServer() {
    this.wss.on('connection', (ws: WebSocket, req) => {
      const clientId = `client_${++this.clientIdCounter}`;

      // Initialize client placeholder
      this.clients.set(clientId, { userId: '', ws });

      ws.on('message', (data: string) => {
        try {
          const message: WebSocketMessage = JSON.parse(data);
          // Register user ID if provided
          if (message.user_id) {
            const existing = this.clients.get(clientId);
            if (existing) {
              existing.userId = message.user_id;
              if (message.conversation_id) existing.conversationId = message.conversation_id;
            }
          }
          this.handleMessage(clientId, message);
        } catch (error) {
          logger.error('WebSocket message parse error', { error, clientId });
        }
      });

      ws.on('close', () => {
        this.handleDisconnect(clientId);
      });

      ws.on('error', (error) => {
        logger.error('WebSocket error', { error, clientId });
      });

      logger.info('WebSocket client connected', { clientId });
    });

    this.wss.on('error', (error) => {
      logger.error('WebSocket server error', { error });
    });

    logger.info('WebSocket server started', { port: 8082 });
  }

  private handleMessage(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    if (!client) return;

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
    }
  }

  private handleNewMessage(clientId: string, message: WebSocketMessage) {
    const client = this.clients.get(clientId);
    if (!client || !message.conversation_id || !message.user_id) return;

    // Store client info
    this.clients.set(clientId, {
      userId: message.user_id,
      conversationId: message.conversation_id,
      ws: client.ws,
    });

    // Broadcast to all clients in the same conversation
    this.broadcastToConversation(
      message.conversation_id,
      {
        type: 'message',
        data: message.data,
        sender_id: message.user_id,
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
    if (!client || !message.user_id) return;

    this.clients.set(clientId, {
      userId: message.user_id,
      conversationId: message.conversation_id,
      ws: client.ws,
    });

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
    this.clients.set(clientId, {
      userId: client.userId,
      organizationId: message.organization_id,
      ws: client.ws,
    });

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

export function initializeWebSocketServer(): FamilyChatWebSocket {
  if (!wsServer) {
    wsServer = new FamilyChatWebSocket(8082);
  }
  return wsServer;
}

export function getWebSocketServer(): FamilyChatWebSocket | null {
  return wsServer;
}
