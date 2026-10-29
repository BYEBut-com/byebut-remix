/**
 * Agent Learning WebSocket Handler - Handler WebSocket para comunicación real-time
 *
 * Este módulo implementa el handler WebSocket para comunicación bidireccional
 * en tiempo real con el código Rust (Fase 2).
 */

import WebSocket, { WebSocketServer } from 'ws';
import { IncomingMessage } from 'http';
import { invokeAgent } from './agent_learning';

/**
 * Configurar servidor WebSocket para aprendizaje del agente
 */
export function setupAgentLearningWebSocket(server: any) {
  const wss = new WebSocketServer({ server, path: '/agent-learn' });

  console.log('[AgentLearningWebSocket] WebSocket server initialized on /agent-learn');

  wss.on('connection', (ws: any, req: IncomingMessage) => {
    const clientIp = req.socket.remoteAddress;
    console.log(`[AgentLearningWebSocket] New connection from ${clientIp}`);

    ws.on('message', async (data: Buffer) => {
      try {
        const message = data.toString();

        console.log(`[AgentLearningWebSocket] Received message from ${clientIp}`);

        const request = JSON.parse(message);

        // Validar que sea un LearningRequest
        if (!request.request_id || !request.question || !request.domain) {
          ws.send(
            JSON.stringify({
              error: 'Invalid request: missing required fields (request_id, question, domain)',
            })
          );
          return;
        }

        const startTime = Date.now();

        // Invocar al agente
        const agentResponse = await invokeAgent({
          prompt: request.question,
          context: request.context,
          domain: request.domain,
          metadata: request.metadata,
        });

        const latency = Date.now() - startTime;

        const response = {
          request_id: request.request_id,
          answer: agentResponse.text,
          confidence: agentResponse.confidence,
          sources: agentResponse.sources,
          reasoning: agentResponse.reasoning,
          action_items: agentResponse.action_items,
          learned_at: new Date().toISOString(),
          modality_used: 'websocket',
          latency_ms: latency,
          metadata: request.metadata || {},
        };

        console.log(
          `[AgentLearningWebSocket] Request ${request.request_id} completed in ${latency}ms with confidence ${agentResponse.confidence}`
        );

        ws.send(JSON.stringify(response));
      } catch (error) {
        console.error('[AgentLearningWebSocket] Error processing message:', error);

        ws.send(
          JSON.stringify({
            error: error instanceof Error ? error.message : 'Unknown error',
          })
        );
      }
    });

    ws.on('close', () => {
      console.log(`[AgentLearningWebSocket] Connection closed from ${clientIp}`);
    });

    ws.on('error', (error: Error) => {
      console.error(`[AgentLearningWebSocket] WebSocket error from ${clientIp}:`, error);
    });

    // Enviar mensaje de bienvenida
    ws.send(
      JSON.stringify({
        type: 'connected',
        message: 'Connected to Agent Learning WebSocket',
        timestamp: new Date().toISOString(),
      })
    );
  });

  return wss;
}
