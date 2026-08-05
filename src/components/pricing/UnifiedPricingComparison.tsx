/**
 * UnifiedPricingComparison Component
 * @ts-nocheck
 */
import { useState } from 'react';
import { CheckCircle2, X, ChevronDown, Zap, Heart, Building2 } from 'lucide-react';
import SchemaOrg from '../SEO/SchemaOrg';

export type PricingSegment = 'family' | 'corporate' | 'school';

interface PricingPlan {
  id: string;
  name: string;
  price: string;
  period: string;
  description: string;
  features: string[];
  highlight: boolean;
  ctaText: string;
  ctaAction?: () => void;
  color: 'teal' | 'blue' | 'emerald';
}

interface UnifiedPricingComparisonProps {
  segment: PricingSegment;
  onSelectPlan?: (planId: string) => void;
  t?: any;
}

// Pricing data structure
const PRICING_DATA: Record<PricingSegment, PricingPlan[]> = {
  family: [
    {
      id: 'family-free',
      name: 'Gratuito',
      price: '$0',
      period: 'para siempre',
      description: 'Para dar los primeros pasos en equipo',
      features: [
        'Hasta 2 dispositivos',
        'Tablero básico de logros',
        'Pacto familiar interactivo',
        'Reportes semanales por email',
        'Sin límite de tiempo para decidir',
      ],
      highlight: false,
      ctaText: 'Comenzar Gratis',
      color: 'emerald',
    },
    {
      id: 'family-premium',
      name: 'Premium Familiar',
      price: '$4.99',
      period: '/mes (facturado anualmente)',
      description: 'Desbloquea la experiencia completa de bienestar',
      features: [
        'Dispositivos ilimitados para toda la familia',
        'Asistente de crianza empático con IA',
        'Desafíos familiares premium sin límite',
        'Reportes ejecutivos en PDF y Excel',
        'Alertas preventivas de uso excesivo',
        'Acceso a talleres mensuales con psicopedagogos',
      ],
      highlight: true,
      ctaText: 'LO QUIERO - PRUEBA 14 DÍAS GRATIS',
      color: 'teal',
    },
  ],
  corporate: [
    {
      id: 'corporate-pro',
      name: 'Plan Profesional',
      price: '$12',
      period: '/ colaborador / mes',
      description: 'Para equipos en expansión (10–100 colaboradores)',
      features: [
        'Panel de bienestar y sostenibilidad completo',
        'Indicadores de salud digital del equipo',
        'Compensación automática de impacto digital',
        'Reportes ejecutivos automatizados',
        'Atención prioritaria por correo y chat',
        'Integración con sistemas de identidad corporativa',
      ],
      highlight: false,
      ctaText: 'Solicitar Cotización',
      color: 'blue',
    },
    {
      id: 'corporate-enterprise',
      name: 'Plan Corporativo',
      price: 'A medida',
      period: 'según tus necesidades',
      description: 'Para grandes organizaciones (más de 100 colaboradores)',
      features: [
        'Todo lo del Plan Profesional incluido',
        'Acceso completo a API e integraciones avanzadas',
        'Disponibilidad garantizada del 99.9%',
        'Gerente de cuenta y equipo de éxito dedicado',
        'Capacitaciones trimestrales en tu organización',
        'Implementación multi-país con opción de marca propia',
      ],
      highlight: true,
      ctaText: 'Hablar con Nuestro Equipo',
      color: 'blue',
    },
  ],
  school: [
    {
      id: 'school-pilot',
      name: 'Piloto',
      price: 'Gratis',
      period: '60 días · hasta 30 alumnos',
      description: 'Para probar antes de comprometer presupuesto',
      features: [
        'Hasta 30 dispositivos',
        'Panel docente básico',
        'Reportes semanales PDF',
        'Soporte por email',
        'Sin límite de tiempo para decidir',
      ],
      highlight: false,
      ctaText: 'Comenzar el Piloto Gratis',
      color: 'emerald',
    },
    {
      id: 'school-institutional',
      name: 'Institucional',
      price: '$2',
      period: '/ alumno / año',
      description: 'Para colegios desde 100 alumnos',
      features: [
        'Dispositivos ilimitados',
        'Panel docente + directivo',
        'Reportes para ministerio/inspectoría',
        'Módulo de comunicación con familias',
        'Alertas de bullying digital',
        'Soporte prioritario 24/7',
        'Integración con sistemas existentes (SIS)',
      ],
      highlight: true,
      ctaText: 'Solicitar Cotización',
      color: 'emerald',
    },
    {
      id: 'school-onpremise',
      name: 'On-Premise',
      price: 'A medida',
      period: 'licencia anual',
      description: 'Para redes de colegios o soberanía de datos',
      features: [
        'Todo lo del plan Institucional',
        'Instalación en tus servidores',
        'Datos 100% bajo tu jurisdicción',
        'API completa para integrar tu ecosistema',
        'SLA garantizado 99.9%',
        'Capacitación presencial incluida',
      ],
      highlight: false,
      ctaText: 'Hablar con el Equipo',
      color: 'emerald',
    },
  ],
};

