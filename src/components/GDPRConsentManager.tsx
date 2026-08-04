/**
 * GDPRConsentManager.tsx
 *
 * Real GDPR consent management UI connected to /api/consent/*
 * Replaces the demo/mock PrivacyComplianceDashboard with real functionality.
 *
 * Features:
 * - View active consents (with version, timestamp)
 * - Accept/re-accept consents (versioned)
 * - Revoke consents
 * - Parental consent flow
 * - Honest labeling (no mock data)
 */

import { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  FileText,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  History,
  UserCheck,
  Lock,
} from 'lucide-react';
import { consentApi, type ConsentStatusResponse, type ConsentRecord } from '../lib/api';

const CONSENT_TYPE_LABELS: Record<string, string> = {
  privacy_policy: 'Política de Privacidad',
  terms_of_service: 'Términos y Condiciones',
  parental_consent: 'Consentimiento Parental',
  data_sharing: 'Compromiso de Datos Anónimos',
  marketing_emails: 'Correos de Marketing',
};

const CONSENT_TYPE_DESCRIPTIONS: Record<string, string> = {
  privacy_policy: 'Cómo recopilamos, usamos y protegemos tus datos personales.',
  terms_of_service: 'Condiciones de uso de la plataforma ByeBut.',
  parental_consent: 'Autorización como padre/madre/tutor para que un menor use ByeBut.',
  data_sharing: 'Permiso para compartir métricas anónimas agregadas con fines de investigación.',
  marketing_emails: 'Recibir comunicaciones sobre novedades, funciones y ofertas.',
};

const CONSENT_LEGAL_BASIS: Record<string, string> = {
  privacy_policy: 'GDPR Art. 13 - Información',
  terms_of_service: 'GDPR Art. 6(1)(b) - Contrato',
  parental_consent: 'GDPR Art. 8 - Consentimiento parental',
  data_sharing: 'GDPR Art. 6(1)(a) - Consentimiento',
  marketing_emails: 'GDPR Art. 6(1)(a) - Consentimiento',
};

