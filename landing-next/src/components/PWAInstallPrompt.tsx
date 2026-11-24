'use client';

import { useEffect, useState } from 'react';
import { X, Download } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
}

interface PWAInstallPromptProps {
  suppress?: boolean;
}

export function PWAInstallPrompt({ suppress = false }: PWAInstallPromptProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    // Detect iOS
    const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent) && !('MSStream' in window);
    setIsIOS(isIOSDevice);

    // Handle beforeinstallprompt event (Android Chrome)
    const handleBeforeInstallPrompt = (event: BeforeInstallPromptEvent) => {
      event.preventDefault();
      setDeferredPrompt(event);
      setShowPrompt(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Hide prompt if app is installed
    window.addEventListener('appinstalled', () => {
      setShowPrompt(false);
      setDeferredPrompt(null);
    });

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log('[PWA] User response to install prompt:', outcome);

    setDeferredPrompt(null);
    setShowPrompt(false);
  };

  const handleDismiss = () => {
    setShowPrompt(false);
  };

  if (!showPrompt || suppress) return null;

  // iOS manual installation guide
  if (isIOS) {
    return (
      <div className="fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-gray-800 p-4 text-white text-sm z-50">
        <div className="flex items-start justify-between max-w-md mx-auto">
          <div className="flex-1">
            <div className="font-semibold mb-1">Agregar a pantalla de inicio</div>
            <div className="text-gray-400 text-xs">
              Tocá el botón de compartir y seleccioná "Agregar a pantalla de inicio"
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className="ml-2 p-1 hover:bg-gray-800 rounded touch-target"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // Android Chrome install prompt
  return (
    <div className="fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-blue-600 p-4 text-white z-50">
      <div className="flex items-center justify-between max-w-md mx-auto">
        <div className="flex items-center gap-3 flex-1">
          <Download className="w-5 h-5 text-blue-500 flex-shrink-0" />
          <div>
            <div className="font-semibold">Instalar App</div>
            <div className="text-sm text-gray-400">Instalá ByeBut en tu pantalla de inicio</div>
          </div>
        </div>
        <div className="flex items-center gap-2 ml-4">
          <button
            onClick={handleInstall}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded touch-target whitespace-nowrap"
          >
            Instalar
          </button>
          <button
            onClick={handleDismiss}
            className="p-2 hover:bg-gray-800 rounded touch-target"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <style jsx>{`
        @supports (padding: max(0px)) {
          .touch-target {
            padding: max(8px, calc((44px - 1em) / 2));
            min-width: 44px;
            min-height: 44px;
          }
        }
      `}</style>
    </div>
  );
}
