export type SegmentCta = {
  segment: 'families' | 'schools' | 'enterprise';
  audience: string;
  primaryCta: string;
  primaryHref: string;
  secondaryCta: string;
  secondaryHref: string;
  message: string;
};

export type NurtureStep = {
  step: string;
  objective: string;
  trigger: string;
  content: string;
  cta: string;
};

export type CommercialMetric = {
  metric: string;
  formula: string;
  target: string;
  whyItMatters: string;
};

export const segmentCtas: SegmentCta[] = [
  {
    segment: 'families',
    audience: 'Padres con conflicto por tiempo de pantalla',
    primaryCta: 'Probar 7 días gratis',
    primaryHref: '/signup?plan=trial-7',
    secondaryCta: 'Ver guía familiar',
    secondaryHref: '/families',
    message: 'Reducir la batalla por la pantalla y sostener hábitos sin vigilancia invasiva.',
  },
  {
    segment: 'schools',
    audience: 'Escuelas y docentes con foco en bienestar y foco',
    primaryCta: 'Solicitar piloto',
    primaryHref: '/schools',
    secondaryCta: 'Ver cómo funciona',
    secondaryHref: '/schools',
    message: 'Estructurar bienestar digital con reglas claras y métricas de uso académico.',
  },
  {
    segment: 'enterprise',
    audience: 'Equipos con salud digital, productividad y ESG',
    primaryCta: 'Solicitar demo',
    primaryHref: '/enterprise',
    secondaryCta: 'Hablar con ventas',
    secondaryHref: '/contact',
    message: 'Mejorar foco, descanso y productividad con indicadores directos de bienestar.',
  },
];

export const nurtureSequence: NurtureStep[] = [
  {
    step: 'Email 1',
    objective: 'Apertura y contexto',
    trigger: 'Capture del lead',
    content:
      'Explicar el problema real del tiempo de pantalla y la diferencia entre vigilancia y estructura.',
    cta: 'Leer guía de hábitos',
  },
  {
    step: 'Email 2',
    objective: 'Calificar intención',
    trigger: 'Lead activo + apertura > 40%',
    content: 'Presentar casos de uso por segmento y mostrar qué cambia en una semana.',
    cta: 'Ver caso de uso',
  },
  {
    step: 'Email 3',
    objective: 'Activación',
    trigger: 'Lead sin activar trial',
    content: 'Ofrecer prueba acotada con beneficio específico y pasos de setup de 5 minutos.',
    cta: 'Activar prueba',
  },
  {
    step: 'Email 4',
    objective: 'Retención',
    trigger: 'Trial activado',
    content: 'Dar reportes de uso, próximos hábitos y recordatorios de sostenibilidad del cambio.',
    cta: 'Ver dashboard',
  },
];

export const commercialMetrics: CommercialMetric[] = [
  {
    metric: 'CAC',
    formula: 'Gasto de adquisición / leads calificados',
    target: '< $35 por lead calificado',
    whyItMatters: 'Si sube, hay que ajustar el canal o el mensaje.',
  },
  {
    metric: 'Activación',
    formula: 'Usuarios que configuran el primer límite / total de leads',
    target: '> 55% en 7 días',
    whyItMatters: 'La activación demuestra que el valor se entiende y se usa.',
  },
  {
    metric: 'Retención',
    formula: 'Usuarios activos semanales / usuarios activados',
    target: '> 70% al segundo mes',
    whyItMatters: 'El producto sostiene el cambio, no solo genera registro.',
  },
];

export const commercialExecutionPolicy = {
  segmentPriority: 'families first, then schools, then enterprise for early acquisition.',
  crmPolicy:
    'Track source, segment and CTA outcome. If CRM is off, keep local lead and mark as pending retention.',
  nurturePolicy: 'Nurture by intent and activation, not by volume alone.',
};