export default function GDPRConsentManager() {
  const [consentData, setConsentData] = useState<ConsentStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [expandedType, setExpandedType] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchConsents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await consentApi.status();
      if (res.error) {
        setError(res.error);
        return;
      }
      setConsentData(res.data as unknown as ConsentStatusResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar consentimientos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConsents();
  }, [fetchConsents]);

  const handleAccept = async (consentType: string, documentVersion: string) => {
    setActionLoading(`accept-${consentType}`);
    try {
      const res = await consentApi.accept(consentType, documentVersion);
      if (res.error) {
        showToast(`Error: ${res.error}`, 'error');
        return;
      }
      showToast(
        `✓ ${CONSENT_TYPE_LABELS[consentType] || consentType} aceptado correctamente`,
        'success'
      );
      await fetchConsents();
    } catch (err) {
      showToast('Error de conexión al aceptar consentimiento', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevoke = async (consentType: string) => {
    if (
      !window.confirm(
        `¿Estás seguro de revocar "${CONSENT_TYPE_LABELS[consentType] || consentType}"?\n\nEsto puede afectar el funcionamiento de algunas funciones.`
      )
    ) {
      return;
    }

    setActionLoading(`revoke-${consentType}`);
    try {
      const res = await consentApi.revoke(consentType);
      if (res.error) {
        showToast(`Error: ${res.error}`, 'error');
        return;
      }
      showToast(
        `✗ ${CONSENT_TYPE_LABELS[consentType] || consentType} revocado`,
        'success'
      );
      await fetchConsents();
    } catch (err) {
      showToast('Error de conexión al revocar consentimiento', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const activeConsents = consentData?.consents?.active || [];
  const historyConsents = consentData?.consents?.history || [];
  const allAccepted = consentData?.consents?.summary?.allAccepted || false;
  const allConsentTypes = Object.keys(CONSENT_TYPE_LABELS);

  // Determine which types are active
  const activeTypeSet = new Set(activeConsents.map((c) => c.consentType));
  const missingTypes = allConsentTypes.filter((t) => !activeTypeSet.has(t));

  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left">
      {/* Toast notification */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl border shadow-lg text-sm font-semibold max-w-sm ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Centro de Consentimiento GDPR
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Gestión de consentimientos en desarrollo. Implementación parcial.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {allAccepted ? (
            <span className="text-[10px] font-mono bg-emerald-100 text-emerald-900 font-extrabold px-3 py-1 rounded-full uppercase flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              Todos aceptados
            </span>
          ) : (
            <span className="text-[10px] font-mono bg-amber-100 text-amber-900 font-extrabold px-3 py-1 rounded-full uppercase flex items-center gap-1">
              <AlertTriangle className="w-3 h-3 text-amber-600" />
              {missingTypes.length} pendientes
            </span>
          )}
          <button
            onClick={fetchConsents}
            className="p-2 rounded-lg hover:bg-slate-100 transition-colors"
            title="Refrescar estado"
          >
            <RefreshCw className={`w-4 h-4 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Status badge */}
      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center gap-3">
        <Lock className="w-5 h-5 text-slate-500 shrink-0" />
        <p className="text-xs text-slate-600 font-sans">
          <strong>Registro de consentimientos:</strong> Cada aceptación queda registrada con fecha,
          versión del documento, dirección IP y agente de usuario. Puedes revocar en cualquier momento.
        </p>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center py-12 text-slate-400 gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
          <span className="text-sm">Cargando estado de consentimientos...</span>
        </div>
      )}

      {/* Error state */}
      {error && !loading && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center space-y-3">
          <XCircle className="w-10 h-10 text-red-400 mx-auto" />
          <div>
            <p className="text-sm font-bold text-red-800">Error al cargar consentimientos</p>
            <p className="text-xs text-red-600 mt-1">{error}</p>
          </div>
          <button
            onClick={fetchConsents}
            className="px-4 py-2 bg-red-600 text-white text-xs font-bold rounded-xl hover:bg-red-700 transition-colors"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Consent list */}
      {!loading && !error && (
        <div className="space-y-3">
          {allConsentTypes.map((consentType) => {
            const activeConsent = activeConsents.find((c) => c.consentType === consentType);
            const historyForType = historyConsents.filter((c) => c.consentType === consentType);
            const isActive = !!activeConsent;
            const isExpanded = expandedType === consentType;

            return (
              <div
                key={consentType}
                className={`border rounded-2xl overflow-hidden transition-all ${
                  isActive ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200 bg-white'
                }`}
              >
                {/* Consent type header */}
                <div className="p-4 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div
                      className={`p-2 rounded-xl shrink-0 ${
                        isActive ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-bold text-slate-900">
                          {CONSENT_TYPE_LABELS[consentType] || consentType}
                        </h4>
                        {isActive && (
                          <span className="text-[10px] font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                            Activo
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {CONSENT_TYPE_DESCRIPTIONS[consentType] || ''}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono mt-1">
                        {CONSENT_LEGAL_BASIS[consentType] || ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isActive ? (
                      <button
                        onClick={() => handleRevoke(consentType)}
                        disabled={actionLoading === `revoke-${consentType}`}
                        className="px-3 py-1.5 text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl hover:bg-red-100 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {actionLoading === `revoke-${consentType}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          'Revocar'
                        )}
                      </button>
                    ) : (
                      <button
                        onClick={() => handleAccept(consentType, '1.0')}
                        disabled={actionLoading === `accept-${consentType}`}
                        className="px-3 py-1.5 text-xs font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {actionLoading === `accept-${consentType}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          'Aceptar'
                        )}
                      </button>
                    )}

                    {(historyForType.length > 0 || activeConsent) && (
                      <button
                        onClick={() => setExpandedType(isExpanded ? null : consentType)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 transition-colors"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded details */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-0 border-t border-slate-200 mt-0">
                    {/* Active consent details */}
                    {activeConsent && (
                      <div className="mt-3 p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                        <h5 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          Consentimiento activo
                        </h5>
                        <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                          <div>
                            <span className="text-[10px] text-slate-400 block">Versión</span>
                            <span className="font-mono font-bold">{activeConsent.documentVersion}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">Aceptado el</span>
                            <span className="font-mono font-bold">
                              {new Date(activeConsent.acceptedAt).toLocaleDateString('es-ES', {
                                year: 'numeric',
                                month: 'long',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* History */}
                    {historyForType.length > 0 && (
                      <div className="mt-3">
                        <h5 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-2">
                          <History className="w-3.5 h-3.5 text-slate-400" />
                          Historial ({historyForType.length} registros)
                        </h5>
                        <div className="space-y-1.5">
                          {historyForType.map((h) => (
                            <div
                              key={h.id}
                              className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] text-slate-400 font-mono">
                                  v{h.documentVersion}
                                </span>
                                <span className="text-slate-500">
                                  {new Date(h.acceptedAt).toLocaleDateString('es-ES', {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                  })}
                                </span>
                              </div>
                              <span className="text-[10px] text-red-500 font-bold">
                                Revocado{' '}
                                {h.revokedAt
                                  ? new Date(h.revokedAt).toLocaleDateString('es-ES', {
                                      year: 'numeric',
                                      month: 'short',
                                      day: 'numeric',
                                    })
                                  : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Summary footer */}
      {!loading && !error && consentData && (
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            <strong>{activeConsents.length}</strong> de <strong>{allConsentTypes.length}</strong>{' '}
            consentimientos activos
          </span>
          <a
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="text-orange-600 hover:text-orange-700 font-bold flex items-center gap-1"
          >
            Ver documentos legales <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );
}

