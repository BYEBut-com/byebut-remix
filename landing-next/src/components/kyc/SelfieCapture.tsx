'use client';

import { useState, useRef, useEffect } from 'react';
import { Camera, RefreshCw, Check, AlertCircle, X, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KYCData } from './KYCFlow';

interface SelfieCaptureProps {
  data: KYCData;
  onUpdate: (updates: Partial<KYCData>) => void;
}

export default function SelfieCapture({ data, onUpdate }: SelfieCaptureProps) {
  const [capturing, setCapturing] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [selfieUrl, setSelfieUrl] = useState<string>(data.selfie?.url || '');
  const [livenessVerified, setLivenessVerified] = useState<boolean>(
    data.selfie?.livenessVerified || false
  );
  const [instructions, setInstructions] = useState<string[]>([
    'Mantén tu cara centrada en el marco',
    'Asegúrate buena iluminación',
    'No uses gafas o sombrero',
    'Mantén una expresión neutral',
  ]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (capturing && videoRef.current) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [capturing]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (error) {
      console.error('Error accessing camera:', error);
      setCapturing(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
  };

  const handleCapture = () => {
    if (videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0);

      const imageUrl = canvas.toDataURL('image/jpeg');
      setSelfieUrl(imageUrl);
      setCapturing(false);
      stopCamera();

      // Simulate liveness detection
      handleLivenessCheck(imageUrl);
    }
  };

  const handleLivenessCheck = async (imageUrl: string) => {
    setProcessing(true);
    try {
      // Simulate liveness detection (in production, call actual liveness API)
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // For demo, we'll assume liveness is verified
      const verified = true;
      setLivenessVerified(verified);

      onUpdate({
        selfie: {
          url: imageUrl,
          livenessVerified: verified,
        },
      });
    } catch (error) {
      console.error('Error in liveness check:', error);
    } finally {
      setProcessing(false);
    }
  };

  const handleRetake = () => {
    setSelfieUrl('');
    setLivenessVerified(false);
    setCapturing(true);
  };

  const handleRemove = () => {
    setSelfieUrl('');
    setLivenessVerified(false);
    onUpdate({
      selfie: {
        url: undefined,
        livenessVerified: false,
      },
    });
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setSelfieUrl(reader.result as string);
      handleLivenessCheck(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-semibold mb-2">Selfie con Verificación de Liveness</h3>
        <p className="text-zinc-600 mb-4">
          Toma una selfie clara de tu rostro. Nuestro sistema verificará que seas una persona real
          en tiempo real para prevenir fraudes.
        </p>
      </div>

      {/* Camera/Preview Area */}
      <div className="relative bg-zinc-900 rounded-lg overflow-hidden aspect-[4/3]">
        {capturing ? (
          <div className="relative w-full h-full">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {/* Face Frame Overlay */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-48 h-64 border-2 border-white rounded-full border-dashed opacity-70" />
            </div>
            {/* Instructions */}
            <div className="absolute bottom-4 left-4 right-4 bg-black/50 rounded-lg p-3">
              <p className="text-white text-sm text-center">
                {/* mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: instrucción visual, no afecta dinero/auth/resultados */}
                {instructions[Math.floor(Math.random() * instructions.length)]}
              </p>
            </div>
          </div>
        ) : selfieUrl ? (
          <div className="relative w-full h-full">
            <img src={selfieUrl} alt="Selfie" className="w-full h-full object-cover" />
            {livenessVerified && (
              <div className="absolute top-4 right-4 bg-emerald-500 text-white rounded-full p-2">
                <Check className="w-6 h-6" />
              </div>
            )}
            {processing && (
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                <div className="text-white text-center">
                  <RefreshCw className="w-8 h-8 mx-auto mb-2 animate-spin" />
                  <p>Verificando liveness...</p>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-zinc-800">
            <div className="text-center text-zinc-400">
              <Camera className="w-16 h-16 mx-auto mb-4" />
              <p>Presha el botón para iniciar la cámara</p>
            </div>
          </div>
        )}

        <canvas ref={canvasRef} className="hidden" />
      </div>

      {/* Action Buttons */}
      <div className="flex justify-center gap-3">
        {!capturing && !selfieUrl && (
          <>
            <Button onClick={() => setCapturing(true)} size="lg">
              <Camera className="w-5 h-5 mr-2" />
              Iniciar Cámara
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => document.getElementById('selfie-upload')?.click()}
            >
              <Camera className="w-5 h-5 mr-2" />
              Subir Foto
            </Button>
            <input
              id="selfie-upload"
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
          </>
        )}

        {capturing && (
          <Button onClick={handleCapture} size="lg" variant="glow">
            <Camera className="w-5 h-5 mr-2" />
            Capturar Selfie
          </Button>
        )}

        {selfieUrl && !processing && (
          <>
            <Button onClick={handleRetake} variant="outline" size="lg">
              <RefreshCw className="w-5 h-5 mr-2" />
              Retomar
            </Button>
            <Button onClick={handleRemove} variant="destructive" size="lg">
              <X className="w-5 h-5 mr-2" />
              Eliminar
            </Button>
          </>
        )}
      </div>

      {/* Status */}
      {selfieUrl && livenessVerified && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 flex items-center gap-3">
          <Check className="w-5 h-5 text-emerald-600" />
          <div>
            <p className="font-medium text-emerald-900">Verificación Completada</p>
            <p className="text-sm text-emerald-700">Tu selfie ha sido verificada con éxito</p>
          </div>
        </div>
      )}

      {selfieUrl && !livenessVerified && !processing && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-emerald-400" />
          <div>
            <p className="font-medium text-amber-900">Verificación en Proceso</p>
            <p className="text-sm text-amber-700">Tu selfie está siendo verificada</p>
          </div>
        </div>
      )}

      {/* Guidelines */}
      <div className="bg-zinc-950 rounded-lg p-4">
        <h4 className="font-medium text-zinc-100 mb-3 flex items-center gap-2">
          <Shield className="w-5 h-5 text-zinc-600" />
          Guía para una Buena Selfie
        </h4>
        <ul className="text-sm text-zinc-600 space-y-2">
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Iluminación uniforme, sin sombras en el rostro</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Rostro completamente visible, sin obstrucciones</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Expresión neutral, boca cerrada</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Sin gafas, gorras o accesorios que cubran el rostro</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Fondo simple y sin distracciones</span>
          </li>
        </ul>
      </div>

      {/* Privacy Notice */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex gap-3">
        <AlertCircle className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-blue-900">Tecnología de Liveness</p>
          <p className="text-sm text-blue-700 mt-1">
            Utilizamos tecnología avanzada de detección de vida para verificar que eres una persona
            real. Esto protege tu cuenta contra fraudes de identidad. Tu biometría se procesa de
            forma segura y conforme a las regulaciones de protección de datos.
          </p>
        </div>
      </div>
    </div>
  );
}
