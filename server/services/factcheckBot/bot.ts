/**
 * Orquestador del bot: mensaje normalizado → comando/cuota/factcheck → reply.
 * Lo llaman los webhooks de cada canal. Nunca tira: todo error se responde
 * al usuario con un mensaje amable y queda logueado.
 */

import { logger } from '../logger.js';
import { verifyText } from './factcheckClient.js';
import { resolveVerificationText } from './linkExtractor.js';
import { checkQuota, consumeQuota, hashSender } from './quota.js';
import { parseCommand } from './commands.js';
import {
  formatHelp,
  formatReport,
  formatUpsell,
  formatWelcome,
} from './formatter.js';
import { trackEvent } from './events.js';
import type { ChannelAdapter, NormalizedMessage } from './types.js';

const IMAGE_NOTICE =
  '🖼️ Por ahora solo puedo leer texto y links. Si el post es una imagen, ' +
  'copiá el texto del post y pegalo acá (o mandame el link de la nota). ' +
  'El análisis de imágenes llega pronto.';

export async function processMessage(
  channel: ChannelAdapter,
  msg: NormalizedMessage
): Promise<void> {
  const senderHash = hashSender(msg.channel, msg.senderId);
  trackEvent(msg.channel, senderHash, 'message');

  const text = (msg.text || msg.caption || '').trim();

  // 1. Comandos
  const parsed = text ? parseCommand(text) : null;
  if (parsed) {
    trackEvent(msg.channel, senderHash, 'command', { detail: parsed.cmd });
    const reply =
      parsed.cmd === 'start'
        ? formatWelcome()
        : parsed.cmd === 'help'
          ? formatHelp()
          : parsed.args
            ? await runVerification(channel, msg, senderHash, parsed.args)
            : formatHelp();
    if (reply) await safeSend(channel, msg.senderId, reply);
    return;
  }

  // 2. Media sin caption → aviso (OCR es fase 2)
  if (msg.mediaKind && !text) {
    await safeSend(channel, msg.senderId, IMAGE_NOTICE);
    return;
  }

  // 3. Texto/link vacío → ayuda
  if (!text) {
    await safeSend(channel, msg.senderId, formatWelcome());
    return;
  }

  await runVerification(channel, msg, senderHash, text);
}

async function runVerification(
  channel: ChannelAdapter,
  msg: NormalizedMessage,
  senderHash: string,
  text: string
): Promise<string | null> {
  // Cuota antes de gastar cómputo
  const quota = await checkQuota(msg.channel, senderHash);
  if (!quota.allowed) {
    trackEvent(msg.channel, senderHash, 'upsell', {
      detail: `limit ${quota.limit}`,
    });
    return formatUpsell(quota.used, quota.limit);
  }

  try {
    const resolved = await resolveVerificationText({
      text,
      caption: msg.caption,
    });
    const report = await verifyText(resolved.text);
    await consumeQuota(msg.channel, senderHash);

    trackEvent(msg.channel, senderHash, 'verify', {
      verdict: summarizeVerdicts(report),
      claim_count: report.claims?.length ?? 0,
    });
    return formatReport(report);
  } catch (err) {
    logger.error('[FactCheckBot] verification failed', {
      channel: msg.channel,
      error: err instanceof Error ? err.message : String(err),
    });
    trackEvent(msg.channel, senderHash, 'error', {
      detail: err instanceof Error ? err.message : String(err),
    });
    return (
      '⚠️ No pude completar la verificación ahora (el servicio está ocupado o tardando). ' +
      'Probá de nuevo en unos minutos.'
    );
  }
}

function summarizeVerdicts(report: { claims?: Array<{ verdict: string }> }): string {
  const counts: Record<string, number> = {};
  for (const c of report.claims ?? []) {
    counts[c.verdict] = (counts[c.verdict] ?? 0) + 1;
  }
  return Object.entries(counts)
    .map(([v, n]) => `${v}:${n}`)
    .join(',');
}

async function safeSend(
  channel: ChannelAdapter,
  to: string,
  text: string
): Promise<void> {
  try {
    await channel.send(to, text);
  } catch (err) {
    logger.error('[FactCheckBot] send failed', {
      channel: channel.name,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
