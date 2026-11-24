'use client';

import { usePathname } from 'next/navigation';
import { PWAInstallPrompt } from './PWAInstallPrompt';

export function PWAInstallPromptWrapper() {
  const pathname = usePathname();
  // Ocultar banner PWA en rutas del IDE (/ide y /dashboard/ide)
  const suppress = pathname.startsWith('/ide') || pathname.startsWith('/dashboard/ide');

  return <PWAInstallPrompt suppress={suppress} />;
}
