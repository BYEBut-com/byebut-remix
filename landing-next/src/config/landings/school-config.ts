import { GRADIENTS } from '@/lib/design-constants';
import { SCHOOL_PRICING, formatPrice } from '@byebut/pricing';

type Segment =
  | 'families'
  | 'schools'
  | 'enterprise'
  | 'government'
  | 'healthcare'
  | 'casino'
  | 'retail'
  | 'office';

export const schoolConfig = {
  segment: 'schools' as Segment,
  hero: {
    title: 'Herramientas digitales para instituciones educativas',
    subtitle:
      'Explorá las herramientas disponibles para organizaciones educativas. La disponibilidad, el tratamiento de datos y la modalidad se confirman por módulo y configuración.',
    ctaText: 'Solicitar Demo Escolar',
    ctaLink: '/contact?type=school&plan=school-custom',
    gradient: 'from-blue-900 via-cyan-900 to-teal-900',
  },
  problem: {
    title: 'Necesidades digitales de las instituciones educativas',
    subtitle:
      'Cada institución tiene requisitos distintos para administrar sus herramientas, dispositivos y flujos de trabajo.',
    points: [
      {
        title: 'Dispositivos y compatibilidad',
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
          'La disponibilidad, el origen y la metodología de cada métrica deben confirmarse antes de usarla en reportes.',
      },
    ],
  },
  solution: {
    title: 'Herramientas ByeBut para instituciones educativas',
    subtitle:
      'Conocé las superficies disponibles y confirmá el alcance de cada función para tu institución.',
    features: [
      {
        icon: '🎯',
        title: 'Herramientas y dispositivos',
        description: 'La compatibilidad depende del módulo y del sistema operativo.',
      },
      {
        icon: '📊',
        title: 'Datos y métricas',
        description: 'Revisá la fuente y metodología antes de interpretar cada resultado.',
      },
      {
        icon: '🛡️',
        title: 'Configuración',
        description: 'El tratamiento de datos varía según la función habilitada.',
      },
      {
        icon: '💎',
        title: 'Reportes',
        description: 'La disponibilidad y el alcance dependen del módulo contratado.',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Alcance', fullLabel: 'Por módulo' },
    { shortLabel: 'Datos', fullLabel: 'Según configuración' },
    { shortLabel: 'Métricas', fullLabel: 'Con fuente indicada' },
    { shortLabel: 'Funciones', fullLabel: 'Según disponibilidad' },
  ],
  pricing: {
    tiers: [
      {
        name: 'Piloto',
        description: `Piloto hasta ${SCHOOL_PRICING.pilot.maxStudents} estudiantes`,
        price: formatPrice(SCHOOL_PRICING.pilot.priceUSD ?? 0, 'USD'),
        period: '/ 60 días',
        features: [
          'Alcance confirmado en la propuesta',
          'Funciones disponibles según módulo',
          'Configuración acordada para el piloto',
        ],
        ctaText: 'Iniciar piloto',
        ctaLink: '/contact?type=school&plan=pilot',
      },
      {
        name: 'Escuela',
        description: `Mínimo ${SCHOOL_PRICING.basic.minStudents} alumnos`,
        price: formatPrice(SCHOOL_PRICING.basic.pricePerStudentYearUSD ?? 0, 'USD'),
        period: '/ alumno / año',
        popular: true,
        features: [
          'Todo lo del piloto',
          `Mínimo ${formatPrice(SCHOOL_PRICING.basic.annualMinUSD ?? 0, 'USD')}/año`,
          'Gestión multi-docente',
          'Horarios y filtros por curso',
        ],
        ctaText: 'Comenzar',
        ctaLink: '/contact?type=school&plan=basic',
      },
      {
        name: 'Institución / Red',
        description: `Desde ${SCHOOL_PRICING.institutional.minStudents} alumnos`,
        price: formatPrice(SCHOOL_PRICING.institutional.pricePerStudentYearUSD ?? 0, 'USD'),
        period: '/ alumno / año',
        features: [
          'Todo lo del plan Escuela',
          'Alcance y condiciones confirmados en la propuesta',
          'Funciones disponibles según módulo',
          'Acompañamiento sujeto a las condiciones acordadas',
        ],
        ctaText: 'Contactar Ventas',
        ctaLink: '/contact?type=school&plan=institutional',
      },
      {
        name: 'A medida',
        description: 'Redes grandes o necesidades específicas',
        price: 'A convenir',
        features: [
          'Disponibilidad confirmada para cada solicitud',
          'Integraciones sujetas a evaluación',
          'Condiciones acordadas en la propuesta',
        ],
        ctaText: 'Contactar Ventas',
        ctaLink: '/contact?type=school&plan=custom',
      },
    ],
  },
  architecture: {
    cloudFirst: true,
    onPrem: false,
  },
  ctaFinal: {
    title: '¿Querés conocer las opciones para tu institución?',
    subtitle:
      'Escribinos para confirmar disponibilidad, alcance y condiciones de las herramientas que necesitás.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=school&plan=school-custom',
  },
};
