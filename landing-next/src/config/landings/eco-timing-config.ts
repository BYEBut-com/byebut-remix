import { PERFORMANCE_PRICING, formatPrice } from '@byebut/pricing';

// PERFORMANCE_PRICING.casino es la key interna del pricing (contrato con
// packages/pricing) — se mantiene 'casino' aunque el vertical se llama Eco Timing.
const ECO_TIMING = PERFORMANCE_PRICING.casino;

type Segment =
  | 'families'
  | 'schools'
  | 'enterprise'
  | 'government'
  | 'healthcare'
  | 'casino'
  | 'retail'
  | 'office';

export const ecoTimingConfig = {
  // 'casino' es el identificador interno del segmento (keys de diseño,
  // pricing y contratos) — el nombre público del vertical es Eco Timing.
  segment: 'casino' as Segment,
  hero: {
    title: 'Eco Timing',
    subtitle:
      'Gestión energética inteligente de displays 4K en salas de entretenimiento. Ahorro potencial de energía y reducción estimada de huella de carbono sin comprometer la experiencia del cliente. Acceso anticipado: vertical en evaluación regulatoria.',
    ctaText: 'Solicitar Demo Eco Timing',
    ctaLink: '/contact?type=eco-timing&plan=eco-timing-custom',
    gradient: 'from-amber-900 via-yellow-900 to-slate-900',
  },
  problem: {
    title: 'El Desafío Energético en Salas de Entretenimiento',
    subtitle:
      'Los displays 4K en salas de entretenimiento consumen enormes cantidades de energía. El eco-dimming inteligente busca reducir costos y huella de carbono sin afectar la experiencia; los ahorros reales dependen de la instalación y se miden caso a caso.',
    points: [
      {
        title: 'Costos Energéticos Altos',
        description:
          'Los displays 4K en salas de entretenimiento consumen 150-200W cada uno, generando facturas energéticas masivas para operadores.',
      },
      {
        title: 'Huella de Carbono',
        description:
          'La operación 24/7 de salas de entretenimiento genera emisiones de CO2 significativas, afectando objetivos de sostenibilidad.',
      },
      {
        title: 'Mantenimiento de Displays',
        description:
          'Sin gestión inteligente, los displays operan a brillo máximo constante, reduciendo su vida útil.',
      },
    ],
  },
  solution: {
    title: 'ByeBut Eco Timing: Eco-Dimming Inteligente',
    subtitle:
      'Gestión energética automática de displays con eco-dimming adaptativo basado en condiciones ambientales.',
    features: [
      {
        icon: '⚡',
        title: 'Eco-Dimming Adaptativo',
        description: 'Ajuste automático de brillo basado en luz ambiental y tráfico de clientes',
      },
      {
        icon: '📊',
        title: 'Monitoreo Energético',
        description: 'Métricas en tiempo real de consumo energético por display y por zona',
      },
      {
        icon: '🌱',
        title: 'Carbon Tracking',
        description: 'Cálculo automático de huella de carbono para reportes ESG',
      },
      {
        icon: '💰',
        title: 'Pago por Consumo Medido',
        description:
          'Modelo de pago vinculado a la energía medida como ahorrada; la medición está en validación y el esquema final se confirma por contrato',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Energía', fullLabel: 'Medida' },
    { shortLabel: 'CO2', fullLabel: 'Estimado' },
    { shortLabel: 'Costos', fullLabel: 'Por consumo' },
    { shortLabel: 'ESG', fullLabel: 'Reportes' },
  ],
  pricing: {
    tiers: [
      {
        name: 'Eco-Dimming para Displays',
        description:
          'Pago vinculado a la energía medida como ahorrada — medición en validación, esquema final por contrato',
        price: formatPrice(ECO_TIMING.monthlyBaseUSD, 'USD'),
        period: '/mes',
        popular: true,
        features: [
          `Instalación única: ${formatPrice(ECO_TIMING.setupFeeUSD, 'USD')}`,
          `+ ${formatPrice(ECO_TIMING.perUnitUSD, 'USD')} por kWh ahorrado`,
          'Eco-dimming adaptativo por display',
          'Monitoreo energético y carbon tracking',
        ],
        ctaText: 'Solicitar Cotización',
        ctaLink: '/contact?type=eco-timing&plan=base',
      },
      {
        name: 'Reporte de Impacto',
        description:
          'Reporte de impacto estimado emitido por ByeBut — no constituye certificación oficial',
        price: formatPrice(ECO_TIMING.esgCertificationUSD ?? 0, 'USD'),
        period: 'única',
        features: [
          'Reporte de ahorro energético estimado',
          'Datos trazables de la medición',
          'Acompañamiento en la medición',
        ],
        ctaText: 'Consultar',
        ctaLink: '/contact?type=eco-timing&plan=esg',
      },
      {
        name: 'Multi-sitio / Enterprise',
        description: 'Cadenas de salas o despliegues a medida',
        price: 'A convenir',
        features: [
          'Despliegue multi-sitio',
          'API para integraciones propias',
          'Acompañamiento dedicado',
        ],
        ctaText: 'Contactar Ventas',
        ctaLink: '/contact?type=eco-timing&plan=enterprise',
      },
    ],
  },
  architecture: {
    cloudFirst: true,
    onPrem: false,
  },
  ctaFinal: {
    title: '¿Conocemos juntos el potencial de Eco Timing?',
    subtitle:
      'Solicitá una demo personalizada de nuestra plataforma Eco Timing de eco-dimming inteligente. Acceso anticipado, en evaluación regulatoria.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=eco-timing&plan=eco-timing-custom',
  },
};
