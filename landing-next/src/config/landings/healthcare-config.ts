import { GRADIENTS } from '@/lib/design-constants';
import { HYBRID_PRICING, formatPrice } from '@byebut/pricing';

const HC = HYBRID_PRICING.healthcare;
/** Precio mensual real del modelo híbrido: base + $/cama/mes (SSOT). */
const hcMonthly = (beds: number) => HC.monthlyBaseUSD + beds * HC.perUnitUSD;

type Segment =
  | 'families'
  | 'schools'
  | 'enterprise'
  | 'government'
  | 'healthcare'
  | 'casino'
  | 'retail'
  | 'office';

export const healthcareConfig = {
  segment: 'healthcare' as Segment,
  hero: {
    title: 'Bienestar Digital Healthcare',
    subtitle:
      'Burnout detection y bienestar médico para profesionales de salud. Prevención de fatiga digital con privacidad por diseño y minimización de datos.',
    ctaText: 'Solicitar Demo Healthcare',
    ctaLink: '/contact?type=healthcare&plan=healthcare-custom',
    gradient: 'from-pink-900 via-rose-900 to-slate-900',
  },
  problem: {
    title: 'El Desafío de Bienestar en Healthcare',
    subtitle:
      'Los profesionales de salud enfrentan niveles críticos de burnout digital, afectando tanto al personal como a la atención al paciente.',
    points: [
      {
        title: 'Burnout Digital',
        description:
          'Los profesionales de salud pasan 8-10 horas diarias frente a pantallas, generando fatiga digital que afecta la toma de decisiones clínicas.',
      },
      {
        title: 'Datos Sensibles',
        description:
          'Los sistemas de salud manejan datos de pacientes altamente sensibles. La seguridad y la minimización de datos son críticas en este rubro.',
      },
      {
        title: 'Bienestar del Personal',
        description:
          'Sin monitoreo de bienestar digital, las instituciones no pueden detectar ni prevenir el burnout en su personal médico.',
      },
    ],
  },
  solution: {
    title: 'ByeBut: Bienestar Digital para Healthcare',
    subtitle: 'Detección de burnout digital con privacidad por diseño y procesamiento local.',
    features: [
      {
        icon: '🧠',
        title: 'Detección de Burnout',
        description: 'Análisis de patrones para detectar fatiga digital temprana',
      },
      {
        icon: '🔒',
        title: 'Privacidad por Diseño',
        description: 'Procesamiento local de datos sensibles. Opción de cero egreso a la nube',
      },
      {
        icon: '⚡',
        title: 'Alertas en Tiempo Real',
        description: 'Clasificación determinística para alertas tempranas de fatiga',
      },
      {
        icon: '📊',
        title: 'Reportes de Bienestar',
        description: 'Métricas de bienestar del personal para toma de decisiones',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Datos', fullLabel: 'Seguros' },
    { shortLabel: 'Bienestar', fullLabel: 'Del Personal' },
    { shortLabel: 'Tus', fullLabel: 'Servidores, Tus Datos' },
    { shortLabel: 'Privaci', fullLabel: 'dad por Diseño' },
  ],
  roiCalculator: {
    inputs: {
      professionals: {
        label: 'Número de profesionales de salud',
        type: 'number',
        defaultValue: 50,
        min: 10,
        max: 1000,
      },
      burnoutRate: {
        label: 'Tasa de burnout actual (%)',
        type: 'number',
        defaultValue: 25,
        min: 0,
        max: 100,
      },
    },
    calculate: (values: Record<string, number>) => {
      const professionals = values.professionals || 50;
      const burnoutRate = (values.burnoutRate || 25) / 100;
      const burnoutCostPerProfessional = 50000; // Costo promedio de burnout
      const savings = professionals * burnoutRate * burnoutCostPerProfessional * 0.3; // 30% reducción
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
        name: 'Clínica',
        description: `Desde ${HC.minimumUnits} camas`,
        price: formatPrice(hcMonthly(HC.minimumUnits), 'USD'),
        period: '/mes',
        features: [
          'Gestión de bienestar digital para el equipo de salud',
          `Base ${formatPrice(HC.monthlyBaseUSD, 'USD')} + ${formatPrice(HC.perUnitUSD, 'USD')}/cama/mes`,
          'Participación en el ahorro energético medido',
          'Privacidad por diseño: minimización de datos',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=healthcare&plan=clinic',
      },
      {
        name: 'Hospital',
        description: '50 camas',
        price: formatPrice(hcMonthly(50), 'USD'),
        period: '/mes',
        popular: true,
        features: [
          'Todo lo de Clínica',
          'Reportes de bienestar por servicio',
          'Acompañamiento en la implementación',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=healthcare&plan=hospital',
      },
      {
        name: 'Red / Grupo',
        description: '200 camas',
        price: formatPrice(hcMonthly(200), 'USD'),
        period: '/mes',
        features: [
          'Todo lo de Hospital',
          'Visión consolidada para dirección',
          'Condiciones a medida para redes',
        ],
        ctaText: 'Contactar Ventas',
        ctaLink: '/contact?type=healthcare&plan=network',
      },
    ],
  },
  architecture: {
    cloudFirst: true,
    onPrem: true,
  },
  ctaFinal: {
    title: '¿Listo para Transformar el Bienestar de tu Equipo Médico?',
    subtitle:
      'Comienza hoy con una demo personalizada de nuestra plataforma de bienestar digital para salud.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=healthcare&plan=healthcare-custom',
  },
};
