/**
 * ByeBut Pricing Constants
 * Unique Source of Truth (SSOT) for all pricing values across the platform
 *
 * Principios:
 * - Centralized: Todas las modificaciones de precio ocurren aquí
 * - Auditable: Cada cambio tiene fecha y motivo documentado
 * - Type-safe: Exports tipados para prevenir errores en runtime
 * - Inmutable: const as const para evitar mutaciones accidentales
 */
// ═══════════════════════════════════════════════════════════════════════════════
// FAMILY PRICING - B2C FREEMIUM MODEL
// ═══════════════════════════════════════════════════════════════════════════════
//
// CATÁLOGO CANÓNICO DE FAMILIAS — es lo que realmente se cobra:
//   - Mercado Pago: POST /api/payments/family-subscription → planId 'family-premium'
//     (server/services/mercadoPago.ts → createFamilySubscription usa estos valores).
//   - Pago con $BYE (L2): POST /api/v1/layer2/subscription/pay → plan_tier 'basic'|'premium'
//     (server/routes/layer2Wallet.ts indexa FAMILY_PRICING[plan_tier]).
// Los planes 'starter'/'enterpriseFamily' del antiguo FAMILY_PRICING_MULTI nunca
// tuvieron pasarela de pago: fueron removidos para que marketing y cobro no diverjan.
export const FAMILY_PRICING = {
    free: {
        id: 'family-free',
        monthlyUSD: 0,
        annualUSD: 0,
        annualMonthlyEquivUSD: 0,
        monthlyUYU: 0,
        annualUYU: 0,
        annualMonthlyEquivUYU: 0,
        trialDays: 0,
        maxDevices: 1,
    },
    basic: {
        id: 'family-basic',
        monthlyUSD: 6.99,
        annualUSD: 69.99,
        annualMonthlyEquivUSD: 5.83,
        annualSavingsPct: 17,
        monthlyUYU: 290,
        annualUYU: 2900,
        annualMonthlyEquivUYU: 241.67,
        trialDays: 7,
        maxDevices: 10,
        mpPlanReason: 'Suscripción ByeBut Basic Familiar',
        mpPlanReasonUYU: 'Suscripción ByeBut Basic Familiar (Uruguay)',
    },
    premium: {
        id: 'family-premium',
        monthlyUSD: 9.99,
        annualUSD: 99.99,
        annualMonthlyEquivUSD: 8.33,
        annualSavingsPct: 17,
        monthlyUYU: 390,
        annualUYU: 3900,
        annualMonthlyEquivUYU: 325,
        trialDays: 7,
        maxDevices: 20,
        mpPlanReason: 'Suscripción ByeBut Premium Familiar',
        mpPlanReasonUYU: 'Suscripción ByeBut Premium Familiar (Uruguay)',
    },
    // NOTA: no existe plan lifetime — los planes son solo suscripciones mensual/anual.
};
// ═══════════════════════════════════════════════════════════════════════════════
// CORPORATE PRICING - B2B SEAT-BASED MODEL
// ═══════════════════════════════════════════════════════════════════════════════
export const CORPORATE_TIERS = [
    {
        label: 'Starter',
        minSeats: 10,
        maxSeats: 50,
        monthlyPerSeatUSD: 10.0,
        annualPerSeatUSD: 8.0,
        annualSavingsPct: 20,
        discountPct: 20,
    },
    {
        label: 'Growth',
        minSeats: 51,
        maxSeats: 250,
        monthlyPerSeatUSD: 8.0,
        annualPerSeatUSD: 6.4,
        annualSavingsPct: 20,
        discountPct: 20,
    },
    {
        label: 'Scale',
        minSeats: 251,
        maxSeats: 1000,
        monthlyPerSeatUSD: 6.0,
        annualPerSeatUSD: 4.8,
        annualSavingsPct: 20,
        discountPct: 20,
    },
    {
        label: 'Custom',
        minSeats: 1001,
        maxSeats: Infinity,
        monthlyPerSeatUSD: 0,
        annualPerSeatUSD: 0,
        annualSavingsPct: 0,
        discountPct: 0,
    },
];
export const CORPORATE_PRICING = {
    trialDays: 7,
};
// ═══════════════════════════════════════════════════════════════════════════════
// SCHOOL PRICING - B2B STUDENT-BASED MODEL
// ═══════════════════════════════════════════════════════════════════════════════
export const SCHOOL_PRICING = {
    pilot: {
        id: 'school-pilot',
        priceUSD: 1000,
        durationDays: 60,
        maxStudents: 100,
    },
    basic: {
        id: 'school-basic',
        pricePerStudentYearUSD: 25.0,
        minStudents: 50,
        annualMinUSD: 1250,
    },
    institutional: {
        pricePerStudentYearUSD: 35.0,
        minStudents: 100,
        checkoutEnabled: false,
    },
    onPremise: {
        id: 'school-onpremise',
        priceUSD: undefined,
        checkoutEnabled: false,
    },
};
// ═══════════════════════════════════════════════════════════════════════════════
// PERFORMANCE PRICING - B2B PAY-PER-SAVINGS MODEL
// ═══════════════════════════════════════════════════════════════════════════════
export const PERFORMANCE_PRICING = {
    casino: {
        segment: 'casino',
        setupFeeUSD: 5000,
        monthlyBaseUSD: 300,
        perUnitUSD: 0.03, // $0.03 por kWh ahorrado
        unitType: 'kwh',
        esgCertificationUSD: 1000,
        minimumSavingsGuarantee: 30, // 30% de ahorro garantizado
        description: 'Eco-dimming inteligente para displays 4K',
    },
    government: {
        segment: 'government',
        setupFeeUSD: 5000,
        monthlyBaseUSD: 500,
        perUnitUSD: 50, // $50 por ton CO2 evitada
        unitType: 'ton_co2',
        esgCertificationUSD: 1000,
        minimumSavingsGuarantee: 25, // 25% de reducción garantizada
        description: 'Compliance ESG gubernamental',
    },
    retail: {
        segment: 'retail',
        setupFeeUSD: 2000,
        monthlyBaseUSD: 100,
        perUnitUSD: 0.015, // $0.015 por kWh ahorrado
        unitType: 'kwh',
        esgCertificationUSD: 500,
        minimumSavingsGuarantee: 20, // 20% de ahorro garantizado
        description: 'Gestión energética en comercios',
    },
};
// ═══════════════════════════════════════════════════════════════════════════════
// HYBRID PRICING - B2B SUBSCRIPTION + PERFORMANCE SHARE MODEL
// ═══════════════════════════════════════════════════════════════════════════════
export const HYBRID_PRICING = {
    enterprise: {
        segment: 'enterprise',
        monthlyBaseUSD: 300,
        perUnitUSD: 8, // $8 por employee/mes
        unitType: 'seat',
        performanceShareUSD: 0.01, // $0.01 por kWh ahorrado
        minimumUnits: 10,
        description: 'BYOD management + energy savings share',
    },
    schools: {
        segment: 'schools',
        monthlyBaseUSD: 200,
        perUnitUSD: 3, // $3 por student/mes
        unitType: 'student',
        energySharePercent: 0.1, // 10% del ahorro energético
        minimumUnits: 50,
        description: 'Device management en educación + energy share',
    },
    healthcare: {
        segment: 'healthcare',
        monthlyBaseUSD: 400,
        perUnitUSD: 15, // $15 por bed/mes
        unitType: 'bed',
        energySharePercent: 0.1, // 10% del ahorro energético
        minimumUnits: 10,
        description: 'Digital wellness en salud + energy share',
    },
};
// ═══════════════════════════════════════════════════════════════════════════════
// ESG PRICING - REVENUE SHARE MODEL
// ═══════════════════════════════════════════════════════════════════════════════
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
};
// ═══════════════════════════════════════════════════════════════════════════════
// DATA & ANALYTICS PRICING - DAAS MODEL
// ═══════════════════════════════════════════════════════════════════════════════
export const DATA_PRICING = {
    analyticsDashboard: {
        serviceType: 'analytics',
        monthlyFeeUSD: 50,
        description: 'Dashboard de analytics básico',
    },
    benchmarkingReport: {
        serviceType: 'benchmarking',
        monthlyFeeUSD: 200,
        description: 'Reportes de benchmarking con peers',
    },
    customInsights: {
        serviceType: 'insights',
        monthlyFeeUSD: 500,
        description: 'Insights personalizados por cliente',
    },
    apiAccess: {
        serviceType: 'api',
        monthlyFeeUSD: 200,
        apiCallsIncluded: 10000,
        overagePerCallUSD: 0.01,
        description: 'API access para integraciones',
    },
};
// ═══════════════════════════════════════════════════════════════════════════════
// CONSULTING PRICING - PROFESSIONAL SERVICES MODEL
// ═══════════════════════════════════════════════════════════════════════════════
export const CONSULTING_PRICING = {
    implementation: {
        projectType: 'implementation',
        agreedFeeUSD: 5000,
        estimatedHours: 40,
        hourlyRateUSD: 125,
        description: 'Implementación completa de ByeBut',
    },
    optimization: {
        projectType: 'optimization',
        agreedFeeUSD: 3000,
        estimatedHours: 20,
        hourlyRateUSD: 150,
        description: 'Optimización de configuración existente',
    },
    esgConsulting: {
        projectType: 'esg',
        agreedFeeUSD: 10000,
        estimatedHours: 50,
        hourlyRateUSD: 200,
        description: 'Consultoría ESG completa',
    },
    trainingPerDay: {
        projectType: 'training',
        agreedFeeUSD: 2000,
        estimatedHours: 8,
        hourlyRateUSD: 250,
        description: 'Training de equipo (1 día)',
    },
    retainerMonthly: {
        projectType: 'retainer',
        agreedFeeUSD: 4000,
        estimatedHours: 20,
        hourlyRateUSD: 200,
        description: 'Retainer mensual de consultoría',
    },
};
// ═══════════════════════════════════════════════════════════════════════════════
// SMART TV / DOOH — SKU tvScreenSaaS (Pantallas comerciales)
// ═══════════════════════════════════════════════════════════════════════════════
// Consumido por server/services/smartTvService.ts (flota comercial / DOOH).
export const TV_SCREEN_PRICING = {
    sku: 'tvScreenSaaS',
    industries: {
        casino: {
            monthlyUSDPerScreen: 12.5,
            defaultIdleHoursPerDay: 6,
            description: 'Salas de entretenimiento: flota grande, idle alto, ticket premium',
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
    },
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
    },
};
// ═══════════════════════════════════════════════════════════════════════════════
// MEDIAFORGE PRICING — API de generación imagen/video (créditos)
// ═══════════════════════════════════════════════════════════════════════════════
// Consumido por server/routes/mediaForge.ts. Decisión:
// docs/decisions/2026-12-08-pricing-mediaforge.md — video 50-70% debajo del
// mercado (Kling/Runway/Luma cobran $0.05-0.12/s); imagen no se compite por
// precio sino por vertical integrada. NO bajar precios hasta medir costo real
// por generación (hoy procedural ≈ $0; con modelos pagos re-cotizar).
export const MEDIAFORGE_PRICING = {
    currency: 'USD',
    creditUnit: 'generation_credit',
    plans: {
        starter: {
            id: 'starter',
            label: 'Starter',
            monthlyUSD: 29,
            monthlyCredits: 300,
            imageCreditCost: 1,
            videoCreditCostPerSecond: 1,
            overageImageUSD: 0.05,
            overageVideoPerSecondUSD: 0.04,
            description: 'Para developers e indie hackers: ~300 imágenes o ~60 videos de 5s/mes.',
        },
        pro: {
            id: 'pro',
            label: 'Pro',
            monthlyUSD: 99,
            monthlyCredits: 1500,
            imageCreditCost: 1,
            videoCreditCostPerSecond: 1,
            overageImageUSD: 0.04,
            overageVideoPerSecondUSD: 0.03,
            description: 'Para equipos en producción: ~1.500 créditos/mes con overage rebajado.',
        },
        studio: {
            id: 'studio',
            label: 'Studio',
            monthlyUSD: 299,
            monthlyCredits: 6000,
            imageCreditCost: 1,
            videoCreditCostPerSecond: 1,
            overageImageUSD: 0.03,
            overageVideoPerSecondUSD: 0.02,
            description: 'Volumen alto de generación: ~6.000 créditos/mes, overage al mínimo.',
        },
        enterprise: {
            id: 'enterprise',
            label: 'Enterprise',
            monthlyUSD: 0, // custom — se cotiza
            monthlyCredits: null,
            imageCreditCost: 1,
            videoCreditCostPerSecond: 1,
            overageImageUSD: 0,
            overageVideoPerSecondUSD: 0,
            description: 'Volumen + SLA + modelos premium. Precio negociado.',
        },
    },
};
// ═══════════════════════════════════════════════════════════════════════════════
// TRIAL & DEFAULTS
// ═══════════════════════════════════════════════════════════════════════════════
export const TRIAL_DAYS_CONST = FAMILY_PRICING.premium.trialDays;
export const TRIAL_PLAN_ID_CONST = 'trial-7';
// ═══════════════════════════════════════════════════════════════════════════════
// LIMITS & QUOTAS
// ═══════════════════════════════════════════════════════════════════════════════
export const FREE_LIMITS = {
    maxDevices: FAMILY_PRICING.free.maxDevices,
    historyDays: 7,
    maxSchedules: 1,
    reportFrequency: 'weekly',
    contentFilter: 'basic',
};
export const PREMIUM_UNLOCKS = {
    maxDevices: Infinity,
    historyDays: Infinity,
    maxSchedules: Infinity,
    reportFrequency: 'daily',
    contentFilter: 'advanced',
};
//# sourceMappingURL=constants.js.map