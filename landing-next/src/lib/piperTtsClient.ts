'use client';

/**
 * piperTtsClient — cliente para el endpoint /api/v1/speech/synthesize
 * Usa Piper TTS local (voz rioplatense es_AR-daniela-high) cuando está disponible.
 * Fallback a window.speechSynthesis si el endpoint no responde.
 */

export interface PiperTtsConfig {
  voice_profile?: {
    gender?: 'male' | 'female' | 'neutral';
    accent?: 'neutral' | 'american' | 'british' | 'spanish';
    voice_id?: string;
    voice_pack?: string;
  };
  speed?: number;
  pitch?: number;
  design?: {
    pitch?: number;
    tempo?: number;
    eq_bass?: number;
    eq_treble?: number;
    presence?: number;
  };
}

export interface PiperVoice {
  id: string;
  name: string;
  gender: string;
  accent: string;
  locale: string;
}

let audioCache: AudioBuffer | null = null;
let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioContext) {
    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  return audioContext;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Sintetiza texto con Piper TTS del servidor.
 * Devuelve true si se reprodujo correctamente, false si falló.
 */
export async function speakWithPiper(text: string, config?: PiperTtsConfig): Promise<boolean> {
  try {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    const res = await fetch('/api/v1/speech/synthesize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        text: text.slice(0, 1000), // Max 1000 chars per API contract
        config: {
          voice_profile: {
            accent: 'spanish',
            gender: 'female',
            ...config?.voice_profile,
          },
          speed: config?.speed ?? 1.0,
          pitch: config?.pitch ?? 1.0,
          design: config?.design,
        },
      }),
    });

    if (!res.ok) {
      console.warn('[PiperTTS] Server returned', res.status);
      return false;
    }

    const data = await res.json();
    if (!data.audio_base64) {
      console.warn('[PiperTTS] No audio_base64 in response');
      return false;
    }

    // Decode and play
    const arrayBuffer = base64ToArrayBuffer(data.audio_base64);
    const ctx = getAudioContext();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);
    source.start();

    return true;
  } catch (error) {
    console.warn('[PiperTTS] Failed:', error);
    return false;
  }
}

/**
 * Obtiene la lista de voces Piper disponibles.
 */
export async function getPiperVoices(): Promise<PiperVoice[]> {
  try {
    const res = await fetch('/api/v1/speech/voices');
    if (!res.ok) return [];
    const data = await res.json();
    return data.voices || [];
  } catch {
    return [];
  }
}
