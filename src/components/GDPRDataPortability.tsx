/**
 * GDPRDataPortability.tsx
 *
 * Real GDPR data portability and erasure UI connected to /api/me/*
 * - Data export (GDPR Art. 20)
 * - Deletion request (GDPR Art. 17)
 * - Deletion status check
 * - Cancel deletion
 *
 * This is NOT a mock - it connects to real backend endpoints.
 */

import { useState, useCallback } from 'react';
import {
  Download,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  FileJson,
  CalendarClock,
  XCircle,
  Eye,
  ShieldCheck,
  Clock,
  Database,
  ExternalLink,
  Info,
} from 'lucide-react';
import { meApi, type DeletionRequest } from '../lib/api';

export default function GDPRDataPortability() {
  // Export state
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastExport, setLastExport] = useState<string | null>(null);

  // Deletion state
  const [deletionRequest, setDeletionRequest] = useState<DeletionRequest | null>(null);
  const [loadingDeletionStatus, setLoadingDeletionStatus] = useState(false);
  const [requestingDeletion, setRequestingDeletion] = useState(false);
  const [cancellingDeletion, setCancellingDeletion] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deletionError, setDeletionError] = useState<string | null>(null);

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // ─── Data Export ──────────────────────────────────────────────────────────

  const handleExport = useCallback(async () => {
    setExporting(true);
    setExportError(null);
    try {
      const res = await meApi.export();
      if (res.error) {
        setExportError(res.error);
        showToast(`Error al exportar datos: ${res.error}`, 'error');
        return;
      }

      // Create downloadable JSON file
      const blob = new Blob([JSON.stringify(res.data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `byebut-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setLastExport(new Date().toISOString());
      showToast('✓ Datos exportados correctamente. Revisa tu carpeta de descargas.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error de conexión';
      setExportError(msg);
      showToast(`Error: ${msg}`, 'error');
    } finally {
      setExporting(false);
    }
  }, []);

  // ─── Deletion Status ──────────────────────────────────────────────────────

  const fetchDeletionStatus = useCallback(async () => {
    setLoadingDeletionStatus(true);
    try {
      const res = await meApi.deletionStatus();
      if (res.error) {
        console.error('[GDPR] Error fetching deletion status:', res.error);
        return;
      }
      setDeletionRequest(res.data?.deletionRequest || null);
    } catch (err) {
      console.error('[GDPR] Error fetching deletion status:', err);
    } finally {
      setLoadingDeletionStatus(false);
    }
  }, []);

  // Load deletion status on mount
  useState(() => {
    fetchDeletionStatus();
  });

  // ─── Request Deletion ────────────────────────────────────────────────────

  const handleRequestDeletion = useCallback(async () => {
    setRequestingDeletion(true);
    setDeletionError(null);
    try {
      const res = await meApi.requestDeletion(deleteReason || undefined);
      if (res.error) {
        if (res.error === 'REQUEST_EXISTS') {
          setDeletionError('Ya tienes una solicitud de eliminación pendiente.');
        } else {
          setDeletionError(res.error);
        }
        showToast(`Error: ${res.error}`, 'error');
        return;
      }
      setDeletionRequest(res.data!.deletionRequest);
      setShowConfirmDelete(false);
      showToast(
        '✓ Solicitud de eliminación registrada. Tienes 30 días para cancelarla.',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error de conexión';
      setDeletionError(msg);
      showToast(`Error: ${msg}`, 'error');
    } finally {
      setRequestingDeletion(false);
    }
  }, [deleteReason]);

  // ─── Cancel Deletion ─────────────────────────────────────────────────────

  const handleCancelDeletion = useCallback(async () => {
    if (
      !window.confirm(
        '¿Estás seguro de cancelar la solicitud de eliminación? Tu cuenta y datos se conservarán normalmente.'
      )
    ) {
      return;
    }

    setCancellingDeletion(true);
    try {
      const res = await meApi.cancelDeletion();
      if (res.error) {
        showToast(`Error al cancelar: ${res.error}`, 'error');
        return;
      }
      setDeletionRequest(null);
      showToast('✓ Solicitud de eliminación cancelada correctamente', 'success');
    } catch (err) {
      showToast('Error de conexión al cancelar', 'error');
    } finally {
      setCancellingDeletion(false);
    }
  }, []);

  const hasPendingRequest = deletionRequest && ['pending', 'processing'].includes(deletionRequest.status);

  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl border shadow-lg text-sm font-semibold max-w-sm ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-50 border border-blue-100 rounded-2xl text-blue-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Portabilidad y Eliminación de Datos
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Herramientas básicas de exportación y eliminación en desarrollo. Implementación parcial.
            </p>
          </div>
        </div>
      </div>

      {/* Development notice */}
      <div className="p-4 bg-amber-950/40 border border-amber-800/50 rounded-2xl flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-300 font-sans">
          <strong className="text-amber-200">Estado de Implementación:</strong> Estas herramientas proporcionan funcionalidad básica de exportación y eliminación de datos de cuenta. 
          La implementación completa de todos los derechos GDPR está en desarrollo. Los datos de actividad de menores no están incluidos en la exportación actual.
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* ── LEFT: Data Export ──────────────────────────────────────────── */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Download className="w-4 h-4 text-blue-500" />
            <h4 className="text-sm font-bold text-slate-800">Exportar mis datos (Art. 20 GDPR)</h4>
          </div>

          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <p className="text-xs text-slate-600 font-sans leading-relaxed">
              Obtén una copia de todos tus datos almacenados en ByeBut en formato JSON estructurado.
              Esto incluye:
            </p>

            <ul className="text-xs text-slate-500 space-y-1.5 font-sans">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                <span>Información del perfil y cuenta</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                <span>Dispositivos registrados</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                <span>Suscripción y datos de facturación</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                <span>Registro de consentimientos otorgados</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                <span>Auditoría de eventos de seguridad (últimos 500)</span>
              </li>
            </ul>

            <div className="pt-2">
              <button
                onClick={handleExport}
                disabled={exporting}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl transition-all disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
              >
                {exporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Exportando datos...
                  </>
                ) : (
                  <>
                    <FileJson className="w-4 h-4" />
                    Descargar mis datos (JSON)
                  </>
                )}
              </button>
            </div>

            {exportError && (
              <p className="text-xs text-red-500 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                {exportError}
              </p>
            )}

            {lastExport && (
              <p className="text-[10px] text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Última exportación: {new Date(lastExport).toLocaleString('es-ES')}
              </p>
            )}
          </div>

          {/* What we DON'T store notice */}
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
              <div className="text-[11px] text-amber-800 font-sans">
                <strong>Importante:</strong> Los datos de actividad de menores (historial de
                navegación, apps, mensajes, ubicación) permanecen en tus dispositivos locales y{' '}
                <strong>no están en nuestros servidores</strong>. No aparecen en esta exportación.
              </div>
            </div>
          </div>
        </div>

        {/* ── RIGHT: Deletion / Right to Erasure ──────────────────────────── */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Trash2 className="w-4 h-4 text-red-500" />
            <h4 className="text-sm font-bold text-slate-800">Derecho al Olvido (Art. 17 GDPR)</h4>
          </div>

          {/* Pending deletion request banner */}
          {hasPendingRequest && deletionRequest && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <h5 className="text-sm font-bold text-amber-800">
                    Solicitud de eliminación pendiente
                  </h5>
                  <p className="text-xs text-amber-700 mt-1">
                    Solicitaste la eliminación de tu cuenta el{' '}
                    {new Date(deletionRequest.requestedAt).toLocaleDateString('es-ES', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                    .
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 bg-white rounded-xl border border-amber-100">
                  <span className="text-[10px] text-slate-400 block">Estado</span>
                  <span className="font-bold text-amber-700 uppercase">
                    {deletionRequest.status === 'pending'
                      ? 'Pendiente'
                      : deletionRequest.status === 'processing'
                      ? 'En proceso'
                      : deletionRequest.status}
                  </span>
                </div>
                {deletionRequest.daysRemaining !== undefined && deletionRequest.daysRemaining !== null && (
                  <div className="p-2.5 bg-white rounded-xl border border-amber-100">
                    <span className="text-[10px] text-slate-400 block">Días restantes</span>
                    <span className="font-bold text-amber-700">{deletionRequest.daysRemaining} días</span>
                  </div>
                )}
                {deletionRequest.effectiveDeletionAt && (
                  <div className="p-2.5 bg-white rounded-xl border border-amber-100 col-span-2">
                    <span className="text-[10px] text-slate-400 block">
                      Eliminación efectiva programada
                    </span>
                    <span className="font-bold text-amber-700">
                      {new Date(deletionRequest.effectiveDeletionAt).toLocaleDateString('es-ES', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                )}
              </div>

              <button
                onClick={handleCancelDeletion}
                disabled={cancellingDeletion}
                className="w-full py-2.5 bg-white border-2 border-amber-300 text-amber-700 font-bold text-xs rounded-xl hover:bg-amber-50 transition-all disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
              >
                {cancellingDeletion ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Cancelando...
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" />
                    Cancelar solicitud de eliminación
                  </>
                )}
              </button>
            </div>
          )}

          {/* Deletion form (when no pending request) */}
          {!hasPendingRequest && (
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <p className="text-xs text-slate-600 font-sans leading-relaxed">
                Solicita la eliminación de tu cuenta y todos los datos asociados.
                <strong className="text-slate-800"> Período de gracia de 30 días</strong> durante
                el cual puedes cancelar la solicitud.
              </p>

              {!showConfirmDelete ? (
                <div className="space-y-3">
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl">
                    <p className="text-xs text-red-700 font-sans">
                      <strong>⚠️ Al solicitar eliminación:</strong>
                    </p>
                    <ul className="text-xs text-red-600 mt-1 space-y-1 font-sans">
                      <li>• Tu cuenta será desactivada</li>
                      <li>• Los datos locales en tus dispositivos no se verán afectados</li>
                      <li>• No podrás acceder al servicio durante el período de gracia</li>
                      <li>• Pasados 30 días, los datos se eliminarán permanentemente</li>
                    </ul>
                  </div>

                  <button
                    onClick={() => setShowConfirmDelete(true)}
                    className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    Solicitar eliminación de cuenta
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="text-xs text-slate-600 font-sans">
                    ¿Motivo de la eliminación? (opcional)
                  </label>
                  <textarea
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                    placeholder="Ayúdanos a mejorar indicando por qué te vas..."
                    className="w-full p-3 rounded-xl border border-slate-300 bg-white text-xs font-sans resize-none h-20"
                  />

                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowConfirmDelete(false)}
                      className="flex-1 py-2.5 bg-white border-2 border-slate-300 text-slate-700 font-bold text-xs rounded-xl hover:bg-slate-50 transition-all cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={handleRequestDeletion}
                      disabled={requestingDeletion}
                      className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl transition-all disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
                    >
                      {requestingDeletion ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Procesando...
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-3.5 h-3.5" />
                          Confirmar eliminación
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {deletionError && (
                <p className="text-xs text-red-500 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {deletionError}
                </p>
              )}
            </div>
          )}

          {/* Info: local data not affected */}
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl">
            <div className="flex items-start gap-2">
              <Database className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
              <div className="text-[11px] text-blue-800 font-sans">
                <strong>Datos locales no afectados:</strong> Los datos de actividad de menores
                almacenados en tus dispositivos locales no se eliminan. Si deseas eliminarlos,
                hazlo desde la configuración de la app en cada dispositivo.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Legal references */}
      <div className="pt-4 border-t border-slate-100">
        <div className="flex flex-wrap gap-4 text-[10px] text-slate-400 font-sans">
          <a
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 hover:text-orange-600 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            Términos y Condiciones
          </a>
          <a
            href="/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 hover:text-orange-600 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            Política de Privacidad
          </a>
          <a
            href="/retention"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 hover:text-orange-600 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            Política de Retención de Datos
          </a>
          <span className="text-slate-300">v1.0 | GDPR Art. 17 & 20</span>
        </div>
      </div>
    </div>
  );
}

