/**
 * Config del bot de factcheck. Todo configurable por env; sin creds el bot
 * responde "no disponible" en vez de crashear.
 */

export const BOT_ENABLED = () => process.env.BYEBUT_FC_BOT_ENABLED === 'on';

export const SIDECAR_URL =
  process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

/** API key dedicada del sidecar para el bot (plan credits o key acotada). */
export const BOT_API_KEY = () => process.env.BYEBUT_FC_BOT_API_KEY || '';

/** Verificaciones gratis por remitente por día (UTC). */
export const FREE_DAILY = () => {
  const n = parseInt(process.env.BYEBUT_FC_BOT_FREE_DAILY || '5', 10);
  return Number.isFinite(n) && n > 0 ? n : 5;
};

/** Salt para hashear remitentes (nunca guardar teléfono/username plano). */
export const HASH_SALT = () =>
  process.env.BYEBUT_FC_BOT_HASH_SALT || 'byebut-fc-bot';

export const PUBLIC_URL = () =>
  (process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com').replace(/\/+$/, '');

/** Timeout del factcheck sidecar (mode fast puede tardar decenas de segundos). */
export const FACTCHECK_TIMEOUT_MS = () => {
  const n = parseInt(process.env.BYEBUT_FC_BOT_TIMEOUT_MS || '90000', 10);
  return Number.isFinite(n) && n > 0 ? n : 90000;
};
