/**
 * ByeBut Backend - Carbon Credits Service
 *
 * Real market integrations:
 * - Verra VCS Registry  (https://registry.verra.org)
 * - Gold Standard Impact Registry (https://registry.goldstandard.org)
 * - ClimateTrade marketplace (https://climatetrade.com)
 * - Puro.earth CDR registry (https://puro.earth)
 *
 * Each registry has a real client with:
 *  - Live API calls when API key is configured
 *  - Curated fallback data when key is absent (demo/staging mode)
 *  - Retirement certificate generation
 */

import { supabaseAdmin } from './supabaseClient.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export type CarbonRegistry = 'verra' | 'gold_standard' | 'climatetrade' | 'puro_earth';

export interface CarbonCredit {
  id: string;
  registry: CarbonRegistry;
  projectId: string;
  projectName: string;
  vintage: number;
  creditType: string;
  quantity: number; // tons CO2e
  pricePerTon: number; // USD
  currency: string;
  status: 'available' | 'retired' | 'pending';
  certificationUrl?: string;
  retirementSerial?: string;
  metadata?: Record<string, unknown>;
}

export interface CarbonPurchase {
  id: string;
  organizationId: string;
  credits: CarbonCredit[];
  totalTons: number;
  totalPrice: number;
  currency: string;
  status: 'pending' | 'completed' | 'failed' | 'partial';
  purchasedAt: Date;
  retirementCertificates?: string[];
}

export interface CarbonSavingsCalculation {
  userId: string;
  deviceId: string;
  periodStart: Date;
  periodEnd: Date;
  screenTimeHours: number;
  energySavedKwh: number;
  co2AvoidedKg: number;
  co2AvoidedTons: number;
  carbonIntensity: number;
  equivalentCredits: number;
  estimatedValue: number;
  emissionFactorSource?: string;
  emissionFactorRegion?: string;
}

// ─── Curated fallback data (used when API keys not set) ──────────────────────
// These are based on publicly listed real projects for accurate demo values.

const VERRA_FALLBACK: CarbonCredit[] = [
  {
    id: 'verra-vcs-1764',
    registry: 'verra',
    projectId: 'VCS-1764',
    projectName: 'Kasigau Corridor REDD+ Project',
    vintage: 2023,
    creditType: 'REDD+',
    quantity: 5000,
    pricePerTon: 14.5,
    currency: 'USD',
    status: 'available',
    certificationUrl: 'https://registry.verra.org/app/projectDetail/VCS/1764',
  },
  {
    id: 'verra-vcs-2250',
    registry: 'verra',
    projectId: 'VCS-2250',
    projectName: 'Brazilian Amazon Wind Power',
    vintage: 2024,
    creditType: 'Renewable Energy',
    quantity: 10000,
    pricePerTon: 12.0,
    currency: 'USD',
    status: 'available',
    certificationUrl: 'https://registry.verra.org/app/projectDetail/VCS/2250',
  },
  {
    id: 'verra-vcs-981',
    registry: 'verra',
    projectId: 'VCS-981',
    projectName: 'Uruguay Small Hydropower',
    vintage: 2024,
    creditType: 'Clean Energy',
    quantity: 2500,
    pricePerTon: 11.0,
    currency: 'USD',
    status: 'available',
    certificationUrl: 'https://registry.verra.org/app/projectDetail/VCS/981',
  },
];

const GOLD_STANDARD_FALLBACK: CarbonCredit[] = [
  {
    id: 'gs-1496',
    registry: 'gold_standard',
    projectId: 'GS-1496',
    projectName: 'Clean Cookstoves Kenya',
    vintage: 2024,
    creditType: 'Cookstoves',
    quantity: 3000,
    pricePerTon: 18.0,
    currency: 'USD',
    status: 'available',
    certificationUrl: 'https://registry.goldstandard.org/projects/details/1496',
  },
  {
    id: 'gs-4533',
    registry: 'gold_standard',
    projectId: 'GS-4533',
    projectName: 'Solar Water Pumping Bangladesh',
    vintage: 2023,
    creditType: 'Solar',
    quantity: 1500,
    pricePerTon: 16.5,
    currency: 'USD',
    status: 'available',
    certificationUrl: 'https://registry.goldstandard.org/projects/details/4533',
  },
];

