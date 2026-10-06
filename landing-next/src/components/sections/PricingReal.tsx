'use client';

// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\PricingReal.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import Link from 'next/link';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FAMILY_PRICING, FREE_LIMITS } from '@/lib/lib/pricing';
import { getColors, CTA_STYLES } from '@/lib/design-constants';

// Constants
const FREE_PLAN_NAME = 'Gratis';
const FREE_PLAN_PRICE = '$0';
const FREE_PLAN_PERIOD = '';
const FREE_PLAN_DESCRIPTION = 'Lo esencial para empezar ahora';
const FREE_PLAN_CTA = 'Empezar gratis';
const FREE_PLAN_ID = 'free';

const BASIC_PLAN_NAME = 'Básico';
const BASIC_PLAN_BADGE = 'Mejor valor';
const BASIC_PLAN_CTA = 'Probar 7 días gratis';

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
          'Prueba de 7 días sin cargo',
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
};

export function PricingReal({ segment = 'enterprise' }: { segment?: keyof typeof pricing }) {
  const data = pricing[segment];
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef<HTMLDivElement>(null);
  const colors = getColors(
    segment as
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
        </div>

        <div
          className={`grid grid-cols-1 gap-6 lg:grid-cols-3 transition-all duration-700 ease-out ${isVisible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'}`}
        >
          {data.plans.map((plan, idx) => {
            const planAny = plan as typeof plan & {
              badge?: string | null;
              miner?: { name: string; hashrate: string; yieldDaily: string } | null;
            };
            const isHighlighted = plan.highlighted;

            return (
              <div
                key={idx}
                className={`group relative flex flex-col rounded-2xl p-6 sm:p-8 transition-all duration-300 ease-out ${
                  isHighlighted
                    ? 'bg-white shadow-2xl ring-2 ring-[#10B981] z-10 hover:shadow-3xl hover:-translate-y-1 lg:scale-105 lg:origin-top'
                    : 'bg-white shadow-md hover:shadow-xl hover:-translate-y-1'
                }`}
                style={isHighlighted ? { marginTop: '0', marginBottom: '0' } : {}}
              >
                {/* Badge personalizado o "Más popular" */}
                {(planAny.badge || isHighlighted) && (
                  <div
                    className="absolute -top-4 left-1/2 -translate-x-1/2 bg-[#10B981] text-white px-5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap"
                    style={{ boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)' }}
                  >
                    {planAny.badge ?? 'Más popular'}
                  </div>
                )}

                <h3
                  className={`mb-2 font-bold transition-colors group-hover:text-[#10B981] ${isHighlighted ? 'text-2xl' : 'text-xl'}`}
                >
                  {plan.name}
                </h3>
                <div className="mb-2 flex items-baseline">
                  <span
                    className={`font-bold text-[#0D1117] ${isHighlighted ? 'text-4xl' : 'text-3xl'}`}
                  >
                    {plan.price}
                  </span>
                  <span className="text-[#6B7280] ml-2 text-sm">{plan.period}</span>
                </div>
                <p className="mb-4 text-sm leading-relaxed text-[#6B7280]">{plan.description}</p>

                <ul className="mb-6 flex-1 space-y-3">
                  {plan.features.map((feature, fIdx) => (
                    <li key={fIdx} className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-[#10B981] flex-shrink-0 mt-0.5" />
                      <span className="text-sm leading-snug text-[#4B5563]">{feature}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={
                    segment === 'families'
                      ? plan.planId === FREE_PLAN_ID
                        ? '/signup?plan=trial-7'
                        : plan.planId === 'family-premium'
                          ? `/checkout?plan=${plan.planId}&segment=family&cycle=annual`
                          : `/contact?type=family&plan=${plan.planId}`
                      : segment === 'enterprise'
                        ? `/checkout?plan=${plan.planId}&segment=enterprise&cycle=annual&seats=10`
                        : segment === 'schools'
                          ? `/checkout?plan=${plan.planId}&segment=school&cycle=annual&seats=50`
                          : `/contact?type=${segment}&plan=${plan.planId}`
                  }
                  className={`block w-full rounded-xl py-4 sm:py-5 text-center text-base sm:text-lg font-semibold transition-all duration-300 ease-out ${
                    isHighlighted
                      ? 'bg-orange-500 text-white hover:bg-orange-600'
                      : 'bg-[#F3F4F6] text-[#0D1117] hover:bg-[#E5E7EB]'
                  }`}
                  style={isHighlighted ? { boxShadow: '0 4px 20px rgba(249, 115, 22, 0.3)' } : {}}
                >
                  {plan.cta}
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
