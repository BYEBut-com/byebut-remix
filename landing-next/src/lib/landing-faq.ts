export interface LandingFaqItem {
  q: string;
  a: string;
}

export const DEFAULT_LANDING_FAQS: LandingFaqItem[] = [
  {
    q: '¿Qué gano con ByeBut?',
    a: 'Control de tu ecosistema digital y ahorro medible: límites y automatización que reducen consumo, herramientas que procesan datos en tu dispositivo, y planes que muestran qué te devuelven. Las cifras concretas dependen del módulo y de tu configuración.',
  },
  {
    q: '¿ByeBut es gratis?',
    a: 'Sí: hay un plan gratuito sin tarjeta y pruebas de 7 días en los planes pagos. Los precios vigentes están en la sección de precios de esta página.',
  },
  {
    q: '¿Mis datos quedan en servidores de ByeBut?',
    a: 'Depende de la función. La IA corre en tu dispositivo y el cifrado es local-first, pero algunas funciones de cuenta pueden sincronizar datos con servicios remotos según el módulo y la configuración. No afirmamos que toda la información permanezca en tu dispositivo. Consultá la Política de Privacidad y las condiciones de cada función.',
  },
  {
    q: '¿Qué camino elijo?',
    a: 'El mismo motor sirve para tu casa, tu equipo o para construir: día a día (registro gratis), empresas (ver /enterprise) y developers (ver /developers). Las herramientas web, el agente de dispositivo y la CLI están disponibles según el módulo.',
  },
  {
    q: '¿Cómo funcionan los referidos?',
    a: 'Si empezás el registro desde un enlace de referido, el código puede asociarse a tu cuenta. Los beneficios y condiciones dependen del programa vigente y se muestran en tu cuenta.',
  },
  {
    q: '¿Puedo cancelar cuando quiera?',
    a: 'Los cambios y cancelaciones dependen del plan y de las condiciones de compra vigentes. Revisá los términos del plan o contactanos antes de contratar.',
  },
  {
    q: '¿Qué pasa con los dispositivos de chicos o empleados?',
    a: 'Las funciones disponibles dependen del módulo y la configuración. Antes de registrar el dispositivo de otra persona, revisá la información del producto y obtené las autorizaciones que correspondan.',
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getLandingFaqs(content?: unknown): LandingFaqItem[] {
  if (!isRecord(content) || !Array.isArray(content.faqs)) return DEFAULT_LANDING_FAQS;

  const liveFaqs = content.faqs.flatMap((item): LandingFaqItem[] => {
    if (!isRecord(item) || typeof item.q !== 'string' || typeof item.a !== 'string') return [];
    const q = item.q.trim();
    const a = item.a.trim();
    return q && a ? [{ q, a }] : [];
  });

  return liveFaqs.length ? liveFaqs : DEFAULT_LANDING_FAQS;
}

export function createLandingFaqSchema(faqs: LandingFaqItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: a,
      },
    })),
  };
}
