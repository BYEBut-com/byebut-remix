'use client';

/**
 * DashboardAvatar — monta el Avatar3D en un vertical con su personaje
 * y contexto default. La skin elegida por el usuario sigue siendo
 * global (localStorage 'byebut-avatar-skin'): el default solo aplica
 * cuando nunca eligió personaje.
 *
 * Posición persistida por vertical (storageKey propio) para que no
 * pise la posición de la landing ni la de otros dashboards.
 */

import { Avatar3D } from './Avatar3D';

interface VerticalAvatarConfig {
  skinId: string;
  hint: string;
}

const VERTICAL_AVATARS: Record<string, VerticalAvatarConfig> = {
  family: {
    skinId: 'iria',
    hint: 'el dashboard de familias y bienestar digital parental',
  },
  school: {
    skinId: 'archivo',
    hint: 'el dashboard escolar y de estudiantes',
  },
  enterprise: {
    skinId: 'brujula',
    hint: 'el dashboard empresarial y de equipos de trabajo',
  },
  healthcare: {
    skinId: 'marea',
    hint: 'el dashboard de salud y bienestar clínico',
  },
  government: {
    skinId: 'personal',
    hint: 'el dashboard de gobierno y servicios públicos',
  },
  retail: {
    skinId: 'polilla',
    hint: 'el dashboard de retail y comercio',
  },
  esg: {
    skinId: 'marea',
    hint: 'el dashboard de sostenibilidad y reportes ESG',
  },
  wallet: {
    skinId: 'brujula',
    hint: 'el dashboard de wallet y cripto',
  },
};

export function DashboardAvatar({ vertical }: { vertical: keyof typeof VERTICAL_AVATARS }) {
  const cfg = VERTICAL_AVATARS[vertical];
  if (!cfg) return null;
  return (
    <Avatar3D
      soul="mascot"
      storageKey={`byebut:avatar3d:${vertical}-pos`}
      defaultSkinId={cfg.skinId}
      contextHint={cfg.hint}
    />
  );
}
