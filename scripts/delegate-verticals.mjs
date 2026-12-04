#!/usr/bin/env node
/**
 * delegate-verticals.mjs — Delega la creación de verticales al swarm de agentes.
 *
 * Uso:
 *   node scripts/delegate-verticals.mjs --tier 1 --dry-run
 *   node scripts/delegate-verticals.mjs --tier 1 --vertical real-estate
 *   node scripts/delegate-verticals.mjs --all --background
 *
 * Requiere:
 *   - SIDECAR_API_KEY en .env
 *   - rust-autonomous-sidecar corriendo en :8084
 */

import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SIDECAR_URL = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
let SIDECAR_KEY = '';

// Parsear args
const args = process.argv.slice(2);
let tierArg = null;
let verticalArg = null;
let allFlag = false;
let dryRun = false;
let background = false;

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--tier' && i + 1 < args.length) {
    tierArg = args[++i];
  } else if (arg.startsWith('--tier=')) {
    tierArg = arg.split('=')[1];
  } else if (arg === '--vertical' && i + 1 < args.length) {
    verticalArg = args[++i];
  } else if (arg.startsWith('--vertical=')) {
    verticalArg = arg.split('=')[1];
  } else if (arg === '--all') {
    allFlag = true;
  } else if (arg === '--dry-run') {
    dryRun = true;
  } else if (arg === '--background') {
    background = true;
  }
}

// Cargar .env
function loadEnv() {
  const envPath = join(ROOT, '.env');
  if (!existsSync(envPath)) return;
  const envContent = readFileSync(envPath, 'utf-8');
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.substring(0, eqIndex).trim();
    const value = trimmed.substring(eqIndex + 1).trim().replace(/[\r\n]+$/, '');
    if (key && !process.env[key]) process.env[key] = value;
  }
}
loadEnv();
SIDECAR_KEY = process.env.SIDECAR_API_KEY || '';
const AGENT_VC = process.env.BYEBUT_AGENT_VC || '';

// Definición de verticales
const VERTICALS = [
  // Tier 1 — Máximo impacto
  { tier: 1, id: 'real-estate', name: 'Real Estate Hub', route: '/dashboard/real-estate', connects: 'Tasación (RealEstate domain)' },
  { tier: 1, id: 'fintech', name: 'Fintech Hub', route: '/dashboard/fintech', connects: 'Tasación (Finance) + FactCheck' },
  { tier: 1, id: 'energy', name: 'Energy Hub', route: '/dashboard/energy', connects: 'tv-fleet + BEDS' },
  { tier: 1, id: 'logistics', name: 'Logistics Hub', route: '/dashboard/logistics', connects: 'tv-fleet (device-agent)' },
  // Tier 2 — Alto impacto
  { tier: 2, id: 'marketing', name: 'Marketing Hub', route: '/dashboard/marketing', connects: 'HubSpot Marketing Hub' },
  { tier: 2, id: 'sales', name: 'Sales Hub', route: '/dashboard/sales', connects: 'HubSpot Sales Hub' },
  { tier: 2, id: 'service', name: 'Service Hub', route: '/dashboard/service', connects: 'HubSpot Service Hub' },
  { tier: 2, id: 'agro', name: 'Agro Hub', route: '/dashboard/agro', connects: 'Tasación (EnergySystems) + clima' },
  // Tier 3 — Nichos
  { tier: 3, id: 'manufacturing', name: 'Manufacturing Hub', route: '/dashboard/manufacturing', connects: 'rust-sidecar-core (CO2)' },
  { tier: 3, id: 'legal', name: 'Legal Hub', route: '/dashboard/legal', connects: 'FactCheck (legal claims)' },
  { tier: 3, id: 'hospitality', name: 'Hospitality Hub', route: '/dashboard/hospitality', connects: 'Casino (responsible gaming)' },
  { tier: 3, id: 'nonprofit', name: 'Nonprofit Hub', route: '/dashboard/nonprofit', connects: 'ESG + Carbon' },
  // Tier 4 — Innovación
  { tier: 4, id: 'content', name: 'Content Hub', route: '/dashboard/content', connects: 'HubSpot Content Hub' },
  { tier: 4, id: 'data', name: 'Data Hub', route: '/dashboard/data', connects: 'HubSpot Data Hub' },
  { tier: 4, id: 'revenue', name: 'Revenue Hub', route: '/dashboard/revenue', connects: 'HubSpot Revenue Hub' },
  { tier: 4, id: 'sports', name: 'Sports Hub', route: '/dashboard/sports', connects: 'Casino (fan engagement)' },
];

// Filtrar verticales a ejecutar
let toExecute = VERTICALS;
if (verticalArg) {
  toExecute = VERTICALS.filter(v => v.id === verticalArg);
} else if (tierArg) {
  const tier = parseInt(tierArg);
  toExecute = VERTICALS.filter(v => v.tier === tier);
} else if (!allFlag) {
  console.error('Especificá --tier=N, --vertical=ID, o --all');
  process.exit(1);
}

