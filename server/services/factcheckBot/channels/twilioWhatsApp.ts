/**
 * Canal WhatsApp vía Twilio WhatsApp Business API.
 *
 * Webhook: POST form-urlencoded (Body, From, NumMedia, MediaUrlN...)
 * Firma: header X-Twilio-Signature validado con twilio.validateRequest.
 * Respuesta: client.messages.create al número del remitente.
 *
 * Envs: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM
 * (default `whatsapp:${TWILIO_FROM_NUMBER}`), BYEBUT_PUBLIC_URL para la URL
 * firmada (Twilio firma la URL completa configurada en el sandbox/console).
 */

import type { Request } from 'express';
import twilio from 'twilio';
import { logger } from '../../logger.js';
import type { BotChannel, ChannelAdapter, NormalizedMessage } from '../types.js';

const CHANNEL: BotChannel = 'whatsapp';

function creds() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID || '';
  const authToken = process.env.TWILIO_AUTH_TOKEN || '';
  const from =
    process.env.TWILIO_WHATSAPP_FROM ||
    `whatsapp:${process.env.TWILIO_FROM_NUMBER || ''}`;
  return { accountSid, authToken, from };
}

export function whatsappEnabled(): boolean {
  const { accountSid, authToken, from } = creds();
  return Boolean(accountSid && authToken && from !== 'whatsapp:');
}

/** URL que Twilio firmó — preferir env explícita (proxies/CDN cambian Host). */
function webhookUrl(req: Request): string {
  const configured =
    process.env.TWILIO_WEBHOOK_URL ||
    `${(process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com').replace(/\/+$/, '')}/api/v1/bots/whatsapp`;
  return configured;
}

function verifySignature(req: Request): boolean {
  const { authToken } = creds();
  const signature = String(req.headers['x-twilio-signature'] || '');
  if (!authToken || !signature) return false;
  try {
    return twilio.validateRequest(authToken, signature, webhookUrl(req), req.body as Record<string, unknown>);
  } catch (err) {
    logger.warn('[FactCheckBot/WhatsApp] signature validation error', {
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

function normalize(req: Request): NormalizedMessage | null {
  const body = req.body as Record<string, string | undefined>;
  const from = body.From;
  const text = (body.Body || '').trim();
  if (!from) return null;

  const numMedia = parseInt(body.NumMedia || '0', 10);
  const msg: NormalizedMessage = {
    channel: CHANNEL,
    senderId: from.replace(/^whatsapp:/, ''),
    text,
  };
  if (numMedia > 0) {
    msg.mediaKind = (body.MediaContentType0 || '').startsWith('image/')
      ? 'image'
      : 'document';
    msg.mediaUrl = body.MediaUrl0;
  }
  return msg;
}

async function send(to: string, text: string): Promise<void> {
  const { accountSid, authToken, from } = creds();
  if (!accountSid || !authToken || from === 'whatsapp:') {
    throw new Error('Twilio WhatsApp no configurado');
  }
  const client = twilio(accountSid, authToken);
  await client.messages.create({
    from,
    to: to.startsWith('whatsapp:') ? to : `whatsapp:${to}`,
    body: text,
  });
}

export const whatsappChannel: ChannelAdapter = {
  name: CHANNEL,
  match(req: unknown): boolean {
    const r = req as Request;
    return Boolean(r?.body && typeof r.body === 'object' && 'From' in r.body && 'Body' in r.body);
  },
  normalize(req: unknown): NormalizedMessage | null {
    return normalize(req as Request);
  },
  send,
  verify: verifySignature,
};
