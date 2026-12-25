#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { signedFetch } from '../lib/sidecar-sign.mjs';

const ROOT = process.cwd();
process.loadEnvFile?.('.env');
const MONOLITH = (process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');
const KEY = process.env.SIDECAR_API_KEY || '';

async function getJson(route) {
  const response = await signedFetch(`${MONOLITH}${route}`, {
    headers: KEY ? { 'x-sidecar-key': KEY } : {},
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${route} HTTP ${response.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

const status = await getJson('/api/v1/cohesion/status');
const report = {
  generated_at: new Date().toISOString(),
  source: `${MONOLITH}/api/v1/cohesion/status`,
  status,
};
mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
const stamp = report.generated_at.replace(/[:.]/g, '-');
const out = path.join(ROOT, 'reports', `cohesion-sweep-${stamp}.md`);
const md = [
  '# Cohesion Sweep',
  '',
  `Generado: ${report.generated_at}`,
  '',
  '```json',
  JSON.stringify(status, null, 2),
  '```',
  '',
].join('\n');
writeFileSync(out, md);
console.log(out);
