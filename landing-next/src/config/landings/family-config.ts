import { GRADIENTS } from '@/lib/design-constants';
import { type Segment } from '@/lib/segments';
import { FAMILY_PRICING_MULTI, convertCurrency, formatPrice } from '@byebut/pricing';

export const familyConfig = {
  segment: 'families' as Segment,
  hero: {
    title: 'Bienestar Digital Familiar',
    subtitle:
      'Protege el bienestar digital de tu familia con límites inteligentes, monitoreo sin invasión y recompensas por tiempo offline. Plataforma flexible: gestión desde la nube o instalación en tus servidores según tus necesidades.',
    ctaText: 'Comenzar Gratis',
    ctaLink: '/onboarding/family',
    gradient: 'from-emerald-900 via-teal-900 to-slate-900',
  },
  problem: {
    title: 'El Desafío Digital Familiar',
    subtitle:
      'Las familias enfrentan una crisis de bienestar digital. Los niños pasan más tiempo en pantallas que al aire libre, afectando su desarrollo y salud mental.',
    points: [
      {
        title: 'Exceso de Pantallas',
        description:
          'Los niños pasan 4-7 horas diarias en pantallas, más tiempo que al aire libre, afectando sueño, atención y desarrollo social.',
      },
      {
        title: 'Contenido Inapropiado',
        description:
          'Sin filtros adecuados, los niños pueden acceder a contenido violento, adulto o inadecuado para su edad en cualquier momento.',
      },
      {
        title: 'Conflictos Familiares',
        description:
          'Las discusiones sobre tiempo de pantalla son una fuente constante de conflicto entre padres e hijos, erosionando la relación familiar.',
      },
    ],
  },
  solution: {
    title: 'ByeBut: Bienestar Digital para Familias',
    subtitle:
      'Plataforma de bienestar digital familiar con IA que crea un entorno saludable mientras protege a tus hijos. Arquitectura híbrida flexible.',
    features: [
      {
        icon: '🎯',
        title: 'Límites Inteligentes',
        description: 'Límites adaptativos basados en edad y contexto',
      },
      {
        icon: '🛡️',
        title: 'Filtros de Contenido',
        description: 'Bloqueo automático de contenido inapropiado',
      },
      {
        icon: '💎',
        title: 'Recompensas $BYE',
        description: 'Gana tokens por tiempo offline positivo',
      },
      {
        icon: '📊',
        title: 'Reportes Familiares',
        description: 'Métricas de bienestar para toda la familia',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Local', fullLabel: 'First' },
    { shortLabel: 'Sin', fullLabel: 'Invasión' },
    { shortLabel: 'Recom', fullLabel: 'pensado por IA' },
    { shortLabel: 'Familia', fullLabel: 'Primero' },
  ],
  pricing: {
    tiers: [
      {
        name: 'Plan Starter',
        description: 'Hasta 3 dispositivos',
        price: formatPrice(FAMILY_PRICING_MULTI.starter.monthlyUSD, 'USD'),
        period: '/mes',
        features: [
          'Hasta 3 dispositivos',
          'ESG tracking básico',
          'Reporte semanal de bienestar',
          'Soporte email',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/onboarding/family',
      },
      {
        name: 'Plan Premium',
        description: 'Hasta 10 dispositivos',
        price: formatPrice(FAMILY_PRICING_MULTI.premium.monthlyUSD, 'USD'),
        period: '/mes',
        popular: true,
        features: [
          'Hasta 10 dispositivos',
          'Reportes de sostenibilidad (ESG)',
          'Insights de salud mental',
          'Analytics avanzado',
          'Recompensas $BYE',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/onboarding/family',
      },
      {
        name: 'Plan Enterprise',
        description: 'Dispositivos ilimitados',
        price: formatPrice(FAMILY_PRICING_MULTI.enterpriseFamily.monthlyUSD, 'USD'),
        period: '/mes',
        features: [
          'Dispositivos ilimitados',
          'Reportes ESG avanzados',
          'Soporte prioritario',
          'Consultoría familiar',
          'Dashboard corporativo',
        ],
        ctaText: 'Contactar',
        ctaLink: '/onboarding/family',
      },
    ],
  },
  architecture: {
    cloudFirst: true,
    onPrem: true,
  },
  ctaFinal: {
    title: '¿Listo para Transformar el Bienestar Digital de tu Familia?',
    subtitle:
      'Comienza hoy con una prueba gratuita de nuestra plataforma de bienestar digital familiar.',
    ctaText: 'Comenzar Gratis',
    ctaLink: '/onboarding/family',
  },
};
