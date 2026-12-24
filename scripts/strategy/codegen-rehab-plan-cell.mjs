#!/usr/bin/env node
// Rehab cell (CodeGenerationAgent x plan): dispatch N plan_step smoke tasks.
// Usage: node scripts/strategy/codegen-rehab-plan-cell.mjs [count] [--dry]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {}

const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const headers = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const count = parseInt(process.argv[2] || '1', 10);
const dry = process.argv.includes('--dry');
const offset = parseInt(process.argv.find(a => a.startsWith('--offset='))?.split('=')[1] || '0', 10);

const SNIPPETS = [
  'Exportá una función `clampScore(v:number,min:number,max:number):number` en TypeScript con JSDoc breve.',
  'Exportá una función `chunk<T>(arr:T[],size:number):T[][]` en TypeScript.',
  'Exportá una función `debounce<A extends unknown[]>(fn:(...a:A)=>void,ms:number):(...a:A)=>void` en TypeScript.',
  'Exportá una función `retry<T>(fn:()=>Promise<T>,attempts:number,delayMs:number):Promise<T>` en TypeScript.',
  'Exportá una función `median(nums:number[]):number` en TypeScript con manejo de lista vacía.',
  'Exportá una función `groupBy<T>(arr:T[],key:(x:T)=>string):Record<string,T[]>` en TypeScript.',
  'Exportá una función `sleep(ms:number):Promise<void>` en TypeScript.',
  'Exportá una función `parseCsvLine(line:string):string[]` en TypeScript que maneje comillas dobles.',
];

async function api(method, p, body) {
  const r = await fetch(`${BASE}${p}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { j = { raw: t }; }
  if (!r.ok) throw new Error(`HTTP ${r.status} ${p}: ${t.slice(0, 300)}`);
  return j;
}

async function poll(id, timeoutMs = 600_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const t = await api('GET', `/api/v1/subagents/tasks/${id}`);
    if (t.status === 'completed' || t.status === 'failed') return t;
    await new Promise(r => setTimeout(r, 3000));
  }
  throw new Error(`timeout task ${id}`);
}

const sequential = process.argv.includes('--seq');
const ids = [];
for (let i = 0; i < count; i++) {
  const n = offset + i + 1;
  const taskId = `smoke-rehab-plan-${Date.now()}-${n}`;
  const file = `reports/codegen-rehab-${n}.ts`;
  const body = {
    task_id: taskId,
    agent_name: 'CodeGenerationAgent',
    task_type: 'plan_step',
    background: true,
    parameters: {
      instruction: `${SNIPPETS[i % SNIPPETS.length]} Guardá el resultado en ${file}.`,
      allowed_files: [{ path: file, mode: 'Create' }],
      language: 'typescript',
      natural_language: 'es',
    },
  };
  if (dry) { console.log('DRY', JSON.stringify(body)); continue; }
  try {
    const r = await api('POST', '/api/v1/subagents/execute', body);
    const id = r.task_id || taskId;
    ids.push(id);
    console.log(`dispatched ${id}`);
    if (sequential) {
      const t = await poll(id);
      const resp = t.response || {};
      const err = resp.error || (resp.result && resp.result.error) || '';
      console.log(`${id} → ${t.status} success=${resp.success} ${String(err).slice(0, 160)}`);
    }
  } catch (e) {
    console.log(`dispatch ${taskId} FAILED: ${e.message}`);
  }
}

for (const id of sequential ? [] : ids) {
  try {
    const t = await poll(id);
    const resp = t.response || {};
    const err = resp.error || (resp.result && resp.result.error) || '';
    console.log(`${id} → ${t.status} success=${resp.success} ${String(err).slice(0, 160)}`);
  } catch (e) {
    console.log(`${id} → POLL FAIL ${e.message}`);
  }
}
