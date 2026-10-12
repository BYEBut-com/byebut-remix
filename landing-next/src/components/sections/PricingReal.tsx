'use client';

// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\PricingReal.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { FAMILY_PRICING, FREE_LIMITS, PERFORMANCE_PRICING, ESG_PRICING, DATA_PRICING, CONSULTING_PRICING, calculatePerformanceBill, calculateESGRevenueShare } from '@/lib/lib/pricing';
import { getColors, CTA_STYLES } from '@/lib/design-constants';
import { getGlowShadow, PREMIUM_SHADOWS, getStaggerDelay } from '@/lib/design-system-v2';
import { type Segment } from '@/lib/segments';

// Constants
const FREE_PLAN_NAME = 'Gratis';
const FREE_PLAN_PRICE = '$0';
const FREE_PLAN_PERIOD = '';
const FREE_PLAN_DESCRIPTION = 'Lo esencial para empezar ahora';
const FREE_PLAN_CTA = 'Empezar gratis';
const FREE_PLAN_ID = 'free';

const BASIC_PLAN_NAME = 'Básico';
const BASIC_PLAN_BADGE = 'Mejor valor';
const BASIC_PLAN_CTA = 'Consultar plan Básico';

const pricing = {
  families: {
    title: 'Elegí cómo proteger a tu familia',
    subtitle: 'Control de dispositivos + huella de carbono + bienestar. Pricing value-based.',
    plans: [
      {
        name: FREE_PLAN_NAME,
        price: FREE_PLAN_PRICE,
        period: FREE_PLAN_PERIOD,
        description: FREE_PLAN_DESCRIPTION,
        badge: null,
        miner: null,
        features: [
          `${FREE_LIMITS.maxDevices} dispositivo`,
          `${FREE_LIMITS.historyDays} días de historial`,
          `${FREE_LIMITS.maxSchedules} regla de horario`,
          'Reportes semanales',
          'Filtrado básico de contenido',
        ],
        cta: FREE_PLAN_CTA,
        highlighted: false,
        planId: FREE_PLAN_ID,
      },
      {
        name: BASIC_PLAN_NAME,
        price: `$${FAMILY_PRICING.basic.monthlyUSD}`,
        period: '/mes',
        description: `$${FAMILY_PRICING.basic.annualUSD}/año · Ahorrás ${FAMILY_PRICING.basic.annualSavingsPct}% vs mensual`,
        badge: BASIC_PLAN_BADGE,
        miner: null,
        features: [
          '10 dispositivos',
          'Historial completo',
          'Horarios personalizados sin límite',
          'Reportes diarios + semanales',
          'Filtrado avanzado de contenido',
          'Pausa y reanudación remota',
          'Huella de carbono tracking',
        ],
        cta: BASIC_PLAN_CTA,
        highlighted: true,
        planId: 'family-basic',
      },
      {
        name: 'Premium',
        price: `$${FAMILY_PRICING.premium.monthlyUSD}`,
        period: '/mes',
        description: `$${FAMILY_PRICING.premium.annualUSD}/año · 20 dispositivos + reportes de sostenibilidad`,
        badge: null,
        miner: null,
        features: [
          '20 dispositivos',
          'Todo lo del plan Básico',
          'Reportes de sostenibilidad automáticos',
          'Certificados de carbono',
          'Datos de marca sostenible',
          'Prueba de 7 días sin cargo',
        ],
        cta: 'Probar 7 días gratis',
        highlighted: false,
        planId: 'family-premium',
      },
    ],
  },
  schools: {
    title: 'Planes para Escuelas',
    subtitle: 'Precio por alumno. Incluye el programa Champions para motivar a los estudiantes.',
    plans: [
      {
        name: 'Piloto Gratis',
        price: 'Gratis',
        period: '',
        description: '60 días sin compromiso para probar en tu institución',
        badge: null,
        miner: null,
        features: [
          'Hasta 100 estudiantes',
          'Panel para profesores',
          'Portal para padres',
          'Reportes básicos',
          'Puntos Champions activados',
        ],
        cta: 'Solicitar piloto',
        highlighted: false,
        planId: 'schools-pilot',
      },
      {
        name: 'Institución',
        price: '$1',
        period: '/alumno/mes',
        description: 'Para escuelas individuales con programa completo',
        badge: 'Más elegido',
        miner: null,
        features: [
          'Alumnos ilimitados',
          'Paneles por aula y director',
          'Reportes automáticos',
          'Champions con marcas partners',
          'Reportes para ministerio',
          'Soporte prioritario',
        ],
        cta: 'Solicitar cotización',
        highlighted: true,
        planId: 'schools-individual',
      },
      {
        name: 'Red-Distrito',
        price: '$2',
        period: '/alumno/mes',
        description: 'Para distritos y redes de escuelas',
        badge: null,
        miner: null,
        features: [
          'Multi-campus ilimitado',
          'Reportes consolidados por red',
          'Integraciones con SIS/LMS',
          'Champions personalizable por institución',
          'Capacitación docente incluida',
          'On-Premise disponible',
        ],
        cta: 'Contactar ventas',
        highlighted: false,
        planId: 'schools-enterprise',
      },
    ],
  },
  enterprise: {
    title: 'Planes para Empresas',
    subtitle: 'Resultados medibles en 30 días o no pagas. Bienestar para tu equipo.',
    plans: [
      {
        name: 'Startup',
        price: '$2,500',
        period: '/mes',
        description: 'Para equipos de 50 a 200 personas',
        badge: null,
        miner: null,
        features: [
          '50-200 empleados',
          'Dashboard de bienestar',
          'Reportes de sostenibilidad básicos',
          'Seguimiento de hábitos por departamento',
          'Soporte dedicado',
          'Listo en 24-48h',
        ],
        cta: 'Solicitar demo',
        highlighted: false,
        planId: 'enterprise-startup',
      },
      {
        name: 'Scale-Up',
        price: '$5,000',
        period: '/mes',
        description: 'Para empresas medianas con foco en ESG',
        badge: 'Más elegido',
        miner: null,
        features: [
          '201-500 empleados',
          'Reportes ESG avanzados + certificación',
          'Programa de bienestar integral',
          'SSO + integraciones (Slack, Teams)',
          'Account manager dedicado',
          'Consultoría de bienestar digital',
        ],
        cta: 'Solicitar demo',
        highlighted: true,
        planId: 'enterprise-scaleup',
      },
      {
        name: 'Corporativo',
        price: 'Personalizado',
        period: '',
        description: 'Para grandes empresas y grupos corporativos',
        badge: null,
        miner: null,
        features: [
          '500+ empleados',
          'SLA 99.9% garantizado',
          'Reportes de impacto corporativo',
          'White-label disponible',
          'Certificación ESG Platinum',
          'Desarrollo a medida + API',
        ],
        cta: 'Contactar ventas',
        highlighted: false,
        planId: 'enterprise-custom',
      },
    ],
  },
  casino: {
    title: 'Casinos - Pay-per-Savings',
    subtitle: 'Eco-dimming inteligente. Pagás solo por el kWh que ahorrás. ROI garantizado.',
    plans: [
      {
        name: 'Setup + Performance',
        price: `$${PERFORMANCE_PRICING.casino.setupFeeUSD}`,
        period: 'setup único',
        description: `$${PERFORMANCE_PRICING.casino.monthlyBaseUSD}/mes base + $${PERFORMANCE_PRICING.casino.perUnitUSD}/kWh ahorrado`,
        badge: 'Performance-based',
        miner: null,
        features: [
          'Eco-dimming automático displays 4K',
          'Garantía de ahorro mínimo 30%',
          'Monitoring 24/7',
          'Reportes de consumo en tiempo real',
          'Certificación ESG incluida',
          'Soporte técnico dedicado',
        ],
        cta: 'Solicitar demo',
        highlighted: true,
        planId: 'casino-performance',
      },
    ],
  },
  government: {
    title: 'Gobierno - Pay-per-Ton CO2',
    subtitle: 'Compliance ESG gubernamental. Pagás por cada ton de CO2 evitada.',
    plans: [
      {
        name: 'Setup + Performance',
        price: `$${PERFORMANCE_PRICING.government.setupFeeUSD}`,
        period: 'setup único',
        description: `$${PERFORMANCE_PRICING.government.monthlyBaseUSD}/mes base + $${PERFORMANCE_PRICING.government.perUnitUSD}/ton CO2 evitada`,
        badge: 'Performance-based',
        miner: null,
        features: [
          'Compliance con regulaciones ESG',
          'Garantía de reducción 25%',
          'Tracking de emisiones en tiempo real',
          'Reportes para auditoría',
          'Certificación oficial incluida',
          'Integración con sistemas gubernamentales',
        ],
        cta: 'Contactar ventas',
        highlighted: true,
        planId: 'government-performance',
      },
    ],
  },
  retail: {
    title: 'Retail - Pay-per-kWh',
    subtitle: 'Gestión energética en comercios. Pagás solo por el kWh que ahorrás.',
    plans: [
      {
        name: 'Setup + Performance',
        price: `$${PERFORMANCE_PRICING.retail.setupFeeUSD}`,
        period: 'setup único',
        description: `$${PERFORMANCE_PRICING.retail.monthlyBaseUSD}/mes base + $${PERFORMANCE_PRICING.retail.perUnitUSD}/kWh ahorrado`,
        badge: 'Performance-based',
        miner: null,
        features: [
          'Control de iluminación y HVAC',
          'Garantía de ahorro 20%',
          'Dashboard por tienda',
          'Reportes consolidados por cadena',
          'Certificación sostenibilidad básica',
          'ROI calculado en tiempo real',
        ],
        cta: 'Solicitar demo',
        highlighted: true,
        planId: 'retail-performance',
      },
    ],
  },
  esg: {
    title: 'Certificación ESG - Revenue Share',
    subtitle: 'Certificá tu impacto ambiental. Nosotros compartimos el éxito contigo.',
    plans: [
      {
        name: 'Basic',
        price: `$${ESG_PRICING.basic.certificationFeeUSD}`,
        period: '/certificación',
        description: `20% revenue share · Mínimo $${ESG_PRICING.basic.minSavingsForCertification.toLocaleString()} de ahorro anual`,
        badge: null,
        miner: null,
        features: [
          'Certificación ESG básica',
          'Reporte de impacto anual',
          'Badge de sostenibilidad',
          'Renovación anual $200',
          'Soporte por email',
        ],
        cta: 'Solicitar certificación',
        highlighted: false,
        planId: 'esg-basic',
      },
      {
        name: 'Premium',
        price: `$${ESG_PRICING.premium.certificationFeeUSD}`,
        period: '/certificación',
        description: `25% revenue share · Auditoría incluida · Mínimo $${ESG_PRICING.premium.minSavingsForCertification.toLocaleString()}`,
        badge: 'Más elegido',
        miner: null,
        features: [
          'Certificación ESG premium',
          'Auditoría anual incluida',
          'Reporte detallado de impacto',
          'Badge premium verificado',
          'Consultoría ESG básica',
          'Renovación anual $500',
        ],
        cta: 'Solicitar certificación',
        highlighted: true,
        planId: 'esg-premium',
      },
      {
        name: 'Enterprise',
        price: `$${ESG_PRICING.enterprise.certificationFeeUSD}`,
        period: '/certificación',
        description: `30% revenue share · Full audit · Mínimo $${ESG_PRICING.enterprise.minSavingsForCertification.toLocaleString()}`,
        badge: null,
        miner: null,
        features: [
          'Certificación ESG enterprise',
          'Auditoría completa externa',
          'Integración con sistemas ESG',
          'Reportes para inversores',
          'White-label disponible',
          'Consultoría ESG dedicada',
          'Renovación anual $2,000',
        ],
        cta: 'Contactar ventas',
        highlighted: false,
        planId: 'esg-enterprise',
      },
    ],
  },
  data: {
    title: 'Data & Analytics',
    subtitle: 'DaaS: Analytics, Benchmarking, Insights, API access.',
    plans: [
      {
        name: 'Analytics Dashboard',
        price: `$${DATA_PRICING.analyticsDashboard.monthlyFeeUSD}`,
        period: '/mes',
        description: 'Dashboard de analytics básico',
        badge: null,
        miner: null,
        features: [
          'Dashboard en tiempo real',
          'Métricas de uso',
          'Reportes semanales',
          'Exportación de datos',
        ],
        cta: 'Empezar',
        highlighted: false,
        planId: 'data-analytics',
      },
      {
        name: 'Benchmarking',
        price: `$${DATA_PRICING.benchmarkingReport.monthlyFeeUSD}`,
        period: '/mes',
        description: 'Reportes de benchmarking con peers',
        badge: 'Más popular',
        miner: null,
        features: [
          'Comparación con sector',
          'Percentiles de performance',
          'Recomendaciones',
          'Reportes mensuales',
        ],
        cta: 'Empezar',
        highlighted: true,
        planId: 'data-benchmarking',
      },
      {
        name: 'Custom Insights',
        price: `$${DATA_PRICING.customInsights.monthlyFeeUSD}`,
        period: '/mes',
        description: 'Insights personalizados por cliente',
        badge: null,
        miner: null,
        features: [
          'Insights personalizados',
          'Predictive analytics',
          'Consultoría dedicada',
          'API access básico',
        ],
        cta: 'Contactar ventas',
        highlighted: false,
        planId: 'data-insights',
      },
      {
        name: 'API Access',
        price: `$${DATA_PRICING.apiAccess.monthlyFeeUSD}`,
        period: '/mes',
        description: `${DATA_PRICING.apiAccess.apiCallsIncluded?.toLocaleString()} calls incluidos · $${DATA_PRICING.apiAccess.overagePerCallUSD}/call extra`,
        badge: null,
        miner: null,
        features: [
          'API REST completa',
          `${DATA_PRICING.apiAccess.apiCallsIncluded?.toLocaleString()} calls/mes incluidos`,
          'Webhooks',
          'Documentación completa',
          'Soporte técnico',
        ],
        cta: 'Empezar',
        highlighted: false,
        planId: 'data-api',
      },
    ],
  },
  consulting: {
    title: 'Consulting & Professional Services',
    subtitle: 'Implementación, optimización, ESG consulting, training.',
    plans: [
      {
        name: 'Implementation',
        price: `$${CONSULTING_PRICING.implementation.agreedFeeUSD}`,
        period: '/proyecto',
        description: `${CONSULTING_PRICING.implementation.estimatedHours} horas · $${CONSULTING_PRICING.implementation.hourlyRateUSD}/hora`,
        badge: null,
        miner: null,
        features: [
          'Implementación completa',
          'Configuración inicial',
          'Training básico',
          'Soporte 30 días',
        ],
        cta: 'Solicitar cotización',
        highlighted: false,
        planId: 'consulting-implementation',
      },
      {
        name: 'Optimization',
        price: `$${CONSULTING_PRICING.optimization.agreedFeeUSD}`,
        period: '/proyecto',
        description: `${CONSULTING_PRICING.optimization.estimatedHours} horas · $${CONSULTING_PRICING.optimization.hourlyRateUSD}/hora`,
        badge: 'Más rápido',
        miner: null,
        features: [
          'Optimización de configuración',
          'Análisis de gaps',
          'Recomendaciones',
          'Implementación de mejoras',
        ],
        cta: 'Solicitar cotización',
        highlighted: true,
        planId: 'consulting-optimization',
      },
      {
        name: 'ESG Consulting',
        price: `$${CONSULTING_PRICING.esgConsulting.agreedFeeUSD}`,
        period: '/proyecto',
        description: `${CONSULTING_PRICING.esgConsulting.estimatedHours} horas · $${CONSULTING_PRICING.esgConsulting.hourlyRateUSD}/hora`,
        badge: null,
        miner: null,
        features: [
          'Consultoría ESG completa',
          'Auditoría de impacto',
          'Roadmap de sostenibilidad',
          'Preparación para certificación',
        ],
        cta: 'Contactar ventas',
        highlighted: false,
        planId: 'consulting-esg',
      },
      {
        name: 'Training',
        price: `$${CONSULTING_PRICING.trainingPerDay.agreedFeeUSD}`,
        period: '/día',
        description: `${CONSULTING_PRICING.trainingPerDay.estimatedHours} horas · $${CONSULTING_PRICING.trainingPerDay.hourlyRateUSD}/hora`,
        badge: null,
        miner: null,
        features: [
          'Training de equipo',
          'Workshop personalizado',
          'Materiales incluidos',
          'Follow-up post-training',
        ],
        cta: 'Solicitar cotización',
        highlighted: false,
        planId: 'consulting-training',
      },
    ],
  },
};

