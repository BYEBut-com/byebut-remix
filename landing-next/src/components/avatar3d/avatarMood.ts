/**
 * avatarMood — estado de ánimo persistente del Avatar3D (solo mascota).
 *
 * Mood en [-2, +2] guardado en AvatarMemory (localStorage + Supabase
 * via syncAvatarMemory). Sube con interacciones positivas (charlas
 * alegres, clicks, forjas) y baja con negativas (respuestas tristes,
 * errores de chat). Decae hacia 0 con el tiempo (~1 punto cada 6h).
 *
 * Efectos en Avatar3D:
 *  - mood >= +1 → más auto-emotes positivos y frases alegres.
 *  - mood <= -1 → menos auto-emotes, el avatar "está bajón".
 * Ritmo circadiano: frases idle extra por franja horaria.
 */

import { loadAvatarMemory, saveAvatarMemory, syncAvatarMemory } from './avatarMemory';
import type { AvatarCharacterId } from './avatarRig';
import { randomItem, pickIdlePhrase } from './avatarEmotes';

export type MoodTone = 'low' | 'neutral' | 'high';

const MOOD_MIN = -2;
const MOOD_MAX = 2;
/** Decaimiento: 1 punto de ánimo cada 6 horas sin estímulo. */
const DECAY_PER_HOUR = 1 / 6;

function clampMood(v: number): number {
  return Math.max(MOOD_MIN, Math.min(MOOD_MAX, v));
}

/** Mood actual con decaimiento por tiempo aplicado (sin persistir aún). */
export function avatarMoodNow(): number {
  const mem = loadAvatarMemory();
  const mood = mem.mood ?? 0;
  if (mood === 0 || !mem.moodUpdatedAt) return mood;
  const elapsedH = (Date.now() - new Date(mem.moodUpdatedAt).getTime()) / 3_600_000;
  if (elapsedH <= 0) return mood;
  const decayed =
    mood > 0
      ? Math.max(0, mood - elapsedH * DECAY_PER_HOUR)
      : Math.min(0, mood + elapsedH * DECAY_PER_HOUR);
  return clampMood(decayed);
}

export function avatarMoodTone(): MoodTone {
  const m = avatarMoodNow();
  return m >= 0.6 ? 'high' : m <= -0.6 ? 'low' : 'neutral';
}

/** Suma delta al ánimo y persiste (con sync Supabase fire-and-forget). */
export function bumpAvatarMood(delta: number): number {
  const mem = loadAvatarMemory();
  const current = avatarMoodNow();
  const next = clampMood(current + delta);
  mem.mood = Math.abs(next) < 0.05 ? 0 : next;
  mem.moodUpdatedAt = new Date().toISOString();
  saveAvatarMemory(mem);
  void syncAvatarMemory();
  return mem.mood;
}

// ─── Ritmo circadiano ────────────────────────────────────────────────
// Frases idle extra por franja horaria (hora local del usuario).

const NIGHT = [23, 24, 1, 2, 3, 4, 5];
const MORNING = [6, 7, 8, 9, 10, 11];
const AFTERNOON = [12, 13, 14, 15, 16, 17, 18, 19, 20];

const TIME_PHRASES: Record<'night' | 'morning' | 'afternoon', string[]> = {
  night: [
    'Trasnochando? Yo también, pero con onda.',
    'De madrugada todo se ve más misterioso.',
    'Si dormís, soñaré con bucles infinitos.',
  ],
  morning: [
    'Buen día. Hoy es una página nueva.',
    'Mañana fresca, código fresco.',
    'Arriba que es un buen día para crear.',
  ],
  afternoon: [
    'La tarde pide un cafecito y un buen deploy.',
    'Mediodía: ni muy temprano ni muy tarde.',
    'Tarde productiva = mañana tranquila.',
  ],
};

function timeSlot(): keyof typeof TIME_PHRASES {
  const h = new Date().getHours();
  if (NIGHT.includes(h)) return 'night';
  if (MORNING.includes(h)) return 'morning';
  return 'afternoon';
}

/**
 * Frase idle con flavor circadiano + estado de ánimo:
 * mood bajo → frases más tranquilas; mood alto → más energía.
 * El personaje tiene prioridad (sus frases propias ganan).
 */
export function pickTimedIdlePhrase(character?: AvatarCharacterId | null): string {
  const mood = avatarMoodNow();
  // Mood muy bajo: el avatar no fuerza alegría — frase neutra/quieta.
  if (mood <= -1) {
    return randomItem([
      'Acá estoy, tranqui.',
      'Hoy voy más bajito, pero estoy.',
      'Cuando quieras, charlamos.',
    ]);
  }
  // 25% de las veces suelta una frase de la franja horaria.
  // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
  if (Math.random() < 0.25) {
    return randomItem(TIME_PHRASES[timeSlot()]);
  }
  return pickIdlePhrase(character);
}
