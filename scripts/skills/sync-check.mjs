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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.join(__dirname, '..', '..');
const SKILLS_DIR = path.join(REPO_ROOT, '.agents', 'skills');

// Regex para extraer metadata del frontmatter YAML
const METADATA_REGEX = /^---\n([\s\S]*?)\n---/;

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
  // Buscar tabla de agentes en el markdown
  const tableRegex = /\|.*?\|.*?\|.*?\|.*?\|/g;
  const agents = new Set();

  let match;
  let inTable = false;

  while ((match = tableRegex.exec(content)) !== null) {
    const row = match[0];
    const cells = row.split('|').map(c => c.trim());

    // Saltar separadores (ej: |---|---|---|) y headers
    if (cells.some(c => c.startsWith('---'))) continue;
    if (cells[1] === 'Primary Agent') continue;
    if (cells[1] === 'Task Type') continue;
    if (cells[1] === '--------------------------------') continue;

    // Extraer nombre de agente de la segunda columna
    if (cells.length >= 3 && cells[1] && cells[1].length > 0 && cells[1] !== '') {
      // Ignorar celdas que sean solo separadores
      if (!cells[1].match(/^[-_]+$/)) {
        agents.add(cells[1]);
      }
    }
  }

  return Array.from(agents);
}

async function fetchSwarmState() {
  try {
    // Intentar consultar el autonomous sidecar
    const agentsRes = await fetch('http://127.0.0.1:8084/api/v1/subagents/agents', {
      headers: { 'X-Sidecar-Key': process.env.SIDECAR_API_KEY || '' },
    });

    if (!agentsRes.ok) {
      console.warn('[Skill Sync] Autonomous sidecar no responde, usando fallback');
      return { agents: [], capabilities: {} };
    }

    const agentsData = await agentsRes.json();

    // Intentar consultar capacidades
    let capabilities = {};
    try {
      const capsRes = await fetch('http://127.0.0.1:8084/api/v1/subagents/capabilities', {
        headers: { 'X-Sidecar-Key': process.env.SIDECAR_API_KEY || '' },
      });
      if (capsRes.ok) {
        capabilities = await capsRes.json();
      }
    } catch {
      // Ignorar error de capacidades
    }

    return {
      agents: agentsData.agents || [],
      capabilities: capabilities.capabilities || {},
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
  const swarmAgents = swarmState.agents.map((a) => a.name);

  const addedAgents = swarmAgents.filter((a) => !skillAgents.includes(a));
  const removedAgents = skillAgents.filter((a) => !swarmAgents.includes(a));

  if (addedAgents.length > 0) {
    discrepancies.push({
      type: 'agent_added',
      agents: addedAgents,
      message: `Agentes nuevos en Swarm: ${addedAgents.join(', ')}`,
    });
  }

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