// Utility function to get gradient based on color
const getGradient = (color: string, highlight: boolean) => {
  if (highlight) {
    switch (color) {
      case 'teal':
        return 'from-teal-950/40 to-slate-900 border-teal-400';
      case 'blue':
        return 'from-blue-950/40 to-slate-900 border-blue-500';
      default:
        return 'from-emerald-950/40 to-slate-900 border-emerald-400';
    }
  }
  return 'from-slate-900 to-slate-900 border-slate-800';
};

const getColorClasses = (color: string) => {
  switch (color) {
    case 'blue':
      return { badge: 'bg-blue-500/20 text-blue-300 border-blue-500/30', text: 'text-blue-300', button: 'from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700' };
    case 'teal':
      return { badge: 'bg-teal-500/20 text-teal-300 border-teal-500/30', text: 'text-teal-300', button: 'from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600' };
    default:
      return { badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30', text: 'text-emerald-300', button: 'from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600' };
  }
};

export default function UnifiedPricingComparison({
  segment,
  onSelectPlan,
  t,
}: UnifiedPricingComparisonProps) {
  const [expandedFeatures, setExpandedFeatures] = useState<number | null>(null);
  const plans = PRICING_DATA[segment];
  const [hoveredPlan, setHoveredPlan] = useState<string | null>(null);

  // Schema.org Pricing
  const pricingSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: `ByeBut ${segment === 'family' ? 'Familiar' : segment === 'corporate' ? 'Corporativo' : 'Escuelas'}`,
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: '4.9',
      ratingCount: '15000',
    },
    offers: plans.map((plan) => ({
      '@type': 'Offer',
      name: plan.name,
      price: plan.price === '$0' ? '0' : plan.price.replace('$', ''),
      priceCurrency: 'USD',
      description: plan.description,
    })),
  };

  const getIcon = () => {
    switch (segment) {
      case 'family':
        return <Heart className="w-5 h-5" />;
      case 'corporate':
        return <Building2 className="w-5 h-5" />;
      default:
        return <Zap className="w-5 h-5" />;
    }
  };

  return (
    <section className="py-20 px-6 relative z-10">
      <SchemaOrg schema={pricingSchema} />
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-300 text-xs font-bold">
            {getIcon()}
            Planes Transparentes
          </div>
          <h2 className="text-3xl md:text-4xl font-black text-white mb-3 tracking-tight">
            Elige el plan perfecto
          </h2>
          <p className="text-slate-400 text-base max-w-2xl mx-auto">
            Sin costos ocultos. Sin sorpresas. Cancela cuando quieras.
          </p>
        </div>

        {/* Comparison Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {plans.map((plan) => {
            const colors = getColorClasses(plan.color);
            const gradient = getGradient(plan.color, plan.highlight);

            return (
              <div
                key={plan.id}
                onMouseEnter={() => setHoveredPlan(plan.id)}
                onMouseLeave={() => setHoveredPlan(null)}
                className={`
                  flex flex-col rounded-3xl p-8 border-2 transition-all duration-300 relative overflow-hidden
                  bg-gradient-to-br ${gradient}
                  ${plan.highlight ? 'shadow-2xl scale-[1.02]' : 'shadow-lg hover:shadow-xl hover:scale-[1.01]'}
                  ${hoveredPlan === plan.id ? 'border-opacity-100' : 'border-opacity-60'}
                `}
              >
                {/* Shimmer effect on hover */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />

                {/* Highlight Badge */}
                {plan.highlight && (
                  <span
                    className={`
                      self-start mb-4 text-[10px] font-black uppercase tracking-widest 
                      px-3.5 py-1.5 rounded-full border
                      ${colors.badge}
                    `}
                  >
                    Recomendado
                  </span>
                )}

                {/* Plan Header */}
                <div className="mb-6 relative z-10">
                  <h3 className="text-white font-black text-2xl mb-1">{plan.name}</h3>
                  <p className="text-slate-400 text-sm mb-4">{plan.description}</p>

                  {/* Price */}
                  <div className="flex items-baseline gap-2">
                    <span className={`text-4xl font-black ${plan.highlight ? colors.text : 'text-white'}`}>
                      {plan.price}
                    </span>
                    <span className="text-slate-400 text-sm">{plan.period}</span>
                  </div>
                </div>

                {/* Features List */}
                <ul className="space-y-3 mb-8 flex-1 relative z-10">
                  {plan.features.map((feature, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-slate-300 text-sm">
                      <CheckCircle2 className={`w-5 h-5 shrink-0 ${colors.text}`} />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                {/* CTA Button */}
                <button
                  onClick={() => onSelectPlan?.(plan.id)}
                  className={`
                    group w-full py-4 px-6 rounded-2xl font-black text-base
                    text-white border transition-all duration-300
                    hover:scale-[1.02] active:scale-95 cursor-pointer
                    relative overflow-hidden
                    bg-gradient-to-r ${colors.button}
                    ${plan.highlight ? 'shadow-xl' : 'shadow-lg'}
                    flex items-center justify-center gap-2
                  `}
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                  <Zap className="w-4 h-4" />
                  {plan.ctaText}
                </button>

                <p className="text-center text-slate-500 text-xs mt-4">
                  {segment === 'family' && 'Primer mes gratis. Sin tarjeta de crédito.'}
                  {segment === 'corporate' && 'ROI garantizado en 90 días.'}
                  {segment === 'school' && 'Soporte técnico incluido.'}
                </p>
              </div>
            );
          })}
        </div>

        {/* Feature Comparison Table (Mobile-friendly) */}
        <div className="mt-12">
          <h3 className="text-xl font-bold text-white mb-6 text-center">Comparativa Detallada</h3>

          <div className="rounded-2xl border border-slate-700 overflow-hidden bg-slate-900/60">
            {/* Header Row */}
            <div className="grid grid-cols-4 gap-4 p-6 bg-slate-800 border-b border-slate-700">
              <div className="col-span-1">
                <p className="text-xs font-bold text-slate-400 uppercase">Característica</p>
              </div>
              {plans.map((plan) => (
                <div key={plan.id} className="text-right">
                  <p className="text-xs font-bold text-slate-300">{plan.name}</p>
                </div>
              ))}
            </div>

            {/* Feature Rows */}
            {[
              { label: 'Precio', key: 'price' },
              { label: 'Dispositivos', key: 'devices' },
              { label: 'Panel Analítico', key: 'analytics' },
              { label: 'Soporte', key: 'support' },
              { label: 'Personalización', key: 'customization' },
            ].map((row, idx) => (
              <div
                key={row.key}
                className={`grid grid-cols-4 gap-4 p-6 ${
                  idx % 2 === 0 ? 'bg-slate-900/40' : 'bg-slate-900/20'
                } border-b border-slate-700`}
              >
                <div className="col-span-1">
                  <p className="text-sm font-semibold text-white">{row.label}</p>
                </div>
                {plans.map((plan) => (
                  <div key={plan.id} className="text-right">
                    {row.key === 'price' && (
                      <p className="text-sm font-bold text-slate-300">{plan.price}/{plan.period.split('/')[0]}</p>
                    )}
                    {row.key === 'devices' && (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 ml-auto" />
                    )}
                    {row.key === 'analytics' && (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 ml-auto" />
                    )}
                    {row.key === 'support' && (
                      <CheckCircle2 className={`w-5 h-5 ml-auto ${plan.highlight ? 'text-emerald-400' : 'text-slate-600'}`} />
                    )}
                    {row.key === 'customization' && (
                      <CheckCircle2 className={`w-5 h-5 ml-auto ${plan.highlight ? 'text-emerald-400' : 'text-slate-600'}`} />
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* FAQ Section */}
        <div className="mt-14">
          <h3 className="text-xl font-bold text-white mb-6 text-center">Preguntas Frecuentes sobre Precios</h3>

          <div className="space-y-4 max-w-2xl mx-auto">
            {[
              {
                q: '¿Puedo cambiar de plan después?',
                a: 'Sí. Puedes actualizar, degradar o cancelar tu suscripción en cualquier momento desde tu cuenta.',
              },
              {
                q: '¿Ofrecen descuentos para pagos anuales?',
                a: 'Sí. Los planes anuales tienen 20% de descuento vs. mensuales. Contáctanos para detalles.',
              },
              {
                q: '¿Hay período de prueba gratuita?',
                a: 'Sí. Todos los planes incluyen 14 días de prueba gratis. No requiere tarjeta de crédito.',
              },
              {
                q: '¿Incluye soporte técnico?',
                a: 'Sí. Todos los planes incluyen soporte por email. Los planes premium tienen chat prioritario.',
              },
            ].map((faq, idx) => (
              <button
                key={idx}
                onClick={() => setExpandedFeatures(expandedFeatures === idx ? null : idx)}
                className="w-full text-left rounded-xl p-4 bg-slate-900/60 border border-slate-700 hover:border-slate-600 transition-all text-white"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="font-bold text-base">{faq.q}</p>
                  <ChevronDown
                    className={`w-5 h-5 text-slate-400 transition-transform ${
                      expandedFeatures === idx ? 'rotate-180' : ''
                    }`}
                  />
                </div>
                {expandedFeatures === idx && (
                  <p className="text-slate-400 text-sm mt-3">{faq.a}</p>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
