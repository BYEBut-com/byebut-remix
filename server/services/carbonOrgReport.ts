/**
 * Reporting de carbono agregado por organización (verticales School/Enterprise).
 *
 * Reglas de honestidad:
 *  - Scope 1/3 solo reporta actividades registradas en emission_activities
 *    (factor de activity_emission_factors). Sin actividades → gap declarado.
 *  - Scope 2 tiene DOS números distintos y no se mezclan:
 *      avoided  = reducción medida por telemetría (carbon_metrics/carbon_logs)
 *      gross    = consumo declarado en emission_activities (grid/cloud kWh)
 *    Dual reporting: location-based (factor regional) vs market-based
 *    (descuento por EACs/RECs vigentes — aproximación documentada).
 *  - Forecast = regresión lineal OLS sobre serie mensual real; se etiqueta
 *    method:'ols_trend' y nunca se presenta como predicción del sidecar.
 */

import { supabaseAdmin } from './supabaseClient.js';
import { getEmissionFactor } from './emissionFactors.js';

// ─── Acceso ──────────────────────────────────────────────────────────────────

export async function assertOrgAccess(
  orgId: string,
  userId: string
): Promise<{ id: string; country: string | null; owner_user_id: string | null } | null> {
  const { data: org } = await supabaseAdmin
    .from('organizations')
    .select('id, country, owner_user_id')
    .eq('id', orgId)
    .maybeSingle();
  if (!org) return null;
  if (org.owner_user_id === userId) return org;
  const { data: member } = await supabaseAdmin
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', userId)
    .not('accepted_at', 'is', null)
    .maybeSingle();
  return member ? org : null;
}

async function getOrgMemberIds(orgId: string): Promise<string[]> {
  const [{ data: members }, { data: org }] = await Promise.all([
    supabaseAdmin
      .from('organization_members')
      .select('user_id')
      .eq('org_id', orgId)
      .not('accepted_at', 'is', null),
    supabaseAdmin.from('organizations').select('owner_user_id').eq('id', orgId).maybeSingle(),
  ]);
  const ids = new Set<string>((members || []).map((m: any) => m.user_id).filter(Boolean));
  if (org?.owner_user_id) ids.add(org.owner_user_id);
  return [...ids];
}

// ─── País → región de grid ───────────────────────────────────────────────────

const LATAM = new Set([
  'ar', 'bo', 'br', 'cl', 'co', 'cr', 'cu', 'do', 'ec', 'sv', 'gt', 'hn', 'mx', 'ni', 'pa',
  'py', 'pe', 'uy', 've',
]);
const EUROPE = new Set([
  'at', 'be', 'bg', 'hr', 'cy', 'cz', 'dk', 'ee', 'fi', 'fr', 'de', 'gr', 'hu', 'ie', 'it',
  'lv', 'lt', 'lu', 'mt', 'nl', 'pl', 'pt', 'ro', 'sk', 'si', 'es', 'se', 'gb', 'no', 'ch',
]);
const NA = new Set(['us', 'ca']);

export function countryToRegion(country?: string | null): string {
  const c = (country || '').trim().toLowerCase();
  if (!c) return 'global';
  if (LATAM.has(c)) return 'latam';
  if (EUROPE.has(c)) return 'europe';
  if (NA.has(c)) return 'north_america';
  return 'global';
}

// ─── Actividades Scope 1/3 (+ consumo Scope 2) ───────────────────────────────

const GRID_CATEGORIES = new Set(['grid_electricity', 'cloud_compute']);

export interface EmissionActivityInput {
  scope: 'scope_1' | 'scope_2' | 'scope_3';
  category: string;
  activity_value: number;
  activity_unit: string;
  activity_date: string; // YYYY-MM-DD
  region?: string;
  source?: string;
  notes?: string;
}

