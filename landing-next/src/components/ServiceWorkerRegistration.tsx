/**
 * Service Worker Registration Component
 * En desarrollo: desregistra activamente cualquier SW previo y purga caches stale.
 * En produccion: registra el Service Worker para PWA functionality.
 */

'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (process.env.NODE_ENV === 'development') {
      console.log('[SW] Development mode: purging stale service workers and caches');
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then((registrations) => {
          registrations.forEach((reg) => {
            reg.unregister().then((success) => {
              if (success) console.log('[SW] Successfully unregistered stale service worker');
            });
          });
        });
      }
      if ('caches' in window) {
        caches.keys().then((keys) => {
          keys.forEach((key) => {
            caches.delete(key).then((success) => {
              if (success) console.log('[SW] Deleted stale cache:', key);
            });
          });
        });
      }
      return;
    }

    if (!('serviceWorker' in navigator)) {
      console.warn('[SW] Service Worker not supported');
      return;
    }

    const registerServiceWorker = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
        });
        console.log('[SW] Registered successfully in production:', registration);

        // Check for updates every 6 hours
        setInterval(
          () => {
            registration.update();
          },
          6 * 60 * 60 * 1000
        );
      } catch (error) {
        console.error('[SW] Registration failed:', error);
      }
    };

    window.addEventListener('load', registerServiceWorker);
    return () => {
      window.removeEventListener('load', registerServiceWorker);
    };
  }, []);

  return null;
}
