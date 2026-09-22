/**
 * Service Worker Registration Component
 * Registra el Service Worker para PWA functionality
 * - Caching offline support
 * - Network-first strategies para APIs
 * - Cache-first strategies para assets
 */

'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegistration() {
  useEffect(() => {
    // Solo registrar en el navegador (client-side)
    if (typeof window === 'undefined') {
      return;
    }

    // NO registrar service worker en desarrollo para evitar conflictos con HMR
    if (process.env.NODE_ENV === 'development') {
      console.log('[SW] Service Worker disabled in development mode');
      return;
    }

    if (!('serviceWorker' in navigator)) {
      console.log('[SW] Service Worker not supported');
      return;
    }

    const registerServiceWorker = async () => {
      try {
        const registration = await navigator.serviceWorker.register(
          '/service-worker.js',
          {
            scope: '/',
          }
        );

        console.log('[SW] Registered successfully:', registration);

        // Listener para actualizaciones
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;

          newWorker.addEventListener('statechange', () => {
            if (
              newWorker.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              console.log('[SW] New version available, please refresh');
              // Aquí puedes notificar al usuario sobre una actualización disponible
            }
          });
        });
      } catch (error) {
        console.error('[SW] Registration failed:', error);
      }
    };

    // Registrar cuando el sitio esté completamente cargado
    window.addEventListener('load', registerServiceWorker);

    return () => {
      window.removeEventListener('load', registerServiceWorker);
    };
  }, []);

  return null;
}