console.log(`\n=== ByeBut Verticales Delegation ===`);
console.log(`Tier: ${tierArg || 'all'} | Vertical: ${verticalArg || 'all'} | Dry-run: ${dryRun} | Background: ${background}`);
console.log(`Verticales a crear: ${toExecute.length}\n`);

// Función para ejecutar tarea en el swarm
async function executeTask(taskType, agentName, parameters, isBackground = false) {
  const url = `${SIDECAR_URL}/api/v1/subagents/execute`;
  const body = {
    task_type: taskType,
    agent_name: agentName,
    parameters,
    required_capability: agentName === 'CodeGenerationAgent' ? 'local_code_generation' : undefined,
    background: isBackground,
  };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sidecar-Key': SIDECAR_KEY,
        ...(AGENT_VC ? { 'x-agent-vc': AGENT_VC } : {}),
      },
      body: JSON.stringify(body),
    });

    const data = await res.json();
    
    // Modo async (background): 202 + task_id
    if (isBackground && res.status === 202) {
      return { success: true, taskId: data.task_id, data, status: res.status };
    }
    
    // Modo sync: success field
    return { success: res.ok && data.success, data, status: res.status };
  } catch (err) {
    return { success: false, error: err.message, status: 0 };
  }
}

// Función para generar instrucción de vertical
function generateVerticalInstruction(vertical) {
  return `Creá el vertical "${vertical.name}" para ByeBut en el monorepo.

ROUTE: ${vertical.route}
CONECTA CON: ${vertical.connects}

REQUISITOS:
1. Crear página principal en landing-next/src/app/dashboard/${vertical.id}/page.tsx
   - KPIs dashboard (usuarios, ingresos, métricas clave)
   - Gráficos con datos de ejemplo realistas
   - Acciones rápidas (crear, exportar, invitar)
   - Diseño responsive (mobile-friendly)

2. Crear 3-5 sub-páginas de features:
   - ${vertical.id}/features/page.tsx (o subdividir según necesidad)
   - Cada feature con su propio componente

3. Crear componentes en landing-next/src/components/${vertical.id}/:
   - ${vertical.id.charAt(0).toUpperCase() + vertical.id.slice(1)}Dashboard.tsx
   - ${vertical.id.charAt(0).toUpperCase() + vertical.id.slice(1)}Card.tsx
   - ${vertical.id.charAt(0).toUpperCase() + vertical.id.slice(1)}Table.tsx

4. Crear API routes en server/routes/${vertical.id}.ts:
   - GET /api/v1/${vertical.id}/dashboard (KPIs)
   - GET /api/v1/${vertical.id}/items (listado)
   - POST /api/v1/${vertical.id}/items (crear)
   - PUT /api/v1/${vertical.id}/items/:id (actualizar)
   - DELETE /api/v1/${vertical.id}/items/:id (eliminar)
   - Auth JWT + org-scoping (patrón existente en tasacion.ts)

5. Crear migraciones SQL en supabase/migrations/${vertical.id}_*.sql:
   - Tabla ${vertical.id}_items (id, org_id, name, data jsonb, created_at, updated_at)
   - Índices en org_id, created_at
   - RLS policies (patrón existente)

6. Integración con billing:
   - Usar patrón de tasacionKeys.ts para checkout Mercado Pago
   - Planes: Free (limitado), Starter ($29/mes), Pro ($99/mes), Enterprise ($299/mes)

7. Documentación:
   - README en landing-next/src/app/dashboard/${vertical.id}/README.md
   - Descripción de features, APIs, pricing

8. Tests:
   - Al menos 3 tests unitarios para componentes clave
   - Al menos 2 tests de API routes

ESTILO:
- Seguir patrones de verticales existentes (family, school, enterprise)
- Usar Tailwind CSS + shadcn/ui components
- Dark mode por defecto
- Español rioplatense en UI
- No exponer internals (sidecar, Rust, etc.)

Conexión con activos existentes: ${vertical.connects}
`;
}

// Función de auto-reparación
async function autoRepair(vertical, error, context) {
  console.log(`  🔧 Auto-reparando ${vertical.name}...`);
  
  // Consultar a LLM para sugerir fix
  const repairPrompt = `El agente falló al crear el vertical "${vertical.name}".
Error: ${error}
Contexto: ${JSON.stringify(context, null, 2)}

Por favor, sugiere un fix concreto para que la tarea pueda completarse.
Si el problema es de código, proporciona el diff exacto.
Si el problema es de configuración, proporciona los pasos a seguir.`;

  try {
    const res = await executeTask('llm_generate', 'CodeGenerationAgent', {
      instruction: repairPrompt,
      mode: 'fast',
    });
    
    if (res.success) {
      console.log(`  ✅ Fix sugerido recibido`);
      return res.data.result?.suggestion || res.data.result;
    }
  } catch (err) {
    console.error(`  ❌ Auto-reparación falló: ${err.message}`);
  }
  
  return null;
}

