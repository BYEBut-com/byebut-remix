import type { AvatarCharacterId } from './avatarRig';

export interface AvatarSkin {
  id: string;
  name: string;
  character: AvatarCharacterId;
  description: string;
  primary: string;
  accent: string;
  borderColor: string;
  glowColor: string;
  palette: {
    shell: string;
    shellDark: string;
    face: string;
    accent: string;
    primary: string;
    glow: string;
    detail: string;
  };
}

export const AVATAR_SKINS: AvatarSkin[] = [
  {
    id: 'brujula',
    name: 'Brújula Viva',
    character: 'drone',
    description: 'Compás orbital de latón con visor, rotores y antena; se orienta con la mirada.',
    primary: '#dfb766',
    accent: '#72e0c3',
    borderColor: '#dfb766',
    glowColor: '#72e0c3',
    palette: {
      shell: '#263c4a',
      shellDark: '#09141f',
      face: '#0b1c28',
      accent: '#dfb766',
      primary: '#72e0c3',
      glow: '#72e0c3',
      detail: '#9e7a42',
    },
  },
  {
    id: 'iria',
    name: 'Iria',
    character: 'humanoid',
    description: 'Exploradora humana 3D con cabello, equipo y rostro expresivo.',
    primary: '#d8a777',
    accent: '#8ee2d0',
    borderColor: '#d8a777',
    glowColor: '#8ee2d0',
    palette: {
      shell: '#365a66',
      shellDark: '#10202c',
      face: '#d99c78',
      accent: '#d7a84f',
      primary: '#8ee2d0',
      glow: '#8ee2d0',
      detail: '#201a32',
    },
  },
  {
    id: 'polilla',
    name: 'Polilla de Cuarzo',
    character: 'moth',
    description: 'Criatura 3D de alas facetadas articuladas, ojos grandes y antenas luminosas.',
    primary: '#a5f3ed',
    accent: '#c6a9ff',
    borderColor: '#a5f3ed',
    glowColor: '#c6a9ff',
    palette: {
      shell: '#8be2e2',
      shellDark: '#31295f',
      face: '#e9ffff',
      accent: '#c6a9ff',
      primary: '#a5f3ed',
      glow: '#c6a9ff',
      detail: '#8e8eea',
    },
  },
  {
    id: 'archivo',
    name: 'Archivo Errante',
    character: 'book',
    description: 'Libro de tapa dura con lomo, páginas, señalador y rostro atento.',
    primary: '#dfcba6',
    accent: '#74d9d0',
    borderColor: '#dfcba6',
    glowColor: '#74d9d0',
    palette: {
      shell: '#263c4a',
      shellDark: '#09141f',
      face: '#dfcba6',
      accent: '#d7a84f',
      primary: '#74d9d0',
      glow: '#74d9d0',
      detail: '#927960',
    },
  },
  {
    id: 'marea',
    name: 'Marea',
    character: 'medusa',
    description: 'Medusa flotante con campana translúcida, núcleo luminoso y tentáculos móviles.',
    primary: '#47c8c0',
    accent: '#f4a78a',
    borderColor: '#47c8c0',
    glowColor: '#f4a78a',
    palette: {
      shell: '#2668a0',
      shellDark: '#16395f',
      face: '#b2fff3',
      accent: '#f4a78a',
      primary: '#47c8c0',
      glow: '#f4a78a',
      detail: '#83e9de',
    },
  },
  {
    id: 'personal',
    name: 'Tu Avatar',
    character: 'alien',
    description: 'Viajero alienígena de ojos expresivos y antenas; su seed determina el aspecto.',
    primary: '#8e8eea',
    accent: '#e2c47a',
    borderColor: '#8e8eea',
    glowColor: '#a5f3ed',
    palette: {
      shell: '#27304c',
      shellDark: '#17192c',
      face: '#d99c78',
      accent: '#e2c47a',
      primary: '#8e8eea',
      glow: '#a5f3ed',
      detail: '#41304a',
    },
  },
];

export const DEFAULT_AVATAR_SKIN = AVATAR_SKINS[0];

export function normalizeAvatarSkinId(id: string | null | undefined): string {
  return AVATAR_SKINS.find((skin) => skin.id === id)?.id ?? DEFAULT_AVATAR_SKIN.id;
}

export function getAvatarSkinById(id: string): AvatarSkin {
  return AVATAR_SKINS.find((skin) => skin.id === id) ?? DEFAULT_AVATAR_SKIN;
}
