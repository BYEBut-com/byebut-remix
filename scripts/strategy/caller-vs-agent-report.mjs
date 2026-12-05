#!/usr/bin/env node
/**
 * caller-vs-agent-report.mjs
 *
 * Reporte por agente de qué % de fails son caller vs agente,
 * usando failure_kind (caller_error, agent_error, infra_error).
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

async function generateCallerVsAgentReport() {
  const contracts = await fetchContracts();
  const report = {};

  for (const contract of contracts) {
    const agentName = contract.agent_name;
    const stats = contract.stats;

    if (!stats || !stats.executions || stats.executions === 0) {
      report[agentName] = {
        total: 0,
        caller_error: 0,
        agent_error: 0,
        infra_error: 0,
        caller_pct: 0,
        agent_pct: 0,
        infra_pct: 0,
      };
      continue;
    }

    const total = stats.executions;
    const caller_error = stats.failure_kind?.caller_error || 0;
    const agent_error = stats.failure_kind?.agent_error || 0;
    const infra_error = stats.failure_kind?.infra_error || 0;

    report[agentName] = {
      total,
      caller_error,
      agent_error,
      infra_error,
      caller_pct: total > 0 ? (caller_error / total) * 100 : 0,
      agent_pct: total > 0 ? (agent_error / total) * 100 : 0,
      infra_pct: total > 0 ? (infra_error / total) * 100 : 0,
    };
  }

  const reportPath = join(ROOT, 'reports', 'caller-vs-agent-report.json');
  try {
    writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`[caller-vs-agent-report] Report saved to ${reportPath}`);
  } catch (e) {
    console.error(`[caller-vs-agent-report] Failed to save report: ${e.message}`);
  }

  return report;
}

// CLI interface
if (process.argv[2] === '--help') {
  console.log('Usage: node scripts/strategy/caller-vs-agent-report.mjs');
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateCallerVsAgentReport()
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      process.exit(0);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