export async function recordEmissionActivity(
  orgId: string,
  input: EmissionActivityInput,
  userId: string
) {
  if (!Number.isFinite(input.activity_value) || input.activity_value < 0) {
    throw new Error('INVALID_ACTIVITY_VALUE');
  }
  if (!['scope_1', 'scope_2', 'scope_3'].includes(input.scope)) {
    throw new Error('INVALID_SCOPE');
  }
  if (input.scope === 'scope_2' && !GRID_CATEGORIES.has(input.category)) {
    throw new Error('SCOPE_2_REQUIRES_GRID_CATEGORY');
  }

  // Factor más reciente vigente para (category, unit)
  const { data: factor, error: fErr } = await supabaseAdmin
    .from('activity_emission_factors')
    .select('factor_kg_co2e_per_unit, source, methodology')
    .eq('category', input.category)
    .eq('unit', input.activity_unit)
    .order('valid_from', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fErr) throw new Error(`FACTOR_LOOKUP_FAILED: ${fErr.message}`);
  if (!factor) throw new Error(`FACTOR_NOT_FOUND: ${input.category}/${input.activity_unit}`);

  const region = input.region || 'global';
  let factorPerUnit = Number(factor.factor_kg_co2e_per_unit);
  let factorSource = factor.source;

  // Categorías grid: factor 1.0 → aplicar factor de red regional real
  if (GRID_CATEGORIES.has(input.category)) {
    const grid = await getEmissionFactor(region);
    factorPerUnit = grid.factor_kg_co2e_per_kwh;
    factorSource = grid.source;
  }

  const co2eKg = input.activity_value * factorPerUnit;

  const { data, error } = await supabaseAdmin
    .from('emission_activities')
    .insert({
      organization_id: orgId,
      scope: input.scope,
      category: input.category,
      activity_value: input.activity_value,
      activity_unit: input.activity_unit,
      activity_date: input.activity_date,
      factor_kg_co2e_per_unit: factorPerUnit,
      factor_source: factorSource,
      co2e_kg: co2eKg,
      region: GRID_CATEGORIES.has(input.category) ? region : null,
      source: input.source || null,
      notes: input.notes || null,
      created_by: userId,
    })
    .select()
    .single();

  if (error) throw new Error(`ACTIVITY_INSERT_FAILED: ${error.message}`);
  return data;
}

// ─── EACs (RECs) ─────────────────────────────────────────────────────────────

export async function registerEac(
  orgId: string,
  input: {
    certificate_type: string;
    serial_number?: string;
    volume_mwh: number;
    generation_source?: string;
    country?: string;
    vintage_year?: number;
    valid_from?: string;
    valid_to?: string;
    certificate_url?: string;
  },
  userId: string
) {
  if (!Number.isFinite(input.volume_mwh) || input.volume_mwh <= 0) {
    throw new Error('INVALID_VOLUME');
  }
  const { data, error } = await supabaseAdmin
    .from('energy_attribute_certificates')
    .insert({
      organization_id: orgId,
      certificate_type: input.certificate_type,
      serial_number: input.serial_number || null,
      volume_mwh: input.volume_mwh,
      generation_source: input.generation_source || null,
      country: input.country || null,
      vintage_year: input.vintage_year || null,
      valid_from: input.valid_from || null,
      valid_to: input.valid_to || null,
      certificate_url: input.certificate_url || null,
      created_by: userId,
    })
    .select()
    .single();
  if (error) throw new Error(`EAC_INSERT_FAILED: ${error.message}`);
  return data;
}

// ─── Reporte agregado ────────────────────────────────────────────────────────

