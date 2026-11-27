import type { ComponentType, SVGProps } from 'react';
import type { AvatarCharacterId } from './avatarRig';
import {
  GlyphRobot,
  GlyphFox,
  GlyphDog,
  GlyphGhost,
  GlyphBrain,
  GlyphCat,
  GlyphOwl,
  GlyphRabbit,
  GlyphAlien,
  GlyphDragon,
  GlyphTurtle,
  GlyphMedusa,
  GlyphShark,
  GlyphDrone,
  GlyphAngel,
} from './avatarGlyphs';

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
   *  nariz/visor, primary=ojos/core, glow=halo, detail=rayas/orejas
   *  internas/púas/alas. */
  palette?: {
    shell?: string;
    shellDark?: string;
    face?: string;
    accent?: string;
    primary?: string;
    glow?: string;
    detail?: string;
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
  {
    id: 'michi',
    name: 'Michi',
    character: 'cat',
    glyph: GlyphCat,
    description: 'El gato calicó — orejas con interior rosa, bigotes y cola enroscada',
    primary: '#22c55e',
    accent: '#f43f5e',
    borderColor: '#fb923c',
    glowColor: '#fbbf24',
    palette: {
      shell: '#fb923c',
      shellDark: '#9a3412',
      face: '#fff7ed',
      accent: '#f43f5e',
      primary: '#22c55e',
      glow: '#fbbf24',
      detail: '#fda4af',
    },
  },
  {
    id: 'ululo',
    name: 'Ululo',
    character: 'owl',
    glyph: GlyphOwl,
    description: 'El búho nocturno — ojos enormes, mechones de plumas y pico dorado',
    primary: '#fde047',
    accent: '#f59e0b',
    borderColor: '#b45309',
    glowColor: '#fb923c',
    palette: {
      shell: '#92400e',
      shellDark: '#451a03',
      face: '#fef3c7',
      accent: '#f59e0b',
      primary: '#fde047',
      glow: '#fb923c',
      detail: '#78350f',
    },
  },
  {
    id: 'nimbo',
    name: 'Nimbo',
    character: 'rabbit',
    glyph: GlyphRabbit,
    description: 'El conejo de las nubes — orejas largas, dientes y cola esponjosa',
    primary: '#8b5cf6',
    accent: '#f472b6',
    borderColor: '#ec4899',
    glowColor: '#f0abfc',
    palette: {
      shell: '#f9a8d4',
      shellDark: '#9d174d',
      face: '#fdf2f8',
      accent: '#f472b6',
      primary: '#8b5cf6',
      glow: '#f0abfc',
      detail: '#fbcfe8',
    },
  },
  {
    id: 'zyx',
    name: 'Zyx',
    character: 'alien',
    glyph: GlyphAlien,
    description: 'El alienígena Zyx-9 — ojos enormes, antenas luminosas y piel lima',
    primary: '#f472b6',
    accent: '#22d3ee',
    borderColor: '#65a30d',
    glowColor: '#a3e635',
    palette: {
      shell: '#84cc16',
      shellDark: '#365314',
      face: '#ecfccb',
      accent: '#22d3ee',
      primary: '#f472b6',
      glow: '#a3e635',
      detail: '#3f6212',
    },
  },
  {
    id: 'brasa',
    name: 'Brasa',
    character: 'dragon',
    glyph: GlyphDragon,
    description: 'La cría de dragón — cuernos, alas de membrana, púas y cola-flecha',
    primary: '#fde047',
    accent: '#f59e0b',
    borderColor: '#dc2626',
    glowColor: '#fb7185',
    palette: {
      shell: '#dc2626',
      shellDark: '#7f1d1d',
      face: '#fef08a',
      accent: '#f59e0b',
      primary: '#fde047',
      glow: '#fb7185',
      detail: '#b91c1c',
    },
  },
  {
    id: 'capi',
    name: 'Capi',
    character: 'turtle',
    glyph: GlyphTurtle,
    description: 'La tortuga lenta pero segura — caparazón domo, aletas y placas',
    primary: '#38bdf8',
    accent: '#f97316',
    borderColor: '#0d9488',
    glowColor: '#2dd4bf',
    palette: {
      shell: '#0d9488',
      shellDark: '#134e4a',
      face: '#d9f99d',
      accent: '#f97316',
      primary: '#38bdf8',
      glow: '#2dd4bf',
      detail: '#115e59',
    },
  },
  {
    id: 'medusa',
    name: 'Medusa',
    character: 'medusa',
    glyph: GlyphMedusa,
    description: 'La medusa abisal — campana violeta, tentáculos y núcleo cian',
    primary: '#22d3ee',
    accent: '#f472b6',
    borderColor: '#a78bfa',
    glowColor: '#67e8f9',
    palette: {
      shell: '#a78bfa',
      shellDark: '#5b21b6',
      face: '#ede9fe',
      accent: '#f472b6',
      primary: '#22d3ee',
      glow: '#67e8f9',
      detail: '#f9a8d4',
    },
  },
  {
    id: 'tibu',
    name: 'Tibu',
    character: 'shark',
    glyph: GlyphShark,
    description: 'El tiburón chibi — aleta dorsal, cola doble, dientes y agallas',
    primary: '#38bdf8',
    accent: '#fb923c',
    borderColor: '#64748b',
    glowColor: '#7dd3fc',
    palette: {
      shell: '#64748b',
      shellDark: '#334155',
      face: '#f8fafc',
      accent: '#fb923c',
      primary: '#38bdf8',
      glow: '#7dd3fc',
      detail: '#475569',
    },
  },
  {
    id: 'volt',
    name: 'Volt',
    character: 'drone',
    glyph: GlyphDrone,
    description: 'El drone volador — visor oscuro, rotores y propulsores cian',
    primary: '#22d3ee',
    accent: '#facc15',
    borderColor: '#94a3b8',
    glowColor: '#67e8f9',
    palette: {
      shell: '#cbd5e1',
      shellDark: '#475569',
      face: '#334155',
      accent: '#facc15',
      primary: '#22d3ee',
      glow: '#67e8f9',
      detail: '#64748b',
    },
  },
  {
    id: 'serafin',
    name: 'Serafín',
    character: 'angel',
    glyph: GlyphAngel,
    description: 'El ángel serafín — túnica blanca, alas, halo dorado y cachetes',
    primary: '#818cf8',
    accent: '#fbbf24',
    borderColor: '#e2e8f0',
    glowColor: '#fcd34d',
    palette: {
      shell: '#f8fafc',
      shellDark: '#cbd5e1',
      face: '#fde68a',
      accent: '#fbbf24',
      primary: '#818cf8',
      glow: '#fcd34d',
      detail: '#e2e8f0',
    },
  },
];

export const DEFAULT_AVATAR_SKIN = AVATAR_SKINS[0];

export function getAvatarSkinById(id: string): AvatarSkin {
  return AVATAR_SKINS.find((skin) => skin.id === id) ?? DEFAULT_AVATAR_SKIN;
}
