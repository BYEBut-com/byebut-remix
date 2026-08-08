/**
 * PaymentConsentGate.tsx
 *
 * Gate de consentimiento obligatorio antes de procesar pagos.
 * Verifica que el usuario haya aceptado la versión actual de términos y privacidad.
 * Si no, fuerza el proceso de consentimiento antes de permitir el pago.
 */

import { useState, useEffect } from 'react';
import { ShieldCheck, AlertTriangle, X, Check, FileText, Lock, ExternalLink, Loader2 } from 'lucide-react';
import { consentApi, type ConsentRecord } from '../../lib/api';

const CURRENT_TERMS_VERSION = '1.0';
const CURRENT_PRIVACY_VERSION = '1.1';

interface PaymentConsentGateProps {
  onProceed: () => void;
  onCancel: () => void;
  isProcessing?: boolean;
}

export default function PaymentConsentGate({
  onProceed,
  onCancel,
  isProcessing = false
}: PaymentConsentGateProps) {
  const [consentStatus, setConsentStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    checkConsentStatus();
  }, []);

  const checkConsentStatus = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const res = await consentApi.status();
      if (res.error) {
        setError(res.error);
        return;
      }
      
      setConsentStatus(res.data);
    } catch (err) {
      setError('Error al verificar estado de consentimientos');
    } finally {
      setLoading(false);
    }
  };

  const hasAcceptedCurrentTerms = (): boolean => {
    if (!consentStatus?.consents?.active) return false;
    
    const termsConsent = consentStatus.consents.active.find(
      (c: ConsentRecord) => c.consentType === 'terms_of_service'
    );
    
    return termsConsent?.documentVersion === CURRENT_TERMS_VERSION;
  };

  const hasAcceptedCurrentPrivacy = (): boolean => {
    if (!consentStatus?.consents?.active) return false;
    
    const privacyConsent = consentStatus.consents.active.find(
      (c: ConsentRecord) => c.consentType === 'privacy_policy'
    );
    
    return privacyConsent?.documentVersion === CURRENT_PRIVACY_VERSION;
  };

  const canProceed = (): boolean => {
    return hasAcceptedCurrentTerms() && hasAcceptedCurrentPrivacy();
  };

  const handleAcceptConsents = async () => {
    setAccepting(true);
    setError(null);
    
    try {
      // Collect metadata for verifiable consent
      const metadata = {
        context: 'payment_checkout',
        timestamp: new Date().toISOString(),
        userAgent: navigator.userAgent,
        // IP will be captured by backend
      };

      // Accept terms if needed
      if (!hasAcceptedCurrentTerms()) {
        const termsRes = await consentApi.accept(
          'terms_of_service',
          CURRENT_TERMS_VERSION,
          metadata
        );
        if (termsRes.error) {
          throw new Error(`Error al aceptar términos: ${termsRes.error}`);
        }
      }

      // Accept privacy if needed
      if (!hasAcceptedCurrentPrivacy()) {
        const privacyRes = await consentApi.accept(
          'privacy_policy',
          CURRENT_PRIVACY_VERSION,
          metadata
        );
        if (privacyRes.error) {
          throw new Error(`Error al aceptar privacidad: ${privacyRes.error}`);
        }
      }

      // Refresh status
      await checkConsentStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al procesar consentimientos');
    } finally {
      setAccepting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500 mx-auto mb-4" />
        <p className="text-slate-600">Verificando consentimientos...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-8">
        <div className="flex items-center gap-3 mb-4">
          <AlertTriangle className="w-6 h-6 text-red-500" />
          <h3 className="text-lg font-bold text-red-900">Error de verificación</h3>
        </div>
        <p className="text-red-700 mb-4">{error}</p>
        <div className="flex gap-3">
          <button
            onClick={checkConsentStatus}
            className="px-4 py-2 bg-red-500 text-white rounded-lg font-medium hover:bg-red-600 transition-colors"
          >
            Reintentar
          </button>
          <button
            onClick={onCancel}
            className="px-4 py-2 text-slate-600 hover:text-slate-900 font-medium transition-colors"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  const needsConsent = !canProceed();

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 p-6">
        <div className="flex items-center gap-3">
          <div className={`p-3 rounded-xl ${needsConsent ? 'bg-amber-500/20' : 'bg-emerald-500/20'}`}>
            {needsConsent ? (
              <AlertTriangle className="w-6 h-6 text-amber-400" />
            ) : (
              <Check className="w-6 h-6 text-emerald-400" />
            )}
          </div>
          <div>
            <h3 className="text-xl font-bold text-white">
              {needsConsent ? 'Consentimientos Requeridos' : 'Consentimientos Verificados'}
            </h3>
            <p className="text-slate-400 text-sm">
              {needsConsent
                ? 'Debes aceptar los términos actuales antes de procesar el pago'
                : 'Todos los consentimientos están actualizados'}
            </p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {needsConsent ? (
          <div className="space-y-6">
            {/* Terms Status */}
            <div className={`p-4 rounded-xl border-2 ${
              hasAcceptedCurrentTerms()
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-amber-200 bg-amber-50'
            }`}>
              <div className="flex items-start gap-3">
                <div className={`p-2 rounded-lg ${
                  hasAcceptedCurrentTerms()
                    ? 'bg-emerald-500/20'
                    : 'bg-amber-500/20'
                }`}>
                  <FileText className={`w-5 h-5 ${
                    hasAcceptedCurrentTerms()
                      ? 'text-emerald-600'
                      : 'text-amber-600'
                  }`} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900">Términos y Condiciones</h4>
                    <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                      hasAcceptedCurrentTerms()
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}>
                      {hasAcceptedCurrentTerms() ? 'Aceptado' : 'Pendiente'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 mt-1">
                    Versión {CURRENT_TERMS_VERSION}
                    {consentStatus?.consents?.active?.find(
                      (c: ConsentRecord) => c.consentType === 'terms_of_service'
                    )?.documentVersion && (
                      <span className="ml-2 text-slate-500">
                        (tenías v{consentStatus.consents.active.find(
                          (c: ConsentRecord) => c.consentType === 'terms_of_service'
                        ).documentVersion})
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* Privacy Status */}
            <div className={`p-4 rounded-xl border-2 ${
              hasAcceptedCurrentPrivacy()
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-amber-200 bg-amber-50'
            }`}>
              <div className="flex items-start gap-3">
                <div className={`p-2 rounded-lg ${
                  hasAcceptedCurrentPrivacy()
                    ? 'bg-emerald-500/20'
                    : 'bg-amber-500/20'
                }`}>
                  <Lock className={`w-5 h-5 ${
                    hasAcceptedCurrentPrivacy()
                      ? 'text-emerald-600'
                      : 'text-amber-600'
                  }`} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900">Política de Privacidad</h4>
                    <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                      hasAcceptedCurrentPrivacy()
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}>
                      {hasAcceptedCurrentPrivacy() ? 'Aceptado' : 'Pendiente'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 mt-1">
                    Versión {CURRENT_PRIVACY_VERSION}
                    {consentStatus?.consents?.active?.find(
                      (c: ConsentRecord) => c.consentType === 'privacy_policy'
                    )?.documentVersion && (
                      <span className="ml-2 text-slate-500">
                        (tenías v{consentStatus.consents.active.find(
                          (c: ConsentRecord) => c.consentType === 'privacy_policy'
                        ).documentVersion})
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* Legal Notice */}
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-blue-600 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold text-blue-900 text-sm">Protección Legal</p>
                  <p className="text-blue-700 text-xs mt-1">
                    Tu consentimiento se registrará con versión, fecha, IP y user-agent para cumplir con 
                    requisitos de verificabilidad GDPR. Podrás modificar tus consentimientos en cualquier momento.
                  </p>
                </div>
              </div>
            </div>

            {/* Document Links */}
            <div className="flex items-center gap-4">
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="text-orange-600 hover:text-orange-700 text-sm flex items-center gap-1 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Ver Términos Completos
              </a>
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-orange-600 hover:text-orange-700 text-sm flex items-center gap-1 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Ver Política de Privacidad
              </a>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3 pt-4 border-t border-slate-200">
              <button
                onClick={handleAcceptConsents}
                disabled={accepting}
                className="flex-1 px-6 py-3 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {accepting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Procesando...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Aceptar y Continuar
                  </>
                )}
              </button>
              <button
                onClick={onCancel}
                className="px-6 py-3 text-slate-600 hover:text-slate-900 font-medium transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Success Message */}
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
              <div className="flex items-start gap-3">
                <Check className="w-5 h-5 text-emerald-600 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold text-emerald-900 text-sm">Consentimientos Verificados</p>
                  <p className="text-emerald-700 text-xs mt-1">
                    Has aceptado la versión actual de todos los documentos legales requeridos.
                    Puedes proceder con el pago de forma segura.
                  </p>
                </div>
              </div>
            </div>

            {/* Consent Details */}
            {showDetails && (
              <div className="space-y-3">
                <h4 className="font-semibold text-slate-900 text-sm">Detalles de Consentimiento</h4>
                {consentStatus?.consents?.active
                  .filter((c: ConsentRecord) => 
                    c.consentType === 'terms_of_service' || c.consentType === 'privacy_policy'
                  )
                  .map((consent: ConsentRecord) => (
                    <div key={consent.id} className="p-3 bg-slate-50 rounded-lg">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-slate-900 text-sm">
                          {consent.label}
                        </span>
                        <span className="text-xs text-slate-500">
                          v{consent.documentVersion}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Aceptado el: {new Date(consent.acceptedAt).toLocaleString('es-UY')}
                      </p>
                    </div>
                  ))}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center gap-3 pt-4 border-t border-slate-200">
              <button
                onClick={onProceed}
                disabled={isProcessing}
                className="flex-1 px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Procesando...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Continuar al Pago
                  </>
                )}
              </button>
              <button
                onClick={() => setShowDetails(!showDetails)}
                className="px-4 py-3 text-slate-600 hover:text-slate-900 font-medium transition-colors"
              >
                {showDetails ? 'Ocultar' : 'Ver'} Detalles
              </button>
              <button
                onClick={onCancel}
                className="px-4 py-3 text-slate-600 hover:text-slate-900 font-medium transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}