#!/usr/bin/env node
/**
 * Cron runner for env-signals pipeline.
 * Calls local Express :3102 /api/v1/env-signals/run with a bounded batch.
 */
import 'dotenv/config';
import { signedFetch } from '../lib/sidecar-sign.mjs';

const API_URL = process.env.BYEBUT_API_URL || 'http://127.0.0.1:3102';
const ADMIN_KEY = process.env.SIDECAR_API_KEY || process.env.ADMIN_API_KEY || '';

async function fetchWithRetry(url, init, attempts = 3) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await signedFetch(url, {
        ...init,
        signal: AbortSignal.timeout(60_000),
      });
      if (res.ok || (res.status < 500 && res.status !== 429) || i === attempts) {
        return res;
      }
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
      if (i === attempts) throw err;
    }
    const waitMs = 1000 * 2 ** (i - 1);
    console.warn(`[env-signals] intento ${i}/${attempts} falló (${lastErr?.message || lastErr}); reintentando en ${waitMs}ms`);
    await new Promise((r) => setTimeout(r, waitMs));
  }
  throw lastErr;
}

async function main() {
  const headers = { 'Content-Type': 'application/json' };
  if (ADMIN_KEY) headers['x-sidecar-key'] = ADMIN_KEY;

  const res = await fetchWithRetry(`${API_URL}/api/v1/env-signals/run`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ limit: 10, extract: true }),
  });
  const text = await res.text();
  console.log(`[env-signals] status=${res.status} body=${text.slice(0, 300)}`);
  if (!res.ok) process.exit(1);
}

main().catch((err) => {
  console.error('[env-signals] error:', err?.message || err);
  process.exit(1);
});
