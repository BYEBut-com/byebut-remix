'use client';

export interface OrganizationOption {
  id: string;
  name: string;
}

export interface EnergyItem {
  id: string;
  org_id?: string;
  name: string;
  status: string;
  revenue: number;
  data: Record<string, unknown>;
  created_at: string;
  updated_at?: string;
}

export interface EnergyDashboardData {
  metrics: {
    total: number;
    active: number;
    revenue: number;
  };
  items: EnergyItem[];
}

export interface OrgCarbonReport {
  organization_id: string;
  period: { start: string; end: string };
  members_instrumented: number;
  scopes_gross_tCO2e: {
    scope_1: { covered: boolean; value: number };
    scope_2: {
      covered: boolean;
      location_based_tCO2e: number;
      market_based_tCO2e: number | null;
      market_based_method?: string;
      grid_region: string;
      grid_factor_source?: string;
      consumption_kwh?: number;
      eac_covered_kwh: number;
      note?: string;
    };
    scope_3: { covered: boolean; value: number };
  };
  scopes_avoided: {
    scope_2_device_telemetry_tCO2e: number;
    note: string;
  };
  mitigation: {
    credits_retired_tCO2e: number;
    earned_credits_period: number;
  };
  eacs: {
    registered_mwh: number;
    applied_kwh: number;
  };
  generated_at?: string;
}

export interface EacRecord {
  id: string;
  organization_id?: string;
  certificate_type: string;
  serial_number?: string | null;
  volume_mwh: number | string;
  generation_source?: string | null;
  country?: string | null;
  vintage_year?: number | null;
  valid_from?: string | null;
  valid_to?: string | null;
  retired?: boolean | null;
  certificate_url?: string | null;
  created_at?: string;
}

export interface SmartTvFleetDevice {
  id: string;
  deviceId?: string;
  deviceName: string;
  brand: string;
  model?: string;
  osType: string;
  status: string;
  lastHeartbeat?: string;
  commercialConfig?: { environment?: string } | Record<string, unknown>;
}

export interface SmartTvFleetTotals {
  screens: number;
  online: number;
  locked: number;
  ecoDimmed: number;
  sessions24h: number;
  co2GramsAvoided: number;
  estimatedKwhAvoided: number;
}

export interface SmartTvFleetData {
  devices: SmartTvFleetDevice[];
  totals: SmartTvFleetTotals;
}

export interface EnergyDiscovery {
  id: string;
  energy_type: string;
  efficiency: number;
  power_density: number;
  cost_per_kwh: number;
  environmental_impact: number;
  confidence: number;
  timestamp: string;
}

export interface ExperimentalAnalysisResult {
  total_energy: number;
  stability: number;
  quantum_effects: number;
  feasibility: number;
  analysis_time_ms: number;
}

export interface CodeToEnergyResult {
  total_energy_joules: number;
  discoveries: EnergyDiscovery[];
  conversion_efficiency: number;
}

export interface BillingQuoteResult {
  isQuote: boolean;
  methodology: string;
  organizationId: string;
  industry: string;
  screens: number;
  tierPrice: number;
  billingModel: string;
  monthlyUSD: number;
  annualUSD: number;
  estimatedKwhAvoided: number;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function apiErrorMessage(response: Response): Promise<string> {
  const payload: unknown = await response.json().catch(() => null);
  if (isRecord(payload)) {
    if (typeof payload.message === 'string' && payload.message.trim()) return payload.message;
    if (typeof payload.error === 'string' && payload.error.trim()) return payload.error;
  }
  return `La solicitud falló (HTTP ${response.status})`;
}

export function parseEnergyItem(value: unknown): EnergyItem | null {
  if (!isRecord(value)) return null;
  const revenue =
    typeof value.revenue === 'number' || typeof value.revenue === 'string'
      ? Number(value.revenue)
      : 0;
  if (
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.status !== 'string' ||
    !Number.isFinite(revenue) ||
    typeof value.created_at !== 'string'
  ) {
    return null;
  }
  return {
    id: value.id,
    org_id: typeof value.org_id === 'string' ? value.org_id : undefined,
    name: value.name,
    status: value.status,
    revenue,
    data: isRecord(value.data) ? value.data : {},
    created_at: value.created_at,
    updated_at: typeof value.updated_at === 'string' ? value.updated_at : undefined,
  };
}

export function fmtNum(value: number, maxFractionDigits = 2): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('es-UY', { maximumFractionDigits: maxFractionDigits });
}

export function fmtDate(value: string | null | undefined): string {
  if (!value) return '—';
  const normalized = value.length === 10 ? `${value}T00:00:00` : value;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString('es-UY');
}

export function fmtCo2Grams(grams: number): string {
  if (!Number.isFinite(grams)) return '—';
  if (grams >= 1_000_000) return `${fmtNum(grams / 1_000_000, 3)} t CO₂e`;
  if (grams >= 1000) return `${fmtNum(grams / 1000, 2)} kg CO₂e`;
  return `${Math.round(grams).toLocaleString('es-UY')} g CO₂e`;
}
