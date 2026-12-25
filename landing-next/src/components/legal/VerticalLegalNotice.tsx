import Link from 'next/link';
import { legalGateStatus } from '@/lib/legal-gate-status';

interface VerticalLegalNoticeProps {
  /** Id de vertical del legal gate o segmento/ruta pública (se normaliza). */
  vertical?: string | null;
}

/**
 * Aviso de "acceso anticipado" para verticales con status `pending` en
 * .harness/legal-gate.json (ver docs/LEGAL_GATE.md). No renderiza nada
 * para verticales publicables (partial/covered/exempt).
 *
 * Baja el claim público: la página puede existir y funcionar, pero no se
 * vende como producto terminado mientras falte evaluación legal.
 */
export function VerticalLegalNotice({ vertical }: VerticalLegalNoticeProps) {
  if (legalGateStatus(vertical) !== 'pending') return null;

  return (
    <div
      role="note"
      className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-center text-xs leading-relaxed text-amber-200/90"
    >
      <strong className="font-semibold text-amber-200">Acceso anticipado.</strong> Esta vertical
      está en evaluación regulatoria: las funcionalidades pueden cambiar y la información mostrada
      no constituye asesoría profesional ni garantía de resultados.{' '}
      <Link href="/legal/risk-disclosure" className="underline hover:text-amber-100">
        Ver descargo de riesgo
      </Link>
    </div>
  );
}
