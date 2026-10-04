type Segment = 'families' | 'schools' | 'enterprise' | 'government' | 'healthcare' | 'casino' | 'retail' | 'office';

export const officeConfig = {
  segment: 'office' as Segment,
  hero: {
    title: 'Productividad Office',
    subtitle:
      'Prevención de burnout y productividad para equipos office. Detección de sobrecarga digital y recomendaciones de bienestar proactivas.',
    ctaText: 'Solicitar Demo Office',
    ctaLink: '/contact?type=office&plan=office-custom',
    gradient: 'from-indigo-900 via-blue-900 to-slate-900',
  },
  problem: {
    title: 'El Desafío de Productividad Office',
    subtitle:
      'Los equipos office enfrentan sobrecarga digital constante. Prevención de burnout mejora productividad y retención del talento.',
    points: [
      {
        title: 'Meeting Fatigue',
        description:
          'Los empleados pasan 20-30 horas/semana en meetings, reduciendo tiempo para trabajo profundo y creatividad.',
      },
      {
        title: 'Sobrecarga Digital',
        description:
          'Notificaciones, emails y Slack constantes generan fragmentación de atención y reducción de productividad.',
      },
      {
        title: 'Work-Life Balance',
        description:
          'Sin monitoreo de bienestar digital, las empresas no pueden detectar ni prevenir el burnout de sus equipos.',
      },
    ],
  },
  solution: {
    title: 'ByeBut: Bienestar Digital para Office',
    subtitle:
      'Detección de sobrecarga digital y recomendaciones de bienestar para equipos productivos.',
    features: [
      {
        icon: '🎯',
        title: 'Modo Enfoque',
        description:
          'Bloquea distracciones durante sesiones de trabajo profundo',
      },
      {
        icon: '📊',
        title: 'Meeting Analytics',
        description:
          'Análisis de carga de meetings y recomendaciones de optimización',
      },
      {
        icon: '⚡',
        title: 'Productividad en Tiempo Real',
        description:
          'Métricas de productividad y bienestar del equipo',
      },
      {
        icon: '💚',
        title: 'Alertas de Burnout',
        description:
          'Detección temprana de sobrecarga digital para prevención',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Product', fullLabel: 'ividad +30%' },
    { shortLabel: 'Burnout', fullLabel: 'Reducido' },
    { shortLabel: 'Equipos', fullLabel: 'Saludables' },
    { shortLabel: 'Work-Life', fullLabel: 'Balance' },
  ],
  roiCalculator: {
    inputs: {
      employees: {
        label: 'Número de empleados office',
        type: 'number',
        defaultValue: 50,
        min: 10,
        max: 1000,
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
      const employees = values.employees || 50;
      const productivityLoss = (values.productivityLoss || 25) / 100;
      const salaryPerEmployee = 60000; // Salario promedio office
      const savings = employees * salaryPerEmployee * productivityLoss * 0.25; // 25% mejora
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
        description: '10-50 empleados',
        price: '$600',
        period: '/mes',
        features: [
          'Usuarios ilimitados',
          'Todas las funcionalidades',
          'Soporte email',
          'Focus mode básico',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=office&plan=startup',
      },
      {
        name: 'Plan Scale',
        description: '51-200 empleados',
        price: '$1,500',
        period: '/mes',
        popular: true,
        features: [
          'Todo en Startup',
          'Soporte prioritario',
          'Analytics avanzado',
          'Integraciones (Slack, Teams)',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=office&plan=scale',
      },
      {
        name: 'Plan Enterprise',
        description: '201+ empleados',
        price: 'Custom',
        features: [
          'Todo en Scale',
          'SSO integrado',
          'API access',
          'Consultoría de productividad',
        ],
        ctaText: 'Contactar Ventas',
        ctaLink: '/contact?type=office&plan=enterprise',
      },
    ],
  },
  architecture: {
    cloudFirst: true,
    onPrem: false,
  },
  ctaFinal: {
    title: '¿Listo para Transformar la Productividad de tu Equipo?',
    subtitle:
      'Comienza hoy con una demo personalizada de nuestra plataforma de bienestar digital para office.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=office&plan=office-custom',
  },
};
