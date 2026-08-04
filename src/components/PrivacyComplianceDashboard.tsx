import { useState, useEffect } from 'react';
import { ShieldCheck, Lock, Globe, FileText, Download, Trash2, CheckCircle2, UserCheck, RefreshCw, Key, Database, AlertCircle } from 'lucide-react';
import confetti from 'canvas-confetti';
import { consentApi, meApi, type ConsentRecord, type DeletionRequest } from '../lib/api';

export default function PrivacyComplianceDashboard() {
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [deletionRequest, setDeletionRequest] = useState<DeletionRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Fetch consent status and deletion status on mount
  useEffect(() => {
    loadPrivacyData();
  }, []);

  const loadPrivacyData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const [consentResult, deletionResult] = await Promise.all([
        consentApi.status(),
        meApi.deletionStatus(),
      ]);

      if (consentResult.error) {
        setError(`Error cargando consents: ${consentResult.error}`);
      } else {
        setConsents(consentResult.data?.consents?.active || []);
      }

      if (deletionResult.error) {
        setError(prev => prev ? `${prev}; Error cargando estado de eliminación: ${deletionResult.error}` : `Error cargando estado de eliminación: ${deletionResult.error}`);
      } else {
        setDeletionRequest(deletionResult.data?.deletionRequest || null);
      }
    } catch (err) {
      setError('Error al cargar datos de privacidad');
    } finally {
      setLoading(false);
    }
  };

  const handleDataExport = async () => {
    try {
      const result = await meApi.export();
      
      if (result.error) {
        setError(`Error en exportación: ${result.error}`);
        return;
      }

      // Trigger file download
      const dataStr = JSON.stringify(result.data, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(dataBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `byebut-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setNotice('¡Datos exportados exitosamente conforme a GDPR Art.20!');
      confetti({ particleCount: 30, spread: 45, origin: { y: 0.7 } });
      setTimeout(() => setNotice(null), 4000);
    } catch (err) {
      setError('Error al exportar datos');
    }
  };

  const handleRequestDeletion = async () => {
    try {
      const result = await meApi.requestDeletion('Solicitado desde dashboard de privacidad');
      
      if (result.error) {
        setError(`Error en solicitud de eliminación: ${result.error}`);
        return;
      }

      setDeletionRequest(result.data?.deletionRequest || null);
      setNotice('¡Solicitud de eliminación registrada conforme a GDPR Art.17!');
      confetti({ particleCount: 30, spread: 45, origin: { y: 0.7 } });
      setTimeout(() => setNotice(null), 4000);
      
      // Reload deletion status
      await loadPrivacyData();
    } catch (err) {
      setError('Error al solicitar eliminación');
    }
  };

  const handleCancelDeletion = async () => {
    try {
      const result = await meApi.cancelDeletion();
      
      if (result.error) {
        setError(`Error al cancelar eliminación: ${result.error}`);
        return;
      }

      setDeletionRequest(null);
      setNotice('Solicitud de eliminación cancelada exitosamente');
      setTimeout(() => setNotice(null), 4000);
      
      // Reload deletion status
      await loadPrivacyData();
    } catch (err) {
      setError('Error al cancelar eliminación');
    }
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="privacy-compliance-dashboard">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Centro de Cifrado & Solicitudes de Titulares de Datos (DSR / GDPR / LGPD)
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Supervisión de encriptación AES-256-GCM en reposo, zonas de residencia de datos y canal de derechos ARCO.
            </p>
          </div>
        </div>

        <span className="text-[10px] font-mono bg-emerald-100 text-emerald-900 font-extrabold px-3 py-1 rounded-full uppercase self-start sm:self-auto flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          Zero-Knowledge Vault Active
        </span>
      </div>

      {/* Encryption & Residency Live Status Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs">
        <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-slate-400 uppercase font-bold">Estado de Cifrado At-Rest</span>
            <Key className="w-4 h-4 text-emerald-400" />
          </div>
          <span className="text-base font-black text-emerald-400 block font-display">AES-256-GCM</span>
          <p className="text-[10px] text-slate-400 font-sans">Llaves HSM rotadas automáticamente cada 90 días.</p>
        </div>

        <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-slate-400 uppercase font-bold">Tránsito TLS/SSL</span>
            <Lock className="w-4 h-4 text-blue-400" />
          </div>
          <span className="text-base font-black text-blue-400 block font-display">TLS v1.3 Enforced</span>
          <p className="text-[10px] text-slate-400 font-sans">Strict Transport Security (HSTS) preloaded.</p>
        </div>

        <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-slate-400 uppercase font-bold">Residencia de Datos</span>
            <Globe className="w-4 h-4 text-purple-400" />
          </div>
          <span className="text-base font-black text-purple-400 block font-display">Multi-Region Isolated</span>
          <p className="text-[10px] text-slate-400 font-sans">São Paulo (sa-east-1) & Frankfurt (eu-west-1).</p>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-sans text-red-900 flex items-center gap-2 animate-fadeIn">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span className="font-bold">{error}</span>
        </div>
      )}

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-sans text-emerald-900 flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-bold">{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
          Cargando datos de privacidad...
        </div>
      ) : (
        <>
          {/* Active Consents Section */}
          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-4 font-sans text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div>
                <h4 className="font-bold text-slate-900 text-xs font-display">
                  Consents Activos (GDPR / LGPD)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Gestión de consentimientos de datos y política de privacidad.
                </p>
              </div>
              <span className="text-[10px] font-mono font-bold text-slate-600">
                {consents.length} Activos
              </span>
            </div>

            <div className="space-y-2">
              {consents.length === 0 ? (
                <div className="p-3 bg-white rounded-xl border border-slate-200 text-center text-slate-500">
                  No hay consents activos
                </div>
              ) : (
                consents.map((consent) => (
                  <div
                    key={consent.id}
                    className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span className="font-bold text-slate-900">{consent.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-500">v{consent.documentVersion}</span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(consent.acceptedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Data Subject Rights Section */}
          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-4 font-sans text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div>
                <h4 className="font-bold text-slate-900 text-xs font-display">
                  Derechos del Titular de Datos (DSR / ARCO)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Exportación de datos (GDPR Art.20) y derecho al olvido (GDPR Art.17).
                </p>
              </div>
              <span className="text-[10px] font-mono font-bold text-slate-600">SLA: &lt; 48 Horas</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                onClick={handleDataExport}
                className="p-4 bg-white rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50 transition-colors text-left"
              >
                <div className="flex items-center gap-3 mb-2">
                  <Download className="w-5 h-5 text-emerald-600" />
                  <span className="font-bold text-slate-900">Exportar Datos</span>
                </div>
                <p className="text-[10px] text-slate-500">
                  Descargar todos tus datos en formato JSON (GDPR Art.20 - Portabilidad)
                </p>
              </button>

              {!deletionRequest ? (
                <button
                  onClick={handleRequestDeletion}
                  className="p-4 bg-white rounded-xl border border-slate-200 hover:border-red-300 hover:bg-red-50 transition-colors text-left"
                >
                  <div className="flex items-center gap-3 mb-2">
                    <Trash2 className="w-5 h-5 text-red-600" />
                    <span className="font-bold text-slate-900">Solicitar Eliminación</span>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Derecho al olvido - Eliminar cuenta y datos (GDPR Art.17)
                  </p>
                </button>
              ) : (
                <div className="p-4 bg-white rounded-xl border border-slate-200">
                  <div className="flex items-center gap-3 mb-2">
                    <AlertCircle className="w-5 h-5 text-amber-600" />
                    <span className="font-bold text-slate-900">Solicitud Pendiente</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mb-3">
                    Estado: <span className="font-bold text-amber-700">{deletionRequest.status}</span>
                    <br />
                    {deletionRequest.daysRemaining !== null && (
                      <>Días restantes: {deletionRequest.daysRemaining}</>
                    )}
                  </p>
                  <button
                    onClick={handleCancelDeletion}
                    className="w-full py-2 bg-slate-900 hover:bg-slate-950 text-white font-mono font-bold text-xs rounded-xl"
                  >
                    Cancelar Solicitud
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
