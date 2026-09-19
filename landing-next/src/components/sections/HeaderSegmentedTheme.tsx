"use client";

import { Header } from "./Header";
import { COLORS } from "@/lib/design-constants";

type Segment = 'families' | 'schools' | 'enterprise' | 'government' | 'healthcare' | 'casino' | 'retail' | 'office';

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
export function HeaderSegmentedTheme({ segment = 'families' }: HeaderSegmentedThemeProps) {
  const colors = COLORS[segment];
  
  // Aplicar variables CSS inline para este segmento
  const headerStyles = {
    '--segment-primary': colors.primary,
    '--segment-primary-light': colors.primaryLight,
    '--segment-text': colors.text,
    '--segment-button': colors.button,
  } as React.CSSProperties;

  return (
    <div style={headerStyles}>
      <style>{`
        /* Estilos contextuales por segmento */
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
