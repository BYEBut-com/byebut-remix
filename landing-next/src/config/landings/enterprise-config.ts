import { GRADIENTS } from '@/lib/design-constants';
import { type Segment } from '@/lib/segments';

export const enterpriseConfig = {
  segment: 'enterprise' as Segment,
  hero: {
    title: 'Bienestar Digital Empresarial',
    subtitle:
      'Mejora la productividad de tu equipo, reduce costos energéticos y cumple con objetivos de impacto digital. Plataforma flexible: gestión desde la nube o instalación en tus servidores según tus necesidades.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=enterprise&plan=enterprise-custom',
    gradient: GRADIENTS.enterprise.hero,
  },
  problem: {
    title: 'El Desafío de Productividad Digital Empresarial',
    subtitle:
      'Los equipos pierden 2-3 horas diarias por distracciones digitales, costando millones en productividad perdida y desperdicio energético.',
    points: [
      {
        title: 'Distracciones Digitales',
        description:
          'Los empleados pierden 2-3 horas diarias en redes sociales, noticias y navegación no laboral, destruyendo el trabajo profundo y la resolución creativa de problemas.',
      },
      {
        title: 'Costos Energéticos',
        description:
          'Los costos energéticos de estaciones de trabajo crecen 15-20% con cada empleado añadido, con PCs inactivos desperdiciando energía significativa fuera del horario laboral.',
      },
      {
        title: 'Cumplimiento ESG',
        description:
          'Los inversores requieren métricas ESG para financiamiento, pero la medición de huella de carbono digital es compleja y a menudo ignorada.',
      },
    ],
  },
  solution: {
    title: 'ByeBut: Plataforma de Bienestar Digital Empresarial',
    subtitle:
      'Plataforma de bienestar digital con IA que crea entornos productivos mientras protege el bienestar del equipo. Arquitectura híbrida flexible.',
    features: [
      {
        icon: '🎯',
        title: 'Seguimiento Inteligente',
        description: 'Monitoreo automatizado sin invasión de privacidad',
      },
      {
        icon: '⚡',
        title: 'Modo Enfoque',
        description: 'Bloquea distracciones durante sesiones de trabajo profundo',
      },
      {
        icon: '🌱',
        title: 'Optimización Energética',
        description: 'Reduce energía de estaciones de trabajo en 25%',
      },
      {
        icon: '📊',
        title: 'Reportes de Impacto',
        description: 'Métricas ESG y productividad en tiempo real',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: '99.5%', fullLabel: 'SLA Garantizado' },
    { shortLabel: '24/7', fullLabel: 'Soporte Dedicado' },
    { shortLabel: 'Tus', fullLabel: 'Datos, Tu Control' },
    { shortLabel: 'Flex', fullLabel: 'Cloud u On-Prem' },
  ],
  roiCalculator: {
    inputs: {
      employees: {
        label: 'Número de empleados',
        type: 'number',
        defaultValue: 100,
        min: 10,
        max: 10000,
      },
      productivityLoss: {
        label: 'Pérdida de productividad actual (%)',
        type: 'number',
        defaultValue: 25,
        min: 0,
        max: 100,
      },
    },
    calculate: (values: Record<string, number>) => {
      const employees = values.employees || 100;
      const productivityLoss = (values.productivityLoss || 25) / 100;
      const salaryPerEmployee = 60000; // Salario promedio
      const savings = employees * salaryPerEmployee * productivityLoss * 0.3; // 30% mejora
      return {
        savings: Math.round(savings),
        unit: 'USD',
        timeframe: 'anual',
      };
    },
  },
  pricing: {
    tiers: [
      {
        name: 'Plan Startup',
        description: '50-200 empleados',
        price: '$2,500',
        period: '/mes',
        features: [
          'Usuarios ilimitados',
          'Todas las funcionalidades',
          'Soporte dedicado',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=enterprise&plan=startup',
      },
      {
        name: 'Plan Scale-Up',
        description: '201-500 empleados',
        price: '$5,000',
        period: '/mes',
        popular: true,
        features: [
          'Todo en Startup',
          'Soporte prioritario',
          'Integraciones personalizadas',
          'Consultoría de impacto digital',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=enterprise&plan=scaleup',
      },
      {
        name: 'Plan Enterprise',
        description: '500+ empleados',
        price: 'Custom',
        features: [
          'Todo en Scale-Up',
          'SLA garantizado',
          'Success manager dedicado',
          'Desarrollo personalizado',
        ],
        ctaText: 'Contactar Ventas',
        ctaLink: '/contact?type=enterprise&plan=enterprise',
      },
    ],
  },
  architecture: {
    cloudFirst: true,
    onPrem: true,
  },
  ctaFinal: {
    title: '¿Listo para Transformar la Productividad de tu Empresa?',
    subtitle:
      'Comienza hoy con una demo personalizada de nuestra plataforma de bienestar digital empresarial.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=enterprise&plan=enterprise-custom',
  },
};
