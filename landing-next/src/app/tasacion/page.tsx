import type { Metadata } from 'next';
import TasacionLanding from './TasacionLanding';

export const metadata: Metadata = {
  title: 'Motor de Tasación | Proyecciones y evaluación de dominio por API — ByeBut',
  description:
    'API B2B de proyección y evaluación de dominio con accuracy medido: predict one-shot por dominio con ensemble multi-método, evaluación de contexto de negocio y métricas de precisión auditables. Para fintech, energía, retail y operaciones.',
  keywords: [
    'motor de tasación API',
    'proyección de dominio API',
    'forecasting API B2B',
    'evaluación de inversiones API',
    'predicción de negocio API',
    'accuracy medido ML API',
  ],
  openGraph: {
    title: 'Motor de Tasación | Proyecciones con accuracy medido — ByeBut',
    description:
      'Proyecciones de dominio y evaluación de contexto de negocio por API key. Accuracy publicado y auditable, ensemble con aprendizaje por dimensión.',
    url: 'https://byebut.com/tasacion',
    type: 'website',
  },
  alternates: { canonical: 'https://byebut.com/tasacion' },
};

export const dynamic = 'force-dynamic';

const SOFTWARE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ByeBut Motor de Tasación',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web API',
  description:
    'API B2B de proyección y evaluación de dominio con accuracy medido. Predict one-shot por dominio, evaluación de contexto de negocio y métricas de precisión por dominio.',
  offers: {
    '@type': 'Offer',
    price: '200',
    priceCurrency: 'USD',
    description: 'Suscripción mensual — calls incluidas según plan',
  },
  url: 'https://byebut.com/tasacion',
};

const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: '¿Qué es el Motor de Tasación?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Una API REST que devuelve proyecciones y evaluaciones de dominio calculadas por un motor de predicción con aprendizaje por dimensión. Cada respuesta incluye la confianza y el accuracy histórico medido del dominio.',
      },
    },
    {
      '@type': 'Question',
      name: '¿El accuracy publicado es real?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Sí. GET /api/v1/tasacion/accuracy devuelve las métricas del learning engine sobre el historial real de predicciones ejecutadas vs outcomes observados, por dominio. Si un dominio no tiene datos suficientes, el accuracy lo refleja honestamente.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Hace forecast de series temporales?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'No hoy. /forecast evalúa un contexto de negocio completo (segmento, métricas de usuarios, revenue) y devuelve un lote de proyecciones de optimización. /predict evalúa un dominio con features numéricas y devuelve la fusión del ensemble por dimensión (impacto, costo, tiempo y dimensiones extra del dominio).',
      },
    },
    {
      '@type': 'Question',
      name: '¿Cómo se factura?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Por API key con quota mensual configurable. Las keys se emiten self-service desde la plataforma o el panel de organización. El uso se mide por clave en tiempo real.',
      },
    },
  ],
};

export default function TasacionPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(SOFTWARE_JSON_LD) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />
      <TasacionLanding />
    </>
  );
}
