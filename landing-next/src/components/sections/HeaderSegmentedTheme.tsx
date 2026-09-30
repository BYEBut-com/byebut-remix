"use client";

import { Header } from "./Header";
import { COLORS } from "@/lib/design-system-v2";

// Type definitions
type Segment = 'families' | 'schools' | 'enterprise' | 'government' | 'healthcare' | 'casino' | 'retail' | 'office';

// Constants
const DEFAULT_SEGMENT: Segment = 'families';

interface HeaderSegmentedThemeProps {
  segment?: Segment;
}

/**
 * HeaderSegmentedTheme: Wrapper para aplicar tema visual según segmento
 * - Familias: Verde primario ByeBut (cálido, familiar)
 * - Escuelas: Azul (educativo, profesional)
 * - Empresas: Teal (corporativo, confiable)
 *
 * Inyecta CSS variables para que Header se adapte al segmento
 */
export function HeaderSegmentedTheme({ segment = DEFAULT_SEGMENT }: HeaderSegmentedThemeProps) {
  // Map segment to design-system colors
  const segmentColors = {
    families: {
      primary: COLORS.primary,        // Emerald-600 — bienestar, familia
      secondary: COLORS.accent,       // Teal
      cta: COLORS.cta,                // Orange
    },
    schools: {
      primary: COLORS.info,           // Blue-600 — educativo, profesional
      secondary: COLORS.accent,       // Teal
      cta: COLORS.cta,                // Orange
    },
    enterprise: {
      primary: COLORS.accent,         // Teal — corporativo, confiable
      secondary: COLORS.primary,      // Emerald-600
      cta: COLORS.cta,                // Orange
    },
    government: {
      primary: '#1e40af',             // Blue-800 — oficial, institucional (hardcodeado, no en COLORS)
      secondary: COLORS.accent,       // Teal
      cta: COLORS.cta,                // Orange
    },
    healthcare: {
      primary: COLORS.accent,         // Teal — médico, calmado
      secondary: COLORS.primary,      // Emerald-600
      cta: COLORS.cta,                // Orange
    },
    casino: {
      primary: COLORS.cta,            // Orange — energía, excitación
      secondary: COLORS.luxury,       // Gold
      cta: COLORS.cta,                // Orange
    },
    retail: {
      primary: '#dc2626',             // Red-600 — comercio, urgencia (hardcodeado, no en COLORS)
      secondary: COLORS.cta,          // Orange
      cta: COLORS.cta,                // Orange
    },
    office: {
      primary: COLORS.accent,         // Teal — productividad, eficiente
      secondary: COLORS.primary,      // Emerald-600
      cta: COLORS.cta,                // Orange
    },
  };

  const colors = segmentColors[segment];

  const headerStyles: React.CSSProperties = {
    '--segment-primary': colors.primary,
    '--segment-secondary': colors.secondary,
    '--segment-cta': colors.cta,
  } as React.CSSProperties;

  return (
    <div style={headerStyles}>
      <Header segment={segment} />
    </div>
  );
}

export default HeaderSegmentedTheme;
