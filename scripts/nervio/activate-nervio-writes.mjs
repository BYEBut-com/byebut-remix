#!/usr/bin/env node
// Read-only snapshot of Nervio write coordination and recent activity.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLI = path.join(ROOT, 'target', 'debug', process.platform === 'win32' ? 'nervio.exe' : 'nervio');
const MANIFEST = path.join(ROOT, 'rust-sidecar', 'crates', 'nervio', 'Cargo.toml');

function runNervio(command) {
  const options = { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] };
  if (existsSync(CLI)) return execFileSync(CLI, [command], options);
  return execFileSync('cargo', ['run', '--quiet', '--manifest-path', MANIFEST, '--bin', 'nervio', '--', command], options);
}

function parseJson(output, label) {
  try {
    return JSON.parse(output);
  } catch (error) {
    throw new Error(`nervio ${label} devolvió JSON inválido: ${error.message}`);
  }
}

function eventKind(event) {
  if (typeof event.kind === 'string') return event.kind;
  if (event.kind && typeof event.kind === 'object') {
    const [kind, value] = Object.entries(event.kind)[0] || [];
    return kind === 'custom' ? value : kind;
  }
  return '';
}

const status = parseJson(runNervio('status'), 'status');
const commitments = parseJson(runNervio('commitments'), 'commitments');
const eventsPath = path.join(ROOT, '.nervio', 'events.jsonl');
const events = existsSync(eventsPath)
  ? readFileSync(eventsPath, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => {
    try { return JSON.parse(line); } catch { return null; }
  }).filter(Boolean)
  : [];
const gateValue = process.env.BYEBUT_NERVIO_GATE?.trim().toLowerCase();
const hookValue = process.env.BYEBUT_NERVIO_HOOK?.trim().toLowerCase();
const gateEnabled = !['off', '0', 'false', 'no'].includes(gateValue);
const hookEnabled = !['off', '0', 'false', 'no'].includes(hookValue);
const activeWrites = commitments.filter((commitment) =>
  commitment.state === 'open' && commitment.units?.includes('nervio:write-intent'));
const counts = events.reduce((summary, event) => {
  const kind = eventKind(event);
  if (kind === 'write_intent') summary.write_intents++;
  if (kind === 'agent:handoff') summary.handoffs++;
  return summary;
}, { write_intents: 0, handoffs: 0 });

const report = {
  coordination: {
    hook_enabled_in_this_process: hookEnabled,
    blocking_gate_enabled_in_this_process: gateEnabled,
    configuration_source: 'BYEBUT_NERVIO_* del proceso que ejecuta este script; puede diferir del sidecar autónomo',
    kill_halted: status.kill_halted,
  },
  nervio: {
    project: status.project,
    events: status.events,
    last_event: status.last_event,
    open_tasks: status.open_tasks,
    open_commitments: status.open_commitments,
    cells: status.cells,
  },
  writes: {
    admitted_intents_total: counts.write_intents,
    active_write_reservations: activeWrites.length,
    active_reservations: activeWrites.map(({ cell, task, paths }) => ({ cell, task, paths })),
  },
  handoffs: { recorded_total: counts.handoffs },
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log('Nervio — coordinación de escrituras');
  console.log(`hook=${hookEnabled ? 'on' : 'off'} gate=${gateEnabled ? 'blocking' : 'advisory'} kill=${status.kill_halted ? 'HALTED' : 'clear'}`);
  console.log(`eventos=${status.events} intents=${counts.write_intents} handoffs=${counts.handoffs}`);
  console.log(`reservas activas=${activeWrites.length} commitments=${status.open_commitments} tareas=${status.open_tasks}`);
  if (activeWrites.length) {
    for (const reservation of report.writes.active_reservations) {
      console.log(`- ${reservation.cell} task=${reservation.task} paths=${reservation.paths.join(', ')}`);
    }
  }
  console.log('Nota: la configuración mostrada corresponde al proceso de este script, no verifica el entorno del sidecar.');
}
