#!/usr/bin/env node
/**
 * agent-forge.mjs — Fase 5 del panteón fractal (docs/FRACTAL_PANTEON.md).
 *
 * Genera las TRES CAPAS de un subagente nuevo del swarm:
 *   Nivel 1 — handler Rust:   rust-autonomous-sidecar/src/subagents/<snake>_agent.rs
 *   Nivel 2 — contrato:       entrada AgentContract en agent_contracts.rs
 *   Nivel 3 — identidad:      entrada PantheonEntry en pantheon.rs
 *   + wiring:                 pub mod + registry keywords + agents.insert en mod.rs
 *
 * Uso:
 *   node scripts/agent-forge.mjs --spec agente.json            # dry-run (no escribe)
 *   node scripts/agent-forge.mjs --spec agente.json --write    # escribe todo
 *   node scripts/agent-forge.mjs --spec agente.json --write --force  # pisa handler existente
 *
 * Spec (JSON):
 * {
 *   "agent_name": "MiAgenteAgent",        // PascalCase, debe terminar en Agent
 *   "figure": "Némesis",                  // nombre del panteón
 *   "domain": "analisis",                 // dominio funcional (ver pantheon.rs)
 *   "purpose": "Qué hace el agente (español).",
 *   "task_types": ["mi_task", "otra"],
 *   "capabilities": ["mi_task"],
 *   "write_scope": "read_only",           // read_only | delegates_http | workspace_write
 *   "priority": 3,
 *   "limits": ["Límite honesto 1"],
 *   "fallback": "AgenteAlternativo o null",
 *   "inputs": ["param1", "param2"],
 *   "outputs": ["result", "data"]
 * }
 *
 * Sin --write solo imprime el plan + los snippets. Con --write parcha los
 * 4 archivos con anchors estrictos: si un anchor no matchea, ese archivo
 * se salta y se reporta (nunca corrompe el source).
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SIDECAR = join(ROOT, 'rust-autonomous-sidecar');
const SUBAGENTS = join(SIDECAR, 'src', 'subagents');

const args = process.argv.slice(2);
const WRITE = args.includes('--write');
const FORCE = args.includes('--force');
const specIdx = args.indexOf('--spec');
if (specIdx === -1 || !args[specIdx + 1]) {
  console.error('Uso: node scripts/agent-forge.mjs --spec <spec.json> [--write] [--force]');
  process.exit(1);
}
const spec = JSON.parse(readFileSync(resolve(args[specIdx + 1]), 'utf8'));

// ── Validación del spec ────────────────────────────────────────────────
const errors = [];
if (!/^[A-Z][A-Za-z0-9]*Agent$/.test(spec.agent_name ?? '')) {
  errors.push('agent_name debe ser PascalCase y terminar en "Agent" (ej: MiAgenteAgent)');
}
const snake = (spec.agent_name ?? '')
  .replace(/Agent$/, '')
  .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
  .toLowerCase();
const moduleName = `${snake}_agent`;
const fileName = `${moduleName}.rs`;
if (!spec.figure) errors.push('figure requerido (nombre del panteón)');
if (!spec.domain) errors.push('domain requerido');
if (!spec.purpose) errors.push('purpose requerido');
if (!Array.isArray(spec.task_types) || spec.task_types.length === 0) {
  errors.push('task_types[] requerido (al menos 1)');
}
if (!['read_only', 'delegates_http', 'workspace_write'].includes(spec.write_scope)) {
  errors.push('write_scope debe ser read_only | delegates_http | workspace_write');
}
if (errors.length) {
  console.error('Spec inválido:');
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}

const taskTypesRs = (spec.task_types ?? []).map((t) => `"${t}".into()`).join(', ');
const capsRs = (spec.capabilities ?? spec.task_types).map((t) => `"${t}".into()`).join(', ');
const taskTypesJson = JSON.stringify(spec.task_types);
const capsJson = JSON.stringify(spec.capabilities ?? spec.task_types);
const limitsRs = (spec.limits ?? ['Sin LLM por defecto: comportamiento determinista'])
  .map((l) => `            "${l}",`)
  .join('\n');
const inputsRs = JSON.stringify(spec.inputs ?? []);
const outputsRs = JSON.stringify(spec.outputs ?? ['result']);
const fallbackRs = spec.fallback ? `Some("${spec.fallback}")` : 'None';
const priority = spec.priority ?? 3;

// ── Capa 1: handler Rust ───────────────────────────────────────────────
function agentFile() {
  return `//! ${spec.agent_name} — ${spec.purpose}
//!
//! Generado por scripts/agent-forge.mjs (Fase 5, docs/FRACTAL_PANTEON.md).
//! Figura del panteón: ${spec.figure} · dominio: ${spec.domain}.
//! SCAFFOLD: la lógica real va en execute() — este stub devuelve un
//! resultado determinista que deja constancia de qué parámetros recibió.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;

pub struct ${spec.agent_name};

impl ${spec.agent_name} {
    pub fn new() -> Self {
        Self
    }
}

impl Default for ${spec.agent_name} {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for ${spec.agent_name} {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        // TODO(agent-forge): implementar la lógica real del agente.
        // Convenciones del swarm: leer task.parameters, fail-open en
        // fuentes externas, write_scope=${spec.write_scope}.
        SubagentResult {
            task_id: task.task_id.clone(),
            agent_name: self.name(),
            success: true,
            result: json!({
                "agent": self.name(),
                "figure": "${spec.figure}",
                "domain": "${spec.domain}",
                "scaffold": true,
                "received_parameters": task.parameters.keys().collect::<Vec<_>>(),
            }),
            execution_time_ms: start.elapsed().as_millis() as u64,
            error: None,
        }
    }

    fn name(&self) -> String {
        "${spec.agent_name}".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![${capsRs}]
    }

    fn priority(&self) -> u32 {
        ${priority}
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(${spec.agent_name}::new())
    }
}
`;
}

// ── Capa 2: contrato (snippet para agent_contracts.rs) ────────────────
function contractSnippet() {
  return `    AgentContract {
        agent: "${spec.agent_name}",
        purpose: "${spec.purpose}",
        task_types: &[${spec.task_types.map((t) => `"${t}"`).join(', ')}],
        inputs: &${inputsRs},
        outputs: &${outputsRs},
        limits: &[
${limitsRs}
        ],
        write_scope: "${spec.write_scope}",
        fallback: ${fallbackRs},
        references: &[REGISTRY_DOC],
    },`;
}

// ── Capa 3: panteón (snippet para pantheon.rs) ────────────────────────
function pantheonSnippet() {
  return `    PantheonEntry {
        agent: "${spec.agent_name}",
        figure: "${spec.figure}",
        domain: "${spec.domain}",
    },`;
}

// ── Wiring snippets (mod.rs) ───────────────────────────────────────────
function modSnippets() {
  const kws = (spec.task_types ?? []).map((t) => `"${t}"`).join('", "');
  return {
    pubMod: `pub mod ${moduleName};`,
    registry: `        agents.insert(
            "${spec.agent_name}".to_string(),
            vec![${(spec.keywords ?? spec.task_types).map((t) => `"${t}".to_string()`).join(', ')}],
        );`,
    routing: `        // ${spec.agent_name} (forge ${new Date().toISOString().slice(0, 10)})
        if normalized.contains("${(spec.task_types?.[0] ?? spec.agent_name).toLowerCase()}") {
            return Some("${spec.agent_name}".to_string());
        }`,
    instance: `        agents.insert("${spec.agent_name}".to_string(), Box::new(${moduleName}::${spec.agent_name}::new()));`,
  };
}

// ── Patch helpers ──────────────────────────────────────────────────────
function patchFile(path, transform, label) {
  const src = readFileSync(path, 'utf8');
  const out = transform(src);
  if (out === null) {
    console.log(`  ⚠ ${label}: anchor no encontrado — insertar manualmente`);
    return false;
  }
  if (out === src) {
    console.log(`  • ${label}: ya presente, skip`);
    return true;
  }
  writeFileSync(path, out);
  console.log(`  ✓ ${label}: patcheado`);
  return true;
}

const modRs = join(SUBAGENTS, 'mod.rs');
const contractsRs = join(SIDECAR, 'src', 'agent_contracts.rs');
const pantheonRs = join(SIDECAR, 'src', 'pantheon.rs');
const agentPath = join(SUBAGENTS, fileName);
const snippets = modSnippets();

console.log(`\n=== agent-forge: ${spec.agent_name} (${moduleName}) ===`);
console.log(`figure=${spec.figure} domain=${spec.domain} write_scope=${spec.write_scope}`);

// Capa 1 — archivo nuevo
if (existsSync(agentPath) && !FORCE) {
  console.log(`  ⚠ ${fileName} ya existe (usá --force para pisar)`);
} else {
  if (WRITE) {
    writeFileSync(agentPath, agentFile());
    console.log(`  ✓ handler escrito: ${fileName}`);
  } else {
    console.log(`  • handler (dry-run): ${fileName} — ${agentFile().split('\n').length} líneas`);
  }
}

if (WRITE) {
  // mod.rs — 4 inserciones con anchors
  patchFile(
    modRs,
    (src) => {
      let out = src;
      // 1. pub mod — ordenado entre los `pub mod xxx;`
      if (!out.includes(`pub mod ${moduleName};`)) {
        const lines = out.split('\n');
        const modIdx = lines
          .map((l, i) => (/^pub mod [a-z_0-9]+;/.test(l) ? i : -1))
          .filter((i) => i >= 0);
        if (modIdx.length === 0) return null;
        const sorted = [...modIdx].sort((a, b) =>
          lines[a].localeCompare(lines[b])
        );
        let insertAt = sorted[sorted.length - 1] + 1;
        for (const i of sorted) {
          if (lines[i].localeCompare(`pub mod ${moduleName};`) < 0) insertAt = i + 1;
        }
        lines.splice(insertAt, 0, snippets.pubMod);
        out = lines.join('\n');
      }
      // 2. registry keywords — dentro de AgentRegistry::new, antes de `Self { agents }`
      if (!out.includes(`"${spec.task_types[0]}".to_string(),`)) {
        const anchor = '        Self { agents }';
        const idx = out.indexOf(anchor);
        if (idx === -1) return null;
        out = out.slice(0, idx) + snippets.registry + '\n\n' + out.slice(idx);
      }
      // 3. routing namespaced — mismo anchor, bloque separado
      if (!out.includes(`${spec.agent_name} (forge`)) {
        const anchor = '        // Fase 1: Prioridad alta';
        const idx = out.indexOf(anchor);
        if (idx === -1) return null;
        out = out.slice(0, idx) + snippets.routing + '\n\n' + out.slice(idx);
      }
      // 4. agents.insert en with_prediction_bridge — antes de Alloy 3e
      if (!out.includes(snippets.instance)) {
        const anchor = '        // Alloy 3e: validar el grafo';
        const idx = out.indexOf(anchor);
        if (idx === -1) return null;
        out = out.slice(0, idx) + snippets.instance + '\n\n' + out.slice(idx);
      }
      return out;
    },
    'mod.rs (4 inserciones)'
  );

  // agent_contracts.rs — entrada ordenada: inserta antes del `];` de CONTRACTS
  patchFile(
    contractsRs,
    (src) => {
      if (src.includes(`agent: "${spec.agent_name}"`)) return src;
      const start = src.indexOf('pub const CONTRACTS');
      const end = src.indexOf('\n];', start);
      if (start === -1 || end === -1) return null;
      return src.slice(0, end) + '\n' + contractSnippet() + src.slice(end);
    },
    'agent_contracts.rs (AgentContract)'
  );

  // pantheon.rs — entrada antes del `];` de PANTHEON
  patchFile(
    pantheonRs,
    (src) => {
      if (src.includes(`agent: "${spec.agent_name}"`)) return src;
      const start = src.indexOf('pub const PANTHEON');
      const end = src.indexOf('\n];', start);
      if (start === -1 || end === -1) return null;
      return src.slice(0, end) + '\n' + pantheonSnippet() + src.slice(end);
    },
    'pantheon.rs (PantheonEntry)'
  );

  console.log('\nSiguiente paso: cargo test -p rust-autonomous-sidecar --lib pantheon (cobertura forzada) + cargo check.');
} else {
  console.log('\n── Snippets (dry-run) ──────────────────────────────────');
  console.log('mod.rs pub mod:\n  ' + snippets.pubMod);
  console.log('mod.rs registry:\n' + snippets.registry);
  console.log('mod.rs routing:\n' + snippets.routing);
  console.log('mod.rs instance:\n' + snippets.instance);
  console.log('agent_contracts.rs:\n' + contractSnippet());
  console.log('pantheon.rs:\n' + pantheonSnippet());
  console.log('\nPara aplicar: node scripts/agent-forge.mjs --spec <spec> --write');
}
