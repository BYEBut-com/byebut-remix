/**
 * voicePacks — catálogo de "voice packs" paramétricos (capa design).
 *
 * Un voice pack = voz base Piper (.onnx) + diseño de voz (pitch/tempo/EQ)
 * + metadatos (locale, licencia, verticales). Los JSON viven en
 * `tools/piper/voicepacks/<id>.json` y son versionables: una voz = asset.
 *
 * Resolución: `voice_profile.voice_pack` (explícito) o `voice_profile.voice_id`
 * si coincide con un pack. El pack aporta `base_voice` + `design`; el request
 * puede pisar `design` puntualmente vía `config.design`.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = join(HERE, '..', '..');
export const VOICEPACKS_DIR =
  process.env.BYEBUT_PIPER_VOICEPACKS_DIR ||
  join(REPO_ROOT, 'tools', 'piper', 'voicepacks');

/** Parámetros de diseño de voz aplicados con ffmpeg post-Piper. */
export interface VoiceDesign {
  /** Multiplicador de pitch (0.8–1.3). 1.04 = apenas más agudo. */
  pitch?: number;
  /** Multiplicador de tempo (0.8–1.3). >1 = más rápido. */
  tempo?: number;
  /** Graves en dB (-12..+12), filtro paso-alto 120Hz. */
  eq_bass?: number;
  /** Agudos en dB (-12..+12), filtro paso-alto 7.5kHz. */
  eq_treble?: number;
  /** Presencia en dB (-12..+12), realce ~3.2kHz (claridad de consonantes). */
  presence?: number;
}

export interface VoicePack {
  id: string;
  name: string;
  base_voice: string;
  locale?: string;
  license?: string;
  verticals?: string[];
  design?: VoiceDesign;
}

let cache: VoicePack[] | null = null;

export function listVoicePacks(): VoicePack[] {
  if (cache) return cache;
  cache = [];
  if (!existsSync(VOICEPACKS_DIR)) return cache;
  for (const file of readdirSync(VOICEPACKS_DIR)) {
    if (!file.endsWith('.json')) continue;
    try {
      const pack = JSON.parse(
        readFileSync(join(VOICEPACKS_DIR, file), 'utf8')
      ) as VoicePack;
      if (pack && typeof pack.id === 'string' && typeof pack.base_voice === 'string') {
        cache.push(pack);
      }
    } catch {
      /* pack inválido: se saltea, no rompe el catálogo */
    }
  }
  return cache;
}

export function resolveVoicePack(id: string | undefined): VoicePack | undefined {
  if (!id) return undefined;
  return listVoicePacks().find((p) => p.id === id);
}