export async function buildOrgCarbonReport(orgId: string, startISO: string, endISO: string) {
  const memberIds = await getOrgMemberIds(orgId);
  const inFilter = memberIds.length ? `(${memberIds.map((id) => `"${id}"`).join(',')})` : '()';

  const [metricsRes, logsRes, txRes, purchasesRes, activitiesRes, eacsRes, orgRes] =
    await Promise.all([
      memberIds.length
        ? supabaseAdmin
            .from('carbon_metrics')
            .select('avoided_kg, scope, created_at')
            .in('user_id', memberIds)
            .gte('created_at', startISO)
            .lte('created_at', endISO)
        : Promise.resolve({ data: [] as any[] }),
      memberIds.length
        ? supabaseAdmin
            .from('carbon_logs')
            .select('co2_grams, metadata, created_at')
            .in('user_id', memberIds)
            .gte('created_at', startISO)
            .lte('created_at', endISO)
        : Promise.resolve({ data: [] as any[] }),
      supabaseAdmin
        .from('carbon_transactions')
        .select('type, amount, co2_avoided_kg, scope, status, created_at')
        .eq('organization_id', orgId)
        .gte('created_at', startISO)
        .lte('created_at', endISO),
      supabaseAdmin
        .from('carbon_purchases')
        .select('total_tons, amount_kg, status, purchased_at')
        .eq('organization_id', orgId)
        .eq('status', 'completed')
        .gte('purchased_at', startISO)
        .lte('purchased_at', endISO),
      supabaseAdmin
        .from('emission_activities')
        .select('scope, category, co2e_kg, activity_value, activity_unit, activity_date')
        .eq('organization_id', orgId)
        .gte('activity_date', startISO.slice(0, 10))
        .lte('activity_date', endISO.slice(0, 10)),
      supabaseAdmin
        .from('energy_attribute_certificates')
        .select('volume_mwh, retired, valid_from, valid_to, certificate_type')
        .eq('organization_id', orgId),
      supabaseAdmin.from('organizations').select('country, size').eq('id', orgId).maybeSingle(),
    ]);

  const metrics = metricsRes.data || [];
  const logs = logsRes.data || [];
  const activities = activitiesRes.data || [];
  const eacs = eacsRes.data || [];

  // ── Scope 2 avoided (telemetría) ──
  const avoidedKg =
    metrics.reduce((s: number, m: any) => s + Number(m.avoided_kg || 0), 0) +
    logs.reduce((s: number, l: any) => s + Number(l.co2_grams || 0) / 1000, 0);

  // ── Gross por scope (actividades declaradas) ──
  const grossByScope: Record<string, number> = { scope_1: 0, scope_2: 0, scope_3: 0 };
  const grossByCategory: Record<string, number> = {};
  let scope2Kwh = 0;
  for (const a of activities as any[]) {
    const kg = Number(a.co2e_kg || 0);
    grossByScope[a.scope] = (grossByScope[a.scope] || 0) + kg;
    grossByCategory[a.category] = (grossByCategory[a.category] || 0) + kg;
    if (GRID_CATEGORIES.has(a.category)) scope2Kwh += Number(a.activity_value || 0);
  }

  // ── Dual reporting Scope 2 ──
  const region = countryToRegion(orgRes.data?.country);
  const grid = await getEmissionFactor(region);
  const eacKwh = (eacs as any[])
    .filter((e) => {
      if (e.retired) return true; // retirado = aplicado
      // vigente por fechas si no está retirado explícitamente
      const now = Date.now();
      const vf = e.valid_from ? new Date(e.valid_from).getTime() : 0;
      const vt = e.valid_to ? new Date(e.valid_to).getTime() : Infinity;
      return now >= vf && now <= vt;
    })
    .reduce((s: number, e: any) => s + Number(e.volume_mwh || 0) * 1000, 0);

  const scope2LocationT = (scope2Kwh * grid.factor_kg_co2e_per_kwh) / 1000;
  const coveredKwh = Math.min(eacKwh, scope2Kwh);
  const scope2MarketT =
    scope2Kwh > 0
      ? ((scope2Kwh - coveredKwh) * grid.factor_kg_co2e_per_kwh) / 1000
      : null;

  // ── Retiros ──
  const retiredTons = (purchasesRes.data || []).reduce(
    (s: number, p: any) => s + Number(p.total_tons ?? (p.amount_kg || 0) / 1000),
    0
  );

  // ── Transactions del ledger ──
  const txRows = txRes.data || [];
  const earnedCredits = txRows
    .filter((t: any) => t.type === 'earned')
    .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);

  return {
    organization_id: orgId,
    period: { start: startISO, end: endISO },
    members_instrumented: memberIds.length,
    scopes_gross_tCO2e: {
      scope_1: { covered: (activities as any[]).some((a) => a.scope === 'scope_1'), value: (grossByScope.scope_1 ?? 0) / 1000, categories: pickCategories(grossByCategory, 'scope_1', activities) },
      scope_2: {
        covered: scope2Kwh > 0,
        location_based_tCO2e: scope2LocationT,
        market_based_tCO2e: scope2MarketT,
        market_based_method: 'eac_adjusted_location_factor',
        grid_region: region,
        grid_factor_source: grid.source,
        consumption_kwh: scope2Kwh,
        eac_covered_kwh: coveredKwh,
        note: scope2Kwh === 0 ? 'Sin consumo eléctrico declarado en emission_activities' : undefined,
      },
      scope_3: { covered: (activities as any[]).some((a) => a.scope === 'scope_3'), value: (grossByScope.scope_3 ?? 0) / 1000, categories: pickCategories(grossByCategory, 'scope_3', activities) },
    },
    scopes_avoided: {
      scope_2_device_telemetry_tCO2e: avoidedKg / 1000,
      note: 'Reducción medida por telemetría de dispositivos (no es inventario gross)',
    },
    mitigation: {
      credits_retired_tCO2e: retiredTons,
      earned_credits_period: earnedCredits,
    },
    eacs: {
      registered_mwh: (eacs as any[]).reduce((s: number, e: any) => s + Number(e.volume_mwh || 0), 0),
      applied_kwh: coveredKwh,
    },
    generated_at: new Date().toISOString(),
  };
}

