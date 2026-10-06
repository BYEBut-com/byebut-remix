/**
 * ByeBut - Carbon Hashrate Calculator Library
 *
 * Comprehensive carbon footprint and sustainability calculation utilities
 * Implements "Carbon Hashrate" concept - mining carbon credits through digital disconnection
 *
 * @module carbonCalculator
 */

// ─── Constants ──────────────────────────────────────────────────────────────

/** Average carbon intensity (kg CO₂ per kWh) - Global average */
export const CARBON_INTENSITY_KG_PER_KWH = 0.45;

/** Average smartphone power consumption when screen is on (watts) */
export const MOBILE_SCREEN_POWER_WATTS = 5.0;

/** Average laptop power consumption (watts) */
export const LAPTOP_POWER_WATTS = 50.0;

/** Average desktop power consumption (watts) */
export const DESKTOP_POWER_WATTS = 200.0;

/** Average data center power per GB transferred (kWh) */
export const DATA_CENTER_KWH_PER_GB = 0.006;

/** Average carbon footprint per tree per year (kg CO₂) */
export const TREE_ABSORPTION_KG_PER_YEAR = 21.0;

/** Average car emissions (kg CO₂ per km) */
export const CAR_EMISSIONS_KG_PER_KM = 0.12;

/** Average device lifetime (years) */
export const AVERAGE_DEVICE_LIFETIME_YEARS = 3.0;

/** Device manufacturing carbon cost (kg CO₂) */
export const DEVICE_MANUFACTURING_CO2 = {
  smartphone: 80.0,
  laptop: 300.0,
  desktop: 500.0,
  tablet: 120.0,
};

/** Battery manufacturing carbon cost (kg CO₂) */
export const BATTERY_MANUFACTURING_CO2 = {
  smartphone: 15.0,
  laptop: 75.0,
  desktop: 0.0, // No battery
  tablet: 25.0,
};

/** Baseline daily screen time assumptions (hours) */
export const BASELINE_SCREEN_TIME = {
  adult: 8.0,
  teen: 7.5,
  child: 5.0,
  healthyAdult: 4.0,
  healthyTeen: 3.0,
  healthyChild: 2.0,
};

/** Carbon Hashrate Miner Types */
export const MINER_TYPES = {
  basic: {
    name: 'Basic Miner',
    hashrate_th: 1.0, // 1 Terahash
    price_usd: 15.0,
    daily_yield_kg: 0.05, // 50g CO₂ per day
    roi_days: 30,
  },
  premium: {
    name: 'Premium Miner',
    hashrate_th: 5.0, // 5 Terahash
    price_usd: 60.0,
    daily_yield_kg: 0.3, // 300g CO₂ per day
    roi_days: 25,
  },
  enterprise: {
    name: 'Enterprise Miner',
    hashrate_th: 20.0, // 20 Terahash
    price_usd: 200.0,
    daily_yield_kg: 1.5, // 1.5kg CO₂ per day
    roi_days: 20,
  },
};

// ─── Types ──────────────────────────────────────────────────────────────────

export interface CarbonFootprintInput {
  /** Screen time in hours */
  screenTimeHours: number;
  /** Device type */
  deviceType: 'smartphone' | 'laptop' | 'desktop' | 'tablet';
  /** Data transfer in GB (optional) */
  dataTransferGB?: number;
  /** User age category */
  userCategory?: 'adult' | 'teen' | 'child';
}

export interface CarbonFootprintResult {
  /** Total energy consumed (kWh) */
  energyConsumedKWh: number;
  /** Total CO₂ emissions (kg) */
  co2EmissionsKg: number;
  /** Energy saved vs baseline (kWh) */
  energySavedKWh: number;
  /** CO₂ saved vs baseline (kg) */
  co2SavedKg: number;
  /** Equivalent trees planted */
  equivalentTrees: number;
  /** Equivalent car km avoided */
  equivalentCarKm: number;
  /** Device lifetime extended (days) */
  lifetimeExtendedDays: number;
  /** E-waste reduced (kg) */
  eWasteReducedKg: number;
  /** Monetary value of energy saved (USD) */
  energySavingsUSD: number;
  /** Productivity value (USD) */
  productivityValueUSD: number;
}

export interface CarbonHashrateCalculation {
  /** Miner type */
  minerType: keyof typeof MINER_TYPES;
  /** Purchase price (USD) */
  priceUSD: number;
  /** Hashrate (TH/s) */
  hashrateTH: number;
  /** Daily yield (kg CO₂) */
  dailyYieldKg: number;
  /** Monthly yield (kg CO₂) */
  monthlyYieldKg: number;
  /** Annual yield (kg CO₂) */
  annualYieldKg: number;
  /** ROI in days */
  roiDays: number;
  /** Estimated payout (USD) at current carbon credit prices */
  estimatedPayoutUSD: number;
  /** ROI percentage */
  roiPercentage: number;
}

