'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

// Pricing simple y transparente para cada segmento
const pricing = {
  families: {
    title: 'Planes para Familias',
    subtitle: 'Precios simples. Sin sorpresas ni contratos ocultos.',
    plans: [
      {
        name: 'Gratis',
        price: '$0',
        period: '',
        description: 'Para empezar a probar',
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
        price: '$9.99',
        period: '/mes',
        description: 'Para familias activas',
        features: [
          '4 dispositivos',
          'Horarios personalizados',
          'Reportes diarios',
          'Soporte prioritario',
        ],
        cta: 'Probar 30 días gratis',
        highlighted: true,
        planId: 'trial-30',
      },
      {
        name: 'Premium Plus',
        price: '$14.99',
        period: '/mes',
        description: 'Para familias grandes',
        features: [
          '6 dispositivos',
          'Múltiples hogares',
          'Reportes detallados',
          'Soporte prioritario',
        ],
        cta: 'Probar 30 días gratis',
        highlighted: false,
        planId: 'family-14.99',
      },
    ],
  },
  schools: {
    title: 'Planes para Escuelas',
    subtitle: 'Precio por alumno. Prueba gratis para tu escuela.',
    plans: [
      {
        name: 'Piloto Gratis',
        price: 'Gratis',
        period: '',
        description: 'Para probar en tu escuela',
        features: [
          'Hasta 100 estudiantes',
          'Panel para profesores',
          'Portal para padres',
          'Reportes básicos',
        ],
        cta: 'Solicitar piloto',
        highlighted: false,
        planId: 'schools-pilot',
      },
      {
        name: 'Escuela',
        price: '$1',
        period: '/alumno/mes',
        description: 'Para escuelas individuales',
        features: [
          'Hasta 200 estudiantes',
          'Paneles por aula',
          'Reportes automáticos',
          'Soporte prioritario',
        ],
        cta: 'Solicitar cotización',
        highlighted: true,
        planId: 'schools-individual',
      },
      {
        name: 'Red de Escuelas',
        price: '$2',
        period: '/alumno/mes',
        description: 'Para distritos y redes',
        features: [
          'Estudiantes ilimitados',
          'Reportes a nivel distrito',
          'Integraciones personalizadas',
          'Capacitación incluida',
        ],
        cta: 'Contactar ventas',
        highlighted: false,
        planId: 'schools-enterprise',
      },
    ],
  },
  enterprise: {
    title: 'Planes para Empresas',
    subtitle: 'Precios corporativos. Resultados en 30 días o no pagas.',
    plans: [
      {
        name: 'Startup',
        price: '$2,500',
        period: '/mes',
        description: 'Para empresas en crecimiento',
        features: [
          '50-200 empleados',
          'Todas las funciones',
          'Soporte dedicado',
          'Listo en 24-48h',
        ],
        cta: 'Comenzar',
        highlighted: false,
        planId: 'enterprise-startup',
      },
      {
        name: 'Empresa',
        price: '$5,000',
        period: '/mes',
        description: 'Para empresas medianas',
        features: [
          '201-500 empleados',
          'Soporte prioritario',
          'Integraciones personalizadas',
          'Consultoría incluida',
        ],
        cta: 'Comenzar',
        highlighted: true,
        planId: 'enterprise-scaleup',
      },
      {
        name: 'Corporativo',
        price: 'Personalizado',
        period: '',
        description: 'Para grandes empresas',
        features: [
          '500+ empleados',
          'Garantías de servicio',
          'Gerente de cuenta',
          'Desarrollo a medida',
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
    <section ref={sectionRef} className="py-20 bg-gradient-to-b from-[#F3F4F6] to-white">
      <div className="max-w-6xl mx-auto px-5">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-[#0D1117] mb-4">
            {data.title}
          </h2>
          <p className="text-xl text-[#4B5563] max-w-2xl mx-auto">
            {data.subtitle}
          </p>
        </div>

        <div className={`grid md:grid-cols-3 gap-8 transition-all duration-700 ease-out ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
          {data.plans.map((plan, idx) => (
            <div
              key={idx}
              className={`relative rounded-2xl p-8 transition-all duration-300 ease-out group ${
                plan.highlighted
                  ? 'bg-white shadow-2xl ring-4 ring-[#1A5F1A] scale-105 z-10 hover:scale-110'
                  : 'bg-white shadow-lg hover:shadow-xl hover:-translate-y-1'
              }`}
            >
              {plan.highlighted && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-[#1A5F1A] text-white px-4 py-1 rounded-full text-sm font-semibold">
                  Más popular
                </div>
              )}

              <h3 className="text-2xl font-bold text-[#0D1117] mb-2 group-hover:scale-105 transition-transform">{plan.name}</h3>
              <div className="flex items-baseline mb-4">
                <span className="text-4xl font-bold text-[#0D1117]">{plan.price}</span>
                <span className="text-[#6B7280] ml-2">{plan.period}</span>
              </div>
              <p className="text-[#6B7280] mb-6">{plan.description}</p>

              <ul className="space-y-3 mb-8">
                {plan.features.map((feature, fIdx) => (
                  <li key={fIdx} className="flex items-start gap-3 group-hover:translate-x-1 transition-transform">
                    <Check className="w-5 h-5 text-[#10B981] flex-shrink-0 mt-0.5" />
                    <span className="text-[#6B7280]">{feature}</span>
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
                className={`block w-full text-center py-4 rounded-xl font-semibold transition-all duration-300 ease-out ${
                  plan.highlighted
                    ? 'bg-[#1A5F1A] text-white hover:bg-[#238636] hover:shadow-lg hover:scale-105'
                    : 'bg-[#F3F4F6] text-[#0D1117] hover:bg-[#E5E7EB] hover:scale-105'
                }`}
              >
                {plan.cta}
              </Link>

              {/* Trust signals y métodos de pago */}
              {(segment === 'families' || plan.planId?.includes('trial')) && (
                <div className="mt-6 pt-6 border-t border-[#F3F4F6]">
                  <div className="flex flex-wrap justify-center gap-3 mb-4 text-xs text-[#6B7280]">
                    <span className="flex items-center gap-1">
                      <Check className="w-3 h-3 text-[#10B981]" />
                      Cancela cuando quieras
                    </span>
                    <span className="flex items-center gap-1">
                      <Check className="w-3 h-3 text-[#10B981]" />
                      Datos encriptados
                    </span>
                    <span className="flex items-center gap-1">
                      <Check className="w-3 h-3 text-[#10B981]" />
                      30 días de prueba
                    </span>
                  </div>
                  <p className="text-xs text-[#6B7280] text-center mb-3">Pago seguro con:</p>
                  <div className="flex justify-center gap-3 items-center flex-wrap mb-3">
                    <img 
                      src="/logos/mercadopago-logo.svg" 
                      alt="Mercado Pago" 
                      className="h-6 opacity-80 hover:opacity-100 transition"
                      width={24}
                      height={24}
                    />
                    <span className="text-[#F3F4F6]">|</span>
                    <img src="/logos/visa.svg" alt="Visa" className="h-4 opacity-60" width={16} height={16} />
                    <img src="/logos/mastercard.svg" alt="Mastercard" className="h-4 opacity-60" width={16} height={16} />
                  </div>
                  <div className="flex justify-center gap-1 items-center text-xs text-[#6B7280]">
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z" />
                    </svg>
                    <span>Datos protegidos</span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