function pickCategories(
  grossByCategory: Record<string, number>,
  scope: string,
  activities: any[]
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of activities) {
    if (a.scope !== scope) continue;
    out[a.category] = (out[a.category] || 0) + Number(a.co2e_kg || 0) / 1000;
  }
  return out;
}

// ─── Forecast (OLS honesto) ──────────────────────────────────────────────────

export async function buildCarbonForecast(orgId: string, months = 12) {
  const memberIds = await getOrgMemberIds(orgId);
  if (!memberIds.length) return { error: 'NO_MEMBERS' };

  const since = new Date();
  since.setMonth(since.getMonth() - 24);

  const [metricsRes, logsRes] = await Promise.all([
    supabaseAdmin
      .from('carbon_metrics')
      .select('avoided_kg, created_at')
      .in('user_id', memberIds)
      .gte('created_at', since.toISOString()),
    supabaseAdmin
      .from('carbon_logs')
      .select('co2_grams, created_at')
      .in('user_id', memberIds)
      .gte('created_at', since.toISOString()),
  ]);

  // Serie mensual kg
  const monthly = new Map<string, number>();
  const add = (d: string, kg: number) => {
    const key = d.slice(0, 7);
    monthly.set(key, (monthly.get(key) || 0) + kg);
  };
  for (const m of metricsRes.data || []) add(m.created_at, Number(m.avoided_kg || 0));
  for (const l of logsRes.data || []) add(l.created_at, Number(l.co2_grams || 0) / 1000);

  const points = [...monthly.entries()].sort().map(([k, v]) => ({ t: k, kg: v }));
  if (points.length < 2) {
    return {
      method: 'ols_trend',
      available: false,
      reason: 'INSUFFICIENT_HISTORY',
      months_of_data: points.length,
    };
  }

  // OLS: kg = a + b*monthIndex
  const n = points.length;
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  points.forEach((p, i) => {
    sx += i; sy += p.kg; sxy += i * p.kg; sxx += i * i;
  });
  const denom = n * sxx - sx * sx;
  const b = denom === 0 ? 0 : (n * sxy - sx * sy) / denom;
  const a = (sy - b * sx) / n;

  const forecast = [];
  const now = new Date();
  for (let i = 1; i <= months; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    forecast.push({ month: key, projected_kg: Math.max(0, a + b * (n - 1 + i)) });
  }

  return {
    method: 'ols_trend',
    available: true,
    months_of_data: n,
    historical_monthly_kg: points,
    trend_kg_per_month: b,
    forecast,
    disclaimer: 'Proyección estadística sobre datos propios; no es predicción del motor de predicción ni garantía.',
  };
}
