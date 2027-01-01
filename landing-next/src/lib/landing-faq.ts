export interface LandingFaqItem {
  q: string;
  a: string;
  category?: string;
}

export interface LandingFaqGroup {
  category: string;
  faqs: LandingFaqItem[];
}

export const DEFAULT_LANDING_FAQS: LandingFaqItem[] = [
  {
    q: '¿Qué ofrece ByeBut?',
    category: 'Personal',
    a: 'Conectá aplicaciones, dispositivos y agentes mediante herramientas web, un agente para Windows y CLI. El alcance real depende de cada módulo y configuración; revisá las demos y la página de estado antes de decidir.',
  },
  {
    q: '¿ByeBut es gratis?',
    category: 'Planes y precios',
    a: 'Hay un plan Free de USD 0 y pruebas de 7 días en algunos planes pagos. Los precios, límites y condiciones vigentes están en la sección de precios.',
  },
  {
    q: '¿Dónde se procesan y almacenan mis datos?',
    category: 'Datos y privacidad',
    a: 'El registro de dispositivos usa cloud como valor predeterminado, pero no todas las funciones usan el mismo modo. Local evita heartbeats de telemetría; hybrid conserva una cola local que luego sincroniza. Revisá qué modos admite cada módulo y no asumas que no hay transferencias.',
  },
  {
    q: '¿Qué camino elijo?',
    category: 'Personal',
    a: 'Elegí según el uso: explorá las demos, consultá la propuesta para organizaciones o revisá la documentación para desarrolladores. La disponibilidad de cada herramienta se indica en su propia página.',
  },
  {
    q: '¿Cómo funcionan los referidos?',
    category: 'Planes y precios',
    a: 'Los beneficios y condiciones de referidos dependen del programa vigente y se muestran durante el registro cuando corresponda.',
  },
  {
    q: '¿Cómo cancelo una suscripción?',
    category: 'Planes y precios',
    a: 'Podés solicitar la cancelación desde tu cuenta. Antes de contratar, revisá las condiciones del plan para saber cuándo termina el acceso y cómo se procesa la renovación.',
  },
  {
    q: '¿Qué debo considerar antes de usar ByeBut en una organización?',
    category: 'Organizaciones',
    a: 'El alcance, la disponibilidad y el tratamiento de datos dependen del módulo. Revisá las condiciones y obtené las autorizaciones necesarias antes de registrar dispositivos de otras personas.',
  },
  {
    q: '¿Cómo integro ByeBut?',
    category: 'Developers',
    a: 'Consultá la documentación pública para verificar endpoints, límites, disponibilidad y flujo de datos antes de integrar.',
  },
];

function inferFaqCategory(question: string): string {
  const normalized = question.toLowerCase();
  if (/privacidad|dato|almacena|procesa/.test(normalized)) return 'Datos y privacidad';
  if (/organización|empresa|empleados|equipo/.test(normalized)) return 'Organizaciones';
  if (/api|cli|terminal|developer|integración/.test(normalized)) return 'Developers';
  if (/precio|plan|gratis|cancelar|referido/.test(normalized)) return 'Planes y precios';
  return 'Personal';
}

export function groupLandingFaqs(faqs: LandingFaqItem[]): LandingFaqGroup[] {
  const grouped = new Map<string, LandingFaqItem[]>();

  for (const faq of faqs) {
    const category = faq.category?.trim() || inferFaqCategory(faq.q);
    const items = grouped.get(category) ?? [];
    items.push(faq);
    grouped.set(category, items);
  }

  return Array.from(grouped, ([category, items]) => ({ category, faqs: items }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getLandingFaqs(content?: unknown): LandingFaqItem[] {
  if (!isRecord(content) || !Array.isArray(content.faqs)) return DEFAULT_LANDING_FAQS;

  const liveFaqs = content.faqs.flatMap((item): LandingFaqItem[] => {
    if (!isRecord(item) || typeof item.q !== 'string' || typeof item.a !== 'string') return [];
    const q = item.q.trim();
    const a = item.a.trim();
    const category = typeof item.category === 'string' ? item.category.trim() : '';
    return q && a ? [{ q, a, category: category || inferFaqCategory(q) }] : [];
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
