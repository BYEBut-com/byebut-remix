"use client";

// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\HeaderSegmentedTheme.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import { Header } from "./Header";
import { COLORS } from "@/lib/design-constants";

// Type definitions
type Segment = 'families' | 'schools' | 'enterprise' | 'government' | 'healthcare' | 'casino' | 'retail' | 'office';

// Constants
const DEFAULT_SEGMENT: Segment = 'families';

interface HeaderSegmentedThemeProps {
  segment?: Segment;
}

/**
 * HeaderSegmentedTheme: Wrapper para aplicar tema visual según segmento
 * - Familias: Verde esmeralda (cálido, familiar)
 * - Escuelas: Púrpura (educativo, profesional)
 * - Empresas: Azul (corporativo, confiable)
 *
 * Inyecta CSS variables para que Header se adapte al segmento
 */
export function HeaderSegmentedTheme({ segment = DEFAULT_SEGMENT }: HeaderSegmentedThemeProps) {
  const colors = COLORS[segment];

  const headerStyles: React.CSSProperties = {
    '--segment-primary': colors.primary,
    '--segment-primary-light': colors.primaryLight,
    '--segment-text': colors.text,
    '--segment-button': colors.button,
  };

  return (
    <div style={headerStyles}>
      <style>{`
        :root[data-segment="${segment}"] {
          --segment-primary: ${colors.primary};
          --segment-button: ${colors.button};
        }
      `}</style>
      <Header segment={segment} />
    </div>
  );
}

export default HeaderSegmentedTheme;
