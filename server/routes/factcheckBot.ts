/**
 * FactCheck Bot — webhooks de WhatsApp (Twilio) y Telegram.
 *
 * POST /api/v1/bots/whatsapp   — webhook Twilio (form-urlencoded + firma)
 * POST /api/v1/bots/telegram   — webhook Telegram (JSON + secret token)
 * GET  /api/v1/bots/status     — health del bot
 *
 * Ambos webhooks responden 200 inmediato y procesan async: el factcheck
 * puede tardar decenas de segundos y los proveedores reintentan si no
 * respondemos rápido.
 *
 * Auth: NO JWT — la firma de Twilio / el secret token de Telegram son
 * la autenticación. Kill-switch: BYEBUT_FC_BOT_ENABLED=on.
 */

import { Router, Request, Response } from 'express';
import { logger } from '../services/logger.js';
import { BOT_ENABLED, BOT_API_KEY, PUBLIC_URL, SIDECAR_URL } from '../services/factcheckBot/config.js';
import { processMessage } from '../services/factcheckBot/bot.js';
import { whatsappChannel, whatsappEnabled } from '../services/factcheckBot/channels/twilioWhatsApp.js';
import { telegramChannel, telegramEnabled } from '../services/factcheckBot/channels/telegram.js';
import axios from 'axios';

const router = Router();

function botOn(): boolean {
  return BOT_ENABLED();
}

/**
 * Pipeline común: verify → match → normalize → 200 → process async.
 */
async function handleWebhook(
  req: Request,
  res: Response,
  channel: typeof whatsappChannel | typeof telegramChannel,
  enabled: boolean
): Promise<void> {
  if (!botOn()) {
    res.status(503).json({ error: 'BOT_DISABLED' });
    return;
  }
  if (!enabled) {
    res.status(503).json({ error: 'CHANNEL_NOT_CONFIGURED' });
    return;
  }
  if (channel.verify && !channel.verify(req)) {
    logger.warn('[FactCheckBot] webhook auth failed', { channel: channel.name });
    res.status(401).json({ error: 'INVALID_SIGNATURE' });
    return;
  }
  if (!channel.match(req)) {
    res.status(200).json({ status: 'ignored' });
    return;
  }

  res.status(200).json({ status: 'ok' });

  try {
    const msg = await channel.normalize(req);
    if (msg) {
      void processMessage(channel, msg).catch((err) =>
        logger.error('[FactCheckBot] processMessage crashed', {
          channel: channel.name,
          error: err instanceof Error ? err.message : String(err),
        })
      );
    }
  } catch (err) {
    logger.error('[FactCheckBot] normalize failed', {
      channel: channel.name,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

router.post('/whatsapp', (req: Request, res: Response) =>
  handleWebhook(req, res, whatsappChannel, whatsappEnabled())
);

router.post('/telegram', (req: Request, res: Response) =>
  handleWebhook(req, res, telegramChannel, telegramEnabled())
);

router.get('/status', async (_req: Request, res: Response) => {
  let factcheckReachable: boolean | null = null;
  try {
    await axios.get(`${SIDECAR_URL}/api/v1/factcheck/health`, { timeout: 5000 });
    factcheckReachable = true;
  } catch {
    factcheckReachable = false;
  }

  res.json({
    enabled: botOn(),
    public_url: PUBLIC_URL(),
    factcheck_sidecar: SIDECAR_URL,
    factcheck_reachable: factcheckReachable,
    bot_api_key_configured: Boolean(BOT_API_KEY()),
    channels: {
      whatsapp: { enabled: whatsappEnabled() },
      telegram: { enabled: telegramEnabled() },
    },
  });
});

export default router;
