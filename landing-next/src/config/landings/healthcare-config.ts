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
      'Detección de fatiga digital y bienestar para profesionales de salud. No constituye dispositivo médico ni diagnóstico; privacidad por diseño y minimización de datos. Acceso anticipado: en evaluación regulatoria.',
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
          'Los profesionales de salud pasan largas jornadas frente a pantallas, generando fatiga digital que puede afectar la toma de decisiones clínicas.',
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
        title: 'Detección de Fatiga Digital',
        description:
          'Estimación de patrones de fatiga digital para alerta temprana — no diagnóstica',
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
          'Reportes de bienestar del personal',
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
    onPrem: false,
  },
  ctaFinal: {
    title: '¿Listo para Transformar el Bienestar de tu Equipo Médico?',
    subtitle:
      'Comienza hoy con una demo personalizada de nuestra plataforma de bienestar digital para salud.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=healthcare&plan=healthcare-custom',
  },
};
