/**
 * ByeBut Multi-Model Pricing Configuration
 * ────────────────────────────────────────
 * Configuración de pricing para 6 streams de monetización:
 * 1. B2C: Families (Freemium + Tiered Subscription)
 * 2. B2B Performance: Casino/Gov/Retail (Pay-per-Savings)
 * 3. B2B Hybrid: Enterprise/Schools/Healthcare (Subscription + Performance)
 * 4. ESG: Revenue Share
 * 5. Data & Analytics
 * 6. Consulting/Professional Services
 *
 * Principios:
 * - Incentivos alineados: clientes siempre ahorran más de lo que pagan
 * - Premium pricing justificado: valor único (digital wellness + ESG + energy)
 * - Performance-based: pay-for-results, no risk upfront
 * - Tiered approach: capturar todos los segmentos
 */

// ═══════════════════════════════════════════════════════════════════════════════
// TYPE DEFINITIONS
// ═══════════════════════════════════════════════════════════════════════════════

export type PricingModel =
  | 'freemium' // B2C: Free + Paid tiers
  | 'performance' // B2B: Pay-per-kWh/ton CO2 saved
  | 'hybrid' // B2B: Subscription + Performance share
  | 'revenue_share' // ESG: % of savings
  | 'data_analytics' // DaaS: Analytics subscriptions
  | 'consulting'; // Professional services

export type BillingCycle = 'monthly' | 'quarterly' | 'annual' | 'one_time';

export type SegmentPricingModel = {
  pricingModel: PricingModel;
  monetizationStrategy: string;
  pricingConfig: string; // Reference to pricing object
};

// ═══════════════════════════════════════════════════════════════════════════════
// STREAM 1: B2C FAMILIES - FREEMIUM + TIERED SUBSCRIPTION
// ═══════════════════════════════════════════════════════════════════════════════

export interface FamilyPlanFeatures {
  maxDevices: number;
  analytics: 'basic' | 'advanced' | 'premium';
  esgTracking: boolean;
  esgCertification: boolean;
  mentalHealthInsights: boolean;
  prioritySupport: boolean;
  consultoríaFamiliar: boolean;
}

export const FAMILY_PRICING_MULTI = {
  free: {
    id: 'family-free-multi',
    monthlyUSD: 0,
    annualUSD: 0,
    maxDevices: 1,
    features: {
      maxDevices: 1,
      analytics: 'basic',
      esgTracking: false,
      esgCertification: false,
      mentalHealthInsights: false,
      prioritySupport: false,
      consultoríaFamiliar: false,
    } as FamilyPlanFeatures,
    description: 'Control básico de dispositivos',
  },
  starter: {
    id: 'family-starter',
    monthlyUSD: 19,
    annualUSD: 190,
    annualMonthlyEquivUSD: 15.83,
    annualSavingsPct: 17,
    maxDevices: 3,
    features: {
      maxDevices: 3,
      analytics: 'basic',
      esgTracking: true,
      esgCertification: false,
      mentalHealthInsights: false,
      prioritySupport: false,
      consultoríaFamiliar: false,
    } as FamilyPlanFeatures,
    description: 'Bienestar digital + ESG tracking',
  },
  premium: {
    id: 'family-premium-multi',
    monthlyUSD: 35,
    annualUSD: 350,
    annualMonthlyEquivUSD: 29.17,
    annualSavingsPct: 17,
    maxDevices: 10,
    features: {
      maxDevices: 10,
      analytics: 'advanced',
      esgTracking: true,
      esgCertification: true,
      mentalHealthInsights: true,
      prioritySupport: false,
      consultoríaFamiliar: false,
    } as FamilyPlanFeatures,
    description: 'Todo en Starter + ESG certificado + insights de salud mental',
  },
  enterpriseFamily: {
    id: 'family-enterprise',
    monthlyUSD: 75,
    annualUSD: 750,
    annualMonthlyEquivUSD: 62.5,
    annualSavingsPct: 17,
    maxDevices: Infinity,
    features: {
      maxDevices: Infinity,
      analytics: 'premium',
      esgTracking: true,
      esgCertification: true,
      mentalHealthInsights: true,
      prioritySupport: true,
      consultoríaFamiliar: true,
    } as FamilyPlanFeatures,
    description: 'Premium unlimited + soporte 24/7 + consultoría familiar',
  },
} as const;

export type FamilyPlanKey = keyof typeof FAMILY_PRICING_MULTI;

// ═══════════════════════════════════════════════════════════════════════════════
// STREAM 2: B2B PERFORMANCE - CASINO/GOV/RETAIL (PAY-PER-SAVINGS)
// ═══════════════════════════════════════════════════════════════════════════════

