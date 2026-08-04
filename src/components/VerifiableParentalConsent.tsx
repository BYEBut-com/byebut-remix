/**
 * VerifiableParentalConsent.tsx
 *
 * Flujo de consentimiento parental verificable y robusto.
 * Incluye doble confirmación, validación de email del padre, y mecanismos de verificación.
 * Cumple con requisitos COPPA/GDPR Art. 8 para consentimiento parental verificable.
 */

import { useState, useEffect } from 'react';
import { ShieldCheck, Mail, Check, X, AlertTriangle, FileText, Lock, Clock, User, Calendar, ChevronRight, ChevronDown, Loader2, ExternalLink, Phone } from 'lucide-react';
import { consentApi } from '../lib/api';

interface ParentalConsentData {
  parentEmail: string;
  parentName: string;
  childName: string;
  childAge: number;
  relationship: 'father' | 'mother' | 'guardian' | 'other';
  relationshipOther?: string;
  understandsLocalFirst: boolean;
  understandsDataStorage: boolean;
  agreesToRespectPrivacy: boolean;
  agreesToInformChild: boolean;
  agreesToCoResponsibleUse: boolean;
}

const CURRENT_CONSENT_VERSION = '1.0';

interface VerifiableParentalConsentProps {
  onComplete: (consentData: ParentalConsentData) => void;
  onCancel: () => void;
  childName?: string;
  childAge?: number;
}

