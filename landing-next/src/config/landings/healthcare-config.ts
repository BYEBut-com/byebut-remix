import { GRADIENTS } from '@/lib/design-constants';

type Segment = 'families' | 'schools' | 'enterprise' | 'government' | 'healthcare' | 'casino' | 'retail' | 'office';

export const healthcareConfig = {
  segment: 'healthcare' as Segment,
  hero: {
    title: 'Bienestar Digital Healthcare',
    subtitle:
      'Burnout detection y bienestar médico para profesionales de salud. Prevención de fatiga digital con protección de datos HIPAA-compliant.',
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
          'Los sistemas de salud manejan datos de pacientes altamente sensibles. La seguridad de datos es crítica para cumplimiento HIPAA.',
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
    subtitle:
      'Detección de burnout digital con protección HIPAA-ready y procesamiento local.',
    features: [
      {
        icon: '🧠',
        title: 'Detección de Burnout',
        description:
          'Análisis NLP sub-milisegundo para detectar fatiga digital temprana',
      },
      {
        icon: '🔒',
        title: 'HIPAA-Ready',
        description:
          'Procesamiento local de datos sensibles. Zero egress a la nube',
      },
      {
        icon: '⚡',
        title: 'Motor <1ms',
        description:
          'Clasificación determinística en tiempo real para alertas inmediatas',
      },
      {
        icon: '📊',
        title: 'Reportes de Bienestar',
        description:
          'Métricas de bienestar del personal para toma de decisiones',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Datos', fullLabel: 'Seguros' },
    { shortLabel: 'Bienestar', fullLabel: 'Del Personal' },
    { shortLabel: 'Tus', fullLabel: 'Servidores, Tus Datos' },
    { shortLabel: 'Comp', fullLabel: 'liance Ready' },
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
        name: 'Plan Clinic',
        description: '10-50 profesionales',
        price: '$1,500',
        period: '/mes',
        features: [
          'Usuarios ilimitados',
          'Todas las funcionalidades',
          'Soporte dedicado',
          'HIPAA compliance',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=healthcare&plan=clinic',
      },
      {
        name: 'Plan Hospital',
        description: '51-200 profesionales',
        price: '$5,000',
        period: '/mes',
        popular: true,
        features: [
          'Todo en Clinic',
          'Soporte prioritario',
          'Integraciones personalizadas',
          'Consultoría de bienestar',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=healthcare&plan=hospital',
      },
      {
        name: 'Plan Network',
        description: '201+ profesionales',
        price: 'Personalizado',
        features: [
          'Todo en Hospital',
          'Garantías SLA',
          'Success manager dedicado',
          'Desarrollo personalizado',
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
      'Comienza hoy con una demo personalizada de nuestra plataforma de bienestar digital HIPAA-ready.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=healthcare&plan=healthcare-custom',
  },
};
