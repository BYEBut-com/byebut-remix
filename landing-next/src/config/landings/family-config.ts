import { GRADIENTS } from '@/lib/design-constants';
import { type Segment } from '@/lib/segments';
import { FAMILY_PRICING, formatPrice } from '@byebut/pricing';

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
        icon: '⚡',
        title: 'Ahorro Energético',
        description: 'Seguimiento de consumo y reducción de CO₂ por dispositivo',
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
    // Precios del SSOT cobrable (FAMILY_PRICING): lo que cobra Mercado Pago
    // y el pago con $BYE. El catálogo multi ($19/$35/$75) nunca tuvo pasarela.
    tiers: [
      {
        name: 'Plan Gratis',
        description: '1 dispositivo, para probar',
        price: formatPrice(FAMILY_PRICING.free.monthlyUSD, 'USD'),
        period: '/mes',
        features: ['1 dispositivo', 'Descanso nocturno automático', 'Reporte semanal de hábitos'],
        ctaText: 'Comenzar',
        ctaLink: '/onboarding/family',
      },
      {
        name: 'Plan Básico',
        description: 'Hasta 10 dispositivos',
        price: formatPrice(FAMILY_PRICING.basic.monthlyUSD, 'USD'),
        period: '/mes',
        features: [
          'Hasta 10 dispositivos',
          'Límites de tiempo y horarios',
          'Reporte semanal de hábitos',
          'Prueba de 7 días',
        ],
        ctaText: 'Suscribirse',
        ctaLink: '/onboarding/family',
      },
      {
        name: 'Plan Premium',
        description: 'Hasta 20 dispositivos',
        price: formatPrice(FAMILY_PRICING.premium.monthlyUSD, 'USD'),
        period: '/mes',
        popular: true,
        features: [
          'Hasta 20 dispositivos',
          'Límites inteligentes',
          'Bloques de concentración',
          'Soporte prioritario',
          'Prueba de 7 días',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/onboarding/family',
      },
    ],
  },
  architecture: {
    cloudFirst: true,
    onPrem: false,
  },
  ctaFinal: {
    title: '¿Listo para Transformar el Bienestar Digital de tu Familia?',
    subtitle:
      'Comienza hoy con una prueba gratuita de nuestra plataforma de bienestar digital familiar.',
    ctaText: 'Comenzar Gratis',
    ctaLink: '/onboarding/family',
  },
};