export interface ESGScore {
  /** Overall ESG score (0-100) */
  overallScore: number;
  /** Environmental score (0-100) */
  environmentalScore: number;
  /** Social/Wellness score (0-100) */
  socialScore: number;
  /** Governance score (0-100) */
  governanceScore: number;
  /** Certification level */
  certificationLevel: 'developing' | 'basic' | 'silver' | 'gold' | 'platinum';
  /** Details for each component */
  details: {
    carbonIntensity: number; // gCO₂ per employee
    energyEfficiency: number; // kWh per employee
    wasteReduction: number; // kg e-waste reduced
    wellnessScore: number; // employee wellness (0-100)
    complianceScore: number; // governance compliance (0-100)
  };
}

// ─── Core Calculation Functions ─────────────────────────────────────────────

/**
 * Calculate comprehensive carbon footprint for given screen time
 */
export function calculateCarbonFootprint(input: CarbonFootprintInput): CarbonFootprintResult {
  const { screenTimeHours, deviceType, dataTransferGB = 0, userCategory = 'adult' } = input;

  // Get device power consumption
  const powerWatts =
    deviceType === 'smartphone'
      ? MOBILE_SCREEN_POWER_WATTS
      : deviceType === 'laptop'
        ? LAPTOP_POWER_WATTS
        : deviceType === 'desktop'
          ? DESKTOP_POWER_WATTS
          : 30.0; // tablet

  // Calculate energy consumed
  const energyConsumedKWh = (powerWatts * screenTimeHours) / 1000;

  // Add data transfer energy
  const dataEnergyKWh = dataTransferGB * DATA_CENTER_KWH_PER_GB;
  const totalEnergyKWh = energyConsumedKWh + dataEnergyKWh;

  // Calculate CO₂ emissions
  const co2EmissionsKg = totalEnergyKWh * CARBON_INTENSITY_KG_PER_KWH;

  // Calculate baseline for comparison
  const baselineHours = BASELINE_SCREEN_TIME[userCategory];
  const baselineEnergyKWh = (powerWatts * baselineHours) / 1000;
  const baselineCO2Kg = baselineEnergyKWh * CARBON_INTENSITY_KG_PER_KWH;

  // Calculate savings
  const energySavedKWh = Math.max(0, baselineEnergyKWh - totalEnergyKWh);
  const co2SavedKg = Math.max(0, baselineCO2Kg - co2EmissionsKg);

  // Calculate equivalencies
  const equivalentTrees = co2SavedKg / TREE_ABSORPTION_KG_PER_YEAR;
  const equivalentCarKm = co2SavedKg / CAR_EMISSIONS_KG_PER_KM;

  // Calculate device longevity impact
  const usageReduction =
    screenTimeHours < baselineHours ? (baselineHours - screenTimeHours) / baselineHours : 0;
  const lifetimeExtendedDays = usageReduction * 365 * 0.5; // 50% correlation with lifetime
  const lifetimeExtensionFactor = lifetimeExtendedDays / (AVERAGE_DEVICE_LIFETIME_YEARS * 365);

  const deviceManufacturingCO2 = DEVICE_MANUFACTURING_CO2[deviceType] || 100;
  const batteryManufacturingCO2 = BATTERY_MANUFACTURING_CO2[deviceType] || 0;
  const eWasteReducedKg =
    ((deviceManufacturingCO2 + batteryManufacturingCO2) * lifetimeExtensionFactor) / 1000;

  // Calculate monetary values
  const energySavingsUSD = energySavedKWh * 0.14; // $0.14 per kWh average
  const productivityHoursSaved = Math.max(0, baselineHours - screenTimeHours);
  const productivityValueUSD = productivityHoursSaved * 25.0; // $25/hour average wage

  return {
    energyConsumedKWh: totalEnergyKWh,
    co2EmissionsKg,
    energySavedKWh,
    co2SavedKg,
    equivalentTrees,
    equivalentCarKm,
    lifetimeExtendedDays,
    eWasteReducedKg,
    energySavingsUSD,
    productivityValueUSD,
  };
}

/**
 * Calculate Carbon Hashrate yield and ROI for a miner
 */
export function calculateCarbonHashrate(
  minerType: keyof typeof MINER_TYPES
): CarbonHashrateCalculation {
  const miner = MINER_TYPES[minerType];
  const carbonCreditPricePerKg = 0.05; // $0.05 per kg CO₂ (conservative market rate)

  const dailyYieldKg = miner.daily_yield_kg;
  const monthlyYieldKg = dailyYieldKg * 30;
  const annualYieldKg = dailyYieldKg * 365;

  // Calculate estimated payout at current carbon credit prices
  const annualPayoutUSD = annualYieldKg * carbonCreditPricePerKg;
  const estimatedPayoutUSD = annualPayoutUSD;

  // Calculate ROI
  const roiPercentage = ((estimatedPayoutUSD - miner.price_usd) / miner.price_usd) * 100;

  return {
    minerType,
    priceUSD: miner.price_usd,
    hashrateTH: miner.hashrate_th,
    dailyYieldKg,
    monthlyYieldKg,
    annualYieldKg,
    roiDays: miner.roi_days,
    estimatedPayoutUSD,
    roiPercentage,
  };
}

