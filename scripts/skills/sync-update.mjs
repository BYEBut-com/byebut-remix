#!/usr/bin/env node

/**
 * Skill Sync Update — Actualiza skills basándose en el estado actual del Swarm
 *
 * Uso: node scripts/skills/sync-update.mjs [--dry-run]
 *
 * Salida: Skills actualizadas con metadata nueva
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.join(__dirname, '..', '..');
const SKILLS_DIR = path.join(REPO_ROOT, '.agents', 'skills');

const DRY_RUN = process.argv.includes('--dry-run');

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

function updateSkillMetadata(content, newMetadata) {
  const match = content.match(METADATA_REGEX);
  if (!match) {
    // No tiene frontmatter, agregar uno
    const frontmatter = `---\n${Object.entries(newMetadata)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n')}\n---\n\n`;
    return frontmatter + content;
  }

  // Actualizar frontmatter existente
  const oldFrontmatter = match[1];
  const oldMetadata = parseSkillMetadata(content);
  const mergedMetadata = { ...oldMetadata, ...newMetadata };

  const newFrontmatter = `---\n${Object.entries(mergedMetadata)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')}\n---`;

  return content.replace(METADATA_REGEX, newFrontmatter);
}

function addFrontmatterIfMissing(content, skillName) {
  const match = content.match(METADATA_REGEX);
  if (match) return content; // Ya tiene frontmatter

  // Agregar frontmatter básico
  const today = new Date().toISOString().split('T')[0];
  const frontmatter = `---
name: ${skillName}
version: 1.0.0
created: ${today}
last_verified: ${today}
last_sync: ${today}
sync_source: autonomous-sidecar
sync_status: current
description: Auto-generated frontmatter via sync-update
---

`;

  return frontmatter + content;
}

function incrementVersion(version) {
  // Limpiar version (quitar comillas si existen)
  const cleanVersion = String(version).replace(/['"]/g, '');
  const parts = cleanVersion.split('.').map(Number);

  // Si el parsing falla, default a 1.0.0
  if (parts.some(isNaN)) {
    return '1.0.1';
  }

  parts[2] = parts[2] + 1; // Incrementar patch
  return parts.join('.');
}

async function updateSkill(skillName, discrepancies) {
  const skillPath = path.join(SKILLS_DIR, skillName, 'SKILL.md');
  if (!fs.existsSync(skillPath)) {
    console.error(`[Skill Sync] Skill no encontrada: ${skillPath}`);
    return false;
  }

  let content = fs.readFileSync(skillPath, 'utf-8');

  // Agregar frontmatter si no existe
  content = addFrontmatterIfMissing(content, skillName);

  const metadata = parseSkillMetadata(content);

  if (!metadata) {
    console.error(`[Skill Sync] No se pudo parsear metadata de ${skillName}`);
    return false;
  }

  // Preparar actualizaciones
  const updates = {
    last_sync: new Date().toISOString().split('T')[0],
    sync_status: 'current',
  };

  // Incrementar versión si hay cambios
  if (discrepancies.length > 0) {
    const currentVersion = metadata.version || '1.0.0';
    updates.version = incrementVersion(currentVersion);
  }

  // Actualizar metadata
  const newContent = updateSkillMetadata(content, updates);

  if (DRY_RUN) {
    console.log(`[DRY RUN] ${skillName}:`);
    console.log(`  - Versión: ${metadata.version} → ${updates.version}`);
    console.log(`  - last_sync: ${metadata.last_sync || 'none'} → ${updates.last_sync}`);
    console.log(`  - sync_status: ${metadata.sync_status || 'none'} → ${updates.sync_status}`);
    return true;
  }

  // Escribir archivo
  fs.writeFileSync(skillPath, newContent, 'utf-8');
  console.log(`[Skill Sync] ${skillName} actualizada a v${updates.version}`);

  return true;
}

async function updateAllSkills() {
  if (!fs.existsSync(SKILLS_DIR)) {
    console.error('[Skill Sync] Directorio de skills no encontrado:', SKILLS_DIR);
    return;
  }

  // Primero correr sync-check para obtener discrepancias
  console.log('[Skill Sync] Corriendo sync-check para detectar cambios...');
  let syncCheckResult;
  try {
    const syncCheckOutput = execSync('node scripts/skills/sync-check.mjs', {
      encoding: 'utf-8',
      cwd: REPO_ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    // Extraer JSON del output (ignorar stderr)
    const jsonMatch = syncCheckOutput.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      syncCheckResult = JSON.parse(jsonMatch[0]);
    } else {
      throw new Error('No se pudo extraer JSON de sync-check');
    }
  } catch (error) {
    console.error('[Skill Sync] Error al correr sync-check:', error.message);
    return;
  }

  const { skills } = syncCheckResult;
  const staleSkills = skills.filter((s) => s.status === 'stale');

  if (staleSkills.length === 0) {
    console.log('[Skill Sync] Todas las skills están actualizadas.');
    return;
  }

  console.log(`[Skill Sync] ${staleSkills.length} skills desactualizadas encontradas.`);

  // Actualizar cada skill stale
  let updated = 0;
  for (const skill of staleSkills) {
    const success = await updateSkill(skill.skill, skill.discrepancies);
    if (success) updated++;
  }

  console.log(`[Skill Sync] ${updated} skills actualizadas.`);

  if (!DRY_RUN && updated > 0) {
    console.log('[Skill Sync] Commitear cambios con: git add .agents/skills && git commit -m "chore: auto-update skills via sync-update"');
  }
}

// Ejecutar update
await updateAllSkills();
