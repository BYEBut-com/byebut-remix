type Segment = 'families' | 'schools' | 'enterprise' | 'government' | 'healthcare' | 'casino' | 'retail' | 'office';

export const retailConfig = {
  segment: 'retail' as Segment,
  hero: {
    title: 'Bienestar Digital Retail',
    subtitle:
      'Eficiencia operativa y bienestar comercial para el retail moderno. Reducción de turnover y optimización de productividad con bienestar digital.',
    ctaText: 'Solicitar Demo Retail',
    ctaLink: '/contact?type=retail&plan=retail-custom',
    gradient: 'from-green-900 via-emerald-900 to-slate-900',
  },
  problem: {
    title: 'El Desafío de Productividad en Retail',
    subtitle:
      'El retail enfrenta altos índices de turnover y fatiga digital. Bienestar digital mejora retención y productividad del equipo.',
    points: [
      {
        title: 'Alto Turnover',
        description:
          'El retail tiene tasas de turnover del 60-80% anual, costando millones en reclutamiento y entrenamiento.',
      },
      {
        title: 'Fatiga Digital',
        description:
          'Personal de retail pasa 8-10 horas frente a pantallas (POS, inventario, sistemas), generando fatiga que afecta servicio al cliente.',
      },
      {
        title: 'Productividad',
        description:
          'Sin monitoreo de bienestar digital, los retailers no pueden optimizar horarios ni detectar sobrecarga de trabajo.',
      },
    ],
  },
  solution: {
    title: 'ByeBut: Bienestar Digital para Retail',
    subtitle:
      'Monitoreo de bienestar digital para reducir turnover y mejorar productividad en equipos retail.',
    features: [
      {
        icon: '📊',
        title: 'Tracking de Turnover',
        description:
          'Análisis predictivo de riesgo de turnover basado en métricas de bienestar',
      },
      {
        icon: '⚡',
        title: 'Optimización de Horarios',
        description:
          'Recomendaciones de horarios basadas en fatiga digital y productividad',
      },
      {
        icon: '🎯',
        title: 'Productividad en Tiempo Real',
        description:
          'Métricas de productividad por empleado y por tienda',
      },
      {
        icon: '💚',
        title: 'Bienestar del Equipo',
        description:
          'Alertas proactivas de burnout para retención de talento',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Turnover', fullLabel: 'Reducido' },
    { shortLabel: 'Product', fullLabel: 'ividad Mejorada' },
    { shortLabel: 'Equipos', fullLabel: 'Saludables' },
    { shortLabel: 'Costos', fullLabel: 'Optimizados' },
  ],
  roiCalculator: {
    inputs: {
      employees: {
        label: 'Número de empleados retail',
        type: 'number',
        defaultValue: 100,
        min: 10,
        max: 5000,
      },
      turnoverRate: {
        label: 'Tasa de turnover actual (%)',
        type: 'number',
        defaultValue: 60,
        min: 0,
        max: 100,
      },
    },
    calculate: (values: Record<string, number>) => {
      const employees = values.employees || 100;
      const turnoverRate = (values.turnoverRate || 60) / 100;
      const turnoverCostPerEmployee = 35000; // Costo promedio de turnover retail
      const savings = employees * turnoverRate * turnoverCostPerEmployee * 0.25; // 25% reducción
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
        name: 'Plan Small',
        description: '10-50 empleados',
        price: '$800',
        period: '/mes',
        features: [
          'Usuarios ilimitados',
          'Todas las funcionalidades',
          'Soporte email',
          'Analytics básico',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=retail&plan=small',
      },
      {
        name: 'Plan Medium',
        description: '51-200 empleados',
        price: '$2,000',
        period: '/mes',
        popular: true,
        features: [
          'Todo en Small',
          'Soporte prioritario',
          'Analytics avanzado',
          'Integraciones POS',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=retail&plan=medium',
      },
      {
        name: 'Plan Chain',
        description: '201+ empleados',
        price: 'Custom',
        features: [
          'Todo en Medium',
          'Multi-tienda',
          'API access',
          'Consultoría retail',
        ],
        ctaText: 'Contactar Ventas',
        ctaLink: '/contact?type=retail&plan=chain',
      },
    ],
  },
  architecture: {
    cloudFirst: true,
    onPrem: false,
  },
  ctaFinal: {
    title: '¿Listo para Reducir Turnover y Mejorar Productividad?',
    subtitle:
      'Comienza hoy con una demo personalizada de nuestra plataforma de bienestar digital para retail.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=retail&plan=retail-custom',
  },
};
