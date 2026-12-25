//! TTS (Text-to-Speech) Module (Puro Rust - BSRE Audio Synthesis)
//! Síntesis de voz usando audio synthesis del BSRE (ADSR + harmonics)
//! Sin dependencias externas (no Coqui TTS, no xtts)

use base64::Engine;
use serde::{Deserialize, Serialize};
use std::f32::consts::TAU;

#[derive(Debug, Serialize, Deserialize)]
pub struct TTSRequest {
    pub text: String,
    pub voice_preset: String, // "male", "female", "robotic", "ethereal"
    pub speed: f32, // 0.5 - 2.0
    pub pitch_shift: f32, // -12 a +12 semitonos
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TTSResponse {
    pub audio_data: String, // base64 WAV
    pub voice_used: String,
    pub duration_secs: f32,
    pub latency_ms: u64,
}

/// Aplica TTS usando síntesis de audio del BSRE
pub fn synthesize_speech(req: &TTSRequest) -> Result<TTSResponse, String> {
    let start = std::time::Instant::now();

    // Parámetros de voz según preset
    let (base_freq, formant1, formant2, vibrato) = match req.voice_preset.as_str() {
        "male" => (110.0, 1.2, 1.5, 0.003),
        "female" => (220.0, 1.4, 1.8, 0.005),
        "robotic" => (150.0, 1.0, 1.0, 0.001),
        "ethereal" => (300.0, 1.6, 2.2, 0.008),
        _ => (165.0, 1.3, 1.6, 0.004),
    };

    // Calcular duración desde texto (aprox: 0.08s por carácter)
    let char_count = req.text.chars().count() as f32;
    let duration = (char_count * 0.08 / req.speed).clamp(0.5, 30.0);

    // Aplicar pitch shift
    let pitch_mult = 2.0_f32.powf(req.pitch_shift / 12.0);
    let f0 = base_freq * pitch_mult;

    // Sintetizar audio (extendido del BSRE)
    let wav = synthesize_wav(&req.text, duration, f0, formant1, formant2, vibrato);

    let audio_b64 = base64::engine::general_purpose::STANDARD.encode(&wav);

    Ok(TTSResponse {
        audio_data: audio_b64,
        voice_used: req.voice_preset.clone(),
        duration_secs: duration,
        latency_ms: start.elapsed().as_millis() as u64,
    })
}

/// Sintetiza WAV con formantes para simular voz
fn synthesize_wav(text: &str, duration_secs: f32, f0: f32, formant1: f32, formant2: f32, vibrato: f32) -> Vec<u8> {
    let sr: u32 = 44100;
    let n = (sr as f32 * duration_secs) as usize;
    let hash = text_hash(text);

    let mut samples: Vec<i16> = Vec::with_capacity(n);
    let dur_f = duration_secs;

    // Dividir texto en sílabas (determinístico)
    let syllables = split_syllables(text, hash);

    let mut syllable_idx = 0;
    let mut syllable_progress = 0.0f32;

    for i in 0..n {
        let t = i as f32 / sr as f32;

        // Progreso de sílaba actual
        let syllable_duration = dur_f / syllables.len() as f32;
        if t > syllable_progress + syllable_duration {
            syllable_progress += syllable_duration;
            syllable_idx = (syllable_idx + 1).min(syllables.len() - 1);
        }

        // Modulación de forma de onda según sílaba
        let syllable = syllables[syllable_idx];
        let waveform = match syllable % 4 {
            0 => |t: f32| (TAU * t).sin(), // sine
            1 => |t: f32| (TAU * t).sin().signum(), // square
            2 => |t: f32| (TAU * t).fract() * 2.0 - 1.0, // saw
            _ => |t: f32| ((TAU * t).sin() + (TAU * 3.0 * t).sin() * 0.5), // triangle-ish
        };

        // ADSR por sílaba
        let local_t = (t - syllable_progress) / syllable_duration;
        let env = if local_t < 0.1 {
            local_t / 0.1
        } else if local_t < 0.3 {
            1.0 - (local_t - 0.1) / 0.2 * 0.3
        } else if local_t > 0.8 {
            ((1.0 - local_t) / 0.2).max(0.0)
        } else {
            0.7
        };

        // Fundamental + formantes
        let vib = 1.0 + vibrato * (TAU * 5.0 * t).sin();
        let fund = waveform(f0 * vib * t);
        let f1 = waveform(f0 * formant1 * vib * t) * 0.4;
        let f2 = waveform(f0 * formant2 * vib * t) * 0.2;

        let s = env * (fund + f1 + f2) * 0.3;
        samples.push((s * i16::MAX as f32) as i16);
    }

    // WAV header
    let data_bytes = (n * 2) as u32;
    let mut wav = Vec::with_capacity(44 + data_bytes as usize);
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + data_bytes).to_le_bytes());
    wav.extend_from_slice(b"WAVE");
    wav.extend_from_slice(b"fmt ");
    wav.extend_from_slice(&16u32.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
    wav.extend_from_slice(&1u16.to_le_bytes()); // mono
    wav.extend_from_slice(&sr.to_le_bytes());
    wav.extend_from_slice(&(sr * 2).to_le_bytes());
    wav.extend_from_slice(&2u16.to_le_bytes());
    wav.extend_from_slice(&16u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_bytes.to_le_bytes());
    for s in &samples {
        wav.extend_from_slice(&s.to_le_bytes());
    }
    wav
}

/// Divide texto en sílabas (determinístico simple)
fn split_syllables(text: &str, _hash: u64) -> Vec<usize> {
    let vowels = ['a', 'e', 'i', 'o', 'u', 'A', 'E', 'I', 'O', 'U'];
    let mut syllables = Vec::new();
    let mut count = 0;

    for c in text.chars() {
        if vowels.contains(&c) {
            count += 1;
            syllables.push(count);
        }
    }

    if syllables.is_empty() {
        syllables.push(1);
    }

    syllables
}

/// Hash de texto
fn text_hash(text: &str) -> u64 {
    text.bytes()
        .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64))
}
