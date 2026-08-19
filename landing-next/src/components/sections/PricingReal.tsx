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
                href={`/${segment}`}
                className={`block w-full text-center py-4 rounded-xl font-semibold transition-colors ${
                  plan.highlighted
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                }`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
