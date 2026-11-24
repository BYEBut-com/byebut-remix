import type { ComponentType, SVGProps } from 'react';
import type { AvatarCharacterId } from './avatarRig';
import { GlyphRobot, GlyphFox, GlyphDog, GlyphGhost, GlyphBrain } from './avatarGlyphs';

/**
 * AvatarSkin = un PERSONAJE del avatar (no solo color).
 * `character` elige el cuerpo procedural del rig; `palette` define los
 * colores semánticos (shell=cuerpo, face=morro/panza, accent=nariz/
 * visor, primary=ojos/core, glow=halo).
 */
export interface AvatarSkin {
  id: string;
  name: string;
  character: AvatarCharacterId;
  /** Glifo SVG propio del personaje (no emoji genérico). */
  glyph: ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;
  description: string;
  /** Color principal (borde del botón, tint del avatar). */
  primary: string;
  /** Color de acento (segundo tono del gradiente). */
  accent: string;
  borderColor: string;
  glowColor: string;
  /** Paleta semántica completa del rig (hex). Campos faltantes usan el
   *  default del builder. shell=cuerpo, face=morro/panza, accent=
   *  nariz/visor, primary=ojos/core, glow=halo. */
  palette?: {
    shell?: string;
    shellDark?: string;
    face?: string;
    accent?: string;
    primary?: string;
    glow?: string;
  };
}

export const AVATAR_SKINS: AvatarSkin[] = [
  {
    id: 'byte',
    name: 'Byte',
    character: 'robot',
    glyph: GlyphRobot,
    description: 'El robot mascota original de ByeBut',
    primary: '#10b981',
    accent: '#d4af37',
    borderColor: '#10b981',
    glowColor: '#10b981',
  },
  {
    id: 'zorro',
    name: 'Zorro',
    character: 'fox',
    glyph: GlyphFox,
    description: 'Zorro del código — orejas triangulares y cola poblada',
    primary: '#f97316',
    accent: '#fbbf24',
    borderColor: '#f97316',
    glowColor: '#fb923c',
    palette: {
      shell: '#f97316',
      shellDark: '#7c2d12',
      face: '#fef3c7',
      accent: '#1c1917',
      primary: '#fbbf24',
      glow: '#fb923c',
    },
  },
  {
    id: 'perro',
    name: 'Perro',
    character: 'dog',
    glyph: GlyphDog,
    description: 'Perro guardián — orejas caídas, lengua y cola que mueve',
    primary: '#d97706',
    accent: '#fbbf24',
    borderColor: '#d97706',
    glowColor: '#f59e0b',
    palette: {
      shell: '#f59e0b',
      shellDark: '#92400e',
      face: '#fef3c7',
      accent: '#292524',
      primary: '#fde047',
      glow: '#facc15',
    },
  },
  {
    id: 'fantasma',
    name: 'Fantasma',
    character: 'ghost',
    glyph: GlyphGhost,
    description: 'Fantasma del repo — flota sobre el hover ring',
    primary: '#a78bfa',
    accent: '#67e8f9',
    borderColor: '#a78bfa',
    glowColor: '#c4b5fd',
    palette: {
      shell: '#e2e8f0',
      shellDark: '#94a3b8',
      face: '#1e293b',
      accent: '#67e8f9',
      primary: '#a78bfa',
      glow: '#c4b5fd',
    },
  },
  {
    id: 'cerebro',
    name: 'Cerebro',
    character: 'brain',
    glyph: GlyphBrain,
    description: 'Cerebro neural — surcos y antenas de neuronas',
    primary: '#f472b6',
    accent: '#fda4af',
    borderColor: '#f472b6',
    glowColor: '#fb7185',
    palette: {
      shell: '#f9a8d4',
      shellDark: '#be185d',
      face: '#fdf2f8',
      accent: '#fda4af',
      primary: '#f472b6',
      glow: '#f9a8d4',
    },
  },
  {
    id: 'nix',
    name: 'Nix',
    character: 'robot',
    glyph: GlyphRobot,
    description: 'Variante neón del robot — púrpura y cian',
    primary: '#7c3aed',
    accent: '#06b6d4',
    borderColor: '#7c3aed',
    glowColor: '#a78bfa',
    palette: {
      shell: '#1e1b4b',
      shellDark: '#0f0a2e',
      face: '#312e81',
      accent: '#22d3ee',
      primary: '#a78bfa',
      glow: '#67e8f9',
    },
  },
  {
    id: 'sol',
    name: 'Sol',
    character: 'dog',
    glyph: GlyphDog,
    description: 'Variante dorada del perro — amarillo y ámbar',
    primary: '#eab308',
    accent: '#f97316',
    borderColor: '#eab308',
    glowColor: '#facc15',
    palette: {
      shell: '#eab308',
      shellDark: '#a16207',
      face: '#fef9c3',
      accent: '#713f12',
      primary: '#fde047',
      glow: '#facc15',
    },
  },
];

export const DEFAULT_AVATAR_SKIN = AVATAR_SKINS[0];

export function getAvatarSkinById(id: string): AvatarSkin {
  return AVATAR_SKINS.find((skin) => skin.id === id) ?? DEFAULT_AVATAR_SKIN;
}
