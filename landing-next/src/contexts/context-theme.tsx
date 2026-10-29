'use client';

/**
 * ContextTheme — Sistema de Contexto Universal ByeBut
 *
 * Provee copywriting dinámico, paletas de color y configuración de features
 * según el contexto de uso: corporativo, escuela, familia u otro.
 *
 * Contexto por defecto: CORPORATIVO (máximo social proof y credibilidad)
 */

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

// ── Types ─────────────────────────────────────────────────────────────────────

export type ContextType = 'corporate' | 'school' | 'family' | 'other';

export interface ContextOption {
  id: ContextType;
  label: string;
  description: string;
  icon: string;
  palette: ContextPalette;
}

export interface ContextPalette {
  primary: string;
  primaryDark: string;
  primaryLight: string;
  accent: string;
  gradient: string;
  gradientFrom: string;
  gradientTo: string;
}

export interface ContextTerminology {
  /** Nombre de la organización (empresa, escuela, familia...) */
  orgLabel: string;
  /** Miembro de la organización (colaborador, estudiante, integrante...) */
  memberLabel: string;
  /** Dispositivo (equipo, tablet, dispositivo...) */
  deviceLabel: string;
  /** Tipo de progreso (KPIs, aprendizaje, hábitos...) */
  progressLabel: string;
  /** Dashboard subtitle */
  dashboardSubtitle: string;
  /** Greeting context */
  greetingContext: string;
  /** Add member CTA */
  addMemberLabel: string;
  /** Main action button label */
  mainActionLabel: string;
  /** Progress section title */
  progressTitle: string;
  /** Team/org section title */
  teamTitle: string;
  /** Impact section title */
  impactTitle: string;
  /** Activity feed title */
  activityTitle: string;
  /** Gamification title */
  gamificationTitle: string;
  /** Points/XP label */
  pointsLabel: string;
  /** Streak label */
  streakLabel: string;
  /** Achievement label */
  achievementLabel: string;
  /** Leaderboard label (non-competitive) */
  leaderboardLabel: string;
}

export interface CO2ESGConfig {
  title: string;
  subtitle: string;
  metrics: string[];
  visibility: 'prominent' | 'educational' | 'soft' | 'adaptive';
  description: string;
}

export interface QuickActionsConfig {
  primary: {
    icon: string;
    title: string;
    description: string;
    variant: 'danger' | 'warning' | 'success' | 'normal';
  };
  secondary: {
    icon: string;
    title: string;
    description: string;
    variant: 'danger' | 'warning' | 'success' | 'normal';
  };
  tertiary: {
    icon: string;
    title: string;
    description: string;
    variant: 'danger' | 'warning' | 'success' | 'normal';
  };
}

export interface ContextConfig {
  type: ContextType;
  option: ContextOption;
  terminology: ContextTerminology;
  co2esg: CO2ESGConfig;
  features: {
    showFamily: boolean;
    showEnterprise: boolean;
    showSIS: boolean;
    showCO2: boolean;
    showESG: boolean;
    showGamification: boolean;
  };
  inspirationalPhrases: string[];
}

// ── Context Options ────────────────────────────────────────────────────────────

export const CONTEXT_OPTIONS: ContextOption[] = [
  {
    id: 'corporate',
    label: 'Empresa',
    description: 'Para equipos y organizaciones profesionales',
    icon: '🏢',
    palette: {
      primary: '#3B82F6',
      primaryDark: '#1D4ED8',
      primaryLight: '#93C5FD',
      accent: '#8B5CF6',
      gradient: 'linear-gradient(135deg, #1e40af, #7c3aed)',
      gradientFrom: '#1e40af',
      gradientTo: '#7c3aed',
    },
  },
  {
    id: 'school',
    label: 'Escuela',
    description: 'Para instituciones educativas y docentes',
    icon: '🎓',
    palette: {
      primary: '#10B981',
      primaryDark: '#059669',
      primaryLight: '#6EE7B7',
      accent: '#F59E0B',
      gradient: 'linear-gradient(135deg, #065f46, #d97706)',
      gradientFrom: '#065f46',
      gradientTo: '#d97706',
    },
  },
  {
    id: 'family',
    label: 'Familia',
    description: 'Para hogares y bienestar familiar',
    icon: '🏠',
    palette: {
      primary: '#F97316',
      primaryDark: '#EA580C',
      primaryLight: '#FED7AA',
      accent: '#EC4899',
      gradient: 'linear-gradient(135deg, #9a3412, #be185d)',
      gradientFrom: '#9a3412',
      gradientTo: '#be185d',
    },
  },
  {
    id: 'other',
    label: 'Otro',
    description: 'Para cualquier otro entorno o proyecto',
    icon: '✨',
    palette: {
      primary: '#8B5CF6',
      primaryDark: '#7C3AED',
      primaryLight: '#C4B5FD',
      accent: '#06B6D4',
      gradient: 'linear-gradient(135deg, #4c1d95, #164e63)',
      gradientFrom: '#4c1d95',
      gradientTo: '#164e63',
    },
  },
];

