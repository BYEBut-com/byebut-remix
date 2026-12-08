#!/usr/bin/env node
// Monitor Nervio — wrapper CLI para estado de coordinación de writes.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const BASE_URL = process.env.BYEBUT_NERVIO_URL || process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080';
const SIDECAR_KEY = process.env.SIDECAR_API_KEY || '';

async function fetchNervio(endpoint) {
  const url = `${BASE_URL}/api/swarm/nervio${endpoint}`;
  const headers = { 'Content-Type': 'application/json' };
  if (SIDECAR_KEY) headers['X-Sidecar-Key'] = SIDECAR_KEY;

  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }
  return response.json();
}

async function status() {
  const [data, audit] = await Promise.all([
    fetchNervio('/handoff'),
    fetchNervio('/audit?limit=20'),
  ]);
  const handoff = data.handoff || data.detail?.handoff || {};
  const events = audit.events || [];
  const counts = events.reduce((summary, event) => {
    if (event.kind === 'write_intent') summary.writeIntents += 1;
    if (event.kind === 'implement') summary.implements += 1;
    if (event.kind === 'agent:handoff' || event.kind === 'custom:agent:handoff') summary.handoffs += 1;
    return summary;
  }, { writeIntents: 0, implements: 0, handoffs: 0 });
  console.log('=== Nervio Status ===');
  console.log(`Events procesados: ${data.detail?.total_events ?? 'N/A'}`);
  console.log(`Tasks abiertas: ${handoff.open_tasks ?? handoff.tasks_open ?? 'N/A'}`);
  console.log(`Último evento: ${handoff.last_event_ts ?? 'N/A'} (${handoff.last_kind ?? 'tipo desconocido'})`);
  console.log(`Actividad reciente (${events.length} eventos): intents=${counts.writeIntents}, implements=${counts.implements}, handoffs=${counts.handoffs}`);
  console.log(`Estado: ${handoff.status ?? data.status ?? 'N/A'}; kill switch=${handoff.kill_halted ? 'activo' : 'libre'}`);
}

async function events(args) {
  const limit = args.find((a) => a.startsWith('--limit'))?.split('=')[1] || '20';
  const agent = args.find((a) => a.startsWith('--agent'))?.split('=')[1] || null;
  try {
    let endpoint = `/audit?limit=${limit}`;
    if (agent) endpoint += `&agent_filter=${agent}`;
    const data = await fetchNervio(endpoint);
    const events = data.events || [];
    console.log(`=== Últimos ${events.length} eventos (audit) ===`);
    events.forEach((e) => {
      const ts = e.ts ? e.ts.slice(0, 19) : 'N/A';
      const kind = e.kind || 'N/A';
      const from = e.from || 'N/A';
      const note = e.note ? e.note.slice(0, 50) + (e.note.length > 50 ? '...' : '') : '';
      console.log(`[${ts}] ${from} | ${kind} | ${note}`);
    });
  } catch (error) {
    console.error(`Error: ${error.message}`);
  }
}

async function commitments() {
  try {
    // No hay endpoint directo de commitments, inferimos de audit
    const data = await fetchNervio('/audit?limit=50&agent_filter=swarm');
    const events = data.events || [];
    const writeIntents = events.filter((e) => e.kind === 'write_intent');
    const implementEvents = events.filter((e) => e.kind === 'implement');

    // Task IDs que tienen write_intent pero no implement reciente
    const pendingTasks = new Set();
    writeIntents.forEach((e) => {
      if (e.task) pendingTasks.add(e.task);
    });
    implementEvents.forEach((e) => {
      if (e.task) pendingTasks.delete(e.task);
    });

    console.log(`=== Write intents sin implement (aprox.) ===`);
    if (pendingTasks.size === 0) {
      console.log('✓ Ningún write_intent pendiente');
      return;
    }
    pendingTasks.forEach((task) => {
      const intent = writeIntents.find((e) => e.task === task);
      const ts = intent?.ts?.slice(0, 19) || 'N/A';
      const paths = intent?.paths?.join(', ') || 'none';
      console.log(`- Task ${task} desde ${ts}`);
      console.log(`  Paths: ${paths}`);
    });
  } catch (error) {
    console.error(`Error: ${error.message}`);
  }
}

async function handoff() {
  try {
    const data = await fetchNervio('/handoff');
    console.log('=== Handoff Status ===');
    console.log(`Events: ${data.handoff?.events ?? 'N/A'}`);
    console.log(`Tasks open: ${data.handoff?.tasks_open ?? 'N/A'}`);
    console.log(`Last event: ${data.handoff?.last_event_ts ?? 'N/A'}`);
    console.log(`Detail: ${data.detail ?? 'N/A'}`);
  } catch (error) {
    console.error(`Error: ${error.message}`);
  }
}

async function pulse() {
  try {
    const data = await fetchNervio('/metrics');
    console.log('=== Nervio Metrics ===');
    console.log(`Velocidad (events/hour): ${JSON.stringify(data.velocity ?? 'N/A')}`);
    console.log(`Efectividad (admit/reject): ${JSON.stringify(data.effectiveness ?? 'N/A')}`);
    console.log(`Eficiencia (rework): ${JSON.stringify(data.efficiency ?? 'N/A')}`);
    console.log(`Cobertura gate: ${JSON.stringify(data.gate_coverage ?? 'N/A')}`);
  } catch (error) {
    console.error(`Error: ${error.message}`);
  }
}

function showHelp() {
  console.log('Uso: node scripts/nervio/monitor-nervio.mjs <comando> [opciones]');
  console.log('');
  console.log('Comandos:');
  console.log('  status                   Estado general de Nervio (via /handoff)');
  console.log('  events [--limit=N]       Últimos eventos audit (default: 20)');
  console.log('  events --agent=A         Filtrar por agente (swarm, human, etc.)');
  console.log('  commitments              Write intents sin implement (inferido de audit)');
  console.log('  handoff                  Estado de handoff');
  console.log('  pulse                    Métricas agregadas (velocity, effectiveness, etc.)');
  console.log('');
  console.log('Env vars:');
  console.log('  BYEBUT_NERVIO_URL         URL del sidecar (default: http://127.0.0.1:8080)');
  console.log('  SIDECAR_API_KEY           API key para autenticación');
}

async function main() {
  const command = process.argv[2];
  const args = process.argv.slice(3);

  switch (command) {
    case 'status':
      await status();
      break;
    case 'events':
      await events(args);
      break;
    case 'commitments':
      await commitments();
      break;
    case 'handoff':
      await handoff();
      break;
    case 'pulse':
      await pulse();
      break;
    case '--help':
    case 'help':
    default:
      showHelp();
  }
}

// Ejecutar si es el entrypoint (sin comparación de paths en Windows)
if (import.meta.url.startsWith('file:')) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
