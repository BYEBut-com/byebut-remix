#!/usr/bin/env node
/**
 * loop.mjs — Loop completo Ground Truth delegando al swarm de ByeBut.
 *
 * 1. Dispara los agentes auditores en :8084 (vía /api/v1/subagents/execute)
 *    para refrescar los reportes que el engine consume (S3/S4/S5).
 * 2. Corre collect.mjs (sensores S1–S7 + valuación canónica).
 * 3. Dispara GuardianBriefingAgent para que el briefing diario incluya
 *    el estado fresco.
 *
 * Uso:
 *   node scripts/ground-truth/loop.mjs              # loop completo
 *   node scripts/ground-truth/loop.mjs --no-agents  # solo collect.mjs
 *   node scripts/ground-truth/loop.mjs --no-engine  # collect sin motor TS
 *
 * Requiere: rust-autonomous-sidecar vivo en :8084 y SIDECAR_API_KEY en .env
 * (si falta la key, los pasos de agentes se marcan skipped y sigue el collect).
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SIDEcar = process.env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://127.0.0.1:8084';
const NO_AGENTS = process.argv.includes('--no-agents');

function sidecarKey() {
  try {
    const env = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
    const m = env.match(/^SIDECAR_API_KEY=(.+)$/m);
    return m ? m[1].trim() : process.env.SIDECAR_API_KEY || null;
  } catch {
    return process.env.SIDECAR_API_KEY || null;
  }
}

// AgentCredential VC para el gate agent_vc de :8084 (scope subagents:execute).
function agentVc() {
  if (process.env.BYEBUT_AGENT_VC) return process.env.BYEBUT_AGENT_VC;
  try {
    const env = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
    const m = env.match(/^BYEBUT_AGENT_VC=(.+)$/m);
    return m ? m[1].trim() : null;
  } catch {
    return null;
  }
}

async function runAgent(name, key, vc, timeoutMs = 120_000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${SIDEcar}/api/v1/subagents/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sidecar-Key': key || '',
        ...(vc ? { 'x-agent-vc': vc } : {}),
      },
      body: JSON.stringify({ agent_name: name }),
      signal: ctrl.signal,
    });
    clearTimeout(t);
    const body = await res.json().catch(() => ({}));
    return { agent: name, ok: res.ok && body.success !== false, status: res.status };
  } catch (e) {
    clearTimeout(t);
    return { agent: name, ok: false, error: String(e.message || e).slice(0, 120) };
  }
}

async function main() {
  const key = sidecarKey();
  const vc = agentVc();
  const agents = ['WiringAuditAgent', 'EnvMeshAgent', 'DocFreshnessAgent'];
  const results = [];

  if (!NO_AGENTS) {
    if (!key) {
      console.log('⚠ sin SIDECAR_API_KEY — agentes skipped, solo collect');
    } else {
      // health check primero
      try {
        const h = await fetch(`${SIDEcar}/health`, { signal: AbortSignal.timeout(3000) });
        if (!h.ok) throw new Error(`health ${h.status}`);
      } catch (e) {
        console.log(`⚠ sidecar :8084 no responde (${e.message}) — agentes skipped`);
        results.push({ agent: 'sidecar-health', ok: false });
      }
      if (results.length === 0 || results[0].ok !== false) {
        for (const a of agents) {
          process.stdout.write(`→ ${a} ... `);
          const r = await runAgent(a, key, vc);
          results.push(r);
          console.log(r.ok ? 'ok' : `FAIL (${r.error || r.status})`);
        }
      }
    }
  }

  // wiring contract + gate (ratchet de deuda de conexiones — no bloquea el loop)
  console.log('\n→ wiring-contract build ...');
  try {
    execFileSync('node', [path.join(ROOT, 'scripts', 'wiring-contract', 'build-contract.mjs')], {
      cwd: ROOT, stdio: 'inherit', timeout: 120_000,
    });
    console.log('→ wiring-gate ...');
    execFileSync('node', [path.join(ROOT, 'scripts', 'wiring-contract', 'gate.mjs')], {
      cwd: ROOT, stdio: 'inherit', timeout: 60_000,
    });
  } catch (e) {
    console.log('wiring-contract/gate:', String(e.message || e).slice(0, 200));
  }

  // collect (hereda flags extra como --no-engine)
  const extra = process.argv.slice(2).filter((a) => a !== '--no-agents');
  console.log('\n→ ground-truth collect ...');
  try {
    execFileSync('node', [path.join(ROOT, 'scripts', 'ground-truth', 'collect.mjs'), ...extra], {
      cwd: ROOT, stdio: 'inherit', timeout: 420_000,
    });
  } catch (e) {
    console.error('collect falló:', e.message);
    process.exit(1);
  }

  // briefing refresh (best-effort, no bloquea)
  if (!NO_AGENTS && key) {
    process.stdout.write('→ GuardianBriefingAgent refresh ... ');
    const r = await runAgent('GuardianBriefingAgent', key, 60_000);
    console.log(r.ok ? 'ok' : `skipped (${r.error || r.status})`);
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nloop done — agentes: ${results.length - failed.length}/${results.length} ok`);
}

main().catch((e) => { console.error(e); process.exit(1); });
