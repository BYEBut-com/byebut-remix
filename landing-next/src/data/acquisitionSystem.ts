export type AcquisitionChannel = {
  id: string;
  channel: string;
  audience: string;
  primaryMessage: string;
  offer: string;
  cta: string;
  owner: string;
  metric: string;
};

export type FunnelStage = {
  stage: string;
  objective: string;
  action: string;
  metric: string;
};

export const acquisitionChannels: AcquisitionChannel[] = [
  {
    id: 'seo-content',
    channel: 'SEO + contenido editorial',
    audience: 'Padres con ansiedad digital y búsqueda activa',
    primaryMessage: 'Reducir la batalla por la pantalla sin convertir la educación en conflicto.',
    offer: 'Guías, análisis y recursos accionables',
    cta: 'Leer guía / suscribirse',
    owner: 'Marketing + editorial',
    metric: 'CTR orgánico > 8% / leads calificados',
  },
  {
    id: 'social-proof',
    channel: 'Redes sociales y comunidad',
    audience: 'Familias que buscan validación y relatos reales',
    primaryMessage: 'La disciplina digital no necesita vigilancia invasiva.',
    offer: 'Historias, demos cortas y casos de uso',
    cta: 'Ver caso / CTA a prueba',
    owner: 'Community + growth',
    metric: 'Engagement qualificado y referral rate',
  },
  {
    id: 'partnerships',
    channel: 'Partners y escuelas',
    audience: 'Escuelas, especialistas y comunidades de crianza',
    primaryMessage: 'La salud digital se aprende con estructura, no con miedo.',
    offer: 'Pilotos y programas acompañados',
    cta: 'Solicitar demo / piloto',
    owner: 'Sales + institutional',
    metric: 'Leads de alta intención y CAC inferior',
  },
  {
    id: 'referrals',
    channel: 'Referidos y comunidades',
    audience: 'Personas que ya tienen un problema resuelto',
    primaryMessage: 'No te hace falta “vigilar todo”, basta con buenos hábitos.',
    offer: 'Programa de referidos y acceso inicial',
    cta: 'Compartir + activar descuento',
    owner: 'Lifecycle + community',
    metric: 'Ratio de referencias y retención del primer mes',
  },
];

export const acquisitionFunnel: FunnelStage[] = [
  {
    stage: 'Top of funnel',
    objective: 'Atraer',
    action: 'Contenido útil y relatos claros sobre bienestar digital y crianza consciente.',
    metric: 'Visitantes y lectura de artículos',
  },
  {
    stage: 'Middle of funnel',
    objective: 'Calificar',
    action: 'Capturar email con material de valor y segmentar por necesidad real del usuario.',
    metric: 'Leads con intención + lista segmentada',
  },
  {
    stage: 'Bottom of funnel',
    objective: 'Convertir',
    action: 'CTA de prueba, demo o experiencia guiada con valor concreto en 7 días.',
    metric: 'Migración a trial y contratación',
  },
  {
    stage: 'Retention',
    objective: 'Sostener',
    action: 'Reportes, recordatorios y comunidad para no caer en la “batalla logada”.',
    metric: 'Retención y uso semanal sostenible',
  },
];

export const acquisitionPolicy = {
  leadStorage: 'localStorage para captura inmediata y fallback seguro cuando no hay CRM activo',
  crmMode: 'hybrid: CRM opcional + persistencia local + segmentación por fuente',
  messagePrinciple:
    'Cada canal comunica una promesa concreta y no promete “control total” sin contexto útil.',
  successRule:
    'Si no hay CRM activo, la conversión sigue existiendo y el lead queda disponible para follow-up posterior.',
};
