#!/usr/bin/env node
/**
 * smoke-probes-audit.mjs
 *
 * Smoke probes para TODOS los 53 agentes del registry.
 * Consulta /api/v1/subagents/contracts, itera todos los agentes,
 * ejecuta un task simple (health o version) para cada uno,
 * y reporta agentes sin stats al capability ledger.
 * Sin LLM, código puro determinista.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const AUTONOMOUS_URL = process.env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://127.0.0.1:8084';

async function fetchContracts() {
  const res = await fetch(`${AUTONOMOUS_URL}/api/v1/subagents/contracts`);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching contracts`);
  const data = await res.json();
  return data.contracts || [];
}

async function smokeProbeAgent(agentName) {
  try {
    const res = await fetch(`${AUTONOMOUS_URL}/api/v1/subagents/health`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent_name }),
    });
    if (!res.ok) return { success: false, error: `HTTP ${res.status}` };
    const data = await res.json();
    return { success: true, data };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function updateCapabilityLedger(agentStats) {
  const ledgerPath = join(ROOT, 'config', 'capabilities.seed.json');
  try {
    const ledger = JSON.parse(readFileSync(ledgerPath, 'utf-8'));
    const capability = ledger.capabilities?.find(c => c.id === 'agent-fleet');
    if (capability) {
      capability.evidence = agentStats;
      writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
    }
  } catch (e) {
    console.error(`[smoke-probes-audit] Failed to update ledger: ${e.message}`);
  }
}

export async function runSmokeProbes() {
  console.log('[smoke-probes-audit] Fetching agent contracts...');
  const contracts = await fetchContracts();
  console.log(`[smoke-probes-audit] Found ${contracts.length} agents`);

  const results = [];
  const agentsWithoutStats = [];

  for (const contract of contracts) {
    const agentName = contract.agent_name;
    console.log(`[smoke-probes-audit] Probing ${agentName}...`);

    const probe = await smokeProbeAgent(agentName);
    const hasStats = contract.stats && contract.stats.executions > 0;

    results.push({
      agent: agentName,
      probe_success: probe.success,
      has_stats: hasStats,
      stats: contract.stats,
    });

    if (!hasStats) {
      agentsWithoutStats.push(agentName);
    }
  }

  console.log(`[smoke-probes-audit] ${agentsWithoutStats.length} agents without stats:`, agentsWithoutStats);

  await updateCapabilityLedger({
    total_agents: contracts.length,
    agents_without_stats: agentsWithoutStats.length,
    agents_without_stats_list: agentsWithoutStats,
    timestamp: new Date().toISOString(),
  });

  return {
    total: contracts.length,
    without_stats: agentsWithoutStats.length,
    without_stats_list: agentsWithoutStats,
    results,
  };
}

// CLI interface
if (process.argv[2] === '--help') {
  console.log('Usage: node scripts/strategy/smoke-probes-audit.mjs');
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runSmokeProbes()
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(0);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
