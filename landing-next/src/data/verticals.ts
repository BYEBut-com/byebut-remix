/**
 * Catálogo estático de verticales para src/app/[vertical]/page.tsx.
 * Cada vertical define su arquetipo BSRE Scenes, prompt de imagen,
 * ruta local de asset y copy veraz alineado con ByeBut.
 */

import type { VerticalAccentKey } from '@/styles/theme';

export type BsreArchetype = 'space' | 'landscape' | 'city' | 'ocean' | 'ui' | 'poster' | 'abstract';

export interface VerticalDefinition {
  slug: VerticalAccentKey;
  title: string;
  tagline: string;
  description: string;
  heroArchetype: BsreArchetype;
  secondaryArchetype: BsreArchetype;
  heroImagePrompt: string;
  heroImage: string;
  heroImageAlt: string;
  features: Array<{
    title: string;
    description: string;
  }>;
  highlights: string[];
  ctaHref: string;
}

export const VERTICALS: Record<VerticalAccentKey, VerticalDefinition> = {
  carbon: {
    slug: 'carbon',
    title: 'ByeBut Carbon',
    tagline: 'Huella de carbono familiar y trazable',
    description:
      'Seguimiento de tiempo de pantalla, estimación de emisiones digitales y reportes PDF listos para revisar en familia o en equipo.',
    heroArchetype: 'landscape',
    secondaryArchetype: 'abstract',
    heroImagePrompt: 'carbon footprint forest green sustainable',
    heroImage: '/images/verticals/carbon-hero.png',
    heroImageAlt: 'Escena de bosque sustentable representando ByeBut Carbon',
    features: [
      {
        title: 'Screen time tracking',
        description: 'Monitoreo de uso por dispositivo con métricas claras y reglas configurables.',
      },
      {
        title: 'Carbon dashboard',
        description: 'Panel de emisiones estimadas por consumo digital con histórico comparable.',
      },
      {
        title: 'Reportes PDF',
        description: 'Exportación de resúmenes periódicos para compartir o archivar fácilmente.',
      },
    ],
    highlights: ['Sin imágenes externas', 'Panel unificado', 'Reportes descargables'],
    ctaHref: '/register?vertical=carbon',
  },
  esg: {
    slug: 'esg',
    title: 'ByeBut ESG',
    tagline: 'Reportes de sostenibilidad',
    description:
      'Centralizá métricas ambientales, sociales y de gobernanza en un dashboard estructurado para preparar auditorías y documentación interna.',
    heroArchetype: 'city',
    secondaryArchetype: 'ocean',
    heroImagePrompt: 'ESG green city skyscrapers solar panels',
    heroImage: '/images/verticals/esg-hero.png',
    heroImageAlt: 'Ciudad verde con edificios sostenibles representando ByeBut ESG',
    features: [
      {
        title: 'Métricas ESG',
        description: 'Indicadores organizados por eje ambiental, social y de gobernanza.',
      },
      {
        title: 'Certificaciones',
        description:
          'Registro de evidencia y trazabilidad documental para procesos de verificación.',
      },
      {
        title: 'Dashboard',
        description: 'Vista ejecutiva con evolución mensual y alertas de desvíos.',
      },
    ],
    highlights: ['Trazabilidad documental', 'Indicadores por eje', 'Exportación estructurada'],
    ctaHref: '/register?vertical=esg',
  },
  health: {
    slug: 'health',
    title: 'ByeBut Health',
    tagline: 'Gestión de salud familiar',
    description:
      'Organizá turnos médicos, historial de pacientes y seguimiento de telemedicina en una interfaz clara y pensada para el día a día.',
    heroArchetype: 'ui',
    secondaryArchetype: 'landscape',
    heroImagePrompt: 'healthcare dashboard medical clean',
    heroImage: '/images/verticals/health-hero.png',
    heroImageAlt: 'Interfaz limpia de salud representando ByeBut Health',
    features: [
      {
        title: 'Turnos médicos',
        description: 'Agenda centralizada con recordatorios para evitar ausencias y demoras.',
      },
      {
        title: 'Historial pacientes',
        description: 'Registros ordenados cronológicamente para consulta rápida en cada visita.',
      },
      {
        title: 'Telemedicina',
        description: 'Acceso integrado a seguimiento remoto y notas de consulta.',
      },
    ],
    highlights: ['Agenda familiar', 'Historial ordenado', 'Enfoque en privacidad'],
    ctaHref: '/register?vertical=health',
  },
  education: {
    slug: 'education',
    title: 'ByeBut Education',
    tagline: 'Gestión escolar',
    description:
      'Simplificá el seguimiento de calificaciones, asistencia y comunicación con familias desde una sola plataforma.',
    heroArchetype: 'city',
    secondaryArchetype: 'poster',
    heroImagePrompt: 'school classroom students learning',
    heroImage: '/images/verticals/education-hero.png',
    heroImageAlt: 'Escena educativa representando ByeBut Education',
    features: [
      {
        title: 'Calificaciones',
        description: 'Carga ágil de evaluaciones y seguimiento de progreso por materia.',
      },
      {
        title: 'Asistencia',
        description: 'Control diario por curso con historial y resúmenes por período.',
      },
      {
        title: 'Comunicación padres',
        description: 'Canal ordenado para avisos escolares, reuniones y seguimiento individual.',
      },
    ],
    highlights: ['Gestión por curso', 'Seguimiento continuo', 'Comunicación directa'],
    ctaHref: '/register?vertical=education',
  },
};

export const VERTICAL_LIST: VerticalDefinition[] = Object.values(VERTICALS);
export const VERTICAL_SLUGS: VerticalAccentKey[] = VERTICAL_LIST.map((v) => v.slug);

export function getVertical(slug: string): VerticalDefinition | undefined {
  return VERTICALS[slug as VerticalAccentKey];
}
