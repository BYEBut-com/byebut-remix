'use client';

import { PricingCard, type PricingCardProps } from '../ui/PricingCard';

// Pricing simple y transparente para cada segmento
const pricing = {
  families: {
    title: 'Pricing para Familias',
    subtitle: 'Precios simples, sin sorpresas. Lo que ves es lo que pagas.',
    gradient: 'emerald' as const,
    plans: [
      {
        name: 'Free forever',
        price: '$0',
        period: '',
        description: 'Para empezar a explorar',
        features: [
          'Hasta 1 dispositivo',
          'Límites básicos de tiempo',
          'Reportes semanales',
          'Filtrado básico de contenido',
        ],
        cta: 'Empezar gratis',
        highlighted: false,
        planId: 'free',
      },
      {
        name: 'Premium Familiar',
        price: '$9.99',
        period: '/mes',
        description: 'Para familias activas',
        features: [
          'Hasta 4 dispositivos',
          'Programación avanzada',
          'Reportes diarios + alertas',
          'Soporte prioritario',
        ],
        cta: 'Empezar trial 30 días',
        highlighted: true,
        planId: 'trial-30',
      },
      {
        name: 'Familia Extendida',
        price: '$14.99',
        period: '/mes',
        description: 'Para familias grandes',
        features: [
          'Hasta 6 dispositivos',
          'Gestión multi-hogar',
          'Analíticos avanzados',
          'Coaching de bienestar',
        ],
        cta: 'Empezar trial 30 días',
        highlighted: false,
        planId: 'family-14.99',
      },
    ],
  },
  schools: {
    title: 'Pricing para Escuelas',
    subtitle: 'Precios por alumno. Piloto gratis para probar.',
    gradient: 'purple' as const,
    plans: [
      {
        name: 'Piloto Gratis',
        price: 'Gratis',
        period: '',
        description: 'Para probar en tu escuela',
        features: [
          'Hasta 100 estudiantes',
          'Panel docente completo',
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
          'Reportes ESG automatizados',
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
          'Analytics a nivel distrito',
          'Integraciones personalizadas',
          'Capacitación y soporte',
        ],
        cta: 'Contactar ventas',
        highlighted: false,
        planId: 'schools-enterprise',
      },
    ],
  },
  enterprise: {
    title: 'Pricing para Empresas',
    subtitle: 'Precios corporativos. ROI en 30 días o no pagas.',
    gradient: 'blue' as const,
    plans: [
      {
        name: 'Startup',
        price: '$2,500',
        period: '/mes',
        description: 'Para empresas en crecimiento',
        features: [
          '50-200 empleados',
          'Todos los features',
          'Soporte dedicado',
          'Implementación 24-48h',
        ],
        cta: 'Comenzar',
        highlighted: false,
        planId: 'enterprise-startup',
      },
      {
        name: 'Scale-Up',
        price: '$5,000',
        period: '/mes',
        description: 'Para empresas medianas',
        features: [
          '201-500 empleados',
          'Soporte prioritario',
          'Integraciones personalizadas',
          'Consultoría de impacto',
        ],
        cta: 'Comenzar',
        highlighted: true,
        planId: 'enterprise-scaleup',
      },
      {
        name: 'Enterprise',
        price: 'Personalizado',
        period: '',
        description: 'Para grandes corporaciones',
        features: [
          '500+ empleados',
          'Garantías SLA',
          'Success manager',
          'Desarrollo personalizado',
        ],
        cta: 'Contactar ventas',
        highlighted: false,
        planId: 'enterprise-custom',
      },
    ],
  },
};

function getCtaHref(segment: string, planId?: string): string {
  if (segment === 'families' && planId?.includes('trial')) {
    return `/signup?plan=${planId}`;
  }
  if (segment === 'families' && planId === 'free') {
    return `/${segment}`;
  }
  return `/contact?type=${segment}&plan=${planId}`;
}

export function PricingReal({ segment = 'families' }: { segment?: keyof typeof pricing }) {
  const data = pricing[segment];
  
  return (
    <section className="py-20 bg-slate-50">
      <div className="max-w-6xl mx-auto px-5">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">
            {data.title}
          </h2>
          <p className="text-xl text-slate-600 max-w-2xl mx-auto">
            {data.subtitle}
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {data.plans.map((plan, idx) => (
            <PricingCard
              key={idx}
              name={plan.name}
              price={plan.price}
              period={plan.period}
              description={plan.description}
              features={plan.features}
              cta={plan.cta}
              ctaHref={getCtaHref(segment, plan.planId)}
              highlighted={plan.highlighted}
              badge={plan.highlighted ? 'Más popular' : undefined}
              gradientColor={data.gradient}
              showPaymentMethods={segment === 'families' || plan.planId?.includes('trial')}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