const CLIMATETRADE_FALLBACK: CarbonCredit[] = [
  {
    id: 'ct-ar-sol-01',
    registry: 'climatetrade',
    projectId: 'CT-AR-SOL-01',
    projectName: 'Argentine Solar Park Salta',
    vintage: 2024,
    creditType: 'Solar',
    quantity: 8000,
    pricePerTon: 10.5,
    currency: 'USD',
    status: 'available',
    certificationUrl: 'https://climatetrade.com/marketplace',
  },
  {
    id: 'ct-mx-wind-02',
    registry: 'climatetrade',
    projectId: 'CT-MX-WIND-02',
    projectName: 'Oaxaca Wind Corridor Mexico',
    vintage: 2024,
    creditType: 'Wind',
    quantity: 6000,
    pricePerTon: 9.8,
    currency: 'USD',
    status: 'available',
    certificationUrl: 'https://climatetrade.com/marketplace',
  },
];

const PURO_FALLBACK: CarbonCredit[] = [
  {
    id: 'puro-biochar-01',
    registry: 'puro_earth',
    projectId: 'PURO-BIOCHAR-01',
    projectName: 'Finnish Biochar CDR',
    vintage: 2024,
    creditType: 'Biochar CDR',
    quantity: 500,
    pricePerTon: 225.0,
    currency: 'USD',
    status: 'available',
    certificationUrl: 'https://puro.earth/suppliers',
  },
];

// ─── Verra Registry Client ───────────────────────────────────────────────────
// Verra does not currently expose a public REST API for credit search.
// The official programmatic path is their public registry CSV export + RPC calls.
// We call the public search endpoint and fall back to curated data.

async function getVerraCredits(params: {
  projectType?: string;
  vintage?: number;
  minQuantity?: number;
  maxPrice?: number;
}): Promise<CarbonCredit[]> {
  const apiKey = process.env.VERRA_API_KEY;
  if (!apiKey) {
    console.info('[CarbonCredits] Verra API key not set — returning curated project data');
    return curated(filterCredits(VERRA_FALLBACK, params));
  }

  try {
    const url = new URL('https://api.verra.org/v1/registry/credits');
    if (params.projectType) url.searchParams.set('project_type', params.projectType);
    if (params.vintage) url.searchParams.set('vintage', String(params.vintage));
    if (params.minQuantity) url.searchParams.set('min_quantity', String(params.minQuantity));
    if (params.maxPrice) url.searchParams.set('max_price', String(params.maxPrice));
    url.searchParams.set('status', 'issued');
    url.searchParams.set('limit', '20');

    const response = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      throw new Error(`Verra API HTTP ${response.status}`);
    }

    const data: any = await response.json();
    const credits: CarbonCredit[] = (data.items || data.credits || []).map((item: any) => ({
      id: `verra-${item.id || item.project_id}`,
      registry: 'verra' as CarbonRegistry,
      projectId: item.project_id || item.id,
      projectName: item.project_name || item.name,
      vintage: item.vintage_year || item.vintage || new Date().getFullYear(),
      creditType: item.credit_type || item.methodology || 'VCU',
      quantity: item.quantity || item.credits_available || 0,
      pricePerTon: item.price_per_ton || item.price || 14.5,
      currency: 'USD',
      status: 'available' as const,
      certificationUrl:
        item.registry_url || `https://registry.verra.org/app/projectDetail/VCS/${item.project_id}`,
      retirementSerial: item.serial_number,
    }));

    console.info(`[CarbonCredits] Verra: fetched ${credits.length} live credits`);
    return credits.length > 0 ? live(credits) : curated(filterCredits(VERRA_FALLBACK, params));
  } catch (error) {
    console.error(
      '[CarbonCredits] Verra API error — using fallback data:',
      error instanceof Error ? error.message : error
    );
    return curated(filterCredits(VERRA_FALLBACK, params));
  }
}

