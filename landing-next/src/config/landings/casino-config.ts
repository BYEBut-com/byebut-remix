type Segment = 'families' | 'schools' | 'enterprise' | 'government' | 'healthcare' | 'casino' | 'retail' | 'office';

export const casinoConfig = {
  segment: 'casino' as Segment,
  hero: {
    title: 'Casino Eco-Dimming',
    subtitle:
      'Gestión energética inteligente de displays 4K con ahorro sustancial. Reducción de huella de carbono sin comprometer la experiencia del cliente.',
    ctaText: 'Solicitar Demo Casino',
    ctaLink: '/contact?type=casino&plan=casino-custom',
    gradient: 'from-amber-900 via-yellow-900 to-slate-900',
  },
  problem: {
    title: 'El Desafío Energético en Casinos',
    subtitle:
      'Los displays 4K en casinos consumen enormes cantidades de energía. Eco-dimming inteligente reduce costos y huella de carbono sin afectar la experiencia.',
    points: [
      {
        title: 'Costos Energéticos Altos',
        description:
          'Los displays 4K en casinos consumen 150-200W cada uno, generando facturas energéticas masivas para operadores.',
      },
      {
        title: 'Huella de Carbono',
        description:
          'La operación 24/7 de casinos genera emisiones de CO2 significativas, afectando objetivos de sostenibilidad.',
      },
      {
        title: 'Mantenimiento de Displays',
        description:
          'Sin gestión inteligente, los displays operan al 100% de brillo innecesariamente, reduciendo su vida útil.',
      },
    ],
  },
  solution: {
    title: 'ByeBut: Eco-Dimming Inteligente para Casinos',
    subtitle:
      'Gestión energética automática de displays con eco-dimming adaptativo basado en condiciones ambientales.',
    features: [
      {
        icon: '⚡',
        title: 'Eco-Dimming Adaptativo',
        description:
          'Ajuste automático de brillo basado en luz ambiental y tráfico de clientes',
      },
      {
        icon: '📊',
        title: 'Monitoreo Energético',
        description:
          'Métricas en tiempo real de consumo energético por display y por zona',
      },
      {
        icon: '🌱',
        title: 'Carbon Tracking',
        description:
          'Cálculo automático de huella de carbono para reportes ESG',
      },
      {
        icon: '💰',
        title: 'Ahorro Garantizado',
        description:
          'Reducción de 30-40% en costos energéticos de displays',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Energía', fullLabel: '-40%' },
    { shortLabel: 'CO2', fullLabel: 'Reducido' },
    { shortLabel: 'Costos', fullLabel: 'Optimizados' },
    { shortLabel: 'ESG', fullLabel: 'Ready' },
  ],
  roiCalculator: {
    inputs: {
      displays: {
        label: 'Número de displays 4K',
        type: 'number',
        defaultValue: 100,
        min: 10,
        max: 1000,
      },
      hoursPerDay: {
        label: 'Horas de operación/día',
        type: 'number',
        defaultValue: 18,
        min: 1,
        max: 24,
      },
    },
    calculate: (values: Record<string, number>) => {
      const displays = values.displays || 100;
      const hoursPerDay = values.hoursPerDay || 18;
      const wattsPerDisplay = 175; // Promedio display 4K
      const costPerKwh = 0.15; // Costo promedio energía
      const daysPerYear = 365;
      const energySavingsPercent = 0.35; // 35% ahorro

      const totalKwhPerYear =
        (displays * wattsPerDisplay * hoursPerDay * daysPerYear) / 1000;
      const energySavingsKwh = totalKwhPerYear * energySavingsPercent;
      const costSavings = energySavingsKwh * costPerKwh;
      const co2SavingsKg = energySavingsKwh * 0.5; // 0.5 kg CO2 por kWh

      return {
        savings: Math.round(costSavings),
        unit: 'USD',
        timeframe: 'anual',
        co2Savings: Math.round(co2SavingsKg),
      };
    },
  },
  pricing: {
    tiers: [
      {
        name: 'Plan Small Casino',
        description: 'Enterprise pricing para casinos pequeños',
        price: 'Custom',
        features: [
          'Eco-dimming adaptativo',
          'Monitoreo energético',
          'Carbon tracking',
          'Soporte dedicado',
        ],
        ctaText: 'Solicitar Cotización',
        ctaLink: '/contact?type=casino&plan=small',
      },
      {
        name: 'Plan Medium Casino',
        description: 'Enterprise pricing para casinos medianos',
        price: 'Custom',
        popular: true,
        features: [
          'Todo en Small',
          'Integración POS',
          'Analytics avanzado',
          'Consultoría energética',
        ],
        ctaText: 'Solicitar Cotización',
        ctaLink: '/contact?type=casino&plan=medium',
      },
      {
        name: 'Plan Large Casino',
        description: 'Enterprise pricing para casinos grandes',
        price: 'Custom',
        features: [
          'Todo en Medium',
          'Multi-sitio deployment',
          'API access',
          'SLA garantizado',
        ],
        ctaText: 'Solicitar Cotización',
        ctaLink: '/contact?type=casino&plan=large',
      },
    ],
  },
  architecture: {
    cloudFirst: true,
    onPrem: false,
  },
  ctaFinal: {
    title: '¿Listo para Reducir Costos Energéticos en tu Casino?',
    subtitle:
      'Comienza hoy con una demo personalizada de nuestra plataforma de eco-dimming inteligente para casinos.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=casino&plan=casino-custom',
  },
};
