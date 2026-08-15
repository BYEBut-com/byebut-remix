import { useState, useRef, useEffect } from 'react';
import { Camera, Keyboard, X, CheckCircle, AlertCircle } from 'lucide-react';

interface LinkDeviceModalProps {
  isOpen?: boolean;
  registrationCode?: string;
  onCodeChange?: (code: string) => void;
  onLink?: () => void;
  onClose?: () => void;
}

export default function LinkDeviceModal({
  isOpen = false,
  registrationCode = '',
  onCodeChange = () => {},
  onLink = () => {},
  onClose = () => {}
}: LinkDeviceModalProps) {
  const [useQRScanner, setUseQRScanner] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (useQRScanner && isOpen) {
      startQRScanner();
    } else {
      stopQRScanner();
    }
    
    return () => stopQRScanner();
  }, [useQRScanner, isOpen]);

  const startQRScanner = async () => {
    try {
      setIsScanning(true);
      setScannerError(null);
      
      // Request camera access
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment' } 
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        
        // Start QR detection loop
        detectQRCode();
      }
    } catch (error) {
      console.error('Camera access error:', error);
      setScannerError('No se pudo acceder a la cámara. Verifica los permisos.');
      setIsScanning(false);
      setUseQRScanner(false);
    }
  };

  const stopQRScanner = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsScanning(false);
  };

  const detectQRCode = async () => {
    if (!isScanning || !videoRef.current || !canvasRef.current) return;

    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      
      if (video.readyState === video.HAVE_ENOUGH_DATA && context) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
        
        // Here you would integrate a QR code detection library
        // For now, this is a placeholder for the actual implementation
        // In production, use a library like jsQR or html5-qrcode
        
        // Simulate QR detection (remove this in production)
        // const code = detectQRFromImage(imageData);
        // if (code && code.length === 6) {
        //   onCodeChange(code);
        //   stopQRScanner();
        //   onLink();
        //   return;
        // }
      }
      
      // Continue scanning
      requestAnimationFrame(detectQRCode);
    } catch (error) {
      console.error('QR detection error:', error);
      setScannerError('Error al detectar QR code');
    }
  };

  const handleManualCodeSubmit = () => {
    if (registrationCode.length === 6) {
      onLink();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">Vincular dispositivo</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!useQRScanner ? (
          <>
            <p className="text-sm text-slate-400">
              Elige cómo quieres vincular el dispositivo del menor:
            </p>

            {/* QR Scanner Option */}
            <button
              onClick={() => setUseQRScanner(true)}
              className="w-full p-4 bg-slate-800/50 border border-slate-700 rounded-xl hover:border-teal-600 transition-all flex items-center gap-4"
            >
              <div className="w-12 h-12 bg-teal-500/20 rounded-lg flex items-center justify-center">
                <Camera className="w-6 h-6 text-teal-400" />
              </div>
              <div className="text-left">
                <h4 className="font-semibold text-white">Escanear QR Code</h4>
                <p className="text-xs text-slate-400">Usa la cámara de tu celular</p>
              </div>
            </button>

            {/* Manual Code Option */}
            <div className="p-4 bg-slate-800/50 border border-slate-700 rounded-xl">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 bg-indigo-500/20 rounded-lg flex items-center justify-center">
                  <Keyboard className="w-6 h-6 text-indigo-400" />
                </div>
                <div className="text-left">
                  <h4 className="font-semibold text-white">Código Manual</h4>
                  <p className="text-xs text-slate-400">Ingresa el código de 6 dígitos</p>
                </div>
              </div>

              <input
                type="text"
                value={registrationCode}
                onChange={(e) => onCodeChange(e.target.value.toUpperCase())}
                placeholder="Ej: ABC123"
                maxLength={6}
                className="w-full px-4 py-3 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-center text-lg uppercase focus:outline-none focus:border-teal-600 transition-colors"
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={onClose}
                className="flex-1 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-sm font-bold text-white transition-all cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleManualCodeSubmit}
                disabled={registrationCode.length !== 6}
                className="flex-1 px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed rounded-xl text-sm font-bold text-white transition-all cursor-pointer"
              >
                Vincular
              </button>
            </div>
          </>
        ) : (
          <>
            {/* QR Scanner Interface */}
            <div className="space-y-4">
              <p className="text-sm text-slate-400 text-center">
                Apunta tu cámara al QR code que aparece en el dispositivo
              </p>

              {scannerError ? (
                <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-3">
                  <AlertCircle className="w-5 h-5 text-red-400" />
                  <p className="text-sm text-red-400">{scannerError}</p>
                </div>
              ) : (
                <div className="relative bg-black rounded-xl overflow-hidden aspect-square">
                  <video
                    ref={videoRef}
                    className="w-full h-full object-cover"
                    playsInline
                    muted
                  />
                  <canvas ref={canvasRef} className="hidden" />
                  
                  {/* QR Scanner Overlay */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-48 h-48 border-2 border-teal-400 rounded-lg relative">
                      <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-teal-400" />
                      <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-teal-400" />
                      <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-teal-400" />
                      <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-teal-400" />
                    </div>
                  </div>

                  {isScanning && (
                    <div className="absolute bottom-4 left-0 right-0 text-center">
                      <div className="inline-flex items-center gap-2 px-4 py-2 bg-black/70 rounded-full">
                        <div className="w-2 h-2 bg-teal-400 rounded-full animate-pulse" />
                        <span className="text-xs text-white">Escaneando...</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Detected Code Display */}
              {registrationCode.length === 6 && (
                <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-xl flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-green-400" />
                  <div className="flex-1">
                    <p className="text-sm text-green-400 font-semibold">Código detectado</p>
                    <p className="text-lg font-mono text-white">{registrationCode}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setUseQRScanner(false);
                  stopQRScanner();
                }}
                className="flex-1 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-sm font-bold text-white transition-all cursor-pointer"
              >
                <Keyboard className="w-4 h-4 inline mr-2" />
                Código Manual
              </button>
              <button
                onClick={() => {
                  stopQRScanner();
                  if (registrationCode.length === 6) {
                    onLink();
                  }
                }}
                disabled={registrationCode.length !== 6}
                className="flex-1 px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed rounded-xl text-sm font-bold text-white transition-all cursor-pointer"
              >
                <CheckCircle className="w-4 h-4 inline mr-2" />
                Vincular
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}