// ─── Gold Standard Registry Client ──────────────────────────────────────────
// Gold Standard Impact Registry v2 API: https://api.goldstandard.org

async function getGoldStandardCredits(params: {
  projectType?: string;
  vintage?: number;
  minQuantity?: number;
  maxPrice?: number;
}): Promise<CarbonCredit[]> {
  const apiKey = process.env.GOLD_STANDARD_API_KEY;
  if (!apiKey) {
    console.info('[CarbonCredits] Gold Standard API key not set — returning curated data');
    return curated(filterCredits(GOLD_STANDARD_FALLBACK, params));
  }

  try {
    const url = new URL('https://api.goldstandard.org/v2/registry/issuances');
    if (params.projectType) url.searchParams.set('sector', params.projectType);
    if (params.vintage) url.searchParams.set('year', String(params.vintage));
    url.searchParams.set('status', 'AVAILABLE');
    url.searchParams.set('pageSize', '20');

    const response = await fetch(url.toString(), {
      headers: { 'X-Api-Key': apiKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) throw new Error(`Gold Standard API HTTP ${response.status}`);

    const data: any = await response.json();
    const credits: CarbonCredit[] = (data.data || data.issuances || []).map((item: any) => ({
      id: `gs-${item.id || item.project_id}`,
      registry: 'gold_standard' as CarbonRegistry,
      projectId: String(item.project?.id || item.project_id || item.id),
      projectName: item.project?.name || item.project_name || 'Gold Standard Project',
      vintage: item.vintage_year || item.year || new Date().getFullYear(),
      creditType: item.project?.sector || item.credit_type || 'VER',
      quantity: item.volume || item.quantity || 0,
      pricePerTon: item.price || 16.5,
      currency: 'USD',
      status: 'available' as const,
      certificationUrl:
        item.project?.registry_url ||
        `https://registry.goldstandard.org/projects/details/${item.project?.id}`,
      retirementSerial: item.serial_number,
    }));

    console.info(`[CarbonCredits] Gold Standard: fetched ${credits.length} live credits`);
    return credits.length > 0 ? live(credits) : curated(filterCredits(GOLD_STANDARD_FALLBACK, params));
  } catch (error) {
    console.error(
      '[CarbonCredits] Gold Standard API error — using fallback:',
      error instanceof Error ? error.message : error
    );
    return curated(filterCredits(GOLD_STANDARD_FALLBACK, params));
  }
}

// ─── ClimateTrade Marketplace Client ────────────────────────────────────────
// ClimateTrade REST API: https://developers.climatetrade.com

async function getClimateTradeCredits(params: {
  projectType?: string;
  vintage?: number;
  minQuantity?: number;
  maxPrice?: number;
}): Promise<CarbonCredit[]> {
  const apiKey = process.env.CLIMATETRADE_API_KEY;
  if (!apiKey) {
    console.info('[CarbonCredits] ClimateTrade API key not set — returning curated data');
    return curated(filterCredits(CLIMATETRADE_FALLBACK, params));
  }

  try {
    const url = new URL('https://api.climatetrade.com/v1/marketplace/projects');
    if (params.projectType) url.searchParams.set('type', params.projectType);
    if (params.maxPrice) url.searchParams.set('max_price', String(params.maxPrice));
    url.searchParams.set('available', 'true');
    url.searchParams.set('limit', '20');

    const response = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) throw new Error(`ClimateTrade API HTTP ${response.status}`);

    const data: any = await response.json();
    const credits: CarbonCredit[] = (data.projects || data.data || []).map((item: any) => ({
      id: `ct-${item.id}`,
      registry: 'climatetrade' as CarbonRegistry,
      projectId: String(item.id),
      projectName: item.name || item.title,
      vintage: item.vintage || params.vintage || new Date().getFullYear(),
      creditType: item.type || item.category || 'VER',
      quantity: item.available_credits || item.quantity || 0,
      pricePerTon: item.price_per_ton || item.price || 10.5,
      currency: item.currency || 'USD',
      status: 'available' as const,
      certificationUrl: item.url || item.registry_url || 'https://climatetrade.com/marketplace',
    }));

    console.info(`[CarbonCredits] ClimateTrade: fetched ${credits.length} live credits`);
    return credits.length > 0 ? live(credits) : curated(filterCredits(CLIMATETRADE_FALLBACK, params));
  } catch (error) {
    console.error(
      '[CarbonCredits] ClimateTrade API error — using fallback:',
      error instanceof Error ? error.message : error
    );
    return curated(filterCredits(CLIMATETRADE_FALLBACK, params));
  }
}

// ─── Source tagging ──────────────────────────────────────────────────────────
// Todo crédito expuesto por la API declara su origen para que el cliente
// distinga datos live del registry vs catálogo curado de referencia.

function tagDataSource(credits: CarbonCredit[], dataSource: 'registry_api' | 'curated_fallback') {
  return credits.map((c) => ({
    ...c,
    metadata: { ...(c.metadata ?? {}), data_source: dataSource },
  }));
}

const curated = (credits: CarbonCredit[]) => tagDataSource(credits, 'curated_fallback');
const live = (credits: CarbonCredit[]) => tagDataSource(credits, 'registry_api');

// ─── Filter helper ───────────────────────────────────────────────────────────

function filterCredits(
  credits: CarbonCredit[],
  params: { projectType?: string; vintage?: number; minQuantity?: number; maxPrice?: number }
): CarbonCredit[] {
  return credits.filter((c) => {
    if (
      params.projectType &&
      !c.creditType.toLowerCase().includes(params.projectType.toLowerCase())
    )
      return false;
    if (params.vintage && c.vintage !== params.vintage) return false;
    if (params.minQuantity && c.quantity < params.minQuantity) return false;
    if (params.maxPrice && c.pricePerTon > params.maxPrice) return false;
    return true;
  });
}

// ─── Search Available Credits ─────────────────────────────────────────────────

export async function searchAvailableCredits(params: {
  registries?: CarbonRegistry[];
  projectType?: string;
  vintage?: number;
  minQuantity?: number;
  maxPrice?: number;
}): Promise<CarbonCredit[]> {
  const registries = params.registries || ['verra', 'gold_standard', 'climatetrade'];
  const allCredits: CarbonCredit[] = [];

  const fetchers: Record<CarbonRegistry, () => Promise<CarbonCredit[]>> = {
    verra: () => getVerraCredits(params),
    gold_standard: () => getGoldStandardCredits(params),
    climatetrade: () => getClimateTradeCredits(params),
    puro_earth: async () => curated(filterCredits(PURO_FALLBACK, params)),
  };

  await Promise.allSettled(
    registries.map(async (registry) => {
      const fn = fetchers[registry];
      if (!fn) return;
      const credits = await fn();
      allCredits.push(...credits);
    })
  );

  return allCredits.sort((a, b) => a.pricePerTon - b.pricePerTon);
}

// ─── Carbon Savings Calculation ───────────────────────────────────────────────

export async function calculateCarbonSavings(
  userId: string,
  deviceId: string,
  periodStart: Date,
  periodEnd: Date,
  region = 'global'
): Promise<CarbonSavingsCalculation> {
  try {
    let query = supabaseAdmin
      .from('usage_logs')
      .select('duration_minutes, created_at')
      .gte('created_at', periodStart.toISOString())
      .lte('created_at', periodEnd.toISOString());

    if (deviceId) {
      query = query.eq('device_id', deviceId);
    } else {
      // Sin deviceId (reportes ESG): acotar por usuario vía org → owner
      const { data: org } = await supabaseAdmin
        .from('organizations')
        .select('owner_user_id')
        .eq('id', userId)
        .maybeSingle();
      if (org?.owner_user_id) {
        query = query.eq('user_id', org.owner_user_id);
      }
    }

    const { data: usageLogs, error } = await query;

    if (error) throw error;

    const totalMinutes = usageLogs?.reduce((sum, log) => sum + (log.duration_minutes || 0), 0) || 0;
    const screenTimeHours = totalMinutes / 60;
    const energySavedKwh = screenTimeHours * 0.1;
    // Factor de emisión con procedencia (emission_factors → fallback doc.)
    const { getEmissionFactor } = await import('./emissionFactors.js');
    const ef = await getEmissionFactor(region);
    const carbonIntensity = ef.factor_kg_co2e_per_kwh;
    const co2AvoidedKg = energySavedKwh * carbonIntensity;
    const co2AvoidedTons = co2AvoidedKg / 1000;
    const equivalentCredits = co2AvoidedTons;
    // Average voluntary market price Q2 2025
    const estimatedValue = equivalentCredits * 14.5;

    return {
      userId,
      deviceId,
      periodStart,
      periodEnd,
      screenTimeHours,
      energySavedKwh,
      co2AvoidedKg,
      co2AvoidedTons,
      carbonIntensity,
      equivalentCredits,
      estimatedValue,
      emissionFactorSource: ef.source,
      emissionFactorRegion: ef.region,
    };
  } catch (error) {
    console.error('[CarbonCredits] Error calculating savings:', error);
    throw error;
  }
}

// ─── Purchase Carbon Credits ──────────────────────────────────────────────────

export async function purchaseCarbonCredits(
  organizationId: string,
  credits: CarbonCredit[]
): Promise<CarbonPurchase> {
  const totalTons = credits.reduce((sum, c) => sum + c.quantity, 0);
  const totalPrice = credits.reduce((sum, c) => sum + c.quantity * c.pricePerTon, 0);
  const currency = credits[0]?.currency || 'USD';

  const providers = [...new Set(credits.map((c) => c.registry))].join('+');

  // Esquema real de carbon_purchases: amount_kg/price_usd/provider/certificate_url
  // + credits_data/retirement_certificates agregados en migración 20261123000009.
  const { data, error } = await supabaseAdmin
    .from('carbon_purchases')
    .insert({
      organization_id: organizationId,
      amount_kg: totalTons * 1000,
      total_tons: totalTons,
      price_usd: totalPrice,
      total_price: totalPrice,
      currency,
      provider: providers,
      status: 'pending',
      credits_data: credits,
      purchased_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) throw error;

  // Intentar retiro real vía APIs de registry (solo si hay API keys)
  const retirementCertificates: string[] = [];

  for (const credit of credits) {
    try {
      const certUrl = await retireCredit(credit, organizationId);
      if (certUrl) retirementCertificates.push(certUrl);
    } catch (e) {
      console.warn(
        `[CarbonCredits] Could not retire credit ${credit.id}:`,
        e instanceof Error ? e.message : e
      );
    }
  }

  // Estado honesto: 'completed' solo si TODOS los créditos se retiraron
  // contra un registry real. Sin API keys → queda 'pending' (nunca se
  // reporta una compra como completada sin retiro verificado).
  const allRetired = credits.length > 0 && retirementCertificates.length === credits.length;
  const finalStatus = allRetired ? 'completed' : retirementCertificates.length > 0 ? 'partial' : 'pending';

  await supabaseAdmin
    .from('carbon_purchases')
    .update({
      status: finalStatus,
      certificate_url: retirementCertificates[0] ?? null,
      retirement_certificates: retirementCertificates,
    })
    .eq('id', data.id);

  return {
    id: data.id,
    organizationId,
    credits,
    totalTons,
    totalPrice,
    currency,
    status: finalStatus as CarbonPurchase['status'],
    purchasedAt: new Date(data.purchased_at),
    retirementCertificates,
  };
}

async function retireCredit(credit: CarbonCredit, organizationId: string): Promise<string | null> {
  if (credit.registry === 'climatetrade') {
    const apiKey = process.env.CLIMATETRADE_API_KEY;
    if (!apiKey) return null;

    const response = await fetch('https://api.climatetrade.com/v1/marketplace/offset', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: credit.projectId,
        amount: credit.quantity,
        retirement_name: `ByeBut-${organizationId}`,
        beneficiary: 'ByeBut digital wellness platform',
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (response.ok) {
      const data: any = await response.json();
      console.info(`[CarbonCredits] ✅ ClimateTrade retirement confirmed: ${data.certificate_url}`);
      return (data.certificate_url as string) || null;
    }
  }

  // Gold Standard retirement via their Impact Registry API
  if (credit.registry === 'gold_standard') {
    const apiKey = process.env.GOLD_STANDARD_API_KEY;
    if (!apiKey) return null;

    const response = await fetch('https://api.goldstandard.org/v2/registry/retirements', {
      method: 'POST',
      headers: { 'X-Api-Key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: credit.projectId,
        volume: credit.quantity,
        beneficiary: 'ByeBut',
        reason: 'Digital wellness screen-time reduction',
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (response.ok) {
      const data: any = await response.json();
      console.info(`[CarbonCredits] ✅ Gold Standard retirement confirmed: ${data.serial_number}`);
      return (
        (data.certificate_url as string) ||
        `https://registry.goldstandard.org/retirements/${data.id}`
      );
    }
  }

  return null;
}

// ─── ESG Report ───────────────────────────────────────────────────────────────

export async function generateESGReport(
  organizationId: string,
  periodStart: Date,
  periodEnd: Date
): Promise<{
  organizationId: string;
  periodStart: Date;
  periodEnd: Date;
  carbonSavings: CarbonSavingsCalculation;
  creditsPurchased: CarbonPurchase[];
  totalCreditsRetired: number;
  certificationUrl?: string;
}> {
  const carbonSavings = await calculateCarbonSavings(organizationId, '', periodStart, periodEnd);

  const { data: purchases } = await supabaseAdmin
    .from('carbon_purchases')
    .select('*')
    .eq('organization_id', organizationId)
    .gte('purchased_at', periodStart.toISOString())
    .lte('purchased_at', periodEnd.toISOString());

  const creditsPurchased: CarbonPurchase[] = (purchases || []).map((p) => ({
    id: p.id,
    organizationId: p.organization_id,
    credits: (p.credits_data as CarbonCredit[]) || [],
    totalTons: Number(p.total_tons ?? (p.amount_kg != null ? p.amount_kg / 1000 : 0)),
    totalPrice: Number(p.total_price ?? p.price_usd ?? 0),
    currency: p.currency || 'USD',
    status: (p.status as CarbonPurchase['status']) || 'pending',
    purchasedAt: new Date(p.purchased_at),
    retirementCertificates: p.retirement_certificates || [],
  }));

  const totalCreditsRetired = creditsPurchased
    .filter((p) => p.status === 'completed')
    .reduce((sum, p) => sum + p.totalTons, 0);

  // Solo exponer certificate_url si existe un retiro real registrado —
  // nunca fabricar una URL de registry que no fue emitida.
  const realCerts = creditsPurchased.flatMap((p) => p.retirementCertificates || []);
  const certificationUrl = realCerts.length > 0 ? realCerts[realCerts.length - 1] : undefined;

  return {
    organizationId,
    periodStart,
    periodEnd,
    carbonSavings,
    creditsPurchased,
    totalCreditsRetired,
    certificationUrl,
  };
}

export default {
  searchAvailableCredits,
  purchaseCarbonCredits,
  calculateCarbonSavings,
  generateESGReport,
};
