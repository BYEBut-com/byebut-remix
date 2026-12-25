#!/usr/bin/env node
/**
 * Cron runner for env-signals pipeline.
 * Calls local Express :3102 /api/v1/env-signals/run with a bounded batch.
 */
import 'dotenv/config';
import { signedFetch } from '../lib/sidecar-sign.mjs';

const API_URL = process.env.BYEBUT_API_URL || 'http://127.0.0.1:3102';
const ADMIN_KEY = process.env.SIDECAR_API_KEY || process.env.ADMIN_API_KEY || '';

async function main() {
  const headers = { 'Content-Type': 'application/json' };
  if (ADMIN_KEY) headers['x-sidecar-key'] = ADMIN_KEY;

  const res = await signedFetch(`${API_URL}/api/v1/env-signals/run`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ limit: 10, extract: true }),
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  console.log(`[env-signals] status=${res.status} body=${text.slice(0, 300)}`);
  if (!res.ok) process.exit(1);
}

main().catch((err) => {
  console.error('[env-signals] error:', err?.message || err);
  process.exit(1);
});
