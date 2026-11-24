/**
 * piperTts — motor TTS local alternativo basado en Piper (VITS/ONNX).
 *
 * Voces en español en `tools/piper/voices/` (es_AR-daniela-high rioplatense,
 * es_MX-claude-high, es_MX-ald-medium). Binario self-contained en
 * `tools/piper/piper/piper.exe` (incluye espeak-ng-data y DLLs).
 *
 * Solo se invoca cuando `voice_profile.accent === 'spanish'`; el resto del
 * tráfico sigue yendo a Flite (inglés) vía rustBridge → rust-sidecar :8080.
 *
 * Contrato de salida idéntico a `/api/v1/speech/synthesize`: WAV en base64.
 * Pitch se aplica con ffmpeg (asetrate/aresample/atempo) solo si pitch !== 1.
 * Velocidad nativa vía `--length_scale` de Piper.
 */

import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { resolveVoicePack, type VoiceDesign } from './voicePacks.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);

const HERE = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = join(HERE, '..', '..');
const PIPER_BIN =
  process.env.BYEBUT_PIPER_BIN ||
  join(REPO_ROOT, 'tools', 'piper', 'piper', 'piper.exe');
const PIPER_DATA =
  process.env.BYEBUT_PIPER_ESPEAK_DATA ||
  join(REPO_ROOT, 'tools', 'piper', 'piper', 'espeak-ng-data');
const VOICES_DIR =
  process.env.BYEBUT_PIPER_VOICES_DIR ||
  join(REPO_ROOT, 'tools', 'piper', 'voices');

const SYNTHESIS_TIMEOUT_MS = 30_000;
const MAX_TEXT_BYTES = 2_048;

/** Voz por defecto del avatar/marca: daniela (es_AR, female, high). */
const SPANISH_VOICES: Record<string, string> = {
  female: 'es_AR-daniela-high',
  male: 'es_MX-claude-high',
  neutral: 'es_AR-daniela-high',
};

/** Catálogo de voces Piper disponibles (voice packs, fase 2). */
export const PIPER_VOICE_CATALOG = [
  {
    id: 'es_AR-daniela-high',
    name: 'Bye — rioplatense',
    gender: 'female',
    accent: 'spanish',
    locale: 'es-AR',
  },
  {
    id: 'es_MX-claude-high',
    name: 'Claude — México (masculina)',
    gender: 'male',
    accent: 'spanish',
    locale: 'es-MX',
  },
  {
    id: 'es_MX-ald-medium',
    name: 'Ald — México (masculina, liviana)',
    gender: 'male',
    accent: 'spanish',
    locale: 'es-MX',
  },
] as const;

// Cache LRU en memoria de WAVs: las frases de emotes y respuestas cortas
// se repiten mucho — un hit evita ~1-4s de inferencia Piper por request.
// BYEBUT_PIPER_CACHE=off desactiva; BYEBUT_PIPER_CACHE_MAX ajusta el tope.
const CACHE_ENABLED = process.env.BYEBUT_PIPER_CACHE !== 'off';
const CACHE_MAX = Number(process.env.BYEBUT_PIPER_CACHE_MAX || 100);
const ttsCache = new Map<string, Buffer>();

function cacheKey(
  text: string,
  voiceName: string,
  lengthScale: number,
  designSig: string
): string {
  return createHash('sha1')
    .update(`${voiceName}|${lengthScale.toFixed(3)}|${designSig}|${text}`)
    .digest('hex');
}

function cacheGet(key: string): Buffer | undefined {
  const hit = ttsCache.get(key);
  if (hit) {
    ttsCache.delete(key);
    ttsCache.set(key, hit);
  }
  return hit;
}

function cacheSet(key: string, wav: Buffer): void {
  if (ttsCache.size >= CACHE_MAX) {
    const oldest = ttsCache.keys().next().value;
    if (oldest !== undefined) ttsCache.delete(oldest);
  }
  ttsCache.set(key, wav);
}

export interface PiperTtsConfig {
  voice_profile?: {
    gender?: string;
    accent?: string;
    voice_id?: string;
    voice_pack?: string;
  };
  speed?: number;
  pitch?: number;
  /** Diseño paramétrico ad-hoc (pisa al del pack si viene). */
  design?: VoiceDesign;
}

export function isPiperAvailable(): boolean {
  return existsSync(PIPER_BIN) && existsSync(VOICES_DIR);
}

