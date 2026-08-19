import Link from 'next/link';
import { Check } from 'lucide-react';

// Pricing simple y transparente para cada segmento
const pricing = {
  families: {
    title: 'Pricing para Familias',
    subtitle: 'Precios simples, sin sorpresas. Lo que ves es lo que pagas.',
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
            <div
              key={idx}
              className={`relative rounded-2xl p-8 transition-all duration-300 ${
                plan.highlighted
                  ? 'bg-white shadow-2xl ring-4 ring-blue-500 scale-105 z-10'
                  : 'bg-white shadow-lg hover:shadow-xl'
              }`}
            >
              {plan.highlighted && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-blue-600 text-white px-4 py-1 rounded-full text-sm font-semibold">
                  Más popular
                </div>
              )}

              <h3 className="text-2xl font-bold text-slate-900 mb-2">{plan.name}</h3>
              <div className="flex items-baseline mb-4">
                <span className="text-4xl font-bold text-slate-900">{plan.price}</span>
                <span className="text-slate-500 ml-2">{plan.period}</span>
              </div>
              <p className="text-slate-600 mb-6">{plan.description}</p>

              <ul className="space-y-3 mb-8">
                {plan.features.map((feature, fIdx) => (
                  <li key={fIdx} className="flex items-start gap-3">
                    <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                    <span className="text-slate-700">{feature}</span>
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
                className={`block w-full text-center py-4 rounded-xl font-semibold transition-colors ${
                  plan.highlighted
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                }`}
              >
                {plan.cta}
              </Link>

              {/* Métodos de pago - Agregar para planes que requieren pago */}
              {(segment === 'families' || plan.planId?.includes('trial')) && (
                <div className="mt-6 pt-6 border-t border-gray-200">
                  <p className="text-xs text-gray-500 text-center mb-3">Pago seguro con:</p>
                  <div className="flex justify-center gap-3 items-center flex-wrap mb-3">
                    <img 
                      src="/logos/mercadopago-logo.svg" 
                      alt="Mercado Pago" 
                      className="h-6 opacity-80 hover:opacity-100 transition"
                      title="Mercado Pago - Método de pago recomendado en Latinoamérica"
                    />
                    <span className="text-gray-300">|</span>
                    <img src="/logos/visa.svg" alt="Visa" className="h-4 opacity-60" />
                    <img src="/logos/mastercard.svg" alt="Mastercard" className="h-4 opacity-60" />
                  </div>
                  <div className="flex justify-center gap-1 items-center text-xs text-gray-400">
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z" />
                    </svg>
                    <span>Datos encriptados y seguros</span>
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