// ── Context Configurations ─────────────────────────────────────────────────────

const CONTEXT_CONFIGS: Record<ContextType, Omit<ContextConfig, 'option'>> = {
  corporate: {
    type: 'corporate',
    terminology: {
      orgLabel: 'empresa',
      memberLabel: 'colaborador',
      deviceLabel: 'equipo',
      progressLabel: 'KPIs de bienestar',
      dashboardSubtitle: 'Panel de bienestar corporativo',
      greetingContext: 'Tu espacio de productividad saludable',
      addMemberLabel: 'Agregar colaborador',
      mainActionLabel: 'Ver reportes del equipo',
      progressTitle: 'Tu progreso de bienestar',
      teamTitle: 'Bienestar del equipo',
      impactTitle: 'Impacto en tu organización',
      activityTitle: 'Tu camino hoy',
      gamificationTitle: 'Logros de productividad',
      pointsLabel: 'Puntos de bienestar',
      streakLabel: 'días de consistencia',
      achievementLabel: 'Logro profesional',
      leaderboardLabel: 'Inspiración del equipo',
    },
    co2esg: {
      title: 'Responsabilidad Ambiental Corporativa',
      subtitle: 'Tu huella de impacto empresarial',
      metrics: ['Huella de carbono', 'ESG Score', 'Sostenibilidad operativa'],
      visibility: 'prominent',
      description: 'Lidera con ejemplo. Mide y mejora el impacto ambiental de tu organización.',
    },
    features: {
      showFamily: false,
      showEnterprise: true,
      showSIS: false,
      showCO2: true,
      showESG: true,
      showGamification: true,
    },
    inspirationalPhrases: [
      'El bienestar del equipo es el mayor activo de tu empresa',
      'Equipos saludables crean resultados extraordinarios',
      'La productividad nace del bienestar genuino',
      'Cada hábito positivo construye una cultura mejor',
      'Liderar con bienestar es liderar hacia el futuro',
    ],
  },

  school: {
    type: 'school',
    terminology: {
      orgLabel: 'institución',
      memberLabel: 'estudiante',
      deviceLabel: 'dispositivo educativo',
      progressLabel: 'progreso de aprendizaje',
      dashboardSubtitle: 'Entorno de aprendizaje saludable',
      greetingContext: 'Tu espacio de aprendizaje consciente',
      addMemberLabel: 'Agregar estudiante',
      mainActionLabel: 'Ver progreso del grupo',
      progressTitle: 'Tu progreso de hábitos',
      teamTitle: 'Bienestar del grupo',
      impactTitle: 'Impacto en tu institución',
      activityTitle: 'Tu jornada hoy',
      gamificationTitle: 'Logros de aprendizaje',
      pointsLabel: 'Puntos de aprendizaje',
      streakLabel: 'días de práctica',
      achievementLabel: 'Logro educativo',
      leaderboardLabel: 'Inspiración del grupo',
    },
    co2esg: {
      title: 'Educación Ambiental',
      subtitle: 'Formando conciencia ecológica',
      metrics: ['Impacto ambiental escolar', 'Proyectos verdes activos', 'Ahorro energético'],
      visibility: 'educational',
      description: 'Enseña con el ejemplo. Forma generaciones con conciencia ambiental real.',
    },
    features: {
      showFamily: false,
      showEnterprise: false,
      showSIS: true,
      showCO2: true,
      showESG: true,
      showGamification: true,
    },
    inspirationalPhrases: [
      'Cada estudiante saludable aprende más y mejor',
      'El bienestar digital abre puertas al conocimiento',
      'Aprender con equilibrio es aprender de verdad',
      'Hábitos saludables hoy, líderes del mañana',
      'La educación más poderosa es la que cuida al ser completo',
    ],
  },

  family: {
    type: 'family',
    terminology: {
      orgLabel: 'familia',
      memberLabel: 'integrante',
      deviceLabel: 'dispositivo',
      progressLabel: 'bienestar familiar',
      dashboardSubtitle: 'Panel de bienestar familiar',
      greetingContext: 'Tu espacio de bienestar familiar',
      addMemberLabel: 'Agregar integrante',
      mainActionLabel: 'Ver actividad familiar',
      progressTitle: 'Progreso de hábitos',
      teamTitle: 'Bienestar de la familia',
      impactTitle: 'Impacto en tu familia',
      activityTitle: 'Tu día hoy',
      gamificationTitle: 'Logros familiares',
      pointsLabel: 'Puntos de bienestar',
      streakLabel: 'días de hábito',
      achievementLabel: 'Logro familiar',
      leaderboardLabel: 'Inspiración familiar',
    },
    co2esg: {
      title: 'Impacto Ambiental Familiar',
      subtitle: 'Tu huella como familia',
      metrics: ['Huella familiar', 'Hábitos sostenibles', 'Ahorro en el hogar'],
      visibility: 'soft',
      description: 'Pequeñas acciones familiares crean un gran impacto positivo en el planeta.',
    },
    features: {
      showFamily: true,
      showEnterprise: false,
      showSIS: false,
      showCO2: true,
      showESG: false,
      showGamification: true,
    },
    inspirationalPhrases: [
      'Una familia con hábitos saludables es una familia feliz',
      'El tiempo de calidad juntos es el mejor hábito',
      'Pequeños cambios diarios crean grandes familias',
      'Crecer juntos, un hábito a la vez',
      'El bienestar de cada uno fortalece a toda la familia',
    ],
  },

  other: {
    type: 'other',
    terminology: {
      orgLabel: 'organización',
      memberLabel: 'persona',
      deviceLabel: 'dispositivo',
      progressLabel: 'progreso personal',
      dashboardSubtitle: 'Tu espacio de bienestar',
      greetingContext: 'Tu camino hacia hábitos más saludables',
      addMemberLabel: 'Agregar persona',
      mainActionLabel: 'Ver mi progreso',
      progressTitle: 'Tu progreso de hábitos',
      teamTitle: 'Bienestar colectivo',
      impactTitle: 'Impacto en tu entorno',
      activityTitle: 'Tu camino hoy',
      gamificationTitle: 'Tus logros wellness',
      pointsLabel: 'Puntos wellness',
      streakLabel: 'días de constancia',
      achievementLabel: 'Logro personal',
      leaderboardLabel: 'Inspiración colectiva',
    },
    co2esg: {
      title: 'Sostenibilidad',
      subtitle: 'Tu impacto en el mundo',
      metrics: ['Impacto ambiental', 'Huella digital', 'Acciones sostenibles'],
      visibility: 'adaptive',
      description: 'Cada acción consciente suma. Conoce y mejora tu impacto en el entorno.',
    },
    features: {
      showFamily: false,
      showEnterprise: false,
      showSIS: false,
      showCO2: true,
      showESG: false,
      showGamification: true,
    },
    inspirationalPhrases: [
      'El mejor momento para un buen hábito es ahora',
      'Pequeños pasos constantes logran grandes cambios',
      'Tu bienestar importa, cuídalo cada día',
      'Un hábito saludable es el regalo que te das a ti mismo',
      'El bienestar digital es bienestar real',
    ],
  },
};

