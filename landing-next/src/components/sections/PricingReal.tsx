'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

// Pricing simple y transparente para cada segmento
const pricing = {
  families: {
    title: 'Planes para empezar',
    subtitle: 'Sin sorpresas. Empezá gratis y elegí las herramientas que necesitás para sostener tus hábitos.',
    plans: [
      {
        name: 'Free',
        price: '$0',
        period: '',
        description: 'Para empezar sin compromisos',
        badge: null,
        miner: null,
        features: [
          '1 dispositivo',
          'Límites básicos de tiempo',
          'Reportes semanales',
          'Filtrado básico de contenido',
        ],
        cta: 'Empezar gratis',
        highlighted: false,
        planId: 'free',
      },
      {
        name: 'Premium',
        price: '$5.99',
        period: '/mes',
        description: 'Control familiar completo, sin sorpresas',
        badge: 'Más popular',
        miner: null,
        features: [
          'Dispositivos ilimitados',
          'Horarios personalizados',
          'Reportes de uso',
          'Pausa y reanudación remota',
          'Prueba de 14 días',
          'Soporte por email',
        ],
        cta: 'Probar 14 días gratis',
        highlighted: true,
        planId: 'trial-14',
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
    subtitle: 'Resultados medibles en 30 días o no pagas. Miners incluidos para el equipo.',
    plans: [
      {
        name: 'Startup',
        price: '$2,500',
        period: '/mes',
        description: 'Para equipos de 50 a 200 personas',
        badge: null,
        miner: { name: 'Starter Miners x equipo', hashrate: '1 TH/s por cada 50 emp.', yieldDaily: 'CO₂ corporativo verificado' },
        features: [
          '50-200 empleados',
          'Dashboard de bienestar',
          'Reportes ESG básicos',
          'Miners por departamento',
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
        miner: { name: 'Premium Miners x equipo', hashrate: '10 TH/s por cada 50 emp.', yieldDaily: 'Buy-back $BYE incluido' },
        features: [
          '201-500 empleados',
          'Reportes ESG avanzados + certificación',
          'Miners premium + buy-back $BYE automático',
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
        miner: { name: 'Genesis Miners corporativos', hashrate: 'Ilimitado', yieldDaily: 'Portfolio NFT Carbon propio' },
        features: [
          '500+ empleados',
          'SLA 99.9% garantizado',
          'Portfolio de Carbon NFTs propio',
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

export function PricingReal({ segment = 'families' }: { segment?: keyof typeof pricing }) {
  const data = pricing[segment];
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef<HTMLDivElement>(null);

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
    <section id="planes" ref={sectionRef} className="border-t border-[#E5E7EB] bg-[#F7F8F7] py-12 sm:py-16">
      <div className="max-w-6xl mx-auto px-5">
        <div className="mb-9 text-center">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-[#1A5F1A]">Elegí tu punto de partida</p>
          <h2 className="mb-3 text-3xl font-bold text-[#0D1117] md:text-4xl">
            {data.title}
          </h2>
          <p className="mx-auto max-w-2xl text-base text-[#4B5563]">
            {data.subtitle}
          </p>
        </div>

        <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${segment === 'families' ? 'lg:grid-cols-4' : 'md:grid-cols-3'} transition-all duration-700 ease-out ${isVisible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'}`}>
          {data.plans.map((plan, idx) => {
            const planAny = plan as typeof plan & { badge?: string | null; miner?: { name: string; hashrate: string; yieldDaily: string } | null };
            return (
            <div
              key={idx}
              className={`group relative flex flex-col rounded-2xl p-5 transition-all duration-300 ease-out ${
                plan.highlighted
                  ? 'bg-white shadow-2xl ring-2 ring-[#1A5F1A] z-10 hover:shadow-3xl hover:-translate-y-1'
                  : 'bg-white shadow-md hover:shadow-xl hover:-translate-y-1'
              }`}
            >
              {/* Badge personalizado o "Más popular" */}
              {(planAny.badge || plan.highlighted) && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-[#1A5F1A] text-white px-4 py-1 rounded-full text-xs font-semibold whitespace-nowrap">
                  {planAny.badge ?? 'Más popular'}
                </div>
              )}

              <h3 className="mb-1 text-lg font-bold text-[#0D1117] transition-colors group-hover:text-[#1A5F1A]">{plan.name}</h3>
              <div className="mb-1 flex items-baseline">
                <span className="text-2xl font-bold text-[#0D1117]">{plan.price}</span>
                <span className="text-[#6B7280] ml-1.5 text-sm">{plan.period}</span>
              </div>
              <p className="mb-3 text-xs leading-relaxed text-[#6B7280]">{plan.description}</p>

              {/* Miner incluido (solo para planes de familias que lo tienen) */}
              {planAny.miner && (
                <div className="mb-3 rounded-xl border border-[#238636]/30 bg-[#111820] px-3 py-2">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[#10B981] text-xs font-bold uppercase tracking-wide">Carbon Miner incluido</span>
                  </div>
                  <div className="text-white text-sm font-semibold">{planAny.miner.name}</div>
                  <div className="flex gap-3 mt-1">
                    <span className="text-[#6B7280] text-xs">{planAny.miner.hashrate}</span>
                    <span className="text-[#C9A227] text-xs font-medium">{planAny.miner.yieldDaily}</span>
                  </div>
                </div>
              )}

              <ul className="mb-5 flex-1 space-y-2">
                {plan.features.map((feature, fIdx) => (
                  <li key={fIdx} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#10B981] flex-shrink-0 mt-0.5" />
                    <span className="text-xs leading-snug text-[#4B5563]">{feature}</span>
                  </li>
                ))}
              </ul>

              <Link
                href={
                  segment === 'families' && plan.planId?.includes('trial')
                    ? `/signup?plan=${plan.planId}`
                    : segment === 'families' && plan.planId === 'free'
                    ? `/${segment}`
                    : `/contact?type=${segment}&plan=${plan.planId}`
                }
                className={`block w-full rounded-xl py-3 text-center text-sm font-semibold transition-all duration-300 ease-out ${
                  plan.highlighted
                    ? 'bg-[#1A5F1A] text-white hover:bg-[#238636]'
                    : 'bg-[#F3F4F6] text-[#0D1117] hover:bg-[#E5E7EB]'
                }`}
              >
                {plan.cta}
              </Link>

              {/* Trust signals y métodos de pago */}
              {segment === 'families' && (plan.planId?.includes('trial') || plan.planId === 'free') && (
                <div className="mt-4 border-t border-[#F3F4F6] pt-4">
                  <div className="flex flex-wrap justify-center gap-2 mb-3 text-xs text-[#6B7280]">
                    <span className="flex items-center gap-1">
                      <Check className="w-3 h-3 text-[#10B981]" />
                      Cancela cuando quieras
                    </span>
                    <span className="flex items-center gap-1">
                      <Check className="w-3 h-3 text-[#10B981]" />
                      14 días gratis
                    </span>
                  </div>
                  {plan.planId !== 'free' && (
                    <>
                      <p className="mb-2 text-center text-[11px] text-[#6B7280]">Pago seguro con:</p>
                      <div className="flex justify-center gap-3 items-center flex-wrap mb-2">
                        <img src="/logos/mercadopago-logo.svg" alt="Mercado Pago" className="h-5 opacity-80 hover:opacity-100 transition" width={20} height={20} />
                        <img src="/logos/visa.svg" alt="Visa" className="h-4 opacity-60" width={16} height={16} />
                        <img src="/logos/mastercard.svg" alt="Mastercard" className="h-4 opacity-60" width={16} height={16} />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