/**
 * Calculate ESG Score for an organization
 */
export function calculateESGScore(data: {
  totalCO2SavedKg: number;
  employeeCount: number;
  totalEnergyKWh: number;
  eWasteReducedKg: number;
  complianceMet: boolean;
  avgScreenTimeHours: number;
}): ESGScore {
  const {
    totalCO2SavedKg,
    employeeCount,
    totalEnergyKWh,
    eWasteReducedKg,
    complianceMet,
    avgScreenTimeHours,
  } = data;

  // Calculate intensity metrics
  const carbonIntensity = (totalCO2SavedKg * 1000) / employeeCount; // gCO₂ per employee
  const energyEfficiency = totalEnergyKWh / employeeCount; // kWh per employee

  // Environmental Score (0-100) - weighted by carbon reduction
  // Better score = more CO₂ saved per employee
  const carbonScore = Math.min(100, carbonIntensity * 0.5); // 200g CO₂ saved = 100 points
  const energyScore = Math.min(100, (100 * energyEfficiency) / 50); // 50 kWh saved per employee = 100 points
  const wasteScore = Math.min(100, eWasteReducedKg * 10); // 10kg e-waste reduced = 100 points
  const environmentalScore = carbonScore * 0.5 + energyScore * 0.3 + wasteScore * 0.2;

  // Social Score (0-100) - based on wellness and healthy usage
  // Lower screen time = better wellness
  const targetScreenTime = 4.0; // 4 hours is healthy
  const screenTimeScore = Math.max(
    0,
    100 - ((avgScreenTimeHours - targetScreenTime) / targetScreenTime) * 50
  );
  const wellnessScore = screenTimeScore;
  const socialScore = wellnessScore;

  // Governance Score (0-100) - compliance and policy adherence
  const complianceScore = complianceMet ? 90 : 50;
  const governanceScore = complianceScore;

  // Overall ESG Score (weighted average)
  const overallScore = environmentalScore * 0.5 + socialScore * 0.3 + governanceScore * 0.2;

  // Determine certification level
  let certificationLevel: ESGScore['certificationLevel'] = 'developing';
  if (overallScore >= 90) certificationLevel = 'platinum';
  else if (overallScore >= 80) certificationLevel = 'gold';
  else if (overallScore >= 70) certificationLevel = 'silver';
  else if (overallScore >= 60) certificationLevel = 'basic';

  return {
    overallScore,
    environmentalScore,
    socialScore,
    governanceScore,
    certificationLevel,
    details: {
      carbonIntensity,
      energyEfficiency,
      wasteReduction: eWasteReducedKg,
      wellnessScore,
      complianceScore,
    },
  };
}

/**
 * Format CO₂ amount in human-readable format
 */
export function formatCO2(kg: number): string {
  if (kg < 0.001) return `${(kg * 1000000).toFixed(1)}mg CO₂`;
  if (kg < 1) return `${(kg * 1000).toFixed(1)}g CO₂`;
  if (kg < 1000) return `${kg.toFixed(2)}kg CO₂`;
  return `${(kg / 1000).toFixed(2)} tonnes CO₂`;
}

/**
 * Format energy amount in human-readable format
 */
export function formatEnergy(kWh: number): string {
  if (kWh < 0.001) return `${(kWh * 1000).toFixed(1)}Wh`;
  if (kWh < 1) return `${(kWh * 1000).toFixed(0)}Wh`;
  if (kWh < 1000) return `${kWh.toFixed(2)}kWh`;
  return `${(kWh / 1000).toFixed(2)}MWh`;
}

/**
 * Format currency
 */
export function formatCurrency(usd: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(usd);
}

/**
 * Calculate total value of carbon savings and productivity gains
 */
export function calculateTotalValue(result: CarbonFootprintResult): number {
  const carbonCreditValue = result.co2SavedKg * 0.05; // $0.05 per kg CO₂
  return result.energySavingsUSD + result.productivityValueUSD + carbonCreditValue;
}

/**
 * Get miner recommendation based on budget
 */
export function recommendMiner(budgetUSD: number): keyof typeof MINER_TYPES {
  if (budgetUSD >= MINER_TYPES.enterprise.price_usd) return 'enterprise';
  if (budgetUSD >= MINER_TYPES.premium.price_usd) return 'premium';
  return 'basic';
}

/**
 * Calculate compound yield over time (with daily compounding)
 */
export function calculateCompoundYield(
  minerType: keyof typeof MINER_TYPES,
  days: number,
  compoundRate: number = 0.02 // 2% daily compound rate
): number {
  const miner = MINER_TYPES[minerType];
  const dailyYield = miner.daily_yield_kg;
  let totalYield = 0;

  for (let day = 0; day < days; day++) {
    totalYield += dailyYield * Math.pow(1 + compoundRate, day);
  }

  return totalYield;
}
