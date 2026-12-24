#!/usr/bin/env node
// Bloques norms/: un catálogo NormStandard por estándar ISO, uno por task.
// El swarm crea archivos nuevos (mode Create) en catalog/ — el registry lo
// cableo yo después de revisar cada bloque.
// Uso: node scripts/strategy/norms-catalog-blocks.mjs [--dry] [--only=iso-9001]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {}

const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const headers = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const dry = process.argv.includes('--dry');
const only = process.argv.find(a => a.startsWith('--only='))?.split('=')[1];

const STANDARDS = [
  {
    file: 'server/services/norms/catalog/iso-9001.ts',
    exportName: 'ISO_9001',
    spec: `ISO 9001:2015 — Sistemas de gestión de la calidad. Cláusulas principales: 4 (contexto de la organización), 5 (liderazgo), 6 (planificación), 7 (soporte: recursos, competencia, toma de conciencia, comunicación, información documentada), 8 (operación: planificación y control, requisitos de productos/servicios, diseño y desarrollo, control de procesos externos, producción y provisión del servicio, liberación de productos, control de salidas no conformes), 9 (evaluación del desempeño: seguimiento/medición/análisis, auditoría interna, revisión por la dirección), 10 (mejora).`,
  },
  {
    file: 'server/services/norms/catalog/iso-14001.ts',
    exportName: 'ISO_14001',
    spec: `ISO 14001:2015 — Sistemas de gestión ambiental. Misma estructura de cláusulas que ISO 9001 pero con enfoque ambiental: 4 (contexto: aspectos ambientales, cumplimiento), 5 (liderazgo y política ambiental), 6 (planificación: evaluación de aspectos/impactos, obligaciones de cumplimiento, objetivos ambientales), 7 (soporte), 8 (operación: control operacional, preparación/respuesta ante emergencias, 준수), 9 (evaluación: seguimiento de emisiones/consumos, auditoría, revisión), 10 (mejora continua).`,
  },
  {
    file: 'server/services/norms/catalog/iso-22000.ts',
    exportName: 'ISO_22000',
    spec: `ISO 22000:2018 — Seguridad alimentaria (HACCP). Estructura Annex SL + requisitos específicos de FSMS: cláusulas 4-10 generales del sistema de gestión + sección de requisitos de inocuidad: planificación de la gestión de inocuidad (PRPs, puntos críticos HACCP), programas de prerrequisitos, análisis de peligros, validación/Verificación, trazabilidad, control de productos no conformes, comunicación interna/externa de inocuidad.`,
  },
  {
    file: 'server/services/norms/catalog/iso-45001.ts',
    exportName: 'ISO_45001',
    spec: `ISO 45001:2018 — Seguridad y salud en el trabajo. Estructura Annex SL + SST: 4 (contexto: peligros, riesgos, oportunidades, consulta y participación de trabajadores), 5 (liderazgo y política SST), 6 (planificación: evaluación de peligros, objetivos SST, preparación para emergencias), 7 (soporte), 8 (operación: control operacional, gestión de contratistas, EPP, preparación de emergencias), 9 (evaluación: monitoreo de incidentes, auditoría, revisión por la dirección), 10 (mejora).`,
  },
];

async function api(method, p, body) {
  const r = await fetch(`${BASE}${p}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { j = { raw: t }; }
  if (!r.ok) throw new Error(`HTTP ${r.status} ${p}: ${t.slice(0, 300)}`);
  return j;
}

async function poll(id, timeoutMs = 900_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const t = await api('GET', `/api/v1/subagents/tasks/${id}`);
    if (t.status === 'completed' || t.status === 'failed') return t;
    await new Promise(r => setTimeout(r, 4000));
  }
  throw new Error(`timeout task ${id}`);
}

for (const s of STANDARDS) {
  const slug = s.file.match(/iso-\d+/)[0];
  if (only && slug !== only) continue;
  const taskId = `smoke-norms-${slug}-${Date.now()}`;
  const body = {
    task_id: taskId,
    agent_name: 'CodeGenerationAgent',
    task_type: 'plan_step',
    background: true,
    parameters: {
      instruction: `Creá el archivo ${s.file} (archivo NUEVO, no existe). Antes de escribir, leé server/services/norms/types.ts (tipos NormStandard/NormClause/NormCheckTemplate) y server/services/norms/catalog/iso-17025.ts (ejemplo de formato real ya aprobado). Generá un catálogo de cláusulas con checks para: ${s.spec}\n\nRequisitos estrictos del archivo:\n- Export const ${s.exportName}: NormStandard = { id: '${slug}', name: '<nombre oficial>', version: '<año>', domain: '<snake_case>', clauses: [...] }\n- Importá los tipos con: import type { NormStandard } from '../types.js';\n- Entre 8 y 12 cláusulas numeradas según la estructura real del estándar (ej. "4", "5.1", "7.5").\n- Cada cláusula: { id, title (español, <60 chars), description (<140 chars), mandatory: true, checks: [...] }\n- Cada check: { id: '<clause_id>.<slug>', description (<100 chars), evidence_required: [1-3 strings cortos] } — exactamente 2 checks por cláusula.\n- Sé MUY conciso: el archivo completo debe quedar por debajo de 9KB. Nada de ejemplos extensos ni texto legal.\n- Solo data declarativa TypeScript, sin lógica, sin imports simulados, sin placeholders. Guardá el archivo completo.`,
      allowed_files: [{ path: s.file, mode: 'Create' }],
      language: 'typescript',
      natural_language: 'es',
    },
  };
  if (dry) { console.log('DRY', JSON.stringify(body, null, 2)); continue; }
  try {
    const r = await api('POST', '/api/v1/subagents/execute', body);
    const id = r.task_id || taskId;
    console.log(`dispatched ${slug} → ${id}`);
    const t = await poll(id);
    const resp = t.response || {};
    const err = resp.error || (resp.result && resp.result.error) || '';
    console.log(`${slug} → ${t.status} success=${resp.success} ${String(err).slice(0, 200)}`);
  } catch (e) {
    console.log(`${slug} → DISPATCH/POLL FAIL ${e.message}`);
  }
}
