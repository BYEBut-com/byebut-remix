#!/usr/bin/env node
/**
 * complete-verticals.mjs — Completa los archivos faltantes de los verticales generados.
 *
 * Uso:
 *   node scripts/complete-verticals.mjs --vertical real-estate
 *   node scripts/complete-verticals.mjs --all
 *   node scripts/complete-verticals.mjs --all --dry-run
 */

import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SIDECAR_URL = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
let SIDECAR_KEY = '';

// Parsear args
const args = process.argv.slice(2);
let verticalArg = null;
let allFlag = false;
let dryRun = false;

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--vertical' && i + 1 < args.length) {
    verticalArg = args[++i];
  } else if (arg.startsWith('--vertical=')) {
    verticalArg = arg.split('=')[1];
  } else if (arg === '--all') {
    allFlag = true;
  } else if (arg === '--dry-run') {
    dryRun = true;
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

// Verticales a completar
const VERTICALS = [
  { id: 'real-estate', name: 'Real Estate Hub', route: '/dashboard/real-estate' },
  { id: 'fintech', name: 'Fintech Hub', route: '/dashboard/fintech' },
  { id: 'energy', name: 'Energy Hub', route: '/dashboard/energy' },
  { id: 'logistics', name: 'Logistics Hub', route: '/dashboard/logistics' },
];

// Filtrar verticales
let toComplete = VERTICALS;
if (verticalArg) {
  toComplete = VERTICALS.filter(v => v.id === verticalArg);
} else if (!allFlag) {
  console.error('Especificá --vertical=ID o --all');
  process.exit(1);
}

console.log(`\n=== ByeBut Verticals Completion ===`);
console.log(`Verticales a completar: ${toComplete.length}\n`);

// Función para verificar archivos existentes
function checkFiles(vertical) {
  const files = {
    page: `landing-next/src/app/dashboard/${vertical.id}/page.tsx`,
    components: `landing-next/src/components/${vertical.id}/`,
    route: `server/routes/${vertical.id}.ts`,
    migration: `supabase/migrations/${vertical.id}_items.sql`,
  };
  
  return {
    page: existsSync(join(ROOT, files.page)),
    components: existsSync(join(ROOT, files.components)),
    route: existsSync(join(ROOT, files.route)),
    migration: existsSync(join(ROOT, files.migration)),
  };
}

// Función para generar componentes
function generateComponents(vertical) {
  const componentName = vertical.id.charAt(0).toUpperCase() + vertical.id.slice(1);
  return `
// ${componentName}Dashboard.tsx
import React from 'react';

interface ${componentName}DashboardProps {
  metrics?: any;
  items?: any[];
}

export function ${componentName}Dashboard({ metrics, items }: ${componentName}DashboardProps) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI Cards */}
      </div>
      <div className="bg-white rounded-lg shadow p-6">
        {/* Main content */}
      </div>
    </div>
  );
}

// ${componentName}Card.tsx
export function ${componentName}Card({ title, value, trend }: any) {
  return (
    <div className="bg-white rounded-lg shadow p-4">
      <p className="text-sm text-gray-600">{title}</p>
      <p className="text-2xl font-bold">{value}</p>
      {trend && <p className="text-sm text-green-600">{trend}</p>}
    </div>
  );
}

// ${componentName}Table.tsx
export function ${componentName}Table({ items, columns }: any) {
  return (
    <div className="bg-white rounded-lg shadow overflow-hidden">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            {columns.map((col: any) => (
              <th key={col.key} className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {items.map((item: any) => (
            <tr key={item.id}>
              {columns.map((col: any) => (
                <td key={col.key} className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {item[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
`;
}

// Función para generar ruta Express
function generateRoute(vertical) {
  return `
import { Router } from 'express';
import { requireAuthDevBypass } from '../middleware/auth.js';
import { resolveOrg } from '../utils/org.js';
import { db } from '../services/supabase.js';

const router = Router();
const TABLE = '${vertical.id}_items';

// GET /api/v1/${vertical.id}/dashboard — KPIs
router.get('/dashboard', requireAuthDevBypass, async (req, res) => {
  try {
    const org = await resolveOrg(req);
    if (!org) return res.status(404).json({ error: 'NO_ORGANIZATION' });
    
    const { data, error } = await db
      .from(TABLE)
      .select('*')
      .eq('org_id', org.id);
    
    if (error) throw error;
    
    const metrics = {
      total: data?.length || 0,
      active: data?.filter((i: any) => i.status === 'active').length || 0,
      revenue: data?.reduce((sum: number, i: any) => sum + (i.revenue || 0), 0) || 0,
    };
    
    res.json({ success: true, metrics, items: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/${vertical.id}/items — listado
router.get('/items', requireAuthDevBypass, async (req, res) => {
  try {
    const org = await resolveOrg(req);
    if (!org) return res.status(404).json({ error: 'NO_ORGANIZATION' });
    
    const { data, error } = await db
      .from(TABLE)
      .select('*')
      .eq('org_id', org.id)
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    res.json({ success: true, items: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/${vertical.id}/items — crear
router.post('/items', requireAuthDevBypass, async (req, res) => {
  try {
    const org = await resolveOrg(req);
    if (!org) return res.status(404).json({ error: 'NO_ORGANIZATION' });
    
    const { name, data } = req.body;
    const { data: item, error } = await db
      .from(TABLE)
      .insert({ org_id: org.id, name, data, status: 'active' })
      .select()
      .single();
    
    if (error) throw error;
    res.status(201).json({ success: true, item });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/v1/${vertical.id}/items/:id — actualizar
router.put('/items/:id', requireAuthDevBypass, async (req, res) => {
  try {
    const org = await resolveOrg(req);
    if (!org) return res.status(404).json({ error: 'NO_ORGANIZATION' });
    
    const { id } = req.params;
    const { name, data, status } = req.body;
    
    const { data: item, error } = await db
      .from(TABLE)
      .update({ name, data, status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('org_id', org.id)
      .select()
      .single();
    
    if (error) throw error;
    res.json({ success: true, item });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/v1/${vertical.id}/items/:id — eliminar
router.delete('/items/:id', requireAuthDevBypass, async (req, res) => {
  try {
    const org = await resolveOrg(req);
    if (!org) return res.status(404).json({ error: 'NO_ORGANIZATION' });
    
    const { id } = req.params;
    const { error } = await db
      .from(TABLE)
      .delete()
      .eq('id', id)
      .eq('org_id', org.id);
    
    if (error) throw error;
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
`;
}

// Función para generar migración SQL
function generateMigration(vertical) {
  return `-- ${vertical.name} items table
CREATE TABLE IF NOT EXISTS ${vertical.id}_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  data JSONB DEFAULT '{}',
  status TEXT DEFAULT 'active',
  revenue DECIMAL(10,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_${vertical.id}_items_org_id ON ${vertical.id}_items(org_id);
CREATE INDEX IF NOT EXISTS idx_${vertical.id}_items_created_at ON ${vertical.id}_items(created_at DESC);

-- RLS policies
ALTER TABLE ${vertical.id}_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their org items" ON ${vertical.id}_items
  FOR SELECT USING (org_id IN (
    SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
  ));

CREATE POLICY "Users can insert their org items" ON ${vertical.id}_items
  FOR INSERT WITH CHECK (org_id IN (
    SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
  ));

CREATE POLICY "Users can update their org items" ON ${vertical.id}_items
  FOR UPDATE USING (org_id IN (
    SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
  ));

CREATE POLICY "Users can delete their org items" ON ${vertical.id}_items
  FOR DELETE USING (org_id IN (
    SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
  ));
`;
}

// Completar vertical
async function completeVertical(vertical) {
  console.log(`\n📦 Completando ${vertical.name} (${vertical.id})...`);
  
  const files = checkFiles(vertical);
  const missing = [];
  
  if (!files.page) missing.push('page.tsx');
  if (!files.components) missing.push('components/');
  if (!files.route) missing.push('route.ts');
  if (!files.migration) missing.push('migration.sql');
  
  if (missing.length === 0) {
    console.log(`  ✅ Ya está completo`);
    return { success: true, alreadyComplete: true };
  }
  
  console.log(`  ⚠️ Faltan: ${missing.join(', ')}`);
  
  if (dryRun) {
    console.log(`  [DRY-RUN] Se crearían los archivos faltantes`);
    return { success: true, dryRun: true };
  }
  
  // Crear componentes
  if (!files.components) {
    const componentDir = join(ROOT, `landing-next/src/components/${vertical.id}`);
    mkdirSync(componentDir, { recursive: true });
    const componentName = vertical.id.charAt(0).toUpperCase() + vertical.id.slice(1);
    
    writeFileSync(join(componentDir, `${componentName}Dashboard.tsx`), generateComponents(vertical));
    console.log(`  ✅ Creado ${componentName}Dashboard.tsx`);
  }
  
  // Crear ruta Express
  if (!files.route) {
    const routePath = join(ROOT, `server/routes/${vertical.id}.ts`);
    writeFileSync(routePath, generateRoute(vertical));
    console.log(`  ✅ Creado server/routes/${vertical.id}.ts`);
  }
  
  // Crear migración SQL
  if (!files.migration) {
    const migrationPath = join(ROOT, `supabase/migrations/${vertical.id}_items.sql`);
    writeFileSync(migrationPath, generateMigration(vertical));
    console.log(`  ✅ Creado supabase/migrations/${vertical.id}_items.sql`);
  }
  
  return { success: true, completed: missing };
}

// Ejecutar completitud
(async () => {
  const results = [];
  for (const vertical of toComplete) {
    const result = await completeVertical(vertical);
    results.push({ vertical, result });
  }
  
  // Resumen
  console.log(`\n=== Resumen ===`);
  const completed = results.filter(r => r.result.success).length;
  const failed = results.filter(r => !r.result.success).length;
  
  console.log(`✅ Completados: ${completed}`);
  console.log(`❌ Fallidos: ${failed}`);
  
  if (failed > 0) {
    console.log(`\nFallidos:`);
    results.filter(r => !r.result.success).forEach(r => {
      console.log(`  - ${r.vertical.name}: ${r.result.error}`);
    });
  }
})();
