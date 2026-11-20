/**
 * WebSocket client para streaming de video en tiempo real
 * Conecta con Rust ws-server en ws://localhost:8085 (NEXT_PUBLIC_RUST_SIDECAR_WS_URL)
 *
 * Propiedades:
 * - Reconexión automática con backoff exponencial
 * - Manejo de mensajes de progreso y errores
 * - Zero-egress encryption (no procesa payloads, solo envelope)
 */

export interface StreamMessage {
  type: 'progress' | 'error' | 'complete';
  bytes?: number;
  total?: number;
  error?: string;
}

export class VideoStreamingClient {
  private ws: WebSocket | null = null;
  private url: string;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 2000;
  private messageHandlers: Map<string, (data: StreamMessage) => void> = new Map();

  constructor(baseUrl: string = 'ws://localhost:8085') {
    this.url = baseUrl;
  }

  /**
   * Conectar con el servidor de streaming
   * @param videoId - ID del video a streamear
   * @param onProgress - Callback para actualizaciones de progreso
   * @param onError - Callback para errores
   * @param onComplete - Callback cuando se completa
   */
  connect(
    videoId: string,
    onProgress: (bytes: number, total: number) => void,
    onError?: (error: string) => void,
    onComplete?: () => void
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const wsUrl = `${this.url}/api/v1/video/stream/${videoId}`;

        // Usa ws:// en desarrollo, wss:// en producción
        const protocol =
          typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss' : 'ws';
        const finalUrl = wsUrl.replace(/^wss?:\/\//, `${protocol}://`);

        this.ws = new WebSocket(finalUrl);

        this.ws.onopen = () => {
          console.log('✅ WebSocket conectado:', videoId);
          this.reconnectAttempts = 0;
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            const data: StreamMessage = JSON.parse(event.data);

            if (data.type === 'progress') {
              if (data.bytes !== undefined && data.total !== undefined) {
                onProgress(data.bytes, data.total);
              }
            } else if (data.type === 'complete') {
              onComplete?.();
              this.disconnect();
            } else if (data.type === 'error') {
              onError?.(data.error || 'Unknown error');
              this.disconnect();
            }
          } catch (err) {
            console.error('Error parsing WebSocket message:', err);
            onError?.(`Parse error: ${err instanceof Error ? err.message : 'unknown'}`);
          }
        };

        this.ws.onerror = (event) => {
          const error = 'WebSocket error';
          console.error(error, event);
          onError?.(error);
          reject(new Error(error));
        };

        this.ws.onclose = () => {
          this.attemptReconnect(videoId, onProgress, onError, onComplete);
        };
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Intentar reconectar con backoff exponencial
   * @private
   */
  private attemptReconnect(
    videoId: string,
    onProgress: (bytes: number, total: number) => void,
    onError?: (error: string) => void,
    onComplete?: () => void
  ) {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
      console.log(
        `Reconectando en ${delay}ms (intento ${this.reconnectAttempts}/${this.maxReconnectAttempts})`
      );

      setTimeout(() => {
        this.connect(videoId, onProgress, onError, onComplete).catch((err) => {
          console.error('Reconexión fallida:', err);
        });
      }, delay);
    } else {
      onError?.('Max reconnect attempts reached');
      console.error('Reconexión máxima alcanzada');
    }
  }

  /**
   * Desconectar del servidor
   */
  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.messageHandlers.clear();
  }

  /**
   * Enviar mensaje al servidor
   */
  send(data: Record<string, any>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(data));
      } catch (err) {
        console.error('Error sending WebSocket message:', err);
      }
    } else {
      console.warn('WebSocket not connected, cannot send message');
    }
  }

  /**
   * Verificar si está conectado
   */
  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /**
   * Obtener el estado actual de la conexión
   */
  getConnectionState(): 'CONNECTING' | 'OPEN' | 'CLOSING' | 'CLOSED' | 'DISCONNECTED' {
    if (!this.ws) return 'DISCONNECTED';
    switch (this.ws.readyState) {
      case WebSocket.CONNECTING:
        return 'CONNECTING';
      case WebSocket.OPEN:
        return 'OPEN';
      case WebSocket.CLOSING:
        return 'CLOSING';
      case WebSocket.CLOSED:
        return 'CLOSED';
      default:
        return 'DISCONNECTED';
    }
  }

  /**
   * Registrar un handler para mensajes de tipo específico
   */
  on(messageType: string, handler: (data: StreamMessage) => void) {
    this.messageHandlers.set(messageType, handler);
  }

  /**
   * Remover un handler registrado
   */
  off(messageType: string) {
    this.messageHandlers.delete(messageType);
  }
}

// Singleton export para uso global
export const streamingClient = new VideoStreamingClient();