export default function VerifiableParentalConsent({
  onComplete,
  onCancel,
  childName = '',
  childAge = 10
}: VerifiableParentalConsentProps) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailCode, setEmailCode] = useState('');
  
  const [consentData, setConsentData] = useState<ParentalConsentData>({
    parentEmail: '',
    parentName: '',
    childName: childName,
    childAge: childAge,
    relationship: 'father',
    relationshipOther: '',
    understandsLocalFirst: false,
    understandsDataStorage: false,
    agreesToRespectPrivacy: false,
    agreesToInformChild: false,
    agreesToCoResponsibleUse: false,
  });

  const [confirmations, setConfirmations] = useState({
    firstConfirmation: false,
    secondConfirmation: false,
    thirdConfirmation: false,
  });

  const totalSteps = 5;

  const sendVerificationEmail = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/api/consent/send-verification-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: consentData.parentEmail,
          consentType: 'parental_consent',
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Error al enviar email de verificación');
      }

      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al enviar email de verificación');
    } finally {
      setLoading(false);
    }
  };

  const verifyEmailCode = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/api/consent/verify-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: consentData.parentEmail,
          code: emailCode,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Código inválido o expirado');
      }

      setEmailVerified(true);
      setStep(4);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido o expirado');
    } finally {
      setLoading(false);
    }
  };

  const registerConsent = async () => {
    setLoading(true);
    setError(null);
    
    try {
      // Register the consent with full metadata for verifiability
      const metadata = {
        ...consentData,
        consentVersion: CURRENT_CONSENT_VERSION,
        timestamp: new Date().toISOString(),
        userAgent: navigator.userAgent,
        verificationMethod: 'email_code',
        emailVerified: emailVerified,
        doubleConfirmation: confirmations.firstConfirmation && confirmations.secondConfirmation && confirmations.thirdConfirmation,
      };

      const res = await consentApi.accept('parental_consent', CURRENT_CONSENT_VERSION, metadata);
      
      if (res.error) {
        throw new Error(res.error);
      }

      setStep(5);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al registrar consentimiento');
    } finally {
      setLoading(false);
    }
  };

  const isStepValid = () => {
    switch (step) {
      case 1:
        return consentData.parentEmail && 
               consentData.parentName && 
               consentData.relationship &&
               (consentData.relationship !== 'other' || consentData.relationshipOther);
      case 2:
        return consentData.understandsLocalFirst &&
               consentData.understandsDataStorage &&
               consentData.agreesToRespectPrivacy &&
               consentData.agreesToInformChild &&
               consentData.agreesToCoResponsibleUse;
      case 3:
        return emailCode.length === 6;
      case 4:
        return confirmations.firstConfirmation &&
               confirmations.secondConfirmation &&
               confirmations.thirdConfirmation;
      default:
        return true;
    }
  };

  const handleNext = async () => {
    if (!isStepValid()) return;
    
    if (step === 1) {
      await sendVerificationEmail();
    } else if (step === 2) {
      setStep(3);
    } else if (step === 3) {
      await verifyEmailCode();
    } else if (step === 4) {
      await registerConsent();
    }
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  if (step === 5) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-8 text-center">
        <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <Check className="w-10 h-10 text-emerald-600" />
        </div>
        <h3 className="text-2xl font-bold text-slate-900 mb-2">Consentimiento Registrado</h3>
        <p className="text-slate-600 mb-6">
          El consentimiento parental ha sido registrado correctamente con todos los datos de verificación requeridos.
        </p>
        <div className="bg-slate-50 rounded-xl p-4 mb-6 text-left">
          <h4 className="font-semibold text-slate-900 mb-3">Datos Registrados:</h4>
          <ul className="space-y-2 text-sm text-slate-700">
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600" />
              Email del padre verificado: {consentData.parentEmail}
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600" />
              Doble confirmación completada
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600" />
              Versión de documento: {CURRENT_CONSENT_VERSION}
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600" />
              Timestamp y user-agent registrados
            </li>
          </ul>
        </div>
        <button
          onClick={() => onComplete(consentData)}
          className="px-8 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl transition-colors"
        >
          Continuar
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-orange-500 to-amber-500 p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-3 bg-white/20 rounded-xl">
            <ShieldCheck className="w-6 h-6 text-white" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-white">Consentimiento Parental Verificable</h3>
            <p className="text-orange-100 text-sm">Proceso seguro de cumplimiento COPPA/GDPR Art. 8</p>
          </div>
        </div>
        
        {/* Progress */}
        <div className="flex items-center gap-2">
          {Array.from({ length: totalSteps }).map((_, i) => (
            <div key={i} className="flex items-center gap-2 flex-1">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold transition-all ${
                  i < step
                    ? 'bg-white text-orange-600 shadow-md'
                    : i === step
                    ? 'bg-white/30 text-white'
                    : 'bg-white/10 text-white/50'
                }`}
              >
                {i < step ? <Check className="w-4 h-4" /> : i + 1}
              </div>
              {i < totalSteps - 1 && (
                <div
                  className={`flex-1 h-0.5 rounded-full ${
                    i < step ? 'bg-white' : 'bg-white/30'
                  }`}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {/* Error */}
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-500 mt-0.5" />
            <p className="text-red-700 text-sm">{error}</p>
          </div>
        )}

        {/* Step 1: Parent Information */}
        {step === 1 && (
          <div className="space-y-4">
            <h4 className="font-bold text-slate-900 mb-4">Información del Padre/Tutor</h4>
            
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email del Padre/Tutor *</label>
              <input
                type="email"
                value={consentData.parentEmail}
                onChange={(e) => setConsentData({ ...consentData, parentEmail: e.target.value })}
                className="w-full p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                placeholder="padre@ejemplo.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nombre Completo *</label>
              <input
                type="text"
                value={consentData.parentName}
                onChange={(e) => setConsentData({ ...consentData, parentName: e.target.value })}
                className="w-full p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                placeholder="Juan Pérez"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Relación con el Menor *</label>
              <select
                value={consentData.relationship}
                onChange={(e) => setConsentData({ ...consentData, relationship: e.target.value as any })}
                className="w-full p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
              >
                <option value="father">Padre</option>
                <option value="mother">Madre</option>
                <option value="guardian">Tutor Legal</option>
                <option value="other">Otro</option>
              </select>
            </div>

            {consentData.relationship === 'other' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Especificar Relación *</label>
                <input
                  type="text"
                  value={consentData.relationshipOther}
                  onChange={(e) => setConsentData({ ...consentData, relationshipOther: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  placeholder="Abuelo, tío, etc."
                />
              </div>
            )}

            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-blue-600 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold text-blue-900 text-sm">Verificación por Email</p>
                  <p className="text-blue-700 text-xs mt-1">
                    Enviaremos un código de verificación a este email para confirmar tu identidad. 
                    Esto es requerido para cumplimiento COPPA/GDPR.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Understanding and Agreement */}
        {step === 2 && (
          <div className="space-y-4">
            <h4 className="font-bold text-slate-900 mb-4">Comprensión y Acuerdo</h4>
            
            <div className="space-y-3">
              <label className="flex items-start gap-3 p-4 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <input
                  type="checkbox"
                  checked={consentData.understandsLocalFirst}
                  onChange={(e) => setConsentData({ ...consentData, understandsLocalFirst: e.target.checked })}
                  className="mt-1 w-5 h-5 text-orange-600 rounded"
                />
                <div className="flex-1">
                  <p className="font-medium text-slate-900">Entiendo la arquitectura LocalFirst</p>
                  <p className="text-sm text-slate-600 mt-1">
                    Los datos de actividad de mi hijo/a se almacenan en nuestros dispositivos, no en servidores de ByeBut.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <input
                  type="checkbox"
                  checked={consentData.understandsDataStorage}
                  onChange={(e) => setConsentData({ ...consentData, understandsDataStorage: e.target.checked })}
                  className="mt-1 w-5 h-5 text-orange-600 rounded"
                />
                <div className="flex-1">
                  <p className="font-medium text-slate-900">Entiendo dónde se almacenan los datos</p>
                  <p className="text-sm text-slate-600 mt-1">
                    Soy responsable de los datos almacenados en mis dispositivos y de hacer backups si es necesario.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <input
                  type="checkbox"
                  checked={consentData.agreesToRespectPrivacy}
                  onChange={(e) => setConsentData({ ...consentData, agreesToRespectPrivacy: e.target.checked })}
                  className="mt-1 w-5 h-5 text-orange-600 rounded"
                />
                <div className="flex-1">
                  <p className="font-medium text-slate-900">Me comprometo a respetar la privacidad</p>
                  <p className="text-sm text-slate-600 mt-1">
                    Respetaré la privacidad y dignidad de mi hijo/a según su edad y madurez.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <input
                  type="checkbox"
                  checked={consentData.agreesToInformChild}
                  onChange={(e) => setConsentData({ ...consentData, agreesToInformChild: e.target.checked })}
                  className="mt-1 w-5 h-5 text-orange-600 rounded"
                />
                <div className="flex-1">
                  <p className="font-medium text-slate-900">Me comprometo a informar a mi hijo/a</p>
                  <p className="text-sm text-slate-600 mt-1">
                    Informaré a mi hijo/a sobre el uso de ByeBut según su edad y capacidad de comprensión.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <input
                  type="checkbox"
                  checked={consentData.agreesToCoResponsibleUse}
                  onChange={(e) => setConsentData({ ...consentData, agreesToCoResponsibleUse: e.target.checked })}
                  className="mt-1 w-5 h-5 text-orange-600 rounded"
                />
                <div className="flex-1">
                  <p className="font-medium text-slate-900">Uso corresponsable de la tecnología</p>
                  <p className="text-sm text-slate-600 mt-1">
                    Usaré ByeBut como herramienta de apoyo y diálogo, no como método de control absoluto.
                  </p>
                </div>
              </label>
            </div>

            <div className="flex items-center gap-3 pt-4">
              <a
                href="/consent-guide"
                target="_blank"
                rel="noopener noreferrer"
                className="text-orange-600 hover:text-orange-700 text-sm flex items-center gap-1 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Guía completa de consentimiento parental
              </a>
            </div>
          </div>
        )}

        {/* Step 3: Email Verification */}
        {step === 3 && (
          <div className="space-y-4">
            <h4 className="font-bold text-slate-900 mb-4">Verificación de Email</h4>
            
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-amber-600 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold text-amber-900 text-sm">Código enviado</p>
                  <p className="text-amber-700 text-xs mt-1">
                    Hemos enviado un código de 6 dígitos a <strong>{consentData.parentEmail}</strong>. 
                    Ingresa el código abaixo para verificar tu identidad.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Código de Verificación</label>
              <input
                type="text"
                value={emailCode}
                onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500 text-center text-2xl font-mono tracking-widest"
                placeholder="000000"
                maxLength={6}
              />
            </div>

            <button
              onClick={() => sendVerificationEmail()}
              className="text-orange-600 hover:text-orange-700 text-sm font-medium"
            >
              Reenviar código
            </button>
          </div>
        )}

        {/* Step 4: Double Confirmation */}
        {step === 4 && (
          <div className="space-y-4">
            <h4 className="font-bold text-slate-900 mb-4">Confirmación Final</h4>
            
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold text-red-900 text-sm">Confirmación Requerida</p>
                  <p className="text-red-700 text-xs mt-1">
                    Debes confirmar los siguientes puntos para completar el consentimiento parental verificable.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <label className="flex items-start gap-3 p-4 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <input
                  type="checkbox"
                  checked={confirmations.firstConfirmation}
                  onChange={(e) => setConfirmations({ ...confirmations, firstConfirmation: e.target.checked })}
                  className="mt-1 w-5 h-5 text-orange-600 rounded"
                />
                <div className="flex-1">
                  <p className="font-medium text-slate-900">Confirmo que soy padre/madre/tutor legal</p>
                  <p className="text-sm text-slate-600 mt-1">
                    Tengo la autoridad legal para dar consentimiento en nombre del menor.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <input
                  type="checkbox"
                  checked={confirmations.secondConfirmation}
                  onChange={(e) => setConfirmations({ ...confirmations, secondConfirmation: e.target.checked })}
                  className="mt-1 w-5 h-5 text-orange-600 rounded"
                />
                <div className="flex-1">
                  <p className="font-medium text-slate-900">Confirmo que he leído y entendido los términos</p>
                  <p className="text-sm text-slate-600 mt-1">
                    He leído la Política de Privacidad y Términos y Condiciones actuales.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <input
                  type="checkbox"
                  checked={confirmations.thirdConfirmation}
                  onChange={(e) => setConfirmations({ ...confirmations, thirdConfirmation: e.target.checked })}
                  className="mt-1 w-5 h-5 text-orange-600 rounded"
                />
                <div className="flex-1">
                  <p className="font-medium text-slate-900">Acepto que este consentimiento es verificable</p>
                  <p className="text-sm text-slate-600 mt-1">
                    Entiendo que este consentimiento se registrará con fecha, hora, IP y otros datos para verificación legal.
                  </p>
                </div>
              </label>
            </div>

            <div className="flex items-center gap-3 pt-4">
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="text-orange-600 hover:text-orange-700 text-sm flex items-center gap-1 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Términos y Condiciones
              </a>
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-orange-600 hover:text-orange-700 text-sm flex items-center gap-1 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Política de Privacidad
              </a>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-6 border-t border-slate-200 mt-6">
          <button
            onClick={handleBack}
            disabled={step === 1}
            className="px-4 py-2 text-slate-600 hover:text-slate-900 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Atrás
          </button>
          
          <div className="flex items-center gap-3">
            <button
              onClick={onCancel}
              className="px-4 py-2 text-slate-600 hover:text-slate-900 font-medium transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={handleNext}
              disabled={!isStepValid() || loading}
              className="px-6 py-2 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Procesando...
                </>
              ) : (
                <>
                  {step === totalSteps - 1 ? 'Registrar Consentimiento' : 'Continuar'}
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}