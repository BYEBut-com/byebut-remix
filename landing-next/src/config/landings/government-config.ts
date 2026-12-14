import { GRADIENTS } from '@/lib/design-constants';
import { PERFORMANCE_PRICING, formatPrice } from '@byebut/pricing';

const GOV = PERFORMANCE_PRICING.government;

type Segment =
  | 'families'
  | 'schools'
  | 'enterprise'
  | 'government'
  | 'healthcare'
  | 'casino'
  | 'retail'
  | 'office';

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
        title: 'Requisitos Normativos',
        description:
          'Regulaciones estrictas requieren trazabilidad de operaciones y controles de seguridad auditables.',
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
      'Arquitectura on-prem diseñada para entornos que requieren soberanía de datos y trazabilidad.',
    features: [
      {
        icon: '🏛️',
        title: 'On-Prem Native',
        description: 'Instalación en infraestructura gubernamental propia',
      },
      {
        icon: '🔒',
        title: 'Soberanía de Datos',
        description: 'Despliegue on-prem: los datos pueden permanecer en infraestructura propia',
      },
      {
        icon: '📋',
        title: 'Audit Trail',
        description: 'Registro inmutable de todas las operaciones para auditoría',
      },
      {
        icon: '⚡',
        title: 'Criptografía Rust',
        description: 'Ed25519 + SHA-256. Validación matemática de integridad',
      },
    ],
  },
  trustBenefits: [
    { shortLabel: 'Datos', fullLabel: 'En Tu País' },
    { shortLabel: 'Tus', fullLabel: 'Servidores, Tu Control' },
    { shortLabel: 'Traz', fullLabel: 'abilidad' },
    { shortLabel: 'Contro', fullLabel: 'les Configurables' },
  ],
  pricing: {
    tiers: [
      {
        name: 'Gestión Energética',
        description: 'Modelo pay-per-savings: pagás según CO₂ evitado y energía medida',
        price: formatPrice(GOV.monthlyBaseUSD, 'USD'),
        period: '/mes',
        features: [
          `Instalación única: ${formatPrice(GOV.setupFeeUSD, 'USD')}`,
          `+ ${formatPrice(GOV.perUnitUSD, 'USD')} por ton. de CO₂ evitada`,
          'Soberanía de datos: despliegue on-premise',
          'Registros auditables para organismos de control',
        ],
        ctaText: 'Iniciar RFP',
        ctaLink: '/contact?type=government&plan=base',
      },
      {
        name: 'Certificación ESG',
        description: 'Reporte de impacto verificable emitido por ByeBut',
        price: formatPrice(GOV.esgCertificationUSD ?? 0, 'USD'),
        period: 'única',
        features: [
          'Certificación de reducción de emisiones',
          'Reporte trazable para auditorías',
          'Acompañamiento en la medición',
        ],
        ctaText: 'Consultar',
        ctaLink: '/contact?type=government&plan=esg',
      },
      {
        name: 'Multi-sitio / Federal',
        description: 'Despliegues a escala nacional o condiciones a medida',
        price: 'A convenir',
        features: ['Despliegue multi-sitio', 'Arquitectura a medida', 'Acompañamiento dedicado'],
        ctaText: 'Contactar Ventas',
        ctaLink: '/contact?type=government&plan=custom',
      },
    ],
  },
  architecture: {
    cloudFirst: false,
    onPrem: false,
  },
  ctaFinal: {
    title: '¿Listo para Transformar el Bienestar Digital de tu Gobierno?',
    subtitle:
      'Comienza el proceso RFP con nuestra plataforma de bienestar digital on-prem con garantías de soberanía de datos.',
    ctaText: 'Iniciar RFP',
    ctaLink: '/contact?type=government&plan=government-custom',
  },
};
