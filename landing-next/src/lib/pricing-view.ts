/**
 * pricing-view.ts — View-models de precios para la landing.
 *
 * Única fuente de verdad: @byebut/pricing (SSOT).
 * Ningún número se escribe a mano acá: todo se deriva de las constantes
 * del paquete de pricing para que landing, checkout y dashboards nunca
 * diverjan.
 *
 * Copy 100% orientado a beneficios, sin tecnicismos internos.
 */

import {
  FAMILY_PRICING_MULTI,
  CORPORATE_TIERS,
  SCHOOL_PRICING,
  HYBRID_PRICING,
  PERFORMANCE_PRICING,
  ESG_PRICING,
  DATA_PRICING,
  CONSULTING_PRICING,
  getTiersSeatsRange,
  formatPrice,
  convertCurrency,
} from '@byebut/pricing';
import type { Segment } from '@/lib/segments';

export type CurrencyCode = 'USD' | 'UYU';

export type PricingAudience = 'families' | 'schools' | 'organizations' | 'esg';

export interface PricingPlanCard {
  id: string;
  name: string;
  badge?: string;
  popular?: boolean;
  /** Precio principal ya formateado (ej. "$19" o "Gratis") */
  price: string;
  /** Texto junto al precio (ej. "/ mes", "por alumno/año") */
  priceSuffix: string;
  /** Precio anual equivalente cuando aplica (ej. "o $190/año") */
  annualNote?: string;
  description: string;
  features: string[];
  cta: string;
  ctaHref: string;
  highlighted?: boolean;
}

export interface SeatTierRow {
  label: string;
  seats: string;
  monthlyPerSeat: string;
  annualPerSeat: string;
  annualSavingsPct: number;
  note?: string;
}

export interface SegmentModelRow {
  segmentLabel: string;
  base: string;
  perUnit: string;
  unit: string;
  extras: string;
  minimum?: string;
}

export interface PricingTableData {
  audience: PricingAudience;
  title: string;
  subtitle: string;
  plans: PricingPlanCard[];
  seatTiers?: SeatTierRow[];
  segmentModels?: SegmentModelRow[];
  footnote?: string;
}

const usd = (amount: number, currency: CurrencyCode = 'USD') =>
  formatPrice(convertCurrency(amount, currency), currency, currency === 'UYU' ? 'es-UY' : 'en-US');

const SEGMENT_TO_AUDIENCE: Record<Segment, PricingAudience> = {
  families: 'families',
  schools: 'schools',
  esg: 'esg',
  enterprise: 'organizations',
  government: 'organizations',
  healthcare: 'organizations',
  casino: 'organizations',
  retail: 'organizations',
  office: 'organizations',
  'video-studio': 'organizations',
  'tech-startups': 'organizations',
  web3: 'organizations',
};

