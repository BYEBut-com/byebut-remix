/**
 * DeviceEnrollmentWizard - Wizard paso-a-paso para enrollment de dispositivos
 *
 * Implementa:
 * - Paso 1: Selección de plataforma
 * - Paso 2: Download installer
 * - Paso 3: QR code linking
 * - Paso 4: Verificación
 * - Paso 5: Completado
 */

import { useState } from 'react';
import {
  Smartphone,
  Monitor,
  Apple,
  Download,
  QrCode,
  Keyboard,
  CheckCircle,
  AlertTriangle,
  Loader2,
  RefreshCw,
  ArrowRight,
  ArrowLeft,
  Camera,
  Zap,
} from 'lucide-react';
import { useDeviceEnrollment } from '../../../hooks/useDeviceEnrollment';
import { motion, AnimatePresence } from 'motion/react';

interface DeviceEnrollmentWizardProps {
  parentId?: string;
  onComplete?: (deviceInfo: any) => void;
  onCancel?: () => void;
}

export function DeviceEnrollmentWizard({
  parentId,
  onComplete,
  onCancel,
}: DeviceEnrollmentWizardProps) {
  const {
    currentStep,
    totalSteps,
    enrollmentComplete,
    enrollmentToken,
    qrCodeUrl,
    manualCode,
    devicePlatform,
    deviceLinked,
    deviceVerified,
    deviceInfo,
    startEnrollment,
    generateQRCode,
    verifyLinking,
    checkDeviceStatus,
    completeEnrollment,
    resetEnrollment,
    setCurrentStep,
  } = useDeviceEnrollment(parentId);

  const [selectedPlatform, setSelectedPlatform] = useState<'windows' | 'macos' | 'linux' | null>(
    null
  );
  const [manualCodeInput, setManualCodeInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [enrollmentError, setEnrollmentError] = useState<string | null>(null);

  const platforms = [
    {
      id: 'windows',
      name: 'Windows',
      icon: Monitor,
      description: 'Windows 10/11',
      downloadUrl: '/api/v1/downloads/windows/exe',
      isExe: true,
      available: true,
    },
    {
      id: 'macos',
      name: 'macOS',
      icon: Apple,
      description: 'macOS 11+',
      downloadUrl: '#',
      isExe: false,
      available: false,
    },
    {
      id: 'linux',
      name: 'Linux',
      icon: Smartphone,
      description: 'Ubuntu 20.04+, Debian 11+',
      downloadUrl: '#',
      isExe: false,
      available: false,
    },
  ];

  const handlePlatformSelect = async (platform: 'windows' | 'macos' | 'linux') => {
    setSelectedPlatform(platform);
    setEnrollmentError(null);
    try {
      await startEnrollment(platform);
    } catch (error) {
      setEnrollmentError(
        error instanceof Error ? error.message : 'No se pudo iniciar la vinculacion.'
      );
      setSelectedPlatform(null);
    }
  };

  const handleDownload = () => {
    if (selectedPlatform) {
      const platform = platforms.find((p) => p.id === selectedPlatform);
      if (platform) {
        window.open(platform.downloadUrl, '_blank');
        setCurrentStep(2);
      }
    }
  };

  const handleQRCodeStep = async () => {
    await generateQRCode();
  };

  const handleManualCodeVerify = async () => {
    setVerifying(true);
    const linked = await verifyLinking(manualCodeInput);
    setVerifying(false);

    if (linked) {
      setCurrentStep(4);
    }
  };

  const handlePWAQROption = async () => {
    setEnrollmentError(
      'El escaneo QR desde el navegador todavía no está disponible. Usá el código manual de 6 caracteres.'
    );
  };

  const handleComplete = async () => {
    await completeEnrollment();
    if (deviceInfo && onComplete) {
      onComplete(deviceInfo);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleCancel = () => {
    resetEnrollment();
    if (onCancel) onCancel();
  };

  const renderStep = () => {
    switch (currentStep) {
      case 0:
        return (
          <div className="space-y-6">
            {enrollmentError && (
              <div
                className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200"
                role="alert"
              >
                {enrollmentError}
              </div>
            )}
            <div>
              <h3 className="text-xl font-bold mb-2">Selecciona plataforma del dispositivo</h3>
              <p className="text-sm text-slate-400">
                Elige el sistema operativo del dispositivo del hijo
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {platforms.map((platform) => {
                const Icon = platform.icon;
                return (
                  <button
                    key={platform.id}
                    onClick={() => platform.available && handlePlatformSelect(platform.id as any)}
                    disabled={!platform.available}
                    className={`p-6 rounded-xl border-2 transition-all ${
                      !platform.available
                        ? 'border-slate-800 opacity-50 cursor-not-allowed'
                        : selectedPlatform === platform.id
                          ? 'border-indigo-500 bg-indigo-500/10'
                          : 'border-slate-700 hover:border-slate-600 bg-slate-800/50'
                    }`}
                  >
                    <Icon className="w-8 h-8 mx-auto mb-3 text-indigo-400" />
                    <h4 className="font-semibold mb-1">{platform.name}</h4>
                    <p className="text-xs text-slate-400">{platform.description}</p>
                    {!platform.available && (
                      <p className="text-[10px] text-amber-400 mt-2">Próximamente</p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );

      case 1:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-bold mb-2">Descargar e instalar agente</h3>
              <p className="text-sm text-slate-400">
                Descarga el instalador para {selectedPlatform} e instálalo en el dispositivo del
                hijo
              </p>
            </div>

            <div className="bg-slate-800/50 rounded-xl p-6">
              <div className="flex items-center gap-4 mb-4">
                <Download className="w-8 h-8 text-indigo-400" />
                <div>
                  <h4 className="font-semibold">ByeBut Agent para {selectedPlatform}</h4>
                  <p className="text-xs text-slate-400">
                    {selectedPlatform === 'windows'
                      ? 'Instalador .exe directo'
                      : 'Agente de enforcement local'}
                  </p>
                </div>
              </div>

              <button
                onClick={handleDownload}
                className="w-full bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg py-3 px-4 font-medium transition-colors flex items-center justify-center gap-2"
              >
                <Download className="w-5 h-5" />
                {selectedPlatform === 'windows'
                  ? 'Descargar .exe (Click directo)'
                  : 'Descargar Instalador'}
              </button>

              <div className="mt-4 p-4 bg-slate-900/50 rounded-lg">
                <h5 className="font-medium mb-2 text-sm">Instrucciones:</h5>
                <ol className="text-xs text-slate-400 space-y-1 list-decimal list-inside">
                  <li>
                    Descarga el instalador ({selectedPlatform === 'windows' ? '.exe' : 'paquete'})
                  </li>
                  <li>Ejecuta el instalador en el dispositivo del hijo</li>
                  <li>Sigue las instrucciones del instalador</li>
                  <li>El agente se iniciará automáticamente</li>
                  {selectedPlatform === 'windows' && (
                    <li className="text-green-400">✨ Nuevo: Instalación con un solo click</li>
                  )}
                </ol>
              </div>
            </div>

            <div className="flex justify-between">
              <button
                onClick={handleBack}
                className="px-4 py-2 text-slate-400 hover:text-white transition-colors flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Atrás
              </button>
              <button
                onClick={handleQRCodeStep}
                className="bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg px-6 py-2 font-medium transition-colors flex items-center gap-2"
              >
                Ya instalé
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-bold mb-2">Vincular dispositivo</h3>
              <p className="text-sm text-slate-400">
                Escanea el QR code o ingresa el código manual para vincular el dispositivo
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* QR Code Option */}
              <div className="bg-slate-800/50 rounded-xl p-6 text-center">
                <QrCode className="w-8 h-8 mx-auto mb-3 text-indigo-400" />
                <h4 className="font-semibold mb-3">Opción 1: QR Code</h4>

                {qrCodeUrl ? (
                  <div className="bg-white p-4 rounded-lg mb-3">
                    <img src={qrCodeUrl} alt="QR Code" className="w-32 h-32 mx-auto" />
                  </div>
                ) : (
                  <div className="bg-slate-900/50 p-4 rounded-lg mb-3">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-400 mx-auto" />
                  </div>
                )}

                <button
                  onClick={handlePWAQROption}
                  className="w-full bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg py-2 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  Escanear con PWA
                </button>
              </div>

              {/* Manual Code Option */}
              <div className="bg-slate-800/50 rounded-xl p-6">
                <Keyboard className="w-8 h-8 mx-auto mb-3 text-indigo-400" />
                <h4 className="font-semibold mb-3 text-center">Opción 2: Código Manual</h4>

                {manualCode && (
                  <div className="bg-slate-900/50 p-4 rounded-lg mb-3 text-center">
                    <p className="text-xs text-slate-400 mb-2">Código de vinculación:</p>
                    <div className="text-2xl font-mono font-bold text-indigo-400 tracking-wider">
                      {manualCode}
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  value={manualCodeInput}
                  onChange={(e) => setManualCodeInput(e.target.value)}
                  placeholder="Ingresa el código del dispositivo"
                  className="w-full bg-slate-900/50 border border-slate-700 rounded-lg px-4 py-2 text-sm mb-3"
                />

                <button
                  onClick={handleManualCodeVerify}
                  disabled={verifying || manualCodeInput.length !== 6}
                  className="w-full bg-indigo-500 hover:bg-indigo-600 disabled:bg-indigo-500/50 text-white rounded-lg py-2 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                >
                  {verifying ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle className="w-4 h-4" />
                  )}
                  Verificar
                </button>
              </div>
            </div>

            <div className="flex justify-between">
              <button
                onClick={handleBack}
                className="px-4 py-2 text-slate-400 hover:text-white transition-colors flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Atrás
              </button>
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-bold mb-2">Verificando vinculación</h3>
              <p className="text-sm text-slate-400">Esperando confirmación del dispositivo...</p>
            </div>

            <div className="bg-slate-800/50 rounded-xl p-8 text-center">
              {deviceLinked ? (
                <div className="space-y-4">
                  <CheckCircle className="w-16 h-16 text-green-400 mx-auto" />
                  <h4 className="text-xl font-bold text-green-400">¡Dispositivo vinculado!</h4>
                  <p className="text-sm text-slate-400">
                    El dispositivo ha sido exitosamente vinculado a tu cuenta
                  </p>

                  {deviceInfo && (
                    <div className="bg-slate-900/50 rounded-lg p-4 text-left mt-4">
                      <h5 className="font-medium mb-2 text-sm">Información del dispositivo:</h5>
                      <div className="text-xs space-y-1 text-slate-400">
                        <p>Plataforma: {deviceInfo.platform}</p>
                        <p>Versión OS: {deviceInfo.osVersion}</p>
                        <p>Agente: {deviceInfo.agentVersion}</p>
                        <p>Estado: {deviceInfo.status}</p>
                      </div>
                    </div>
                  )}

                  <button
                    onClick={handleComplete}
                    className="bg-green-500 hover:bg-green-600 text-white rounded-lg py-3 px-6 font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    Completar Enrollment
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <Loader2 className="w-16 h-16 animate-spin text-indigo-400 mx-auto" />
                  <h4 className="text-xl font-bold">Esperando dispositivo...</h4>
                  <p className="text-sm text-slate-400">
                    El dispositivo debe mostrar el código de vinculación
                  </p>

                  <button
                    onClick={() => verifyLinking(manualCodeInput)}
                    className="bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg py-2 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Reintentar
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-between">
              <button
                onClick={handleBack}
                className="px-4 py-2 text-slate-400 hover:text-white transition-colors flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Atrás
              </button>
            </div>
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-bold mb-2">Verificación final</h3>
              <p className="text-sm text-slate-400">
                Verificando que el dispositivo esté funcionando correctamente
              </p>
            </div>

            <div className="bg-slate-800/50 rounded-xl p-6">
              {deviceVerified ? (
                <div className="space-y-4">
                  <CheckCircle className="w-12 h-12 text-green-400 mx-auto" />
                  <h4 className="text-lg font-bold text-green-400 text-center">
                    ¡Dispositivo verificado!
                  </h4>
                  <p className="text-sm text-slate-400 text-center">
                    El agente está funcionando correctamente y listo para enforcement
                  </p>

                  <button
                    onClick={handleComplete}
                    className="w-full bg-green-500 hover:bg-green-600 text-white rounded-lg py-3 px-4 font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    Completar Enrollment
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <Loader2 className="w-12 h-12 animate-spin text-indigo-400 mx-auto" />
                  <h4 className="text-lg font-bold text-center">Verificando agente...</h4>

                  <button
                    onClick={() => enrollmentToken && checkDeviceStatus(enrollmentToken)}
                    className="w-full bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg py-2 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Reintentar verificación
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-between">
              <button
                onClick={handleBack}
                className="px-4 py-2 text-slate-400 hover:text-white transition-colors flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Atrás
              </button>
            </div>
          </div>
        );

      case 5:
        return (
          <div className="space-y-6">
            <div className="text-center">
              <CheckCircle className="w-20 h-20 text-green-400 mx-auto mb-4" />
              <h3 className="text-2xl font-bold mb-2">¡Enrollment Completado!</h3>
              <p className="text-slate-400 mb-6">
                El dispositivo del hijo está ahora vinculado y listo para control parental
              </p>

              {deviceInfo && (
                <div className="bg-slate-800/50 rounded-xl p-6 text-left max-w-md mx-auto">
                  <h4 className="font-semibold mb-4 flex items-center gap-2">
                    <Smartphone className="w-5 h-5 text-indigo-400" />
                    Información del Dispositivo
                  </h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-400">ID:</span>
                      <span className="font-mono">{deviceInfo.id.substring(0, 12)}...</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Plataforma:</span>
                      <span>{deviceInfo.platform}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Versión OS:</span>
                      <span>{deviceInfo.osVersion}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Agente:</span>
                      <span>{deviceInfo.agentVersion}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Estado:</span>
                      <span
                        className={`${
                          deviceInfo.status === 'active'
                            ? 'text-green-400'
                            : deviceInfo.status === 'offline'
                              ? 'text-yellow-400'
                              : 'text-red-400'
                        }`}
                      >
                        {deviceInfo.status}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <button
                onClick={onCancel}
                className="mt-6 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg py-3 px-6 font-medium transition-colors"
              >
                Ir al Dashboard
              </button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="bg-gradient-to-br from-slate-900 via-indigo-900 to-slate-900 rounded-2xl p-6 text-white">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Zap className="w-8 h-8 text-indigo-400" />
          <div>
            <h2 className="text-xl font-bold">Enrollment de Dispositivo</h2>
            <p className="text-sm text-slate-400">
              Vincula el dispositivo del hijo para control parental
            </p>
          </div>
        </div>

        <button
          onClick={handleCancel}
          className="text-slate-400 hover:text-white transition-colors"
        >
          ✕
        </button>
      </div>

      {/* Progress Steps */}
      <div className="flex items-center justify-between mb-8">
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div key={i} className="flex-1 flex items-center">
            <div
              className={`flex-1 h-1 rounded-full ${
                i < currentStep ? 'bg-indigo-500' : 'bg-slate-700'
              }`}
            />
            <div
              className={`w-3 h-3 rounded-full ml-2 ${
                i < currentStep ? 'bg-indigo-500' : 'bg-slate-700'
              }`}
            />
          </div>
        ))}
      </div>

      {/* Step Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentStep}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
        >
          {renderStep()}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
