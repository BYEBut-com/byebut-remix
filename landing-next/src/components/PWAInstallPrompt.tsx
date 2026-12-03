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
      <div className="fixed bottom-3 left-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 rounded-2xl border border-gray-700 bg-gray-900/95 p-3 text-sm text-white shadow-2xl backdrop-blur-xl">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="font-semibold">Agregar a pantalla de inicio</div>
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
    <div className="fixed bottom-3 left-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 rounded-2xl border border-blue-500/50 bg-gray-900/95 p-3 text-white shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 flex-1">
          <Download className="w-5 h-5 text-blue-500 flex-shrink-0" />
          <div>
            <div className="font-semibold">Instalar App</div>
            <div className="text-xs text-gray-400">Instalá ByeBut en tu pantalla de inicio</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleInstall}
            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl touch-target whitespace-nowrap"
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
