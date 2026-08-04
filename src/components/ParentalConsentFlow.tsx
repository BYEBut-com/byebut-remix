/**
 * ParentalConsentFlow.tsx
 *
 * Step-by-step parental consent flow for GDPR compliance (Art. 8).
 * This records a versioned 'parental_consent' in the user_consents table
 * via the /api/consent/accept endpoint.
 *
 * Steps:
 * 1. Welcome + LocalFirst explanation
 * 2. What it means for the family
 * 3. Explicit parental consent checkboxes
 * 4. Confirmation + record
 */

import { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Smartphone,
  Users,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Loader2,
  AlertTriangle,
  Heart,
  Info,
  Download,
  ExternalLink,
  Database,
  XCircle,
} from 'lucide-react';
import { consentApi } from '../lib/api';

interface ParentalConsentFlowProps {
  childName?: string;
  childAge?: number;
  onComplete: () => void;
  onSkip?: () => void;
}

const CONSENT_VERSION = '1.0';

export default function ParentalConsentFlow({
  childName = 'tu hijo/a',
  childAge = 10,
  onComplete,
  onSkip,
}: ParentalConsentFlowProps) {
  const [step, setStep] = useState(0);
  const [consentChecks, setConsentChecks] = useState({
    isParentOrGuardian: false,
    understandsLocalFirst: false,
    understandsWhatIsCollected: false,
    hasInformedChild: childAge < 8 ? true : false, // Auto-true for young children
    willRespectPrivacy: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const allChecked = Object.values(consentChecks).every(Boolean);
  const totalSteps = childAge >= 8 ? 4 : 3; // Skip the "inform child" step for <8

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleNext = () => {
    if (step < totalSteps - 1) {
      setStep(step + 1);
    }
  };

  const handleBack = () => {
    if (step > 0) {
      setStep(step - 1);
    }
  };

  const handleSubmit = async () => {
    if (!allChecked) return;

    setSubmitting(true);
    setError(null);

    try {
      // Record the parental consent in the backend
      const res = await consentApi.accept('parental_consent', CONSENT_VERSION, {
        child_name: childName,
        child_age: childAge,
        consent_checks: consentChecks,
        consented_at: new Date().toISOString(),
      });

      if (res.error) {
        setError(res.error);
        showToast(`Error al registrar consentimiento: ${res.error}`, 'error');
        return;
      }

      showToast('✓ Consentimiento parental registrado correctamente', 'success');
      onComplete();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error de conexión';
      setError(msg);
      showToast(`Error: ${msg}`, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const StepIndicator = () => (
    <div className="flex items-center gap-2 mb-6">
      {Array.from({ length: totalSteps }).map((_, i) => (
        <div key={i} className="flex items-center gap-2 flex-1">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold transition-all ${
              i <= step
                ? 'bg-orange-500 text-white shadow-md shadow-orange-500/30'
                : 'bg-slate-100 text-slate-400'
            }`}
          >
            {i < step ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
          </div>
          {i < totalSteps - 1 && (
            <div
              className={`flex-1 h-0.5 rounded-full ${
                i < step ? 'bg-orange-500' : 'bg-slate-200'
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto">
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

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-md p-6 md:p-8 space-y-6">
        {/* Header */}
        <div className="text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center mx-auto mb-3 shadow-lg shadow-orange-500/30">
            <ShieldCheck className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-xl font-black font-display text-slate-900">
            Consentimiento Parental
          </h2>
          <p className="text-sm text-slate-500 font-sans mt-1">
            Paso {step + 1} de {totalSteps}
          </p>
        </div>

        <StepIndicator />

        {/* ─── STEP 0: Welcome + LocalFirst Explanation ─────────────────── */}
        {step === 0 && (
          <div className="space-y-5 animate-fadeIn">
            <div className="p-5 bg-gradient-to-br from-orange-50 to-amber-50 rounded-2xl border border-orange-100">
              <h3 className="text-base font-bold text-slate-900 mb-2">
                ¿En qué somos diferentes?
              </h3>
              <p className="text-sm text-slate-700 font-sans leading-relaxed">
                ByeBut usa una arquitectura <strong>LocalFirst</strong>. Esto significa que los
                datos de actividad de <strong>{childName}</strong> se almacenan en{' '}
                <strong>tus dispositivos</strong>, no en nuestros servidores.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-4 bg-red-50 rounded-2xl border border-red-100">
                <div className="flex items-center gap-2 mb-2">
                  <Smartphone className="w-5 h-5 text-red-500" />
                  <h4 className="text-xs font-bold text-red-800">Otras Apps de Control Parental</h4>
                </div>
                <div className="text-xs text-red-700 font-sans">
                  📱 → ☁️ Empresa → 📱 Padre
                  <p className="mt-1">
                    Los datos de tu hijo/a viajan a los servidores de la empresa. Ellos pueden
                    verlos.
                  </p>
                </div>
              </div>

              <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
                <div className="flex items-center gap-2 mb-2">
                  <Lock className="w-5 h-5 text-emerald-500" />
                  <h4 className="text-xs font-bold text-emerald-800">ByeBut</h4>
                </div>
                <div className="text-xs text-emerald-700 font-sans">
                  📱 ↔ 📱 Padre
                  <p className="mt-1">
                    Los datos quedan en tu familia. Nosotros NO podemos verlos. Técnicamente
                    imposible.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100">
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                <div className="text-xs text-blue-800 font-sans">
                  <strong>Esto significa:</strong>
                  <ul className="mt-1 space-y-1">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3 text-blue-500 shrink-0" />
                      ByeBut NO puede ver qué hace {childName} online
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3 text-blue-500 shrink-0" />
                      Si nos hackean, tus datos están a salvo
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3 text-blue-500 shrink-0" />
                      Funciona sin internet
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3 text-blue-500 shrink-0" />
                      Puedes exportar tus datos cuando quieras
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── STEP 1: What is collected ────────────────────────────────── */}
        {step === 1 && (
          <div className="space-y-5 animate-fadeIn">
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200">
              <h3 className="text-base font-bold text-slate-900 mb-3">
                ¿Qué datos se recogen?
              </h3>

              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-emerald-700 mb-2 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Datos que quedan EN TUS DISPOSITIVOS (LOCAL)
                  </h4>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      'Historial de navegación',
                      'Apps usadas + tiempo',
                      'Mensajes',
                      'Ubicación GPS',
                      'Fotos/videos',
                      'Reglas configuradas',
                    ].map((item) => (
                      <div
                        key={item}
                        className="flex items-center gap-1.5 text-xs text-slate-600 font-sans"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                        {item}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-3">
                  <h4 className="text-xs font-bold text-amber-700 mb-2 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5" />
                    Datos que ByeBut SÍ almacena en servidores
                  </h4>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      'Email de la cuenta',
                      'Contraseña (cifrada)',
                      'Plan contratado',
                      'Dispositivos registrados',
                    ].map((item) => (
                      <div
                        key={item}
                        className="flex items-center gap-1.5 text-xs text-slate-600 font-sans"
                      >
                        <Info className="w-3 h-3 text-amber-400 shrink-0" />
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 bg-amber-50 rounded-2xl border border-amber-100">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <div className="text-xs text-amber-800 font-sans">
                  <strong>Importante:</strong> Como padre/madre, tú eres responsable de:
                  <ul className="mt-1 space-y-1">
                    <li>• Obtener consentimiento para usar ByeBut con el menor</li>
                    <li>• Decidir qué funcionalidades activar</li>
                    <li>• Informar al menor sobre el uso de la app (según su edad)</li>
                    <li>• Respetar la privacidad y dignidad del menor</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── STEP 2: Explicit Consent Checkboxes ──────────────────────── */}
        {step === 2 && (
          <div className="space-y-5 animate-fadeIn">
            <div className="text-center">
              <Users className="w-12 h-12 text-orange-500 mx-auto mb-2" />
              <h3 className="text-base font-bold text-slate-900">
                Confirmación de Consentimiento
              </h3>
              <p className="text-sm text-slate-500 font-sans mt-1">
                Por favor, confirma los siguientes puntos para continuar usando ByeBut con{' '}
                <strong>{childName}</strong>.
              </p>
            </div>

            <div className="space-y-3">
              <label className="flex items-start gap-3 p-4 bg-white rounded-2xl border border-slate-200 hover:border-orange-200 transition-colors cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecks.isParentOrGuardian}
                  onChange={(e) =>
                    setConsentChecks({ ...consentChecks, isParentOrGuardian: e.target.checked })
                  }
                  className="mt-0.5 w-5 h-5 rounded-lg border-slate-300 text-orange-500 focus:ring-orange-500"
                />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    Soy padre, madre o tutor legal
                  </p>
                  <p className="text-xs text-slate-500 font-sans">
                    Confirmo que tengo autoridad legal sobre {childName}
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 bg-white rounded-2xl border border-slate-200 hover:border-orange-200 transition-colors cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecks.understandsLocalFirst}
                  onChange={(e) =>
                    setConsentChecks({ ...consentChecks, understandsLocalFirst: e.target.checked })
                  }
                  className="mt-0.5 w-5 h-5 rounded-lg border-slate-300 text-orange-500 focus:ring-orange-500"
                />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    Entiendo la arquitectura LocalFirst
                  </p>
                  <p className="text-xs text-slate-500 font-sans">
                    Comprendo que los datos de actividad se almacenan en mis dispositivos, no en
                    servidores de ByeBut
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 bg-white rounded-2xl border border-slate-200 hover:border-orange-200 transition-colors cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecks.understandsWhatIsCollected}
                  onChange={(e) =>
                    setConsentChecks({ ...consentChecks, understandsWhatIsCollected: e.target.checked })
                  }
                  className="mt-0.5 w-5 h-5 rounded-lg border-slate-300 text-orange-500 focus:ring-orange-500"
                />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    Entiendo qué datos se recogen
                  </p>
                  <p className="text-xs text-slate-500 font-sans">
                    He leído qué datos quedan en mis dispositivos y cuáles almacena ByeBut
                  </p>
                </div>
              </label>

              {childAge >= 8 && (
                <label className="flex items-start gap-3 p-4 bg-white rounded-2xl border border-slate-200 hover:border-orange-200 transition-colors cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentChecks.hasInformedChild}
                    onChange={(e) =>
                      setConsentChecks({ ...consentChecks, hasInformedChild: e.target.checked })
                    }
                    className="mt-0.5 w-5 h-5 rounded-lg border-slate-300 text-orange-500 focus:ring-orange-500"
                  />
                  <div>
                    <p className="text-sm font-bold text-slate-800">
                      He informado a {childName} sobre el uso de ByeBut
                    </p>
                    <p className="text-xs text-slate-500 font-sans">
                      He hablado con {childName} sobre cómo usaremos la app y por qué
                    </p>
                  </div>
                </label>
              )}

              <label className="flex items-start gap-3 p-4 bg-white rounded-2xl border border-slate-200 hover:border-orange-200 transition-colors cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecks.willRespectPrivacy}
                  onChange={(e) =>
                    setConsentChecks({ ...consentChecks, willRespectPrivacy: e.target.checked })
                  }
                  className="mt-0.5 w-5 h-5 rounded-lg border-slate-300 text-orange-500 focus:ring-orange-500"
                />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    Respetaré la privacidad de {childName}
                  </p>
                  <p className="text-xs text-slate-500 font-sans">
                    Me comprometo a usar ByeBut como herramienta educativa, no punitiva, y a
                    respetar la privacidad apropiada para su edad
                  </p>
                </div>
              </label>
            </div>

            {!allChecked && step === 2 && (
              <p className="text-xs text-amber-600 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                Debes marcar todas las casillas para continuar
              </p>
            )}
          </div>
        )}

        {/* ─── STEP 3: Confirmation (only for >=8) ──────────────────────── */}
        {step === 3 && childAge >= 8 && (
          <div className="space-y-5 animate-fadeIn text-center">
            <div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center mx-auto">
              <Heart className="w-10 h-10 text-emerald-500" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Casi listo para cuidar a {childName}
              </h3>
              <p className="text-sm text-slate-500 font-sans mt-1">
                Al hacer clic en "Confirmar", quedará registrado tu consentimiento parental
                versionado (v{CONSENT_VERSION}) con la fecha, hora y detalles de tu aceptación.
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 inline-block mx-auto">
              <p className="text-xs text-slate-600 font-sans">
                <strong className="text-slate-800">Recuerda:</strong>
              </p>
              <ul className="text-xs text-slate-500 mt-2 space-y-1 font-sans text-left">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                  Puedes revocar tu consentimiento en cualquier momento
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                  Tus datos son tuyos, puedes exportarlos cuando quieras
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                  Al cumplir 18 años, {childName} tendrá control total de sus datos
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2">
            <XCircle className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
            <p className="text-xs text-red-700">{error}</p>
          </div>
        )}

        {/* Navigation buttons */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <button
            onClick={step === 0 ? onSkip || (() => {}) : handleBack}
            className="px-4 py-2.5 text-sm font-bold text-slate-600 hover:text-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {step === 0 ? 'Omitir' : 'Atrás'}
          </button>

          <div>
            {step < totalSteps - 1 ? (
              <button
                onClick={handleNext}
                className="px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm rounded-xl shadow-md shadow-orange-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                Siguiente
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={!allChecked || submitting}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-md shadow-emerald-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Registrando...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Confirmar Consentimiento
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Legal links */}
        <div className="text-center">
          <p className="text-[10px] text-slate-400 font-sans">
            Al continuar, aceptas nuestros{' '}
            <a
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-600 hover:text-orange-700 underline"
            >
              Términos y Condiciones
            </a>{' '}
            y{' '}
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-600 hover:text-orange-700 underline"
            >
              Política de Privacidad
            </a>
            . Versión v{CONSENT_VERSION}.
          </p>
        </div>
      </div>
    </div>
  );
}

