import { PERFORMANCE_PRICING, formatPrice } from '@byebut/pricing';

const RETAIL = PERFORMANCE_PRICING.retail;

type Segment =
  | 'families'
  | 'schools'
  | 'enterprise'
  | 'government'
  | 'healthcare'
  | 'casino'
  | 'retail'
  | 'office';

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
        description: 'Análisis predictivo de riesgo de turnover basado en métricas de bienestar',
      },
      {
        icon: '⚡',
        title: 'Optimización de Horarios',
        description: 'Recomendaciones de horarios basadas en fatiga digital y productividad',
      },
      {
        icon: '🎯',
        title: 'Productividad en Tiempo Real',
        description: 'Métricas de productividad por empleado y por tienda',
      },
      {
        icon: '💚',
        title: 'Bienestar del Equipo',
        description: 'Alertas proactivas de burnout para retención de talento',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Bienestar', fullLabel: 'Del Equipo' },
    { shortLabel: 'Product', fullLabel: 'ividad Medible' },
    { shortLabel: 'Equipos', fullLabel: 'Saludables' },
    { shortLabel: 'Consumo', fullLabel: 'Medido' },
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
        name: 'Gestión Energética',
        description: 'Modelo pay-per-savings: pagás según la energía medida como ahorrada',
        price: formatPrice(RETAIL.monthlyBaseUSD, 'USD'),
        period: '/mes',
        features: [
          `Instalación única: ${formatPrice(RETAIL.setupFeeUSD, 'USD')}`,
          `+ ${formatPrice(RETAIL.perUnitUSD, 'USD')} por kWh ahorrado`,
          'Monitoreo energético por tienda',
          'Reportes de impacto para ESG',
        ],
        ctaText: 'Solicitar Cotización',
        ctaLink: '/contact?type=retail&plan=base',
      },
      {
        name: 'Certificación ESG',
        description: 'Reporte de impacto verificable emitido por ByeBut',
        price: formatPrice(RETAIL.esgCertificationUSD ?? 0, 'USD'),
        period: 'única',
        features: [
          'Certificación de ahorro energético',
          'Reporte trazable para auditorías',
          'Acompañamiento en la medición',
        ],
        ctaText: 'Consultar',
        ctaLink: '/contact?type=retail&plan=esg',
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
