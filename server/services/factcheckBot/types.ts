/**
 * Tipos compartidos del bot de factcheck (WhatsApp/Telegram).
 *
 * El core es agnóstico de canal: cada canal normaliza su webhook a
 * NormalizedMessage y envía respuestas vía MessagingChannel.send.
 */

export type BotChannel = 'whatsapp' | 'telegram';

export interface NormalizedMessage {
  channel: BotChannel;
  /** Identificador crudo del remitente (teléfono E.164 o user id de Telegram). */
  senderId: string;
  /** Texto del mensaje (o caption si viene con media). */
  text: string;
  caption?: string;
  /** URL de media entrante — fase 2 (OCR no implementado aún). */
  mediaUrl?: string;
  mediaKind?: 'image' | 'video' | 'audio' | 'document';
}

export interface ChannelAdapter {
  name: BotChannel;
  /** Verificación de autenticidad del webhook (firma/secret). Default: true. */
  verify?(req: unknown): boolean;
  /** true si el request es un mensaje entrante válido de este canal. */
  match(req: unknown): boolean;
  /** Extrae el mensaje normalizado; null si no hay nada que procesar. */
  normalize(
    req: unknown
  ): NormalizedMessage | null | Promise<NormalizedMessage | null>;
  /** Envía una respuesta de texto al remitente. */
  send(to: string, text: string): Promise<void>;
}

export interface FactCheckClaim {
  claim: string;
  verdict: 'supported' | 'partially_supported' | 'contradicted' | 'insufficient_evidence' | string;
  confidence: number;
  evidence?: Array<{ source?: string; url?: string; snippet?: string }>;
  notes?: string[];
}

export interface FactCheckReport {
  status: string;
  claims_found?: number;
  claims_checked?: number;
  country?: string;
  mode?: string;
  claims?: FactCheckClaim[];
  checked_at?: string;
  error?: string;
}
