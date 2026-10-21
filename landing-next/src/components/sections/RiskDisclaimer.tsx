/**
 * Risk Disclaimer Component
 *
 * Muestra advertencias de riesgo sobre criptoactivos y tokens
 * Requisitos de cumplimiento regulatorio
 *
 * Task: Agregar disclaimers de riesgo en landing Next.js
 */

import { AlertTriangle } from 'lucide-react';

interface RiskDisclaimerProps {
  className?: string;
  compact?: boolean;
}

export function RiskDisclaimer({ className = '', compact = false }: RiskDisclaimerProps) {
  return (
    <div
      className={`${
        compact
          ? 'bg-amber-50 border-amber-200'
          : 'bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200'
      } border rounded-lg p-4 ${className}`}
      role="alert"
      aria-label="Advertencia de riesgo"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
        <div className="flex-1 space-y-2">
          <h4 className="font-semibold text-amber-900 text-sm uppercase tracking-wide">
            Advertencia de Riesgo Importante
          </h4>
          <ul className={`space-y-1.5 ${compact ? 'text-xs' : 'text-sm'} text-amber-800`}>
            <li className="flex items-start gap-2">
              <span className="text-amber-600 mt-1">•</span>
              <span>
                El trading de criptoactivos conlleva un alto riesgo de pérdida. Podría perder la totalidad
                de su inversión.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-amber-600 mt-1">•</span>
              <span>
                <strong className="text-amber-900">$BYE es un utility token</strong>, no un security
                ni un valor negociable.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-amber-600 mt-1">•</span>
              <span>
                No prometemos rendimientos ni ROI garantizados. El valor de $BYE puede volatilizarse
                significativamente.
              </span>
            </li>
          </ul>
          <div className="pt-2 border-t border-amber-200 mt-2">
            <a
              href="/terms"
              className="text-xs font-medium text-amber-700 hover:text-amber-900 underline underline-offset-2 transition-colors"
              target="_blank"
              rel="noopener noreferrer"
            >
              Leer Términos de Servicio →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