function isPricingSegment(segment: Segment | keyof typeof pricing): segment is keyof typeof pricing {
  return Object.prototype.hasOwnProperty.call(pricing, segment);
}

export function PricingReal({
  segment = 'enterprise',
}: {
  segment?: Segment | keyof typeof pricing;
}) {
  const data = isPricingSegment(segment) ? pricing[segment] : pricing.enterprise;
  const [isVisible, setIsVisible] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [roiCalculator, setRoiCalculator] = useState<{
    baseline: number;
    current: number;
  }>({ baseline: 1000, current: 700 });
  const sectionRef = useRef<HTMLDivElement>(null);
  const colors = getColors(
    (segment === 'esg' || segment === 'data' || segment === 'consulting' ? 'enterprise' : segment) as
      | 'families'
      | 'schools'
      | 'enterprise'
      | 'government'
      | 'healthcare'
      | 'casino'
      | 'retail'
      | 'office'
  );

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
        }
      },
      { threshold: 0.1 }
    );

    if (sectionRef.current) {
      observer.observe(sectionRef.current);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <section
      id="planes"
      ref={sectionRef}
      className="border-t border-[#E5E7EB] bg-[#F7F8F7] py-16 sm:py-20 md:py-24"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
        <div className="mb-12 text-center">
          <p
            className="mb-3 text-xs font-semibold uppercase tracking-[.18em]"
            style={{ color: colors.primary }}
          >
            Elegí tu punto de partida
          </p>
          <h2
            className="mb-4 text-3xl sm:text-4xl md:text-5xl font-bold text-[#0D1117]"
            style={{ letterSpacing: '-0.02em' }}
          >
            {data.title}
          </h2>
          <p
            className="mx-auto max-w-2xl text-base sm:text-lg text-[#4B5563]"
            style={{ lineHeight: '1.6' }}
          >
            {data.subtitle}
          </p>
          {segment === 'families' && (
            <div
              className="mt-6 inline-flex rounded-lg border border-[#D1D5DB] bg-white p-1 shadow-sm"
              role="group"
              aria-label="Período de facturación familiar"
            >
              <button
                type="button"
                aria-pressed={billingCycle === 'monthly'}
                onClick={() => setBillingCycle('monthly')}
                className={`rounded-md px-4 py-2 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] focus-visible:ring-offset-2 ${billingCycle === 'monthly' ? 'bg-[#0D1117] text-white' : 'text-[#4B5563] hover:bg-[#F3F4F6]'}`}
              >
                Mensual
              </button>
              <button
                type="button"
                aria-pressed={billingCycle === 'annual'}
                onClick={() => setBillingCycle('annual')}
                className={`rounded-md px-4 py-2 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] focus-visible:ring-offset-2 ${billingCycle === 'annual' ? 'bg-[#0D1117] text-white' : 'text-[#4B5563] hover:bg-[#F3F4F6]'}`}
              >
                Anual · ahorra 17%
              </button>
            </div>
          )}
        </div>

        <div
          key={segment}
          className={`grid grid-cols-1 gap-6 lg:grid-cols-3 transition-all duration-700 ease-out ${isVisible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'}`}
        >
          {data.plans.map((plan, idx) => {
            const planAny = plan as typeof plan & {
              badge?: string | null;
              miner?: { name: string; hashrate: string; yieldDaily: string } | null;
            };
            const isHighlighted = plan.highlighted;
            const isFamilyRecurringPlan =
              segment === 'families' &&
              (plan.planId === FAMILY_PRICING.basic.id || plan.planId === FAMILY_PRICING.premium.id);
            const familyPrice =
              plan.planId === FAMILY_PRICING.basic.id
                ? FAMILY_PRICING.basic
                : FAMILY_PRICING.premium;
            const displayPrice = isFamilyRecurringPlan
              ? `$${billingCycle === 'annual' ? familyPrice.annualMonthlyEquivUSD : familyPrice.monthlyUSD}`
              : plan.price;
            const displayPeriod = isFamilyRecurringPlan
              ? billingCycle === 'annual'
                ? '/mes, facturado anual'
                : '/mes'
              : plan.period;
            const displayDescription = isFamilyRecurringPlan
              ? billingCycle === 'annual'
                ? `$${familyPrice.annualUSD}/año · Ahorras ${familyPrice.annualSavingsPct}% frente al pago mensual`
                : plan.planId === FAMILY_PRICING.basic.id
                  ? 'Consulta disponibilidad con el equipo para activar este plan.'
                  : `${familyPrice.trialDays} días de prueba sin cargo`
              : plan.description;

            return (
              <article
                key={plan.planId}
                aria-labelledby={`plan-${plan.planId}`}
                className={`pricing-card group relative flex flex-col rounded-2xl p-6 sm:p-8 transition-all duration-300 ease-out focus-within:ring-2 focus-within:ring-offset-2 ${isVisible ? 'animate-fadeInUp' : ''} ${
                  isHighlighted
                    ? 'z-10 backdrop-blur-xl ring-2 hover:-translate-y-1 lg:scale-105 lg:origin-top'
                    : 'bg-white hover:-translate-y-1'
                }`}
                style={{
                  animationDelay: getStaggerDelay(idx, 80),
                  ...(isHighlighted
                    ? {
                        background: segment === 'enterprise'
                          ? 'linear-gradient(135deg, #fbbf24 0%, #b45309 100%)'
                          : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                        ringColor: segment === 'enterprise' ? '#fbbf24' : '#10b981',
                        boxShadow: getGlowShadow(segment === 'enterprise' ? '#fbbf24' : '#10b981', 'medium'),
                      }
                    : {
                        boxShadow: PREMIUM_SHADOWS.base,
                      }),
                }}
              >
                {/* Badge personalizado o "Más popular" */}
                {(planAny.badge || isHighlighted) && (
                  <div
                    className="absolute -top-4 left-1/2 -translate-x-1/2 bg-white text-[#0D1117] px-5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap backdrop-blur-xl"
                    style={{
                      boxShadow: isHighlighted
                        ? getGlowShadow(segment === 'enterprise' ? '#fbbf24' : '#10b981', 'subtle')
                        : PREMIUM_SHADOWS.subtle,
                    }}
                  >
                    {planAny.badge ?? 'Más popular'}
                  </div>
                )}

                <h3
                  id={`plan-${plan.planId}`}
                  className={`mb-2 font-bold transition-colors ${isHighlighted ? 'text-2xl text-white' : 'text-xl text-[#0D1117] group-hover:text-emerald-600'}`}
                  style={{
                    fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
                  }}
                >
                  {plan.name}
                </h3>
                <div className="mb-2 flex items-baseline">
                  <span
                    className={`font-bold tabular-nums ${isHighlighted ? 'text-4xl text-white' : 'text-3xl text-[#0D1117]'}`}
                  >
                    {displayPrice}
                  </span>
                  <span className={`ml-2 text-sm ${isHighlighted ? 'text-white/80' : 'text-[#6B7280]'}`}>
                    {displayPeriod}
                  </span>
                </div>
                <p className={`mb-4 text-sm leading-relaxed ${isHighlighted ? 'text-white/90' : 'text-[#6B7280]'}`}>
                  {displayDescription}
                </p>

                <ul className="mb-6 flex-1 space-y-3">
                  {plan.features.map((feature, fIdx) => (
                    <li key={fIdx} className="flex items-start gap-3">
                      <span
                        className={`flex-shrink-0 mt-0.5 ${isHighlighted ? 'text-white' : 'text-emerald-600'}`}
                        style={{
                          color: isHighlighted ? 'white' : segment === 'enterprise' ? '#fbbf24' : '#10b981',
                        }}
                      >
                        ✓
                      </span>
                      <span className={`text-sm leading-snug ${isHighlighted ? 'text-white/90' : 'text-[#4B5563]'}`}>
                        {feature}
                      </span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={
                    segment === 'families'
                      ? plan.planId === FREE_PLAN_ID
                        ? '/signup?plan=trial-7'
                        : plan.planId === 'family-premium'
                          ? `/checkout?plan=${plan.planId}&segment=family&cycle=${billingCycle}`
                          : `/contact?type=family&plan=${plan.planId}&cycle=${billingCycle}`
                      : segment === 'enterprise'
                        ? `/checkout?plan=${plan.planId}&segment=enterprise&cycle=annual&seats=10`
                        : segment === 'schools'
                          ? `/checkout?plan=${plan.planId}&segment=school&cycle=annual&seats=50`
                          : `/contact?type=${segment}&plan=${plan.planId}`
                  }
                  className={`pricing-card-cta block w-full rounded-xl py-4 sm:py-5 text-center text-base sm:text-lg font-semibold transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.99] relative overflow-hidden ${
                    isHighlighted
                      ? 'bg-white text-[#0D1117] hover:bg-gray-50'
                      : 'bg-[#F3F4F6] text-[#0D1117] hover:bg-[#E5E7EB]'
                  }`}
                  style={
                    isHighlighted
                      ? { boxShadow: PREMIUM_SHADOWS.elevated }
                      : { boxShadow: PREMIUM_SHADOWS.base }
                  }
                >
                  <span className="relative z-10">{plan.cta}</span>
                  {/* Shine effect */}
                  <span
                    className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-600"
                    style={{
                      background: 'linear-gradient(45deg, transparent, rgba(255,255,255,0.1), transparent)',
                    }}
                  />
                </Link>
              </article>
            );
          })}
        </div>

        {/* ROI Calculator para Performance Models */}
        {(segment === 'casino' || segment === 'government' || segment === 'retail') && (
          <div className="mt-12 rounded-2xl bg-white p-6 sm:p-8 shadow-lg">
            <h3 className="mb-4 text-xl font-bold text-[#0D1117]">Calculadora de ROI</h3>
            <p className="mb-6 text-sm text-[#6B7280]">
              Calculá tu ROI estimado basado en el ahorro de energía/CO2.
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#0D1117]">
                  Baseline (mensual)
                </label>
                <input
                  type="number"
                  value={roiCalculator.baseline}
                  onChange={(e) =>
                    setRoiCalculator({ ...roiCalculator, baseline: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-[#D1D5DB] px-4 py-2 text-[#0D1117] focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder="Ej: 1000"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#0D1117]">
                  Consumo actual (mensual)
                </label>
                <input
                  type="number"
                  value={roiCalculator.current}
                  onChange={(e) =>
                    setRoiCalculator({ ...roiCalculator, current: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-[#D1D5DB] px-4 py-2 text-[#0D1117] focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder="Ej: 700"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#0D1117]">
                  ROI estimado
                </label>
                <div className="flex h-10 items-center rounded-lg bg-emerald-50 px-4 font-bold text-emerald-600">
                  {(() => {
                    const pricing = PERFORMANCE_PRICING[segment as keyof typeof PERFORMANCE_PRICING];
                    const savings = roiCalculator.baseline - roiCalculator.current;
                    const performanceFee = savings * pricing.perUnitUSD;
                    const totalBill = pricing.monthlyBaseUSD + performanceFee;
                    const clientSavingsUSD = savings * 0.15;
                    const roi = totalBill > 0 ? ((clientSavingsUSD - totalBill) / totalBill) * 100 : 0;
                    return `${roi.toFixed(1)}%`;
                  })()}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ESG Benefits para ESG Certification */}
        {segment === 'esg' && (
          <div className="mt-12 rounded-2xl bg-white p-6 sm:p-8 shadow-lg">
            <h3 className="mb-4 text-xl font-bold text-[#0D1117]">Beneficios de la Certificación ESG</h3>
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 mt-0.5 text-emerald-600">✓</span>
                <span className="text-sm text-[#4B5563]">
                  Mejora la reputación de marca y atrae inversores ESG
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 mt-0.5 text-emerald-600">✓</span>
                <span className="text-sm text-[#4B5563]">
                  Cumplimiento con regulaciones ambientales crecientes
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 mt-0.5 text-emerald-600">✓</span>
                <span className="text-sm text-[#4B5563]">
                  Acceso a mercados y contratos con requisitos ESG
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 mt-0.5 text-emerald-600">✓</span>
                <span className="text-sm text-[#4B5563]">
                  Reducción de costos operativos a través de eficiencia energética
                </span>
              </li>
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
