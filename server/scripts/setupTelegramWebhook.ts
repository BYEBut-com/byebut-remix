/**
 * Setup del webhook de Telegram para el factcheck bot.
 *
 * Uso:
 *   TELEGRAM_BOT_TOKEN=... BYEBUT_PUBLIC_URL=https://byebut.com \
 *     npx tsx server/scripts/setupTelegramWebhook.ts
 *
 * Opcional: --delete para quitar el webhook.
 * Genera/imprime el secret token si TELEGRAM_WEBHOOK_SECRET no está seteado
 * (hay que configurarlo igual en el server).
 */

import crypto from 'crypto';

const API = 'https://api.telegram.org';
const token = process.env.TELEGRAM_BOT_TOKEN || '';
const publicUrl = (process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com').replace(/\/+$/, '');
const webhookUrl = `${publicUrl}/api/v1/bots/telegram`;
const deleteMode = process.argv.includes('--delete');

async function call(method: string, body: Record<string, unknown>) {
  const res = await fetch(`${API}/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function main() {
  if (!token) {
    console.error('Falta TELEGRAM_BOT_TOKEN (el que te da @BotFather).');
    process.exit(1);
  }

  if (deleteMode) {
    const r = await call('deleteWebhook', {});
    console.log('deleteWebhook:', JSON.stringify(r));
    return;
  }

  const secret =
    process.env.TELEGRAM_WEBHOOK_SECRET ||
    `fc-bot-${crypto.randomBytes(24).toString('hex')}`;

  const r = await call('setWebhook', {
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ['message'],
    drop_pending_updates: true,
  });

  console.log('setWebhook:', JSON.stringify(r, null, 2));
  console.log('\nConfigurá en el server (.env):');
  console.log(`  TELEGRAM_WEBHOOK_SECRET=${secret}`);
  console.log(`  BYEBUT_PUBLIC_URL=${publicUrl}`);
  console.log(`  BYEBUT_FC_BOT_ENABLED=on`);
  console.log(`  BYEBUT_FC_BOT_API_KEY=<key del factcheck sidecar>`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
