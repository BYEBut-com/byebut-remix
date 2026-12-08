/**
 * avatarForge — generación procedural de avatares por seed.
 *
 * `forgeFromSeed(seed, character)` es determinista: mismo seed y personaje →
 * misma variante 3D, paleta, nombre y diseño de voz. Sin character conserva
 * el spec histórico para mantener compatibilidad con mints previos.
 *
 * Persistencia local: localStorage `byebut:avatar3d:forge`.
 * `null`/ausente = avatar ByeBut default (paleta original).
 */

import { AVATAR_RIG_VERSION, type AvatarCharacterId, type AvatarSpec } from './avatarRig';

/** Espejo frontend del contrato `config.design` del speech API. */
export interface ForgeVoiceDesign {
  pitch?: number;
  tempo?: number;
  eq_bass?: number;
  eq_treble?: number;
  presence?: number;
}

export interface ForgeSpec {
  seed: string;
  name: string;
  rig: AvatarSpec;
  voiceDesign: ForgeVoiceDesign;
}

const STORAGE_KEY = 'byebut:avatar3d:forge';

const NAMES = [
  'Byte',
  'Nyx',
  'Vex',
  'Kip',
  'Zed',
  'Momo',
  'Juno',
  'Pip',
  'Lux',
  'Neo',
  'Ivy',
  'Sol',
  'Ash',
  'Rue',
  'Bo',
  'Fen',
];

// PRNG determinista (mulberry32) — mismo seed, misma secuencia.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hsl(h: number, s: number, l: number): number {
  const sn = s / 100;
  const ln = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (v: number) =>
    Math.round(255 * v)
      .toString(16)
      .padStart(2, '0');
  return parseInt(`${to(f(0))}${to(f(8))}${to(f(4))}`, 16);
}

const round2 = (v: number) => Math.round(v * 100) / 100;
const range = (rng: () => number, min: number, max: number) => min + rng() * (max - min);

/** Spec del host del casino: paleta vino/dorado/rojo + voz enérgica. */
export const CASINO_HOST_SPEC: ForgeSpec = {
  seed: 'casino-host',
  name: 'Crupier-7',
  rig: {
    rig_version: AVATAR_RIG_VERSION,
    palette: {
      shell: 0x2a0f16,
      shellDark: 0x170a0e,
      face: 0x1c0d12,
      accent: 0xd4af37,
      primary: 0xe11d48,
      glow: 0xf5c542,
    },
  },
  voiceDesign: { pitch: 0.98, tempo: 1.05, presence: 2, eq_treble: 1.5 },
};

/** Genera el spec completo de un avatar a partir de un seed arbitrario. */
export function forgeFromSeed(seed: string, character?: AvatarCharacterId): ForgeSpec {
  const rng = mulberry32(hashSeed(seed));
  const hue = rng() * 360;
  const accentHue = (hue + 40 + rng() * 60) % 360;
  const primaryHue = (hue + 180 + rng() * 40) % 360;
  const name = `${NAMES[Math.floor(rng() * NAMES.length)]}-${10 + Math.floor(rng() * 89)}`;
  return {
    seed,
    name,
    rig: {
      rig_version: AVATAR_RIG_VERSION,
      ...(character ? { character, appearance_variant: (hashSeed(seed) % 3) as 0 | 1 | 2 } : {}),
      palette: {
        shell: hsl(hue, 28, 13),
        shellDark: hsl(hue, 32, 8),
        face: hsl(hue, 22, 16),
        accent: hsl(accentHue, 72, 55),
        primary: hsl(primaryHue, 82, 55),
        glow: hsl(primaryHue, 90, 60),
      },
    },
    voiceDesign: {
      pitch: round2(range(rng, 0.96, 1.08)),
      tempo: round2(range(rng, 0.95, 1.1)),
      eq_bass: round2(range(rng, -3, 3)),
      eq_treble: round2(range(rng, -1, 3)),
      presence: round2(range(rng, 0, 4)),
    },
  };
}

/** Seed aleatorio para "Forjar avatar" (crypto cuando está disponible). */
export function forgeRandomSpec(character?: AvatarCharacterId): ForgeSpec {
  let seed = '';
  try {
    const buf = new Uint8Array(8);
    crypto.getRandomValues(buf);
    seed = Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
    seed = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  }
  return forgeFromSeed(seed, character);
}

export function loadForgeSpec(): ForgeSpec | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ForgeSpec;
    if (!parsed || typeof parsed.seed !== 'string' || !parsed.rig) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveForgeSpec(spec: ForgeSpec): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(spec));
  } catch {
    /* storage bloqueado: el forge es best-effort */
  }
}

export function clearForgeSpec(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
}