// Ejecutar delegación
async function delegateVertical(vertical) {
  console.log(`\n📦 Creando ${vertical.name} (${vertical.id})...`);
  
  const instruction = generateVerticalInstruction(vertical);
  
  if (dryRun) {
    console.log(`  [DRY-RUN] Instrucción generada (${instruction.length} chars)`);
    console.log(`  [DRY-RUN] Se ejecutaría en: ${vertical.route}`);
    return { success: true, dryRun: true };
  }
  
  // Delegar a CodeGenerationAgent
  const result = await executeTask('code_generation', 'CodeGenerationAgent', {
    instruction,
    allowed_files: [
      { path: `landing-next/src/app/dashboard/${vertical.id}/page.tsx`, mode: 'Create' },
      { path: `landing-next/src/components/${vertical.id}/${vertical.id.charAt(0).toUpperCase() + vertical.id.slice(1)}Dashboard.tsx`, mode: 'Create' },
      { path: `server/routes/${vertical.id}.ts`, mode: 'Create' },
    ],
    language: 'typescript',
    natural_language: 'es',
    repo: 'byebut-remix',
  }, background);
  
  if (result.success) {
    console.log(`  ✅ Delegado exitosamente`);
    if (background && result.taskId) {
      console.log(`  ⏳ Task ID: ${result.taskId} (background)`);
    }
    return { success: true, taskId: result.taskId || result.data?.task_id };
  } else {
    console.log(`  ❌ Falló: ${result.error || result.data?.error}`);
    
    // Auto-reparación
    const fix = await autoRepair(vertical, result.error || result.data?.error, {
      vertical: vertical.id,
      instruction: instruction.substring(0, 500),
    });
    
    if (fix) {
      console.log(`  🔄 Reintentando con fix...`);
      // Reintentar con contexto adicional
      const retryResult = await executeTask('code_generation', 'CodeGenerationAgent', {
        instruction: instruction + `\n\nFIX SUGERIDO:\n${fix}`,
        allowed_files: [
          { path: `landing-next/src/app/dashboard/${vertical.id}/page.tsx`, mode: 'Create' },
          { path: `landing-next/src/components/${vertical.id}/${vertical.id.charAt(0).toUpperCase() + vertical.id.slice(1)}Dashboard.tsx`, mode: 'Create' },
          { path: `server/routes/${vertical.id}.ts`, mode: 'Create' },
        ],
        language: 'typescript',
        natural_language: 'es',
        repo: 'byebut-remix',
      }, background);
      
      if (retryResult.success) {
        console.log(`  ✅ Reintento exitoso`);
        return { success: true, taskId: retryResult.data.task_id, repaired: true };
      }
    }
    
    return { success: false, error: result.error || result.data?.error };
  }
}

// Ejecutar en paralelo (máx 3 simultáneos)
async function runParallel(tasks, concurrency = 3) {
  const results = [];
  const executing = [];
  
  for (const task of tasks) {
    const promise = delegateVertical(task).then(result => {
      results.push({ vertical: task, result });
      executing.splice(executing.indexOf(promise), 1);
    });
    
    executing.push(promise);
    
    if (executing.length >= concurrency) {
      await Promise.race(executing);
    }
  }
  
  await Promise.all(executing);
  return results;
}

// Main
(async () => {
  if (!SIDECAR_KEY) {
    console.error('❌ SIDECAR_API_KEY no encontrada en .env');
    process.exit(1);
  }
  
  // Verificar que el sidecar esté vivo
  try {
    const healthRes = await fetch(`${SIDECAR_URL}/health`);
    if (!healthRes.ok) throw new Error('Sidecar no responde');
    const health = await healthRes.json();
    console.log(`✓ Sidecar vivo: ${health.service} (${health.subagents_count} agentes)`);
  } catch (err) {
    console.error(`❌ Sidecar no disponible: ${err.message}`);
    process.exit(1);
  }
  
  const results = await runParallel(toExecute, 3);
  
  // Resumen
  console.log(`\n=== Resumen ===`);
  const succeeded = results.filter(r => r.result.success).length;
  const failed = results.filter(r => !r.result.success).length;
  
  console.log(`✅ Exitosos: ${succeeded}`);
  console.log(`❌ Fallidos: ${failed}`);
  
  if (failed > 0) {
    console.log(`\nFallidos:`);
    results.filter(r => !r.result.success).forEach(r => {
      console.log(`  - ${r.vertical.name}: ${r.result.error}`);
    });
  }
  
  if (background) {
    console.log(`\n💡 Las tareas están corriendo en background. Verificá con:`);
    console.log(`   curl -H "X-Sidecar-Key: ${SIDECAR_KEY}" ${SIDECAR_URL}/api/v1/subagents/tasks`);
  }
})();
