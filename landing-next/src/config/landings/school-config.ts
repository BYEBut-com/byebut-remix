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
    title: 'Bienestar Digital Escolar',
    subtitle:
      'Mejora el rendimiento académico y el bienestar estudiantil con gestión de pantallas inteligente. Plataforma flexible: gestión desde la nube o instalación en servidores escolares según necesidades de seguridad.',
    ctaText: 'Solicitar Demo Escolar',
    ctaLink: '/contact?type=school&plan=school-custom',
    gradient: 'from-blue-900 via-cyan-900 to-teal-900',
  },
  problem: {
    title: 'El Desafío Digital Escolar',
    subtitle:
      'Las escuelas enfrentan crisis de atención y bienestar estudiantil. El uso excesivo de dispositivos afecta el aprendizaje y la salud mental.',
    points: [
      {
        title: 'Déficit de Atención',
        description:
          'Los estudiantes pierden 40-60% del tiempo de clase en distracciones digitales, reduciendo significativamente el aprendizaje efectivo.',
      },
      {
        title: 'Ansiedad Digital',
        description:
          'La presión constante de redes sociales y notificaciones genera ansiedad, depresión y problemas de salud mental en estudiantes.',
      },
      {
        title: 'Ciberacoso',
        description:
          'Sin monitoreo adecuado, el ciberacoso florece en plataformas digitales, afectando el bienestar y seguridad de los estudiantes.',
      },
    ],
  },
  solution: {
    title: 'ByeBut: Bienestar Digital para Escuelas',
    subtitle:
      'Plataforma de bienestar digital escolar con IA que mejora el rendimiento académico mientras protege a los estudiantes. Arquitectura híbrida flexible.',
    features: [
      {
        icon: '🎯',
        title: 'Modo Enfoque',
        description: 'Bloquea distracciones durante clases y estudio',
      },
      {
        icon: '📊',
        title: 'Analytics Académicos',
        description: 'Correlación entre uso de pantallas y rendimiento',
      },
      {
        icon: '🛡️',
        title: 'Anti-Ciberacoso',
        description: 'Detección temprana de bullying digital',
      },
      {
        icon: '💎',
        title: 'Recompensas Académicas',
        description: 'Incentiva comportamiento digital positivo',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Particip', fullLabel: 'ación' },
    { shortLabel: 'Bienestar', fullLabel: 'Estudiantil' },
    { shortLabel: 'Datos', fullLabel: 'Seguros' },
    { shortLabel: 'Privaci', fullLabel: 'dad' },
  ],
  roiCalculator: {
    inputs: {
      students: {
        label: 'Número de estudiantes',
        type: 'number',
        defaultValue: 500,
        min: 50,
        max: 10000,
      },
      currentPerformance: {
        label: 'Rendimiento actual (1-10)',
        type: 'number',
        defaultValue: 6,
        min: 1,
        max: 10,
      },
    },
    calculate: (values: Record<string, number>) => {
      const students = values.students || 500;
      const currentPerformance = values.currentPerformance || 6;
      const performanceGain = (10 - currentPerformance) * 0.2; // 20% mejora por punto
      const costPerStudentPerYear = 10000; // Costo promedio de educación
      const savings = students * costPerStudentPerYear * performanceGain;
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
        name: 'Piloto',
        description: `Prueba completa hasta ${SCHOOL_PRICING.pilot.maxStudents} estudiantes`,
        price: formatPrice(SCHOOL_PRICING.pilot.priceUSD ?? 0, 'USD'),
        period: '/ 60 días',
        features: [
          'Panel para docentes y tutores',
          'Gestión responsable de dispositivos',
          'Reportes de actividad y bienestar',
          'Sin permanencia',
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
          'Visión consolidada para directivos',
          'Reportes de cumplimiento y sostenibilidad',
          'Acompañamiento en la implementación',
        ],
        ctaText: 'Contactar Ventas',
        ctaLink: '/contact?type=school&plan=institutional',
      },
      {
        name: 'A medida',
        description: 'Redes grandes o infraestructura propia',
        price: 'A convenir',
        features: [
          'Despliegue on-premise disponible',
          'Integraciones a medida',
          'Condiciones y soporte negociados',
        ],
        ctaText: 'Contactar Ventas',
        ctaLink: '/contact?type=school&plan=custom',
      },
    ],
  },
  architecture: {
    cloudFirst: true,
    onPrem: true,
  },
  ctaFinal: {
    title: '¿Listo para Transformar el Bienestar Digital de tu Escuela?',
    subtitle:
      'Comienza hoy con una demo personalizada de nuestra plataforma de bienestar digital escolar.',
    ctaText: 'Solicitar Demo',
    ctaLink: '/contact?type=school&plan=school-custom',
  },
};
