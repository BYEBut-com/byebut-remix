#!/usr/bin/env node
/**
 * contract-check.mjs
 *
 * Helper determinista para validar env vars, field names y task_types
 * contra /api/v1/subagents/contracts antes de ejecutar.
 * Sin LLM, código puro determinista.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const AUTONOMOUS_URL = process.env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://127.0.0.1:8084';

function loadEnv() {
  try {
    const envContent = readFileSync(join(ROOT, '.env'), 'utf-8');
    const env = {};
    for (const line of envContent.split('\n')) {
      const [key, ...valueParts] = line.split('=');
      if (key && !key.startsWith('#') && valueParts.length > 0) {
        env[key.trim()] = valueParts.join('=').trim();
      }
    }
    return env;
  } catch {
    return {};
  }
}

async function fetchContracts() {
  const res = await fetch(`${AUTONOMOUS_URL}/api/v1/subagents/contracts`);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching contracts`);
  const data = await res.json();
  return data.contracts || [];
}

async function contractCheck(params) {
  const errors = [];
  const env = loadEnv();

  // 1. Check env vars
  const envVars = params.env_vars || [];
  for (const varName of envVars) {
    if (!env[varName]) {
      errors.push(`Env var ${varName} not defined in .env`);
    }
  }

  // 2. Check task_types against contracts
  const contracts = await fetchContracts();
  const validTaskTypes = new Set();
  for (const contract of contracts) {
    for (const taskType of contract.task_types || []) {
      validTaskTypes.add(taskType);
    }
  }

  const taskType = params.task_type;
  if (taskType && !validTaskTypes.has(taskType)) {
    errors.push(`Task type ${taskType} not found in contracts`);
  }

  // 3. Check agent_name against contracts
  const agentName = params.agent_name;
  if (agentName) {
    const agentExists = contracts.some(c => c.agent_name === agentName);
    if (!agentExists) {
      errors.push(`Agent ${agentName} not found in contracts`);
    }
  }

  // 4. Check field names against known schemas
  const knownSchemas = {
    capability_ledger: ['capabilities', 'id', 'name', 'score', 'evidence'],
    capability: ['id', 'name', 'type', 'agent', 'score'],
  };

  for (const [schemaName, fields] of Object.entries(knownSchemas)) {
    if (params[schemaName]) {
      for (const field of Object.keys(params[schemaName])) {
        if (!fields.includes(field)) {
          errors.push(`Field ${field} not in schema ${schemaName}`);
        }
      }
    }
  }

  return errors;
}

export async function runContractCheck(params) {
  const errors = await contractCheck(params);
  if (errors.length > 0) {
    console.error('[contract-check] Validation failed:');
    for (const error of errors) {
      console.error(`  - ${error}`);
    }
    return { success: false, errors };
  }
  console.log('[contract-check] Validation passed');
  return { success: true };
}

// CLI interface
if (process.argv[2] === '--help') {
  console.log('Usage: node scripts/strategy/contract-check.mjs <params.json>');
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const paramsPath = process.argv[2];
  if (!paramsPath) {
    console.error('Error: params.json path required');
    process.exit(1);
  }
  const params = JSON.parse(readFileSync(paramsPath, 'utf-8'));
  runContractCheck(params)
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.success ? 0 : 1);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
