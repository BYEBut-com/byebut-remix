'use client';

/**
 * Header — wrapper de compatibilidad.
 *
 * El header canónico del sitio es `UnfoldingHeader`
 * (src/components/interactive/UnfoldingHeader.tsx), el mismo de la landing
 * principal. Este wrapper existe para no tocar las ~25 páginas que ya lo
 * importan y conserva el spacer `h-16` que el header fijo requiere.
 *
 * `segment` se acepta por compatibilidad de API pero ya no cambia el nav:
 * la navegación es unificada en todo el sitio.
 */

import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { type Segment } from '@/lib/segments';

interface HeaderProps {
  segment?: Segment;
}

export function Header(_props: HeaderProps) {
  return (
    <>
      <UnfoldingHeader />
      {/* Spacer para contenido bajo el header fijo */}
      <div className="h-16" aria-hidden="true" />
    </>
  );
}

export default Header;
