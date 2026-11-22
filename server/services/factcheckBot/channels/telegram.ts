/**
 * Canal Telegram vía Bot API.
 *
 * Webhook: POST JSON {update_id, message:{from, chat, text, caption, photo...}}
 * Auth: header X-Telegram-Bot-Api-Secret-Token === TELEGRAM_WEBHOOK_SECRET.
 * Respuesta: POST api.telegram.org/bot<token>/sendMessage.
 *
 * Envs: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET.
 * Setup del webhook: server/scripts/setupTelegramWebhook.ts.
 */

import axios from 'axios';
import { logger } from '../../logger.js';
import type { BotChannel, ChannelAdapter, NormalizedMessage } from '../types.js';

const CHANNEL: BotChannel = 'telegram';
const API = 'https://api.telegram.org';

interface TgPhotoSize {
  file_id: string;
  width: number;
  height: number;
}

interface TgMessage {
  message_id: number;
  from?: { id: number; username?: string; first_name?: string };
  chat?: { id: number };
  text?: string;
  caption?: string;
  photo?: TgPhotoSize[];
}

interface TgUpdate {
  update_id: number;
  message?: TgMessage;
}

function token(): string {
  return process.env.TELEGRAM_BOT_TOKEN || '';
}

function webhookSecret(): string {
  return process.env.TELEGRAM_WEBHOOK_SECRET || '';
}

export function telegramEnabled(): boolean {
  return Boolean(token() && webhookSecret());
}

function verify(req: unknown): boolean {
  const secret = webhookSecret();
  if (!secret) return false;
  const r = req as { headers?: Record<string, unknown> };
  const header = r?.headers?.['x-telegram-bot-api-secret-token'];
  return header === secret;
}

function match(req: unknown): boolean {
  const r = req as { body?: TgUpdate };
  return Boolean(r?.body?.message);
}

/** Telegram photos: nos quedamos con la más grande (última del array). */
async function photoFileUrl(sizes: TgPhotoSize[]): Promise<string | undefined> {
  const largest = sizes[sizes.length - 1];
  if (!largest) return undefined;
  try {
    const { data } = await axios.get<{ ok: boolean; result?: { file_path?: string } }>(
      `${API}/bot${token()}/getFile?file_id=${encodeURIComponent(largest.file_id)}`,
      { timeout: 10000 }
    );
    const path = data.result?.file_path;
    return path ? `${API}/file/bot${token()}/${path}` : undefined;
  } catch (err) {
    logger.warn('[FactCheckBot/Telegram] getFile failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    return undefined;
  }
}

async function normalize(req: unknown): Promise<NormalizedMessage | null> {
  const r = req as { body?: TgUpdate };
  const msg = r?.body?.message;
  if (!msg) return null;

  const senderId = msg.from?.id ?? msg.chat?.id;
  if (senderId == null) return null;

  const out: NormalizedMessage = {
    channel: CHANNEL,
    senderId: String(senderId),
    text: (msg.text || '').trim(),
    caption: msg.caption?.trim() || undefined,
  };

  if (msg.photo?.length) {
    out.mediaKind = 'image';
    out.mediaUrl = await photoFileUrl(msg.photo);
  }
  return out;
}

async function sendMessageApi(
  chatId: string,
  text: string,
  parseMode?: 'Markdown'
): Promise<void> {
  const t = token();
  if (!t) throw new Error('TELEGRAM_BOT_TOKEN no configurado');
  try {
    await axios.post(
      `${API}/bot${t}/sendMessage`,
      { chat_id: chatId, text, ...(parseMode ? { parse_mode: parseMode } : {}) },
      { timeout: 15000 }
    );
  } catch (err) {
    // Markdown legacy falla con chars especiales → reintentar plano
    if (parseMode) {
      await axios.post(
        `${API}/bot${t}/sendMessage`,
        { chat_id: chatId, text },
        { timeout: 15000 }
      );
      return;
    }
    throw err;
  }
}

async function send(to: string, text: string): Promise<void> {
  // *bold* es markdown de Telegram; si falla por chars especiales, plano.
  await sendMessageApi(to, text, 'Markdown');
}

export const telegramChannel: ChannelAdapter = {
  name: CHANNEL,
  verify,
  match,
  normalize,
  send,
};
