/**
 * avatarEmotes — catálogo de emociones y frases del avatar ByeBut.
 *
 * Frases en español rioplatense (es-UY), tono cercano y con la voz de marca.
 * Todo hardcodeado: cero dependencia de red, fallback instantáneo siempre.
 * `pickPhrase`/`pickIdlePhrase` aceptan el personaje activo y anteponen
 * sus frases propias (avatarPersona.ts) a las genéricas.
 */

import type { AvatarCharacterId } from './avatarRig';
import { personaPhrasesFor } from './avatarPersona';

export type Emote = 'idle' | 'happy' | 'wave' | 'thinking' | 'excited' | 'sad' | 'surprised';

export interface EmoteDef {
  id: Emote;
  /** Duración de la animación en ms. */
  durationMs: number;
  /** Probabilidad de soltar una frase al disparar el emote (0-1). */
  phraseChance: number;
  phrases: string[];
}

export const EMOTES: Record<Emote, EmoteDef> = {
  idle: {
    id: 'idle',
    durationMs: 0,
    phraseChance: 0,
    phrases: [],
  },
  happy: {
    id: 'happy',
    durationMs: 2200,
    phraseChance: 0.7,
    phrases: [
      '¡Qué bueno verte por acá!',
      'Me encanta esta energía.',
      'Sonreír es gratis y funciona.',
      'Hoy pinta lindo, ¿no?',
    ],
  },
  wave: {
    id: 'wave',
    durationMs: 2400,
    phraseChance: 0.8,
    phrases: [
      '¡Hola! Soy Bye, tu guía.',
      '¿Todo bien por esos laudos?',
      'Arrastrame a donde quieras, dale.',
      '¡Ey! ¿Me llevás?',
    ],
  },
  thinking: {
    id: 'thinking',
    durationMs: 3200,
    phraseChance: 0.6,
    phrases: [
      'Hmm, dejame pensar...',
      'Buena pregunta. ¿Sabés qué?',
      'Estoy procesando, un toque.',
      'Interesante... ¿viste eso?',
    ],
  },
  excited: {
    id: 'excited',
    durationMs: 2000,
    phraseChance: 0.8,
    phrases: [
      '¡Esto está buenísimo!',
      '¡Vamos todavía!',
      '¡Qué nivel, che!',
      '¡Me encanta, me encanta!',
    ],
  },
  sad: {
    id: 'sad',
    durationMs: 2600,
    phraseChance: 0.5,
    phrases: [
      'Ay... hoy no fue el día.',
      'A veces pasa, tranqui.',
      'Contame, ¿qué te pasa?',
      'No te preocupes, ya va a salir.',
    ],
  },
  surprised: {
    id: 'surprised',
    durationMs: 1800,
    phraseChance: 0.7,
    phrases: ['¡Ah! ¿En serio?', '¡No me digas!', '¿¡Viste eso!?', '¡Wow! Contame más.'],
  },
};

/** Frases de idle (se muestran sin emote, solo la burbuja). */
export const IDLE_PHRASES = [
  'Soy Bye. Arrastrame por la página.',
  'Tocame para saludar.',
  'Bienestar digital, pero con onda.',
  '¿Sabías que puedo flotar? Literal.',
];

export const NON_IDLE_EMOTES: Emote[] = [
  'happy',
  'wave',
  'thinking',
  'excited',
  'sad',
  'surprised',
];

export function randomItem<T>(arr: readonly T[]): T {
  // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
  return arr[Math.floor(Math.random() * arr.length)];
}

export function pickPhrase(emote: Emote, character?: AvatarCharacterId | null): string | null {
  const def = EMOTES[emote];
  const own = personaPhrasesFor(character, emote);
  const pool = own.length ? [...own, ...def.phrases] : def.phrases;
  // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
  if (!pool.length || Math.random() > def.phraseChance) return null;
  return randomItem(pool);
}

export function pickIdlePhrase(character?: AvatarCharacterId | null): string {
  const own = personaPhrasesFor(character, 'idle');
  return randomItem(own.length ? own : IDLE_PHRASES);
}