export interface PerformancePricingConfig {
  setupFeeUSD: number;
  monthlyBaseUSD: number;
  perUnitUSD: number; // por kWh o ton CO2
  unitType: 'kwh' | 'ton_co2';
  esgCertificationUSD?: number;
  minimumSavingsGuarantee?: number; // % de ahorro garantizado
}

export const PERFORMANCE_PRICING = {
  casino: {
    segment: 'casino',
    setupFeeUSD: 5000,
    monthlyBaseUSD: 300,
    perUnitUSD: 0.03, // $0.03 por kWh ahorrado
    unitType: 'kwh' as const,
    esgCertificationUSD: 1000,
    minimumSavingsGuarantee: 30, // 30% de ahorro garantizado
    description: 'Eco-dimming inteligente para displays 4K',
  },
  government: {
    segment: 'government',
    setupFeeUSD: 5000,
    monthlyBaseUSD: 500,
    perUnitUSD: 50, // $50 por ton CO2 evitada
    unitType: 'ton_co2' as const,
    esgCertificationUSD: 1000,
    minimumSavingsGuarantee: 25, // 25% de reducción garantizada
    description: 'Compliance ESG gubernamental',
  },
  retail: {
    segment: 'retail',
    setupFeeUSD: 2000,
    monthlyBaseUSD: 100,
    perUnitUSD: 0.015, // $0.015 por kWh ahorrado
    unitType: 'kwh' as const,
    esgCertificationUSD: 500,
    minimumSavingsGuarantee: 20, // 20% de ahorro garantizado
    description: 'Gestión energética en comercios',
  },
} as const;

export type PerformanceSegment = keyof typeof PERFORMANCE_PRICING;

// ═══════════════════════════════════════════════════════════════════════════════
// STREAM 3: B2B HYBRID - ENTERPRISE/SCHOOLS/HEALTHCARE (SUBSCRIPTION + PERFORMANCE)
// ═══════════════════════════════════════════════════════════════════════════════

export interface HybridPricingConfig {
  monthlyBaseUSD: number;
  perUnitUSD: number; // per seat, student, bed
  unitType: 'seat' | 'student' | 'bed';
  performanceShareUSD?: number; // $ por kWh ahorrado
  energySharePercent?: number; // % del ahorro energético
  minimumUnits: number;
}

export const HYBRID_PRICING = {
  enterprise: {
    segment: 'enterprise',
    monthlyBaseUSD: 300,
    perUnitUSD: 8, // $8 por employee/mes
    unitType: 'seat' as const,
    performanceShareUSD: 0.01, // $0.01 por kWh ahorrado
    minimumUnits: 10,
    description: 'BYOD management + energy savings share',
  },
  schools: {
    segment: 'schools',
    monthlyBaseUSD: 200,
    perUnitUSD: 3, // $3 por student/mes
    unitType: 'student' as const,
    energySharePercent: 0.1, // 10% del ahorro energético
    minimumUnits: 50,
    description: 'Device management en educación + energy share',
  },
  healthcare: {
    segment: 'healthcare',
    monthlyBaseUSD: 400,
    perUnitUSD: 15, // $15 por bed/mes
    unitType: 'bed' as const,
    energySharePercent: 0.1, // 10% del ahorro energético
    minimumUnits: 10,
    description: 'Digital wellness en salud + energy share',
  },
} as const;

export type HybridSegment = keyof typeof HYBRID_PRICING;

// ═══════════════════════════════════════════════════════════════════════════════
// STREAM 4: ESG - REVENUE SHARE
// ═══════════════════════════════════════════════════════════════════════════════

export interface ESGPricingConfig {
  certificationFeeUSD: number;
  revenueSharePercent: number; // % del ahorro
  annualRenewalUSD: number;
  minSavingsForCertification: number; // USD mínimo de ahorro anual
}

export const ESG_PRICING = {
  basic: {
    type: 'basic',
    certificationFeeUSD: 500,
    revenueSharePercent: 0.2, // 20% del ahorro
    annualRenewalUSD: 200,
    minSavingsForCertification: 10000, // $10k mínimo de ahorro
    description: 'Certificación ESG básica',
  },
  premium: {
    type: 'premium',
    certificationFeeUSD: 1000,
    revenueSharePercent: 0.25, // 25% del ahorro
    annualRenewalUSD: 500,
    minSavingsForCertification: 50000, // $50k mínimo de ahorro
    description: 'Certificación ESG premium con auditoría',
  },
  enterprise: {
    type: 'enterprise',
    certificationFeeUSD: 5000,
    revenueSharePercent: 0.3, // 30% del ahorro
    annualRenewalUSD: 2000,
    minSavingsForCertification: 250000, // $250k mínimo de ahorro
    description: 'Certificación ESG enterprise full audit',
  },
} as const;

