/**
 * DownloadMyDataButton.tsx
 *
 * GDPR Art. 15 - Derecho de Acceso
 * Botón para descargar todos los datos del usuario en formato JSON
 */

import { useState } from 'react';
import { Download, Loader2, FileJson, ShieldCheck } from 'lucide-react';
import { meApi } from '../lib/api';

export default function DownloadMyDataButton() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleDownload = async () => {
    setIsLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const response = await meApi.export();

      if (response.error) {
        throw new Error(response.error);
      }

      // Convert data to JSON string
      const dataStr = JSON.stringify(response.data, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      // Create download link
      const link = document.createElement('a');
      link.href = url;
      link.download = `byebut-data-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al descargar tus datos');
    } finally {
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3">
        <div className="p-2 bg-emerald-100 rounded-lg">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
        </div>
        <div>
          <p className="font-semibold text-emerald-800 text-sm">¡Descarga completada!</p>
          <p className="text-xs text-emerald-600 mt-0.5">
            Tus datos han sido descargados en formato JSON
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-6">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-orange-50 rounded-xl shrink-0">
            <Download className="w-6 h-6 text-orange-600" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <h3 className="text-lg font-bold text-slate-900">Descargar Mis Datos</h3>
              <span className="px-2 py-0.5 bg-orange-100 text-orange-700 text-[10px] font-bold rounded uppercase tracking-wider">
                GDPR Art.15
              </span>
            </div>
            <p className="text-slate-600 text-sm mb-4">
              Tienes derecho a obtener una copia de todos tus datos personales en un formato estructurado, 
              comúnmente usado y legible por máquina (JSON).
            </p>
            
            <div className="bg-slate-50 rounded-lg p-3 mb-4 text-xs text-slate-600">
              <p className="font-semibold mb-1">Qué incluye esta descarga:</p>
              <ul className="space-y-1">
                <li className="flex items-center gap-2">
                  <ShieldCheck className="w-3 h-3 text-slate-400" />
                  <span>Perfil y información de cuenta</span>
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="w-3 h-3 text-slate-400" />
                  <span>Dispositivos registrados</span>
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="w-3 h-3 text-slate-400" />
                  <span>Consentimientos aceptados</span>
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="w-3 h-3 text-slate-400" />
                  <span>Historial de auditoría</span>
                </li>
              </ul>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2">
                <div className="w-1 h-1 bg-red-500 rounded-full" />
                <p className="text-xs text-red-600">{error}</p>
              </div>
            )}

            <button
              onClick={handleDownload}
              disabled={isLoading}
              className="flex items-center gap-2 px-4 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-semibold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-orange-500/20"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generando archivo...
                </>
              ) : (
                <>
                  <FileJson className="w-4 h-4" />
                  Descargar datos
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