// ── Context ────────────────────────────────────────────────────────────────────

interface ContextThemeState {
  config: ContextConfig;
  setContext: (type: ContextType) => void;
  isFirstVisit: boolean;
  dismissFirstVisit: () => void;
}

const ContextThemeContext = createContext<ContextThemeState | null>(null);

const STORAGE_KEY = 'byebut-context-type';
const FIRST_VISIT_KEY = 'byebut-context-selected';

// ── Provider ──────────────────────────────────────────────────────────────────

export function ContextThemeProvider({ children }: { children: ReactNode }) {
  const [contextType, setContextType] = useState<ContextType>('corporate');
  const [isFirstVisit, setIsFirstVisit] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as ContextType | null;
    const hasSelected = localStorage.getItem(FIRST_VISIT_KEY);

    if (stored && CONTEXT_OPTIONS.find((o) => o.id === stored)) {
      setContextType(stored);
    }
    if (!hasSelected) {
      setIsFirstVisit(true);
    }
  }, []);

  const setContext = (type: ContextType) => {
    setContextType(type);
    localStorage.setItem(STORAGE_KEY, type);
  };

  const dismissFirstVisit = () => {
    setIsFirstVisit(false);
    localStorage.setItem(FIRST_VISIT_KEY, 'true');
  };

  const option = CONTEXT_OPTIONS.find((o) => o.id === contextType)!;
  const baseConfig = CONTEXT_CONFIGS[contextType];
  const config: ContextConfig = { ...baseConfig, option };

  return (
    <ContextThemeContext.Provider value={{ config, setContext, isFirstVisit, dismissFirstVisit }}>
      {children}
    </ContextThemeContext.Provider>
  );
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useContextTheme() {
  const ctx = useContext(ContextThemeContext);
  if (!ctx) {
    // Graceful fallback if used outside provider
    const option = CONTEXT_OPTIONS[0];
    const baseConfig = CONTEXT_CONFIGS['corporate'];
    return {
      config: { ...baseConfig, option } as ContextConfig,
      setContext: (_: ContextType) => {},
      isFirstVisit: false,
      dismissFirstVisit: () => {},
    };
  }
  return ctx;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Returns a random inspirational phrase for the active context */
export function useInspirationalPhrase(context: ContextConfig): string {
  const phrases = context.inspirationalPhrases;
  const index = Math.floor(Date.now() / (1000 * 60 * 30)) % phrases.length; // rotates every 30 min
  return phrases[index];
}
