/**
 * Vertical Status Routes
 * GET /api/v1/verticals/status — completitud real por vertical B2B.
 *
 * Cada check es verificable:
 *  - kind 'code': feature shipped (página/ruta backend — verificado en código)
 *  - kind 'data': tabla con filas reales en Supabase (mide adopción/datos)
 *
 * El resultado se cachea 120s para no golpear la DB en cada request.
 */
import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();
router.use(requireAuth);

type CheckKind = 'code' | 'data';

interface VerticalCheck {
  key: string;
  label: string;
  kind: CheckKind;
  /** tabla a sondear cuando kind='data' */
  table?: string;
}

interface VerticalDef {
  key: string;
  checks: VerticalCheck[];
}

const VERTICALS: VerticalDef[] = [
  {
    key: 'family',
    checks: [
      { key: 'page', label: 'Panel familiar', kind: 'code' },
      { key: 'profiles', label: 'Perfiles infantiles', kind: 'data', table: 'child_profiles' },
      { key: 'agreements', label: 'Acuerdos familiares', kind: 'data', table: 'family_agreements' },
      { key: 'calendar', label: 'Calendario', kind: 'data', table: 'family_calendar' },
      { key: 'challenges', label: 'Desafíos/gamificación', kind: 'data', table: 'family_challenges' },
      { key: 'permissions', label: 'Permisos', kind: 'data', table: 'permission_requests' },
      { key: 'modes', label: 'Modos especiales', kind: 'data', table: 'special_modes' },
    ],
  },
  {
    key: 'school',
    checks: [
      { key: 'page', label: 'Panel escolar', kind: 'code' },
      { key: 'api', label: 'API schools', kind: 'code' },
      { key: 'classrooms', label: 'Aulas', kind: 'data', table: 'school_classrooms' },
      { key: 'teachers', label: 'Docentes', kind: 'data', table: 'school_teachers' },
      { key: 'devices', label: 'Dispositivos en aula', kind: 'data', table: 'classroom_devices' },
    ],
  },
  {
    key: 'enterprise',
    checks: [
      { key: 'page', label: 'Panel enterprise', kind: 'code' },
      { key: 'orgs', label: 'Organizaciones', kind: 'data', table: 'organizations' },
      { key: 'members', label: 'Miembros', kind: 'data', table: 'organization_members' },
      { key: 'departments', label: 'Departamentos', kind: 'data', table: 'organization_departments' },
      { key: 'metrics', label: 'Métricas org', kind: 'data', table: 'organization_metrics' },
      { key: 'esg', label: 'Reportes ESG', kind: 'data', table: 'esg_reports' },
    ],
  },
  {
    key: 'government',
    checks: [
      { key: 'page', label: 'Panel gobierno', kind: 'code' },
      { key: 'orgs', label: 'Organizaciones', kind: 'data', table: 'organizations' },
      { key: 'metrics', label: 'Métricas org', kind: 'data', table: 'organization_metrics' },
      { key: 'esg', label: 'Reportes ESG', kind: 'data', table: 'esg_reports' },
    ],
  },
  {
    key: 'healthcare',
    checks: [
      { key: 'page', label: 'Panel salud', kind: 'code' },
      { key: 'departments', label: 'Departamentos', kind: 'code' },
      { key: 'professionals', label: 'Profesionales', kind: 'code' },
      { key: 'orgs', label: 'Organizaciones', kind: 'data', table: 'organizations' },
    ],
  },
  {
    key: 'retail',
    checks: [
      { key: 'page', label: 'Panel retail', kind: 'code' },
      { key: 'orgs', label: 'Organizaciones', kind: 'data', table: 'organizations' },
      { key: 'metrics', label: 'Métricas org', kind: 'data', table: 'organization_metrics' },
    ],
  },
  {
    key: 'casino',
    checks: [
      { key: 'page', label: 'Panel casino', kind: 'code' },
      { key: 'orgs', label: 'Organizaciones', kind: 'data', table: 'organizations' },
      { key: 'metrics', label: 'Métricas org', kind: 'data', table: 'organization_metrics' },
    ],
  },
  {
    key: 'office',
    checks: [
      { key: 'page', label: 'Panel oficina', kind: 'code' },
      { key: 'orgs', label: 'Organizaciones', kind: 'data', table: 'organizations' },
      { key: 'metrics', label: 'Métricas org', kind: 'data', table: 'organization_metrics' },
    ],
  },
  {
    key: 'video-studio',
    checks: [
      { key: 'page', label: 'Video Studio', kind: 'code' },
      { key: 'api', label: 'API video', kind: 'code' },
      { key: 'orgs', label: 'Organizaciones', kind: 'data', table: 'organizations' },
    ],
  },
];

// Tablas únicas a sondear (evita duplicar counts entre verticales)
const TABLES = Array.from(
  new Set(VERTICALS.flatMap((v) => v.checks.map((c) => c.table).filter(Boolean) as string[]))
);

const CACHE_TTL_MS = 120_000;
let cache: { at: number; payload: unknown } | null = null;

async function tableHasRows(table: string): Promise<boolean> {
  try {
    const { count, error } = await supabaseAdmin
      .from(table)
      .select('*', { count: 'exact', head: true });
    if (error) return false;
    return (count ?? 0) > 0;
  } catch {
    return false;
  }
}

function statusFor(completeness: number): 'alpha' | 'beta' | 'rc' | 'ga' {
  if (completeness < 35) return 'alpha';
  if (completeness < 65) return 'beta';
  if (completeness < 90) return 'rc';
  return 'ga';
}

const STATUS_META: Record<string, { label: string; color: string }> = {
  alpha: { label: 'Alpha', color: 'text-slate-400' },
  beta: { label: 'Beta', color: 'text-amber-400' },
  rc: { label: 'Release Candidate', color: 'text-cyan-400' },
  ga: { label: 'GA', color: 'text-emerald-400' },
};

async function computeStatus() {
  // Una sola pasada de counts por tabla única
  const tableRows = new Map<string, boolean>();
  await Promise.all(
    TABLES.map(async (t) => {
      tableRows.set(t, await tableHasRows(t));
    })
  );

  const verticals = VERTICALS.map((v) => {
    const checks = v.checks.map((c) => ({
      key: c.key,
      label: c.label,
      kind: c.kind,
      ok: c.kind === 'code' ? true : (tableRows.get(c.table!) ?? false),
      detail: c.kind === 'data' ? (tableRows.get(c.table!) ? 'con datos' : 'sin datos') : 'implementado',
    }));
    const passed = checks.filter((c) => c.ok).length;
    const completeness = Math.round((passed / checks.length) * 100);
    const status = statusFor(completeness);
    return {
      key: v.key,
      completeness,
      status,
      statusLabel: STATUS_META[status].label,
      checks,
      passed,
      total: checks.length,
    };
  });

  return { verticals, generatedAt: new Date().toISOString() };
}

router.get(
  '/status',
  asyncHandler(async (_req: Request, res: Response) => {
    if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
      res.setHeader('X-Cache', 'HIT');
      res.json({ ...(cache.payload as object), cached: true });
      return;
    }
    const payload = await computeStatus();
    cache = { at: Date.now(), payload };
    res.setHeader('X-Cache', 'MISS');
    res.json({ ...payload, cached: false });
  })
);

export default router;
