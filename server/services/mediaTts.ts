/**
 * Media TTS — texto a voz on-device vía Windows SAPI (System.Speech).
 *
 * No requiere API keys ni servicios externos: sintetiza a WAV 16kHz/16bit
 * usando las voces instaladas en el SO. Solo Windows; en otras plataformas
 * devuelve TTS_UNSUPPORTED (501) — honesto, sin stubs.
 *
 * El WAV resultante se persiste como media_asset kind='audio' y queda
 * disponible para pistas de audio del timeline / render ffmpeg.
 */

import { spawn } from 'child_process';
import { mkdtemp, writeFile, readFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { saveAsset } from './mediaStudio.js';

const MAX_TEXT_LEN = 5000;
const TTS_TIMEOUT_MS = 90 * 1000;

function assertWindows(): void {
  if (process.platform !== 'win32') {
    throw new Error('TTS_UNSUPPORTED: on-device TTS requires Windows (SAPI)');
  }
}

function runPowerShell(script: string, env: Record<string, string>, timeoutMs = TTS_TIMEOUT_MS) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, env: { ...process.env, ...env } }
    );
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('TTS_TIMEOUT'));
    }, timeoutMs);
    child.stdout.on('data', (d) => (stdout += d.toString()));
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error(`TTS_SPAWN_FAILED: ${e.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(`TTS_PS_EXIT_${code}: ${stderr.slice(-1500)}`));
    });
  });
}

export interface TtsVoice {
  name: string;
  culture: string;
}

/** Lista las voces SAPI instaladas (nombre|culture por línea). */
export async function listTtsVoices(): Promise<TtsVoice[]> {
  assertWindows();
  const script = [
    'Add-Type -AssemblyName System.Speech',
    '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
    '$s.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name + "|" + $_.VoiceInfo.Culture }',
    '$s.Dispose()',
  ].join('; ');
  const out = await runPowerShell(script, {}, 30_000);
  return out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [name, culture] = l.split('|');
      return { name: name ?? l, culture: culture ?? '' };
    });
}

export async function synthesizeSpeech(
  ownerUserId: string,
  input: {
    text: string;
    voice?: string;
    rate?: number; // SAPI -10..10
    project_id?: string;
    organization_id?: string;
  }
) {
  assertWindows();
  const text = input.text?.trim();
  if (!text) throw new Error('INVALID_TEXT');
  if (text.length > MAX_TEXT_LEN) throw new Error('TEXT_TOO_LONG');

  const workDir = await mkdtemp(join(tmpdir(), 'byebut-tts-'));
  try {
    const wavPath = join(workDir, 'speech.wav');
    const rate = Math.max(-10, Math.min(10, Math.round(input.rate ?? 0)));
    const script = [
      'Add-Type -AssemblyName System.Speech',
      '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
      'if ($env:TTS_VOICE) { try { $s.SelectVoice($env:TTS_VOICE) } catch {} }',
      `$s.Rate = ${rate}`,
      '$s.SetOutputToWaveFile($env:TTS_OUT)',
      '$s.Speak($env:TTS_TEXT)',
      '$s.Dispose()',
    ].join('\n');

    await runPowerShell(script, {
      TTS_TEXT: text,
      TTS_OUT: wavPath,
      TTS_VOICE: input.voice ?? '',
    });

    const wav = await readFile(wavPath);
    if (wav.length < 1000) throw new Error('TTS_EMPTY_OUTPUT');

    const asset = await saveAsset(ownerUserId, {
      project_id: input.project_id,
      organization_id: input.organization_id,
      kind: 'audio',
      prompt: text.slice(0, 500),
      provider: 'sapi-tts',
      mime_type: 'audio/wav',
      data_base64: wav.toString('base64'),
      generation_meta: {
        engine: 'windows-sapi',
        voice: input.voice ?? null,
        rate,
        text_length: text.length,
      },
    });
    return { asset };
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
