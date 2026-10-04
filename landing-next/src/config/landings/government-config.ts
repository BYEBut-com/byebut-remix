import { GRADIENTS } from '@/lib/design-constants';

type Segment = 'families' | 'schools' | 'enterprise' | 'government' | 'healthcare' | 'casino' | 'retail' | 'office';

export const governmentConfig = {
  segment: 'government' as Segment,
  hero: {
    title: 'Bienestar Digital Gobierno',
    subtitle:
      'Complimiento digital y bienestar público para gobiernos modernos. Plataforma flexible: gestión desde la nube o instalación en servidores gubernamentales según necesidades de seguridad.',
    ctaText: 'Solicitar Demo Gobierno',
    ctaLink: '/contact?type=government&plan=government-custom',
    gradient: GRADIENTS.enterprise.hero,
  },
  problem: {
    title: 'El Desafío Digital Gubernamental',
    subtitle:
      'Los gobiernos enfrentan crecientes desafíos de bienestar digital, compliance y seguridad en un mundo cada vez más conectado.',
    points: [
      {
        title: 'Soberanía de Datos',
        description:
          'Los gobiernos requieren que los datos ciudadanos permanezcan en territorio nacional. Las soluciones cloud tradicionales no cumplen estos requisitos.',
      },
      {
        title: 'Compliance Normativo',
        description:
          'Regulaciones estrictas requieren trazabilidad completa de operaciones y garantías de seguridad verificables.',
      },
      {
        title: 'Bienestar Público',
        description:
          'Sin monitoreo de bienestar digital, los gobiernos no pueden medir ni mejorar la salud digital de sus funcionarios y ciudadanos.',
      },
    ],
  },
  solution: {
    title: 'ByeBut: Bienestar Digital para Gobierno',
    subtitle:
      'Arquitectura on-prem con garantías de soberanía de datos y compliance normativo.',
    features: [
      {
        icon: '🏛️',
        title: 'On-Prem Native',
        description: 'Instalación en infraestructura gubernamental propia',
      },
      {
        icon: '🔒',
        title: 'Soberanía de Datos',
        description: 'Zero egress. Datos nunca salen de territorio nacional',
      },
      {
        icon: '📋',
        title: 'Audit Trail',
        description:
          'Registro inmutable de todas las operaciones para compliance',
      },
      {
        icon: '⚡',
        title: 'Criptografía Rust',
        description:
          'Ed25519 + SHA-256. Validación matemática de integridad',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Datos', fullLabel: 'En Tu País' },
    { shortLabel: 'Tus', fullLabel: 'Servidores, Tu Control' },
    { shortLabel: 'Traz', fullLabel: 'abilidad Completa' },
    { shortLabel: 'Comp', fullLabel: 'liance Garantizado' },
  ],
  roiCalculator: {
    inputs: {
      employees: {
        label: 'Número de funcionarios públicos',
        type: 'number',
        defaultValue: 100,
        min: 10,
        max: 10000,
      },
      efficiency: {
        label: 'Eficiencia actual (1-10)',
        type: 'number',
        defaultValue: 6,
        min: 1,
        max: 10,
      },
    },
    calculate: (values: Record<string, number>) => {
      const employees = values.employees || 100;
      const efficiency = values.efficiency || 6;
      const efficiencyGain = (10 - efficiency) * 0.15; // 15% mejora por punto
      const salaryPerEmployee = 40000; // Salario promedio
      const savings = employees * salaryPerEmployee * efficiencyGain;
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
        name: 'Plan Municipal',
        description: 'RFP process para municipios',
        price: 'Custom',
        features: [
          'Instalación on-prem',
          'Soberanía de datos garantizada',
          'Compliance normativo',
          'Soporte dedicado',
        ],
        ctaText: 'Iniciar RFP',
        ctaLink: '/contact?type=government&plan=municipal',
      },
      {
        name: 'Plan Estatal',
        description: 'RFP process para gobiernos estatales',
        price: 'Custom',
        popular: true,
        features: [
          'Todo en Municipal',
          'Multi-sitio deployment',
          'Consultoría de compliance',
          'SLA garantizado',
        ],
        ctaText: 'Iniciar RFP',
        ctaLink: '/contact?type=government&plan=state',
      },
      {
        name: 'Plan Federal',
        description: 'RFP process para gobiernos federales',
        price: 'Custom',
        features: [
          'Todo en Estatal',
          'Arquitectura federal',
          'Success manager dedicado',
          'Desarrollo personalizado',
        ],
        ctaText: 'Iniciar RFP',
        ctaLink: '/contact?type=government&plan=federal',
      },
    ],
  },
  architecture: {
    cloudFirst: false,
    onPrem: true,
  },
  ctaFinal: {
    title: '¿Listo para Transformar el Bienestar Digital de tu Gobierno?',
    subtitle:
      'Comienza el proceso RFP con nuestra plataforma de bienestar digital on-prem con garantías de soberanía de datos.',
    ctaText: 'Iniciar RFP',
    ctaLink: '/contact?type=government&plan=government-custom',
  },
};
