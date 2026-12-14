import { GRADIENTS } from '@/lib/design-constants';
import { type Segment } from '@/lib/segments';
import { HYBRID_PRICING, formatPrice } from '@byebut/pricing';

const ENT = HYBRID_PRICING.enterprise;
/** Precio mensual real del modelo híbrido: base + $/persona/mes (SSOT). */
const entMonthly = (seats: number) => ENT.monthlyBaseUSD + seats * ENT.perUnitUSD;

export const enterpriseConfig = {
  segment: 'enterprise' as Segment,
  hero: {
    title: 'Herramientas digitales para organizaciones',
    subtitle:
      'Explorá las herramientas web y opciones disponibles para tu organización. Las funciones, el tratamiento de datos y la modalidad se confirman por módulo y configuración.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=enterprise&plan=enterprise-custom',
    gradient: GRADIENTS.enterprise.hero,
  },
  problem: {
    title: 'Necesidades de gestión digital',
    subtitle:
      'Cada organización tiene requisitos distintos para administrar sus herramientas, dispositivos y flujos de trabajo.',
    points: [
      {
        title: 'Herramientas y dispositivos',
        description:
          'El alcance de la gestión depende de los dispositivos, el sistema operativo y las funciones habilitadas.',
      },
      {
        title: 'Datos y configuración',
        description:
          'El flujo de datos y las opciones de almacenamiento varían según el módulo y la configuración elegida.',
      },
      {
        title: 'Métricas y reportes',
        description:
          'La disponibilidad, origen y metodología de cada métrica deben confirmarse antes de usarla para reportes.',
      },
    ],
  },
  solution: {
    title: 'Herramientas ByeBut para organizaciones',
    subtitle:
      'Conocé las superficies disponibles y confirmá el alcance de cada función para tu caso.',
    features: [
      {
        icon: '🎯',
        title: 'Gestión de funciones',
        description: 'Capacidades disponibles según el módulo y la configuración.',
      },
      {
        icon: '⚡',
        title: 'Agente de dispositivo',
        description: 'Consultá compatibilidad y comportamiento para cada sistema operativo.',
      },
      {
        icon: '🌱',
        title: 'Datos y métricas',
        description: 'Revisá fuentes y metodología antes de interpretar cada resultado.',
      },
      {
        icon: '📊',
        title: 'Reportes',
        description: 'La disponibilidad y el alcance de los reportes varían según la función.',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Alcance', fullLabel: 'Por módulo' },
    { shortLabel: 'Datos', fullLabel: 'Según configuración' },
    { shortLabel: 'Funciones', fullLabel: 'Según plan' },
    { shortLabel: 'Métricas', fullLabel: 'Con fuente indicada' },
  ],
  pricing: {
    tiers: [
      {
        name: 'Equipo',
        description: `Desde ${ENT.minimumUnits} personas`,
        price: formatPrice(entMonthly(ENT.minimumUnits), 'USD'),
        period: '/mes',
        features: [
          'Funciones disponibles según el plan',
          `Base ${formatPrice(ENT.monthlyBaseUSD, 'USD')} + ${formatPrice(ENT.perUnitUSD, 'USD')}/persona/mes`,
          'Alcance y condiciones confirmados en la propuesta',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=enterprise&plan=startup',
      },
      {
        name: 'Crecimiento',
        description: '50 personas',
        price: formatPrice(entMonthly(50), 'USD'),
        period: '/mes',
        popular: true,
        features: [
          'Todo lo de Equipo',
          'Funciones detalladas según disponibilidad',
          'Acompañamiento en la implementación',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=enterprise&plan=scaleup',
      },
      {
        name: 'Escala',
        description: '200 personas',
        price: formatPrice(entMonthly(200), 'USD'),
        period: '/mes',
        features: [
          'Todo lo de Crecimiento',
          'Condiciones a medida para grandes equipos',
          'Desarrollo e integraciones a medida',
        ],
        ctaText: 'Contactar Ventas',
        ctaLink: '/contact?type=enterprise&plan=enterprise',
      },
    ],
  },
  architecture: {
    cloudFirst: true,
    onPrem: false,
  },
  ctaFinal: {
    title: '¿Querés conocer las opciones para tu organización?',
    subtitle:
      'Escribinos para confirmar disponibilidad, alcance y condiciones del módulo que necesitás.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=enterprise&plan=enterprise-custom',
  },
};