export type ESGCertType = keyof typeof ESG_PRICING;

// ═══════════════════════════════════════════════════════════════════════════════
// STREAM 5: DATA & ANALYTICS
// ═══════════════════════════════════════════════════════════════════════════════

export interface DataAnalyticsPricingConfig {
  serviceType: 'analytics' | 'benchmarking' | 'insights' | 'api';
  monthlyFeeUSD: number;
  apiCallsIncluded?: number;
  overagePerCallUSD?: number;
  description: string;
}

export const DATA_PRICING = {
  analyticsDashboard: {
    serviceType: 'analytics' as const,
    monthlyFeeUSD: 50,
    description: 'Dashboard de analytics básico',
  },
  benchmarkingReport: {
    serviceType: 'benchmarking' as const,
    monthlyFeeUSD: 200,
    description: 'Reportes de benchmarking con peers',
  },
  customInsights: {
    serviceType: 'insights' as const,
    monthlyFeeUSD: 500,
    description: 'Insights personalizados por cliente',
  },
  apiAccess: {
    serviceType: 'api' as const,
    monthlyFeeUSD: 200,
    apiCallsIncluded: 10000,
    overagePerCallUSD: 0.01,
    description: 'API access para integraciones',
  },
} as const;

export type DataServiceType = keyof typeof DATA_PRICING;

// ═══════════════════════════════════════════════════════════════════════════════
// STREAM 6: CONSULTING / PROFESSIONAL SERVICES
// ═══════════════════════════════════════════════════════════════════════════════

export interface ConsultingPricingConfig {
  projectType: 'implementation' | 'optimization' | 'esg' | 'training' | 'retainer';
  agreedFeeUSD: number;
  estimatedHours: number;
  hourlyRateUSD: number;
  description: string;
}

export const CONSULTING_PRICING = {
  implementation: {
    projectType: 'implementation' as const,
    agreedFeeUSD: 5000,
    estimatedHours: 40,
    hourlyRateUSD: 125,
    description: 'Implementación completa de ByeBut',
  },
  optimization: {
    projectType: 'optimization' as const,
    agreedFeeUSD: 3000,
    estimatedHours: 20,
    hourlyRateUSD: 150,
    description: 'Optimización de configuración existente',
  },
  esgConsulting: {
    projectType: 'esg' as const,
    agreedFeeUSD: 10000,
    estimatedHours: 50,
    hourlyRateUSD: 200,
    description: 'Consultoría ESG completa',
  },
  trainingPerDay: {
    projectType: 'training' as const,
    agreedFeeUSD: 2000,
    estimatedHours: 8,
    hourlyRateUSD: 250,
    description: 'Training de equipo (1 día)',
  },
  retainerMonthly: {
    projectType: 'retainer' as const,
    agreedFeeUSD: 4000,
    estimatedHours: 20,
    hourlyRateUSD: 200,
    description: 'Retainer mensual de consultoría',
  },
} as const;

export type ConsultingProjectType = keyof typeof CONSULTING_PRICING;

// ═══════════════════════════════════════════════════════════════════════════════
// STREAM 7: SMART TV / DOOH — SKU tvScreenSaaS (Pantallas comerciales)
// ═══════════════════════════════════════════════════════════════════════════════

export type TvScreenIndustry = 'casino' | 'hotel' | 'dooh' | 'corporate' | 'school';

export type TvScreenBillingModel =
  | 'saas_per_screen'
  | 'gain_share_30_percent'
  | 'gain_share_50_percent'
  | 'oem_license';

export interface TvScreenIndustryPricing {
  monthlyUSDPerScreen: number;
  defaultIdleHoursPerDay: number;
  description: string;
}

export interface TvScreenBillingModelConfig {
  id: TvScreenBillingModel;
  pricingBasis: 'per_screen_monthly' | 'percent_of_savings' | 'per_screen_annual_license';
  percentOfSavings?: number;
  description: string;
}

