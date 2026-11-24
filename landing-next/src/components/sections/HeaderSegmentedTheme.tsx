'use client';

import { Header } from './Header';
import { type Segment } from '@/lib/segments';

// Constants
const DEFAULT_SEGMENT: Segment = 'families';

interface HeaderSegmentedThemeProps {
  segment?: Segment;
}

/**
 * HeaderSegmentedTheme: wrapper de compatibilidad.
 *
 * Antes aplicaba tema visual por segmento vía CSS vars. El header canónico
 * (`UnfoldingHeader`, vía `Header`) es ahora unificado en todo el sitio —
 * la navegación ya no cambia por segmento. Se conserva la prop `segment`
 * para no romper los call sites existentes.
 */
export function HeaderSegmentedTheme({ segment = DEFAULT_SEGMENT }: HeaderSegmentedThemeProps) {
  return <Header segment={segment} />;
}

export default HeaderSegmentedTheme;
