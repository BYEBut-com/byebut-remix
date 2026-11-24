import { useState, useEffect } from 'react';
import {
  X,
  Download,
  Smartphone,
  Laptop,
  CheckCircle,
  Shield,
  ArrowRight,
  Wifi,
  Copy,
  RefreshCw,
} from 'lucide-react';

interface InstallWizardProps {
  isOpen: boolean;
  onClose: () => void;
  showConnectStep?: boolean;
}

type Platform = 'windows' | 'android' | 'ios' | '';
type WizardStep = 'platform' | 'download' | 'connect';

export default function InstallWizard({
  isOpen,
  onClose,
  showConnectStep = true,
}: InstallWizardProps) {
  const [currentStep, setCurrentStep] = useState<WizardStep>('platform');
  const [selectedPlatform, setSelectedPlatform] = useState<Platform>('');
  const [linkingCode, setLinkingCode] = useState('');
  const [codeGenerated, setCodeGenerated] = useState(false);
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeError, setCodeError] = useState(false);
  const [copied, setCopied] = useState(false);

  // Generar PIN real de vinculación (POST /api/dashboard/onboarding/pin)
  // cuando llegamos al paso de connect — el código queda registrado
  // server-side (hash SHA-256) y expira en 24h.
  useEffect(() => {
    if (currentStep !== 'connect' || codeGenerated || codeLoading || codeError) return;

    let cancelled = false;
    setCodeLoading(true);

    (async () => {
      try {
        const accRes = await fetch('/api/v1/dashboard/accounts', {
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        });
        if (!accRes.ok) throw new Error('accounts');
        const accJson = await accRes.json();
        const accountId = accJson.accounts?.[0]?.account?.id ?? accJson.accounts?.[0]?.id;
        if (!accountId) throw new Error('no account');

        const pinRes = await fetch('/api/dashboard/onboarding/pin', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ account_id: accountId }),
        });
        if (!pinRes.ok) throw new Error('pin');
        const pinJson = await pinRes.json();
        if (!cancelled && typeof pinJson.pin_code === 'string') {
          setLinkingCode(pinJson.pin_code);
          setCodeGenerated(true);
        } else if (!cancelled) {
          setCodeError(true);
        }
      } catch {
        if (!cancelled) setCodeError(true);
      } finally {
        if (!cancelled) setCodeLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentStep, codeGenerated, codeLoading, codeError]);

  // Reset wizard cuando se cierra
  useEffect(() => {
    if (!isOpen) {
      setTimeout(() => {
        setCurrentStep('platform');
        setSelectedPlatform('');
        setLinkingCode('');
        setCodeGenerated(false);
        setCodeLoading(false);
        setCodeError(false);
        setCopied(false);
      }, 300);
    }
  }, [isOpen]);

  const handlePlatformSelect = (platform: Platform) => {
    setSelectedPlatform(platform);
    setCurrentStep('download');
  };

  const handleDownloadComplete = () => {
    if (showConnectStep) {
      setCurrentStep('connect');
    } else {
      onClose();
    }
  };

  const handleCopyCode = async () => {
    if (linkingCode) {
      await navigator.clipboard.writeText(linkingCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const getDownloadUrl = () => {
    const baseUrl = '/downloads';
    switch (selectedPlatform) {
      case 'windows':
        return `${baseUrl}/ByeButAgent-Windows.exe`;
      case 'android':
        return `${baseUrl}/ByeButAgent-Android.apk`;
      case 'ios':
        return 'https://apps.apple.com/app/byebut';
      default:
        return '#';
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 rounded-3xl border border-slate-700 shadow-2xl max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in duration-200">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-6 right-6 w-10 h-10 rounded-xl bg-slate-800/60 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-all z-10"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Progress indicator */}
        <div className="px-8 pt-8 pb-4">
          <div className="flex items-center justify-center gap-2">
            <div
              className={`flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold transition-all ${
                currentStep === 'platform'
                  ? 'bg-teal-500 text-white'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              1
            </div>
            <div
              className={`h-1 w-16 rounded-full transition-all ${
                currentStep !== 'platform' ? 'bg-teal-500' : 'bg-slate-800'
              }`}
            />
            <div
              className={`flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold transition-all ${
                currentStep === 'download'
                  ? 'bg-teal-500 text-white'
                  : currentStep === 'connect'
                    ? 'bg-slate-700 text-slate-300'
                    : 'bg-slate-800 text-slate-400'
              }`}
            >
              2
            </div>
            {showConnectStep && (
              <>
                <div
                  className={`h-1 w-16 rounded-full transition-all ${
                    currentStep === 'connect' ? 'bg-teal-500' : 'bg-slate-800'
                  }`}
                />
                <div
                  className={`flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold transition-all ${
                    currentStep === 'connect'
                      ? 'bg-teal-500 text-white'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  3
                </div>
              </>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="px-8 pb-8">
          {/* Step 1: Platform Selection */}
          {currentStep === 'platform' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
              <div className="text-center mb-6">
                <h2 className="text-2xl font-black text-white mb-2">Seleccioná tu dispositivo</h2>
                <p className="text-slate-400 text-sm">
                  Elegí la plataforma donde querés instalar el agente ByeBut
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Windows */}
                <button
                  onClick={() => handlePlatformSelect('windows')}
                  className="group p-6 rounded-2xl bg-slate-800/40 hover:bg-slate-800 border-2 border-slate-700 hover:border-teal-500 transition-all hover:scale-105 active:scale-95"
                >
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center mx-auto mb-4">
                    <Laptop className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="font-bold text-white text-center mb-1">Windows</h3>
                  <p className="text-xs text-slate-400 text-center">PC y Laptop</p>
                </button>

                {/* Android */}
                <button
                  onClick={() => handlePlatformSelect('android')}
                  className="group p-6 rounded-2xl bg-slate-800/40 hover:bg-slate-800 border-2 border-slate-700 hover:border-teal-500 transition-all hover:scale-105 active:scale-95"
                >
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center mx-auto mb-4">
                    <Smartphone className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="font-bold text-white text-center mb-1">Android</h3>
                  <p className="text-xs text-slate-400 text-center">Teléfonos y tablets</p>
                </button>

                {/* iOS */}
                <button
                  onClick={() => handlePlatformSelect('ios')}
                  className="group p-6 rounded-2xl bg-slate-800/40 hover:bg-slate-800 border-2 border-slate-700 hover:border-teal-500 transition-all hover:scale-105 active:scale-95"
                >
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-slate-600 to-slate-700 flex items-center justify-center mx-auto mb-4">
                    <Smartphone className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="font-bold text-white text-center mb-1">iOS</h3>
                  <p className="text-xs text-slate-400 text-center">iPhone y iPad</p>
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Download */}
          {currentStep === 'download' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
              <div className="text-center mb-6">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-500 flex items-center justify-center mx-auto mb-4">
                  <Download className="w-8 h-8 text-white" />
                </div>
                <h2 className="text-2xl font-black text-white mb-2">Descargá el agente</h2>
                <p className="text-slate-400 text-sm">
                  El archivo de instalación se descargará automáticamente
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-slate-800/60 border border-slate-700">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-teal-500/20 flex items-center justify-center flex-shrink-0">
                    <Shield className="w-5 h-5 text-teal-400" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-white mb-2">Instrucciones de instalación</h3>
                    <ol className="space-y-2 text-sm text-slate-400">
                      {selectedPlatform === 'windows' && (
                        <>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">1.</span>
                            <span>Abrí el archivo descargado (ByeButAgent-Windows.exe)</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">2.</span>
                            <span>Seguí el asistente de instalación</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">3.</span>
                            <span>Aceptá los permisos necesarios para el control parental</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">4.</span>
                            <span>El agente se iniciará automáticamente al terminar</span>
                          </li>
                        </>
                      )}
                      {selectedPlatform === 'android' && (
                        <>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">1.</span>
                            <span>Habilita la instalación desde fuentes desconocidas</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">2.</span>
                            <span>Abrí el archivo APK descargado</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">3.</span>
                            <span>Aceptá los permisos de accesibilidad</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">4.</span>
                            <span>Iniciá la app ByeBut Agent</span>
                          </li>
                        </>
                      )}
                      {selectedPlatform === 'ios' && (
                        <>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">1.</span>
                            <span>Descargá la app desde el App Store</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">2.</span>
                            <span>Abrí la app ByeBut</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">3.</span>
                            <span>Aceptá los permisos de tiempo de pantalla</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="text-teal-400 font-bold">4.</span>
                            <span>Seguí las instrucciones en pantalla</span>
                          </li>
                        </>
                      )}
                    </ol>
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setCurrentStep('platform')}
                  className="flex-1 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold transition-all"
                >
                  Volver
                </button>
                <a
                  href={getDownloadUrl()}
                  download
                  onClick={handleDownloadComplete}
                  className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white font-bold transition-all flex items-center justify-center gap-2"
                >
                  <Download className="w-5 h-5" />
                  Descargar
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          )}

          {/* Step 3: Connect */}
          {currentStep === 'connect' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
              <div className="text-center mb-6">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-500 flex items-center justify-center mx-auto mb-4">
                  <Wifi className="w-8 h-8 text-white" />
                </div>
                <h2 className="text-2xl font-black text-white mb-2">Conectá el dispositivo</h2>
                <p className="text-slate-400 text-sm">Ingresá este código en el agente instalado</p>
              </div>

              <div className="p-8 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border-2 border-teal-500/40">
                <div className="text-center mb-6">
                  <p className="text-xs text-slate-400 mb-3 font-bold uppercase tracking-wider">
                    Código de vinculación
                  </p>
                  {codeLoading ? (
                    <p className="text-sm text-slate-400 py-6">Generando código seguro…</p>
                  ) : codeError ? (
                    <div className="py-4">
                      <p className="text-sm text-amber-400">
                        No se pudo generar el código de vinculación.
                      </p>
                      <button
                        onClick={() => {
                          setCodeError(false);
                          setCodeLoading(false);
                        }}
                        className="mt-3 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm text-white transition-all"
                      >
                        Reintentar
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-center gap-2">
                        <div className="font-mono text-5xl font-black text-white tracking-[0.3em]">
                          {linkingCode}
                        </div>
                        <button
                          onClick={handleCopyCode}
                          className="w-10 h-10 rounded-xl bg-slate-700 hover:bg-slate-600 border border-slate-600 flex items-center justify-center text-slate-300 hover:text-white transition-all ml-4"
                          title="Copiar código"
                        >
                          {copied ? (
                            <CheckCircle className="w-5 h-5 text-teal-400" />
                          ) : (
                            <Copy className="w-5 h-5" />
                          )}
                        </button>
                      </div>
                      {copied && (
                        <p className="text-xs text-teal-400 mt-2 animate-in fade-in duration-200">
                          ¡Código copiado!
                        </p>
                      )}
                    </>
                  )}
                </div>

                <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="w-3 h-3" />
                  <span>El código expira en 24 horas</span>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-slate-800/60 border border-slate-700">
                <h3 className="font-bold text-white mb-3 flex items-center gap-2">
                  <Shield className="w-5 h-5 text-teal-400" />
                  Pasos para vincular
                </h3>
                <ol className="space-y-2 text-sm text-slate-400">
                  <li className="flex items-start gap-2">
                    <span className="text-teal-400 font-bold">1.</span>
                    <span>Abrí el agente ByeBut en el dispositivo del niño</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-teal-400 font-bold">2.</span>
                    <span>Hacé clic en "Vincular con cuenta"</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-teal-400 font-bold">3.</span>
                    <span>Ingresá el código de 6 dígitos mostrado arriba</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-teal-400 font-bold">4.</span>
                    <span>Confirmá y esperá la conexión segura</span>
                  </li>
                </ol>
              </div>

              <button
                onClick={onClose}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white font-bold transition-all flex items-center justify-center gap-2"
              >
                <CheckCircle className="w-5 h-5" />
                Listo
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
