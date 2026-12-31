'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X, Download, HelpCircle } from 'lucide-react';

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
  const [showHelp, setShowHelp] = useState(false);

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

  const helpTrigger = (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setShowHelp(true)}
      onMouseLeave={() => setShowHelp(false)}
    >
      <button
        type="button"
        onClick={() => setShowHelp((prev) => !prev)}
        onFocus={() => setShowHelp(true)}
        onBlur={() => setShowHelp(false)}
        aria-label="¿Qué es una App PWA?"
        aria-expanded={showHelp}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      {showHelp && (
        <div
          role="tooltip"
          className="absolute bottom-full left-0 mb-2 w-64 rounded-lg border border-zinc-700 bg-zinc-950 p-2.5 text-left text-xs leading-relaxed text-zinc-200 shadow-xl"
        >
          <p className="font-semibold text-zinc-100">¿Qué es una App PWA?</p>
          <p className="mt-1 text-zinc-300">
            Es la app oficial de ByeBut. Se instala directo desde tu navegador (sin APK ni tiendas
            externas), ocupa muy poco y la podés quitar cuando quieras.
          </p>
          <Link
            href="/mobile"
            className="mt-1.5 inline-block font-medium text-emerald-400 underline underline-offset-2 hover:text-emerald-300"
          >
            Hacé clic acá para ver cómo funciona
          </Link>
        </div>
      )}
    </span>
  );

  // iOS manual installation guide
  if (isIOS) {
    return (
      <div className="fixed bottom-3 left-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 rounded-xl border border-zinc-700 bg-zinc-900/95 p-3 text-sm text-zinc-100">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-1.5 font-semibold">
              <span>App PWA</span>
              <span className="text-[11px] font-normal text-zinc-400">
                (Descargá la app desde tu navegador)
              </span>
              {helpTrigger}
            </div>
            <div className="mt-0.5 text-xs text-gray-400">
              Tocá el botón de compartir y seleccioná &quot;Agregar a pantalla de inicio&quot;
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className="ml-2 p-1.5 hover:bg-zinc-800 rounded-lg touch-target"
            aria-label="Cerrar aviso de instalación"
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
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Download className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 font-semibold">
              <span>App PWA</span>
              <span className="text-[11px] font-normal text-zinc-400">
                (Descargá la app desde tu navegador)
              </span>
              {helpTrigger}
            </div>
            <div className="text-xs text-gray-400">
              Instalala en tu celular o compu, sin tiendas externas.{' '}
              <Link
                href="/mobile"
                className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300"
              >
                Más info acá
              </Link>
            </div>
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
            aria-label="Cerrar aviso de instalación"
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
