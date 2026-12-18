'use client';

import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';

interface ComplianceDisclaimerProps {
  /** Nombre de la vertical/panel para personalizar el texto. */
  vertical?: string;
  /** Texto adicional específico de la vertical (opcional). */
  note?: string;
}

/**
 * Disclaimer de cumplimiento para dashboards B2B (T3 — auditoría externa
 * 2026-12-17). Aclara que las métricas, predicciones y reportes de la
 * vertical son estimaciones de la plataforma y no constituyen asesoría
 * profesional, certificación oficial ni garantía de resultados. Enlaza
 * a los documentos legales reales del repo.
 */
export function ComplianceDisclaimer({ vertical, note }: ComplianceDisclaimerProps) {
  return (
    <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-slate-500">
      <ShieldCheck size={14} className="mt-0.5 shrink-0 text-slate-600" aria-hidden />
      <span>
        {vertical ? `${vertical}: l` : 'L'}as métricas, predicciones y reportes mostrados son
        estimaciones generadas por la plataforma y no constituyen asesoría profesional,
        certificación oficial ni garantía de resultados.
        {note ? ` ${note}` : ''}{' '}
        <Link href="/legal/risk-disclosure" className="text-sky-500 hover:underline">
          Riesgo y descargo
        </Link>
        {' · '}
        <Link href="/legal/terms-of-service" className="text-sky-500 hover:underline">
          Términos
        </Link>
        {' · '}
        <Link href="/legal/dpa" className="text-sky-500 hover:underline">
          DPA
        </Link>
      </span>
    </p>
  );
}
