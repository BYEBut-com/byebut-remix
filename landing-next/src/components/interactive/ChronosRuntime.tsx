'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { publishChronosAgentBridge, resolveVerticalFromPath } from '@/lib/chronos-engine';
import { ChronosOmniCommand } from './ChronosOmniCommand';

/**
 * Runtime universal Chronos-UI 3026 montado una sola vez en RootLayout.
 * - Sincroniza `data-vertical` en `<html>` según la ruta activa.
 * - Publica `window.__BYEBUT_CHRONOS__` para agentes IA (Claude, Gemini, Devin, ChatGPT).
 * - Monta el portal Omni-Command (⌘K / Ctrl+K) en toda la plataforma.
 */
export function ChronosRuntime() {
  const pathname = usePathname();

  useEffect(() => {
    const vertical = resolveVerticalFromPath(pathname);
    document.documentElement.dataset.vertical = vertical;
    publishChronosAgentBridge(vertical);
  }, [pathname]);

  return <ChronosOmniCommand />;
}