export const TV_SCREEN_PRICING = {
  sku: 'tvScreenSaaS',
  industries: {
    casino: {
      monthlyUSDPerScreen: 12.5,
      defaultIdleHoursPerDay: 6,
      description: 'Salas de juego: flota grande, idle alto, ticket premium',
    },
    dooh: {
      monthlyUSDPerScreen: 8.0,
      defaultIdleHoursPerDay: 8,
      description: 'Digital Out-Of-Home: pantallas encendidas casi todo el día',
    },
    hotel: {
      monthlyUSDPerScreen: 3.5,
      defaultIdleHoursPerDay: 4,
      description: 'Hotelería: habitaciones y lobby con uso intermitente',
    },
    corporate: {
      monthlyUSDPerScreen: 4.0,
      defaultIdleHoursPerDay: 3,
      description: 'Oficinas y trading floors: idle moderado en horario laboral',
    },
    school: {
      monthlyUSDPerScreen: 1.5,
      defaultIdleHoursPerDay: 2,
      description: 'Educación: presupuesto ajustado, uso en horario escolar',
    },
  } as Record<TvScreenIndustry, TvScreenIndustryPricing>,
  billingModels: {
    saas_per_screen: {
      id: 'saas_per_screen',
      pricingBasis: 'per_screen_monthly',
      description: 'Suscripción SaaS por pantalla/mes según tier de industria',
    },
    gain_share_30_percent: {
      id: 'gain_share_30_percent',
      pricingBasis: 'percent_of_savings',
      percentOfSavings: 0.3,
      description: '30% del ahorro eléctrico estimado del cliente (performance-based)',
    },
    gain_share_50_percent: {
      id: 'gain_share_50_percent',
      pricingBasis: 'percent_of_savings',
      percentOfSavings: 0.5,
      description: '50% del ahorro eléctrico estimado del cliente (performance-based)',
    },
    oem_license: {
      id: 'oem_license',
      pricingBasis: 'per_screen_annual_license',
      description: 'Licencia OEM anual por pantalla (equivalente a $35/pantalla/año)',
    },
  } as Record<TvScreenBillingModel, TvScreenBillingModelConfig>,
} as const;

export type TvScreenPricingIndustry = keyof typeof TV_SCREEN_PRICING.industries;
export type TvScreenPricingBillingModel = keyof typeof TV_SCREEN_PRICING.billingModels;

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula el costo de performance billing basado en ahorro
 */
export function calculatePerformanceBill(
  pricing: PerformancePricingConfig,
  baselineValue: number,
  currentValue: number
): {
  setupFee: number;
  monthlyBase: number;
  performanceFee: number;
  total: number;
  clientSavings: number;
  roi: number;
} {
  const savings = baselineValue - currentValue;
  const performanceFee = savings * pricing.perUnitUSD;
  const total = pricing.monthlyBaseUSD + performanceFee;

  return {
    setupFee: pricing.setupFeeUSD,
    monthlyBase: pricing.monthlyBaseUSD,
    performanceFee,
    total,
    clientSavings: savings * 0.15, // Asumiendo $0.15/kWh o valor equivalente
    roi: savings > 0 ? ((savings * 0.15 - total) / total) * 100 : 0,
  };
}

/**
 * Calcula revenue share para ESG certification
 */
export function calculateESGRevenueShare(
  pricing: ESGPricingConfig,
  annualSavingsUSD: number
): {
  certificationFee: number;
  revenueShare: number;
  annualRenewal: number;
  totalFirstYear: number;
  roi: number;
} {
  const revenueShare = annualSavingsUSD * pricing.revenueSharePercent;
  const totalFirstYear = pricing.certificationFeeUSD + revenueShare;

  return {
    certificationFee: pricing.certificationFeeUSD,
    revenueShare,
    annualRenewal: pricing.annualRenewalUSD,
    totalFirstYear,
    roi: annualSavingsUSD > 0 ? ((annualSavingsUSD - totalFirstYear) / totalFirstYear) * 100 : 0,
  };
}

/**
 * Calcula hybrid billing (subscription + performance)
 */
export function calculateHybridBill(
  pricing: HybridPricingConfig,
  units: number,
  energySavingsKwh: number
): {
  monthlyBase: number;
  perUnitFee: number;
  performanceFee: number;
  total: number;
} {
  const perUnitFee = units * pricing.perUnitUSD;
  const performanceFee = pricing.performanceShareUSD
    ? energySavingsKwh * pricing.performanceShareUSD
    : energySavingsKwh * 0.15 * (pricing.energySharePercent || 0);
  const total = pricing.monthlyBaseUSD + perUnitFee + performanceFee;

  return {
    monthlyBase: pricing.monthlyBaseUSD,
    perUnitFee,
    performanceFee,
    total,
  };
}

/**
 * Formatea USD con 2 decimales
 */
export function formatUSD(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Calcula descuento anual
 */
export function calculateAnnualDiscount(monthlyPrice: number, annualPrice: number): number {
  const annualMonthly = monthlyPrice * 12;
  const discount = ((annualMonthly - annualPrice) / annualMonthly) * 100;
  return Math.round(discount * 100) / 100;
}
