'use client';

import { useEffect } from 'react';
import { applyCraftTheme, CRAFT_PRESETS, type CraftPresetId } from '@/lib/motion-craft';

const STORAGE_KEY = 'byebut-craft-preset';

/**
 * Puente global de Design Tokens: aplica el preset activo en `:root`
 * para que todas las rutas de `landing-next` compartan fondo, paleta y física.
 */
export function CraftThemeBridge({
  defaultPreset = 'sovereign-dark',
}: {
  defaultPreset?: CraftPresetId;
}) {
  useEffect(() => {
    let initial: CraftPresetId = defaultPreset;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) as CraftPresetId | null;
      if (saved && saved in CRAFT_PRESETS) {
        initial = saved;
      }
    } catch {
      // localStorage no disponible
    }
    applyCraftTheme(initial);

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue && e.newValue in CRAFT_PRESETS) {
        applyCraftTheme(e.newValue as CraftPresetId);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [defaultPreset]);

  return null;
}