/** Voces del catálogo que existen en disco (para GET /voices). */
export function listPiperVoices(): Array<{
  id: string;
  name: string;
  gender: string;
  accent: string;
  locale: string;
}> {
  return PIPER_VOICE_CATALOG.filter((v) =>
    existsSync(join(VOICES_DIR, `${v.id}.onnx`))
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function wavSampleRate(wav: Buffer): number {
  // WAV PCM estándar: sample rate en offset 24 (little-endian u32).
  if (wav.length < 28) return 22_050;
  return wav.readUInt32LE(24);
}

interface DesignParams {
  pitch: number;
  tempo: number;
  eqBass: number;
  eqTreble: number;
  presence: number;
}

/**
 * Aplica la capa design con una sola pasada de ffmpeg:
 * pitch (asetrate+atempo compensado), tempo (atempo), y EQ con
 * equalizer en 120Hz / 3.2kHz / 7.5kHz. Devuelve el WAV procesado.
 */
async function applyDesign(wavPath: string, d: DesignParams): Promise<Buffer> {
  const sr = wavSampleRate(readFileSync(wavPath));
  const filters: string[] = [];
  if (d.pitch !== 1) {
    const atempo = clamp(1 / d.pitch, 0.5, 2.0);
    filters.push(
      `asetrate=${(sr * d.pitch).toFixed(1)}`,
      `aresample=${sr}`,
      `atempo=${atempo.toFixed(4)}`
    );
  }
  if (d.tempo !== 1) {
    filters.push(`atempo=${clamp(d.tempo, 0.5, 2.0).toFixed(4)}`);
  }
  if (d.eqBass !== 0) {
    filters.push(`equalizer=f=120:t=h:w=90:g=${d.eqBass.toFixed(2)}`);
  }
  if (d.presence !== 0) {
    filters.push(`equalizer=f=3200:t=h:w=1800:g=${d.presence.toFixed(2)}`);
  }
  if (d.eqTreble !== 0) {
    filters.push(`equalizer=f=7500:t=h:w=2500:g=${d.eqTreble.toFixed(2)}`);
  }
  if (filters.length === 0) return readFileSync(wavPath);
  const outPath = wavPath.replace(/\.wav$/, '.design.wav');
  await execFileAsync(
    'ffmpeg',
    [
      '-nostdin',
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      wavPath,
      '-af',
      filters.join(','),
      '-ac',
      '1',
      '-ar',
      String(sr),
      '-c:a',
      'pcm_s16le',
      outPath,
    ],
    { timeout: SYNTHESIS_TIMEOUT_MS, windowsHide: true }
  );
  return readFileSync(outPath);
}

function runPiper(args: string[], text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(PIPER_BIN, args, { windowsHide: true });
    let stderr = '';
    child.stderr.on('data', (d) => {
      stderr += d;
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('piper_timeout'));
    }, SYNTHESIS_TIMEOUT_MS);
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`piper_exit_${code}: ${stderr.slice(-400)}`));
    });
    child.stdin.write(text);
    child.stdin.end();
  });
}

/**
 * Sintetiza `text` con Piper. Devuelve el WAV completo (headers incluidos),
 * listo para base64. Lanza Error si el binario/modelo no existen o falla.
 */
export async function synthesizeWithPiper(
  text: string,
  config?: PiperTtsConfig
): Promise<Buffer> {
  if (!text.trim() || Buffer.byteLength(text, 'utf8') > MAX_TEXT_BYTES) {
    throw new Error('invalid_text');
  }
  // Voice pack: voice_pack explícito, o voice_id que matchea un pack.
  const pack =
    resolveVoicePack(config?.voice_profile?.voice_pack) ??
    resolveVoicePack(config?.voice_profile?.voice_id);
  const requestedVoice = config?.voice_profile?.voice_id;
  const catalogHit = PIPER_VOICE_CATALOG.find((v) => v.id === requestedVoice);
  const gender = config?.voice_profile?.gender ?? 'neutral';
  const voiceName =
    pack?.base_voice ??
    catalogHit?.id ??
    (requestedVoice && existsSync(join(VOICES_DIR, `${requestedVoice}.onnx`))
      ? requestedVoice
      : SPANISH_VOICES[gender] ?? SPANISH_VOICES['neutral']!);

  // Capa design: defaults del pack pisados por config.design y por el
  // pitch legacy del contrato (config.pitch sigue funcionando).
  const dd = pack?.design ?? {};
  const ad = config?.design ?? {};
  const design: DesignParams = {
    pitch: clamp(ad.pitch ?? dd.pitch ?? config?.pitch ?? 1, 0.8, 1.3),
    tempo: clamp(ad.tempo ?? dd.tempo ?? 1, 0.8, 1.3),
    eqBass: clamp(ad.eq_bass ?? dd.eq_bass ?? 0, -12, 12),
    eqTreble: clamp(ad.eq_treble ?? dd.eq_treble ?? 0, -12, 12),
    presence: clamp(ad.presence ?? dd.presence ?? 0, -12, 12),
  };
  const designSig = JSON.stringify(design) ?? '';
  const modelPath = join(VOICES_DIR, `${voiceName}.onnx`);
  if (!existsSync(modelPath)) {
    throw new Error(`piper_voice_not_found:${voiceName}`);
  }

  const speed = clamp(config?.speed ?? 1, 0.5, 2.0);
  // Piper: length_scale > 1 = más lento; speed > 1 = más rápido.
  // El pitch legacy (config.pitch) se resuelve dentro de design.pitch.
  const lengthScale = 1 / speed;

  const key = cacheKey(text, voiceName, lengthScale, designSig);
  if (CACHE_ENABLED) {
    const hit = cacheGet(key);
    if (hit) return hit;
  }

  const dir = mkdtempSync(join(tmpdir(), 'byebut-piper-'));
  const wavPath = join(dir, 'out.wav');
  try {
    await runPiper(
      [
        '--model',
        modelPath,
        '--output_file',
        wavPath,
        '--espeak_data',
        PIPER_DATA,
        '--length_scale',
        lengthScale.toFixed(3),
        '--sentence_silence',
        '0.15',
      ],
      text
    );
    const wav = await applyDesign(wavPath, design);
    if (CACHE_ENABLED) cacheSet(key, wav);
    return wav;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
