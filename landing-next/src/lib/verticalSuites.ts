export type SuiteId =
  'operaciones-esg' | 'finanzas-tasacion' | 'hogar-educacion' | 'media-gaming' | 'plataforma-api';

export type MonetizationTier =
  | 'included-corporate'
  | 'included-data-api'
  | 'mercadopago-checkout'
  | 'family-school-plan'
  | 'en-preparacion';

export interface VerticalSuiteMeta {
  vertical: string;
  suite: SuiteId;
  suiteLabel: string;
  monetization: MonetizationTier;
  monetizationLabel: string;
}

export const SUITE_LABELS: Record<SuiteId, string> = {
  'operaciones-esg': 'Operaciones & ESG',
  'finanzas-tasacion': 'Finanzas & Tasación',
  'hogar-educacion': 'Hogar & Educación',
  'media-gaming': 'Media & Gaming',
  'plataforma-api': 'Plataforma & API',
};

export const VERTICAL_SUITES: Record<string, VerticalSuiteMeta> = {
  // Operaciones & ESG
  agro: {
    vertical: 'agro',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate + Checkout Mercado Pago',
  },
  carbon: {
    vertical: 'carbon',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate + Certificados ESG',
  },
  energy: {
    vertical: 'energy',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate + Smart TV Quote',
  },
  esg: {
    vertical: 'esg',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  'esg-certificates': {
    vertical: 'esg-certificates',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  logistics: {
    vertical: 'logistics',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  manufacturing: {
    vertical: 'manufacturing',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  office: {
    vertical: 'office',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  retail: {
    vertical: 'retail',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  hospitality: {
    vertical: 'hospitality',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'en-preparacion',
    monetizationLabel: 'Plan Hospitalidad en preparación (ver /pricing)',
  },
  healthcare: {
    vertical: 'healthcare',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'en-preparacion',
    monetizationLabel: 'Plan Salud en preparación (ver /pricing)',
  },
  government: {
    vertical: 'government',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'en-preparacion',
    monetizationLabel: 'Licencia institucional en preparación (ver /pricing)',
  },
  nonprofit: {
    vertical: 'nonprofit',
    suite: 'operaciones-esg',
    suiteLabel: 'Operaciones & ESG',
    monetization: 'en-preparacion',
    monetizationLabel: 'Tarifa ONG en preparación (ver /pricing)',
  },

  // Finanzas & Tasación
  fintech: {
    vertical: 'fintech',
    suite: 'finanzas-tasacion',
    suiteLabel: 'Finanzas & Tasación',
    monetization: 'mercadopago-checkout',
    monetizationLabel: 'API Keys + Mercado Pago Checkout Pro',
  },
  'real-estate': {
    vertical: 'real-estate',
    suite: 'finanzas-tasacion',
    suiteLabel: 'Finanzas & Tasación',
    monetization: 'mercadopago-checkout',
    monetizationLabel: 'API Tasación + Mercado Pago Checkout Pro',
  },
  revenue: {
    vertical: 'revenue',
    suite: 'finanzas-tasacion',
    suiteLabel: 'Finanzas & Tasación',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  sales: {
    vertical: 'sales',
    suite: 'finanzas-tasacion',
    suiteLabel: 'Finanzas & Tasación',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  'pricing-intelligence': {
    vertical: 'pricing-intelligence',
    suite: 'finanzas-tasacion',
    suiteLabel: 'Finanzas & Tasación',
    monetization: 'included-data-api',
    monetizationLabel: 'Incluido en Data API',
  },
  billing: {
    vertical: 'billing',
    suite: 'finanzas-tasacion',
    suiteLabel: 'Finanzas & Tasación',
    monetization: 'mercadopago-checkout',
    monetizationLabel: 'Mercado Pago Checkout Pro',
  },
  wallet: {
    vertical: 'wallet',
    suite: 'finanzas-tasacion',
    suiteLabel: 'Finanzas & Tasación',
    monetization: 'included-corporate',
    monetizationLabel: 'Eco-Points & $BYE',
  },

  // Hogar & Educación
  family: {
    vertical: 'family',
    suite: 'hogar-educacion',
    suiteLabel: 'Hogar & Educación',
    monetization: 'family-school-plan',
    monetizationLabel: 'Plan Familia',
  },
  school: {
    vertical: 'school',
    suite: 'hogar-educacion',
    suiteLabel: 'Hogar & Educación',
    monetization: 'family-school-plan',
    monetizationLabel: 'Plan Escuela',
  },

  // Media & Gaming
  'eco-timing': {
    vertical: 'eco-timing',
    suite: 'media-gaming',
    suiteLabel: 'Media & Gaming',
    monetization: 'included-corporate',
    monetizationLabel: 'Eco-Dimming & Gestión Energética',
  },
  sports: {
    vertical: 'sports',
    suite: 'media-gaming',
    suiteLabel: 'Media & Gaming',
    monetization: 'included-corporate',
    monetizationLabel: 'Cotizador DOOH + Smart TV',
  },
  'tv-fleet': {
    vertical: 'tv-fleet',
    suite: 'media-gaming',
    suiteLabel: 'Media & Gaming',
    monetization: 'included-corporate',
    monetizationLabel: 'Smart TV Fleet Pricing',
  },
  ads: {
    vertical: 'ads',
    suite: 'media-gaming',
    suiteLabel: 'Media & Gaming',
    monetization: 'included-corporate',
    monetizationLabel: 'Pauta DOOH',
  },
  content: {
    vertical: 'content',
    suite: 'media-gaming',
    suiteLabel: 'Media & Gaming',
    monetization: 'included-corporate',
    monetizationLabel: 'MediaForge Studio',
  },
  marketing: {
    vertical: 'marketing',
    suite: 'media-gaming',
    suiteLabel: 'Media & Gaming',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  'video-studio': {
    vertical: 'video-studio',
    suite: 'media-gaming',
    suiteLabel: 'Media & Gaming',
    monetization: 'included-corporate',
    monetizationLabel: 'Acceso interno / Admin',
  },

  // Plataforma & API
  api: {
    vertical: 'api',
    suite: 'plataforma-api',
    suiteLabel: 'Plataforma & API',
    monetization: 'included-data-api',
    monetizationLabel: 'Data API Pricing',
  },
  data: {
    vertical: 'data',
    suite: 'plataforma-api',
    suiteLabel: 'Plataforma & API',
    monetization: 'included-data-api',
    monetizationLabel: 'Data Analytics Pricing',
  },
  legal: {
    vertical: 'legal',
    suite: 'plataforma-api',
    suiteLabel: 'Plataforma & API',
    monetization: 'en-preparacion',
    monetizationLabel: 'Plan Legal en preparación (ver /pricing)',
  },
  service: {
    vertical: 'service',
    suite: 'plataforma-api',
    suiteLabel: 'Plataforma & API',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  enterprise: {
    vertical: 'enterprise',
    suite: 'plataforma-api',
    suiteLabel: 'Plataforma & API',
    monetization: 'included-corporate',
    monetizationLabel: 'Plan Enterprise',
  },
  identity: {
    vertical: 'identity',
    suite: 'plataforma-api',
    suiteLabel: 'Plataforma & API',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  zkp: {
    vertical: 'zkp',
    suite: 'plataforma-api',
    suiteLabel: 'Plataforma & API',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  nft: {
    vertical: 'nft',
    suite: 'plataforma-api',
    suiteLabel: 'Plataforma & API',
    monetization: 'included-corporate',
    monetizationLabel: 'Incluido en Corporate',
  },
  marketplace: {
    vertical: 'marketplace',
    suite: 'plataforma-api',
    suiteLabel: 'Plataforma & API',
    monetization: 'mercadopago-checkout',
    monetizationLabel: 'Marketplace & Checkout',
  },
  referrals: {
    vertical: 'referrals',
    suite: 'plataforma-api',
    suiteLabel: 'Plataforma & API',
    monetization: 'included-corporate',
    monetizationLabel: 'Programa de Referidos',
  },
};

export function getVerticalSuiteMeta(verticalKey: string): VerticalSuiteMeta | null {
  return VERTICAL_SUITES[verticalKey] || null;
}
