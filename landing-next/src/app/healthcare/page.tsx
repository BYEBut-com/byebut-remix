import type { Metadata } from 'next';
import VerticalLandingBySegment from '@/components/landings/VerticalLandingBySegment';

export const metadata: Metadata = {
  title: 'ByeBut Healthcare | Bienestar Digital en Salud + Staff Burnout',
  description:
    'Acceso anticipado — Bienestar digital en salud: propuesta de monitoreo y analytics para pacientes y staff. No constituye asesoría médica ni diagnóstico; en evaluación regulatoria.',
  keywords: [
    'bienestar salud',
    'burnout staff',
    'satisfacción paciente',
    'bienestar digital hospital',
    'recuperación paciente',
  ],
  openGraph: {
    title: 'ByeBut Healthcare | Bienestar Digital en Salud',
    description:
      'Bienestar digital en salud que mejora satisfacción de pacientes y reduce burnout del staff.',
    url: 'https://byebut.com/healthcare',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-healthcare.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Healthcare',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function HealthcarePage() {
  return <VerticalLandingBySegment landing="healthcare" />;
}
