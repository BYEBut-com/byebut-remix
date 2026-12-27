#!/usr/bin/env node

/**
 * Skill Sync Check — Verifica si las skills están desactualizadas contra el Swarm
 *
 * Uso: node scripts/skills/sync-check.mjs
 *
 * Salida: JSON con estado de cada skill y discrepancias detectadas
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Cargar .env si existe
try {
  const envPath = path.join(process.cwd(), '.env');
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf-8');
    envContent.split('\n').forEach((line) => {
      const [key, ...valueParts] = line.split('=');
      if (key && valueParts.length > 0 && !line.startsWith('#')) {
        const value = valueParts.join('=').trim();
        if (!process.env[key.trim()]) {
          process.env[key.trim()] = value;
        }
      }
    });
  }
} catch (e) {
  // Ignorar errores de carga de .env
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.join(__dirname, '..', '..');
const SKILLS_DIR = path.join(REPO_ROOT, '.agents', 'skills');

// Regex para extraer metadata del frontmatter YAML (soporta LF y CRLF)
const METADATA_REGEX = /^---\r?\n([\s\S]*?)\r?\n---/;

function parseSkillMetadata(content) {
  const match = content.match(METADATA_REGEX);
  if (!match) return null;

  const yamlContent = match[1];
  const metadata = {};

  yamlContent.split('\n').forEach((line) => {
    const [key, ...valueParts] = line.split(':');
    if (key && valueParts.length > 0) {
      const value = valueParts.join(':').trim();
      metadata[key.trim()] = value;
    }
  });

  return metadata;
}

function extractAgentsFromSkill(content) {
  // Solo extraer agentes si la skill tiene una tabla de agentes explícita
  // Buscar tabla que tenga "Primary Agent" o "Agent" en los headers
  const tableRegex = /\|.*?\|.*?\|.*?\|.*?\|/g;
  const agents = new Set();

  let match;
  while ((match = tableRegex.exec(content)) !== null) {
    const row = match[0];
    const cells = row.split('|').map(c => c.trim());

    // Saltar separadores (ej: |---|---|---|)
    if (cells.some(c => c.startsWith('---'))) continue;

    // Encontrar el índice de la columna "Primary Agent" o "Agent"
    const agentColIndex = cells.findIndex(c =>
      c === 'Primary Agent' || c === 'Agent' || c.includes('Primary Agent') || c.includes('Agent')
    );

    if (agentColIndex === -1) continue;

    // Saltar si es la fila de headers (la que contiene "Primary Agent" como header)
    if (cells[agentColIndex] === 'Primary Agent' || cells[agentColIndex] === 'Agent') continue;

    // Extraer nombre de agente de la columna correcta
    const agentName = cells[agentColIndex];
    if (agentName && agentName.length > 0 && !agentName.match(/^[-_]+$/)) {
      agents.add(agentName);
    }
  }

  return Array.from(agents);
}

async function fetchSwarmState() {
  try {
    // Intentar consultar el autonomous sidecar con el endpoint real de skill sync
    const syncRes = await fetch('http://127.0.0.1:8084/api/v1/skills/sync-status', {
      headers: { 'X-Sidecar-Key': process.env.SIDECAR_API_KEY || '' },
    });

    if (!syncRes.ok) {
      console.warn('[Skill Sync] Autonomous sidecar no responde, usando fallback');
      return { agents: [], capabilities: {} };
    }

    const syncData = await syncRes.json();

    return {
      agents: syncData.agents || [],
      capabilities: syncData.capabilities || {},
    };
  } catch (error) {
    console.warn('[Skill Sync] Error al consultar Swarm:', error.message);
    return { agents: [], capabilities: {} };
  }
}

function compareSkillVsSwarm(skillName, metadata, content, swarmState) {
  const discrepancies = [];

  // Filtrar skills externas (Supabase) del check de agentes
  if (skillName.startsWith('supabase')) {
    // Skills de Supabase no tienen agentes del Swarm, tienen tablas de prioridades/reglas
    // No reportar discrepancy de agentes removidos
    return discrepancies;
  }

  // 1. Comparar agentes
  const skillAgents = extractAgentsFromSkill(content);
  // swarmState.agents puede ser array de strings (nombres) o array de objetos
  const swarmAgents = swarmState.agents.map((a) => typeof a === 'string' ? a : a.name);

  // Solo reportar agentes removidos (los que están en skill pero no en Swarm)
  // No reportar agentes nuevos en Swarm (la skill no tiene que listar todos)
  const removedAgents = skillAgents.filter((a) => !swarmAgents.includes(a));

  if (removedAgents.length > 0) {
    discrepancies.push({
      type: 'agent_removed',
      agents: removedAgents,
      message: `Agentes removidos del Swarm: ${removedAgents.join(', ')}`,
    });
  }

  // 2. Verificar si last_sync está definido
  if (!metadata.last_sync) {
    discrepancies.push({
      type: 'metadata_missing',
      field: 'last_sync',
      message: 'Campo last_sync no definido en metadata',
    });
  }

  // 3. Verificar antigüedad de last_sync
  if (metadata.last_sync) {
    const lastSyncDate = new Date(metadata.last_sync);
    const now = new Date();
    const daysSinceSync = Math.floor((now - lastSyncDate) / (1000 * 60 * 60 * 24));

    if (daysSinceSync > 7) {
      discrepancies.push({
        type: 'sync_stale',
        days: daysSinceSync,
        message: `Última sincronización hace ${daysSinceSync} días`,
      });
    }
  }

  return discrepancies;
}

async function checkSkillsSync() {
  if (!fs.existsSync(SKILLS_DIR)) {
    console.error('[Skill Sync] Directorio de skills no encontrado:', SKILLS_DIR);
    return { skills: [], summary: { total: 0, current: 0, stale: 0, error: 0 } };
  }

  const skillDirs = fs.readdirSync(SKILLS_DIR, { withFileTypes: true });
  const results = [];

  // Consultar estado del Swarm una sola vez
  const swarmState = await fetchSwarmState();

  for (const dir of skillDirs) {
    if (!dir.isDirectory()) continue;

    const skillPath = path.join(SKILLS_DIR, dir.name, 'SKILL.md');
    if (!fs.existsSync(skillPath)) continue;

    try {
      const content = fs.readFileSync(skillPath, 'utf-8');
      const metadata = parseSkillMetadata(content);

      if (!metadata) {
        results.push({
          skill: dir.name,
          status: 'error',
          error: 'No se pudo parsear metadata',
        });
        continue;
      }

      const discrepancies = compareSkillVsSwarm(dir.name, metadata, content, swarmState);

      results.push({
        skill: dir.name,
        metadata,
        discrepancies,
        status: discrepancies.length > 0 ? 'stale' : 'current',
      });
    } catch (error) {
      results.push({
        skill: dir.name,
        status: 'error',
        error: error.message,
      });
    }
  }

  const summary = {
    total: results.length,
    current: results.filter((r) => r.status === 'current').length,
    stale: results.filter((r) => r.status === 'stale').length,
    error: results.filter((r) => r.status === 'error').length,
  };

  return { skills: results, summary };
}

// Ejecutar check
const result = await checkSkillsSync();

// Output JSON para integración con otros scripts (siempre a stdout)
console.log(JSON.stringify(result, null, 2));

// Output legible para humano (a stderr)
console.error('\n=== Skill Sync Check ===');
console.error(`Total: ${result.summary.total}`);
console.error(`Current: ${result.summary.current}`);
console.error(`Stale: ${result.summary.stale}`);
console.error(`Error: ${result.summary.error}`);

if (result.summary.stale > 0) {
  console.error('\nSkills desactualizadas:');
  result.skills
    .filter((s) => s.status === 'stale')
    .forEach((s) => {
      console.error(`  - ${s.skill}`);
      s.discrepancies.forEach((d) => {
        console.error(`    • ${d.message}`);
      });
    });
  console.error('\nPara actualizar, correr: npm run skills:sync-update');
}

process.exit(0); // Siempre exit 0, el status de stale se comunica via JSON
