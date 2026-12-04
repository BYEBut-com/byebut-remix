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
      // Diferir el prompt: no interrumpir la primera impresión del usuario.
      // Se muestra una sola vez por sesión, ~8s después de que el browser lo ofrece.
      if (sessionStorage.getItem('pwa-prompt-shown')) return;
      setTimeout(() => {
        if (!sessionStorage.getItem('pwa-prompt-shown')) {
          sessionStorage.setItem('pwa-prompt-shown', '1');
          setShowPrompt(true);
        }
      }, 8000);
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
      <div className="fixed bottom-3 left-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 rounded-xl border border-zinc-700 bg-zinc-900/95 p-3 text-sm text-zinc-100">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="font-semibold">Agregar a pantalla de inicio</div>
            <div className="text-gray-400 text-xs">
              Tocá el botón de compartir y seleccioná "Agregar a pantalla de inicio"
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className="ml-2 p-1.5 hover:bg-zinc-800 rounded-lg touch-target"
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
    <div className="fixed bottom-3 left-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 rounded-xl border border-emerald-500/40 bg-zinc-900/95 p-3 text-zinc-100">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 flex-1">
          <Download className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <div>
            <div className="font-semibold">Instalar App</div>
            <div className="text-xs text-gray-400">Instalá ByeBut en tu pantalla de inicio</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleInstall}
            className="px-3 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold rounded-lg touch-target whitespace-nowrap"
          >
            Instalar
          </button>
          <button
            onClick={handleDismiss}
            className="p-1.5 hover:bg-zinc-800 rounded-lg touch-target"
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
