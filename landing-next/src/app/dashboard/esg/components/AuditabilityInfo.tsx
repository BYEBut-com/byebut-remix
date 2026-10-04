import { Info } from 'lucide-react';

interface AuditabilityInfoProps {
  reportHash?: string;
  generatedAt?: string;
}

export default function AuditabilityInfo({ reportHash, generatedAt }: AuditabilityInfoProps) {
  const formattedDate = generatedAt
    ? new Date(generatedAt).toLocaleString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
      <div className="flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-blue-900">
            Verificación de auditoría ESG
          </h3>
          <p className="text-sm text-blue-800">
            El Merkle Root es un hash SHA-256 que permite verificar de forma independiente
            que los datos de CO₂ no fueron alterados. Cualquier tercero puede recalcular el
            hash a partir de los eventos originales y compararlo con este valor.
          </p>
          <ul className="text-xs text-blue-700 space-y-1 mt-2">
            <li>✓ Estándar GRI 305 (emisiones de gases de efecto invernadero)</li>
            <li>✓ Alineado con SASB TC-SI (datos de seguridad TI)</li>
            <li>✓ Compatible con marco TCFD para riesgos climáticos</li>
            <li>✓ Sellado con Merkle proof auditable (ISO 14064)</li>
          </ul>
          {(formattedDate || reportHash) && (
            <div className="pt-2 border-t border-blue-200 text-xs text-blue-600 space-y-0.5">
              {formattedDate && <p>Generado: {formattedDate}</p>}
              {reportHash && (
                <p>
                  Report hash:{' '}
                  <code className="font-mono">{reportHash.slice(0, 20)}…</code>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