export function audienceForSegment(segment?: Segment | null): PricingAudience {
  return segment ? SEGMENT_TO_AUDIENCE[segment] : 'families';
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILIAS (B2C)
// ─────────────────────────────────────────────────────────────────────────────

function familyPlans(currency: CurrencyCode): PricingPlanCard[] {
  const f = FAMILY_PRICING_MULTI;
  return [
    {
      id: 'free',
      name: 'Gratis',
      price: '$0',
      priceSuffix: 'para siempre',
      description: 'Para probar el bienestar digital en un dispositivo.',
      features: [
        '1 dispositivo',
        'Descanso nocturno automático',
        'Reporte semanal de hábitos',
        '100% privado: tus datos quedan en tu dispositivo',
      ],
      cta: 'Empezar gratis',
      ctaHref: '/signup',
    },
    {
      id: 'starter',
      name: 'Esencial',
      price: usd(f.starter.monthlyUSD, currency),
      priceSuffix: '/ mes',
      annualNote: `o ${usd(f.starter.annualUSD, currency)}/año (ahorrás ${f.starter.annualSavingsPct}%)`,
      description: 'Para personas u hogares que quieren equilibrio digital hoy.',
      features: [
        'Hasta 3 dispositivos',
        'Límites de tiempo y horarios flexibles',
        'Seguimiento de consumo energético',
        'Reporte semanal de bienestar',
      ],
      cta: 'Elegir Esencial',
      ctaHref: '/signup?plan=family-starter',
    },
    {
      id: 'premium',
      name: 'Pro Balance',
      badge: 'MÁS ELEGIDO',
      popular: true,
      price: usd(f.premium.monthlyUSD, currency),
      priceSuffix: '/ mes',
      annualNote: `o ${usd(f.premium.annualUSD, currency)}/año (ahorrás ${f.premium.annualSavingsPct}%)`,
      description: 'La experiencia completa para familias y profesionales.',
      features: [
        'Hasta 10 dispositivos',
        'Límites inteligentes que aprenden tus rutinas',
        'Bloques de concentración personalizables',
        'Compensación ecológica verificada',
        'Certificación de impacto y métricas de bienestar',
        'Soporte prioritario',
      ],
      cta: 'Elegir Pro Balance',
      ctaHref: '/signup?plan=family-premium',
    },
    {
      id: 'enterprise-family',
      name: 'Hogar Plus',
      price: usd(f.enterpriseFamily.monthlyUSD, currency),
      priceSuffix: '/ mes',
      annualNote: `o ${usd(f.enterpriseFamily.annualUSD, currency)}/año (ahorrás ${f.enterpriseFamily.annualSavingsPct}%)`,
      description: 'Para hogares grandes o quienes necesitan acompañamiento dedicado.',
      features: [
        'Dispositivos ilimitados',
        'Todo lo del plan Pro Balance',
        'Soporte 24/7',
        'Consultoría familiar personalizada',
      ],
      cta: 'Elegir Hogar Plus',
      ctaHref: '/signup?plan=family-enterprise',
    },
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// ESCUELAS (B2B por alumno)
// ─────────────────────────────────────────────────────────────────────────────

function schoolPlans(): PricingPlanCard[] {
  const s = SCHOOL_PRICING;
  return [
    {
      id: 'pilot',
      name: 'Piloto',
      price: usd(s.pilot.priceUSD ?? 0),
      priceSuffix: 'por 60 días',
      description: `Prueba completa para hasta ${s.pilot.maxStudents} estudiantes.`,
      features: [
        'Panel para docentes y tutores',
        'Gestión responsable de dispositivos',
        'Reportes de actividad y bienestar',
        'Sin permanencia: si no convence, no seguís',
      ],
      cta: 'Iniciar piloto',
      ctaHref: '/contact?type=schools&plan=pilot',
    },
    {
      id: 'basic',
      name: 'Escuela',
      badge: 'MÁS ELEGIDO',
      popular: true,
      price: usd(s.basic.pricePerStudentYearUSD ?? 0),
      priceSuffix: 'por alumno/año',
      description: `Mínimo ${s.basic.minStudents} alumnos (${usd(s.basic.annualMinUSD ?? 0)}/año mínimo).`,
      features: [
        'Todo lo del piloto',
        'Gestión multi-docente',
        'Horarios y filtros por curso',
        'Medición de ahorro energético certificada',
      ],
      cta: 'Cotizar para mi escuela',
      ctaHref: '/contact?type=schools&plan=basic',
    },
    {
      id: 'institutional',
      name: 'Institución / Red',
      price: usd(s.institutional.pricePerStudentYearUSD ?? 0),
      priceSuffix: 'por alumno/año',
      description: `Desde ${s.institutional.minStudents} alumnos, con alcance institucional.`,
      features: [
        'Todo lo del plan Escuela',
        'Visión consolidada para directivos',
        'Reportes de cumplimiento y sostenibilidad',
        'Acompañamiento en la implementación',
      ],
      cta: 'Hablar con ventas',
      ctaHref: '/contact?type=schools&plan=institutional',
    },
    {
      id: 'onpremise',
      name: 'A medida',
      price: 'A convenir',
      priceSuffix: '',
      description: 'Para redes grandes o requisitos de infraestructura propios.',
      features: [
        'Despliegue dentro de tu propia infraestructura',
        'Integraciones a medida',
        'Condiciones y soporte negociados',
      ],
      cta: 'Contactar ventas',
      ctaHref: '/contact?type=schools&plan=custom',
    },
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// ORGANIZACIONES (B2B por persona / modelo por resultado)
// ─────────────────────────────────────────────────────────────────────────────

function organizationSeatTiers(currency: CurrencyCode): SeatTierRow[] {
  return CORPORATE_TIERS.map((t) => ({
    label: t.label,
    seats: getTiersSeatsRange(t),
    monthlyPerSeat:
      t.monthlyPerSeatUSD > 0
        ? `${usd(t.monthlyPerSeatUSD, currency)} / persona / mes`
        : 'A convenir',
    annualPerSeat:
      t.annualPerSeatUSD > 0
        ? `${usd(t.annualPerSeatUSD, currency)} / persona / mes (facturación anual)`
        : 'A convenir',
    annualSavingsPct: t.annualSavingsPct,
    note: t.label === 'Custom' ? 'Más de 1.000 personas' : undefined,
  }));
}

const HYBRID_LABELS: Record<string, string> = {
  enterprise: 'Empresas y equipos',
  schools: 'Educación',
  healthcare: 'Salud y clínicas',
};

function organizationSegmentModels(currency: CurrencyCode): SegmentModelRow[] {
  const rows: SegmentModelRow[] = [];
  for (const [key, cfg] of Object.entries(HYBRID_PRICING)) {
    const unitLabel =
      cfg.unitType === 'seat'
        ? 'persona'
        : cfg.unitType === 'student'
          ? 'alumno'
          : cfg.unitType === 'bed'
            ? 'cama'
            : 'unidad';
    rows.push({
      segmentLabel: HYBRID_LABELS[key] ?? key,
      base: `${usd(cfg.monthlyBaseUSD, currency)} / mes`,
      perUnit: `${usd(cfg.perUnitUSD, currency)} / ${unitLabel} / mes`,
      unit: `Mínimo ${cfg.minimumUnits} ${cfg.unitType === 'student' ? 'alumnos' : cfg.unitType === 'bed' ? 'camas' : 'personas'}`,
      extras:
        cfg.performanceShareUSD != null
          ? `+ participación en ahorro energético`
          : cfg.energySharePercent
            ? `+ ${Math.round(cfg.energySharePercent * 100)}% del ahorro energético`
            : 'Según propuesta',
    });
  }
  return rows;
}

function performanceModels(currency: CurrencyCode): SegmentModelRow[] {
  const labels: Record<string, string> = {
    casino: 'Juegos y entretenimiento',
    government: 'Sector público',
    retail: 'Comercio',
  };
  return Object.entries(PERFORMANCE_PRICING).map(([key, cfg]) => ({
    segmentLabel: labels[key] ?? key,
    base: `${usd(cfg.monthlyBaseUSD, currency)} / mes`,
    perUnit: `${usd(cfg.perUnitUSD, currency)} / ${cfg.unitType === 'kwh' ? 'kWh ahorrado' : 'ton. de CO₂ evitada'}`,
    unit: 'Según consumo medido',
    extras: `Instalación: ${usd(cfg.setupFeeUSD, currency)}${cfg.esgCertificationUSD != null ? ` • Certificación: ${usd(cfg.esgCertificationUSD, currency)}` : ''}`,
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// ESG (módulo de certificación)
// ─────────────────────────────────────────────────────────────────────────────

function esgPlans(): PricingPlanCard[] {
  const e = ESG_PRICING;
  const mk = (
    key: 'basic' | 'premium' | 'enterprise',
    name: string,
    popular = false
  ): PricingPlanCard => {
    const cfg = e[key];
    return {
      id: `esg-${key}`,
      name,
      popular,
      badge: popular ? 'MÁS ELEGIDO' : undefined,
      price: usd(cfg.certificationFeeUSD),
      priceSuffix: 'certificación inicial',
      annualNote: `Renovación anual: ${usd(cfg.annualRenewalUSD)} + ${(cfg.revenueSharePercent * 100).toFixed(0)}% del ahorro generado`,
      description: cfg.description,
      features: [
        `Ahorro mínimo para certificar: ${usd(cfg.minSavingsForCertification)}`,
        'Reporte de impacto verificable',
        'Acompañamiento en la medición',
      ],
      cta: 'Consultar ESG',
      ctaHref: '/contact?type=esg',
    };
  };
  return [
    mk('basic', 'Certificación Esencial'),
    mk('premium', 'Certificación Pro', true),
    mk('enterprise', 'Certificación Enterprise'),
    carbonApiPlan(),
  ];
}

/**
 * Carbon API — producto B2B vendible: reportes Scope 1/2/3 con factores
 * trazables y dual reporting location/market vía API key.
 * Precio/cuota salen de DATA_PRICING.apiAccess (SSOT, mismo valor que usa
 * dataAnalyticsService para facturar api_calls_used).
 */
function carbonApiPlan(): PricingPlanCard {
  const cfg = DATA_PRICING.apiAccess;
  return {
    id: 'carbon-api',
    name: 'Carbon API',
    price: `${usd(cfg.monthlyFeeUSD)} / mes`,
    priceSuffix: '',
    annualNote: `${(cfg.apiCallsIncluded ?? 0).toLocaleString('en-US')} consultas incluidas${cfg.overagePerCallUSD ? ` • extra ${usd(cfg.overagePerCallUSD)} por llamada` : ''}`,
    description:
      'Reportes de huella Scope 1/2/3 para integrar en ERPs, consultoras y reportes CSRD/ESRS.',
    features: [
      'API REST con API key por organización',
      'Factores de emisión con fuente y vigencia',
      'Dual reporting Scope 2 (location vs market con RECs)',
      'Export ESRS E1 para compliance europeo',
    ],
    cta: 'Conocer la API',
    ctaHref: '/developers',
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// API pública
// ─────────────────────────────────────────────────────────────────────────────

export function getPricingTables(
  segment: Segment | null | undefined,
  currency: CurrencyCode = 'USD'
): PricingTableData[] {
  const tables: PricingTableData[] = [];

  tables.push({
    audience: 'families',
    title: 'Personas y familias',
    subtitle: 'Bienestar digital para el hogar, con privacidad por diseño.',
    plans: familyPlans(currency),
    footnote: '7 días de prueba en todos los planes pagos. Cancelás cuando quieras.',
  });

  tables.push({
    audience: 'schools',
    title: 'Escuelas y educación',
    subtitle: 'Por alumno/año, con piloto de 60 días para conocer el impacto real.',
    plans: schoolPlans(),
    footnote: 'El piloto incluye acompañamiento de implementación. Sin permanencia.',
  });

  tables.push({
    audience: 'organizations',
    title: 'Organizaciones y empresas',
    subtitle: 'Por persona, con escala automática: cuanto más equipo, mejor precio por persona.',
    plans: [],
    seatTiers: organizationSeatTiers(currency),
    segmentModels: [...organizationSegmentModels(currency), ...performanceModels(currency)],
    footnote:
      'Precios en USD. Descuentos por volumen y condiciones a medida para más de 1.000 personas.',
  });

  tables.push({
    audience: 'esg',
    title: 'Certificación de sostenibilidad (ESG)',
    subtitle: 'Convertí el ahorro medido en una certificación reconocible.',
    plans: esgPlans(),
    footnote: `Consultoría disponible desde ${usd(CONSULTING_PRICING.esgConsulting.agreedFeeUSD)} por proyecto.`,
  });

  // Ordenar: primero la audiencia relevante para el segmento elegido
  if (segment) {
    const preferred = SEGMENT_TO_AUDIENCE[segment];
    tables.sort((a, b) => (a.audience === preferred ? -1 : b.audience === preferred ? 1 : 0));
  }
  return tables;
}

export const AUDIENCE_LABELS: Record<PricingAudience, string> = {
  families: 'Personas y familias',
  schools: 'Escuelas',
  organizations: 'Organizaciones',
  esg: 'Sostenibilidad (ESG)',
};
