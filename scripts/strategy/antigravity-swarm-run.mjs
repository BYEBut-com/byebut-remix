#!/usr/bin/env node
/**
 * Runner para misión antigravity-estrategia + 4 strategic-query background
 * Carga .env, postea mission, espera completion, postea 4 queries standard, pollea todo, guarda reports.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { env } from 'process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '../..');
const ENV_PATH = resolve(ROOT, '.env');

// Cargar .env de forma simple (variable por variable)
function loadEnv() {
  if (!existsSync(ENV_PATH)) {
    console.error('❌ .env no encontrado en', ENV_PATH);
    process.exit(1);
  }
  const lines = readFileSync(ENV_PATH, 'utf-8').split('\n');
  lines.forEach(line => {
    const [key, ...valueParts] = line.split('=');
    if (key && !key.startsWith('#') && valueParts.length > 0) {
      env[key.trim()] = valueParts.join('=').trim();
    }
  });
}

loadEnv();

const AUTONOMOUS_URL = env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://127.0.0.1:8084';
const PREDICTION_URL = env.RUST_PREDICTION_URL || 'http://127.0.0.1:8087';
const SIDECAR_KEY = env.SIDECAR_API_KEY;

async function post(url, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (SIDECAR_KEY) headers['X-Sidecar-Key'] = SIDECAR_KEY;
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, body: text };
}

async function get(url) {
  const headers = { 'Content-Type': 'application/json' };
  if (SIDECAR_KEY) headers['X-Sidecar-Key'] = SIDECAR_KEY;
  const res = await fetch(url, { headers });
  const text = await res.text();
  return { ok: res.ok, status: res.status, body: text };
}

// Poll job hasta done (timeout 300s)
async function pollJob(jobId, baseResult) {
  const maxAttempts = 60; // 5s × 60 = 300s
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise(r => setTimeout(r, 5000));
    const res = await get(`${PREDICTION_URL}/api/v1/predictions/strategic-query/${jobId}`);
    if (!res.ok) {
      console.error(`❌ Poll ${jobId} status ${res.status}`);
      continue;
    }
    const data = JSON.parse(res.body);
    if (data.status === 'completed' || data.status === 'failed') {
      return data;
    }
  }
  return { ...baseResult, error: 'poll timeout' };
}

async function main() {
  console.log('🚀 Iniciando misión antigravity-estrategia...');

  // 1. POST mission (background)
  const missionRes = await post(
    `${AUTONOMOUS_URL}/api/v1/subagents/mission/antigravity-estrategia`,
    { background: true, plan_only: false }
  );
  if (!missionRes.ok) {
    console.error('❌ Mission post failed:', missionRes.status, missionRes.body);
    process.exit(1);
  }
  const missionData = JSON.parse(missionRes.body);
  const missionTaskId = missionData.task_id;
  console.log('✅ Mission task_id:', missionTaskId);

  // 2. Poll mission
  console.log('⏳ Polling mission...');
  await new Promise(r => setTimeout(r, 5000)); // 5s initial
  const missionDone = await pollJob(missionTaskId, missionData);
  writeFileSync(
    resolve(ROOT, 'reports/mission-antigravity-estrategia.json'),
    JSON.stringify(missionDone, null, 2)
  );
  console.log('✅ Mission completado → reports/mission-antigravity-estrategia.json');

  // 3. 4 strategic-query standard en background paralelo
  const queries = [
    {
      query: 'should byebut build a declarative agent workflow engine DAG over :8084 subagents with phases and parallel steps',
      domain: 'swarm',
      analysis_depth: 'standard',
    },
    {
      query: 'permission engine action(target) deny-ask-allow presets for byebut agent swarm security',
      domain: 'swarm',
      analysis_depth: 'standard',
    },
    {
      query: 'byebut pack versioned plugin marketplace for agent capabilities distribution',
      domain: 'business',
      analysis_depth: 'standard',
    },
    {
      query: 'browser subagent playwright visual QA for studio casino dashboards',
      domain: 'studio',
      analysis_depth: 'standard',
    },
  ];

  const jobs = [];
  for (const q of queries) {
    const res = await post(`${PREDICTION_URL}/api/v1/predictions/strategic-query`, {
      ...q,
      background: true,
    });
    if (!res.ok) {
      console.error('❌ Strategic query post failed:', res.status, res.body);
      continue;
    }
    const data = JSON.parse(res.body);
    if (data.job_id) {
      jobs.push({ job_id: data.job_id, query: q.query });
      console.log('✅ Query job_id:', data.job_id, '-', q.query.slice(0, 40));
    } else {
      console.error('❌ Query sin job_id:', q.query.slice(0, 40));
    }
  }

  // 4. Poll todos
  console.log('⏳ Polling strategic queries...');
  for (const job of jobs) {
    const result = await pollJob(job.job_id, {});
    writeFileSync(
      resolve(ROOT, `reports/strategic-antigravity-${job.job_id}.json`),
      JSON.stringify(result, null, 2)
    );
    console.log('✅ Query completado → reports/strategic-antigravity-${job.job_id}.json');
  }

  console.log('🏁 Listo. Revisar reports/ para consolidación manual.');
}

main().catch(err => {
  console.error('❌ Runner error:', err);
  process.exit(1);
});
