//! Music Generation Module (Puro Rust - BSRE Audio Synthesis)
//! Generación de música usando audio synthesis del BSRE con escalas, ritmos y patrones
//! Sin dependencias externas (no MusicGen, no Facebook)

use base64::Engine;
use serde::{Deserialize, Serialize};
use std::f32::consts::TAU;

#[derive(Debug, Serialize, Deserialize)]
pub struct MusicRequest {
    pub prompt: String, // "upbeat techno", "ambient calm", "classical", etc.
    pub duration_secs: f32,
    pub tempo_bpm: f32,
    pub style: String, // "melodic", "rhythmic", "ambient", "cinematic"
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MusicResponse {
    pub audio_data: String, // base64 WAV
    pub style_used: String,
    pub duration_secs: f32,
    pub latency_ms: u64,
}

/// Genera música usando síntesis procedimental
pub fn generate_music(req: &MusicRequest) -> Result<MusicResponse, String> {
    let start = std::time::Instant::now();

    let duration = req.duration_secs.clamp(5.0, 60.0);
    let tempo = req.tempo_bpm.clamp(60.0, 180.0);
    let beat_interval = 60.0 / tempo;

    // Detectar escala desde prompt
    let scale = detect_scale(&req.prompt);

    // Sintetizar música multi-voz
    let wav = synthesize_music(&req.prompt, duration, tempo, scale, &req.style);

    let audio_b64 = base64::engine::general_purpose::STANDARD.encode(&wav);

    Ok(MusicResponse {
        audio_data: audio_b64,
        style_used: req.style.clone(),
        duration_secs: duration,
        latency_ms: start.elapsed().as_millis() as u64,
    })
}

/// Escala musical (notas MIDI relativas)
#[derive(Clone)]
struct Scale {
    root: f32, // Hz fundamental
    intervals: Vec<f32>, // intervalos (1.0 = fundamental)
}

/// Detecta escala desde prompt
fn detect_scale(prompt: &str) -> Scale {
    let p = prompt.to_lowercase();
    let (root, intervals) = if p.contains("minor") || p.contains("sad") {
        (220.0, vec![1.0, 1.067, 1.2, 1.25, 1.333, 1.5, 1.6]) // Minor scale
    } else if p.contains("pentatonic") || p.contains("eastern") {
        (220.0, vec![1.0, 1.125, 1.25, 1.5, 1.667]) // Pentatonic
    } else if p.contains("blues") {
        (220.0, vec![1.0, 1.067, 1.2, 1.25, 1.333, 1.5, 1.78]) // Blues
    } else {
        (220.0, vec![1.0, 1.125, 1.25, 1.333, 1.5, 1.667, 1.875]) // Major
    };

    Scale { root, intervals }
}

/// Sintetiza música con múltiples voces
fn synthesize_music(prompt: &str, duration: f32, tempo: f32, scale: Scale, style: &str) -> Vec<u8> {
    let sr: u32 = 44100;
    let n = (sr as f32 * duration) as usize;
    let hash = prompt_hash(prompt);

    let mut samples: Vec<f32> = vec![0.0; n];
    let beat_interval = 60.0 / tempo;

    // Voice 1: Bass (determinístico)
    let bass_pattern = generate_bass_pattern(hash, scale.clone());
    for i in 0..n {
        let t = i as f32 / sr as f32;
        let beat = (t / beat_interval).floor() as usize % 4;
        let note_idx = bass_pattern[beat] as usize;
        let freq = scale.root * scale.intervals[note_idx % scale.intervals.len()];

        // Bass: onda cuadrada baja + envelope
        let local_beat = t / beat_interval;
        let env = if local_beat.fract() < 0.3 {
            1.0 - local_beat.fract() / 0.3
        } else {
            0.0
        };

        let s = env * (TAU * freq * t).sin().signum() * 0.4;
        samples[i] += s;
    }

    // Voice 2: Melody (arpegio determinístico)
    let melody_pattern = generate_melody_pattern(hash, scale.clone());
    for i in 0..n {
        let t = i as f32 / sr as f32;
        let beat = (t / beat_interval).floor() as usize % 8;
        let note_idx = melody_pattern[beat] as usize;
        let freq = scale.root * scale.intervals[note_idx % scale.intervals.len()] * 2.0; // octave up

        // Melody: onda seno + envelope más suave
        let local_beat = t / beat_interval;
        let env = if local_beat.fract() < 0.5 {
            (local_beat.fract() / 0.5).sin() * 0.5 + 0.5
        } else {
            0.0
        };

        let s = env * (TAU * freq * t).sin() * 0.25;
        samples[i] += s;
    }

    // Voice 3: Pad/Chord (sostenido en background)
    let chord_root = scale.intervals[0];
    let chord_third = scale.intervals[2];
    let chord_fifth = scale.intervals[4];
    for i in 0..n {
        let t = i as f32 / sr as f32;
        let slow_env = (TAU * 0.1 * t).sin() * 0.5 + 0.5;

        let f1 = scale.root * chord_root;
        let f2 = scale.root * chord_third;
        let f3 = scale.root * chord_fifth;

        let s = slow_env * ((TAU * f1 * t).sin() + (TAU * f2 * t).sin() + (TAU * f3 * t).sin()) * 0.1;
        samples[i] += s;
    }

    // Voice 4: Percussion (ruido blanco + envelope)
    if style == "rhythmic" || style == "upbeat" {
        let kick_pattern = generate_kick_pattern(hash);
        for i in 0..n {
            let t = i as f32 / sr as f32;
            let beat = (t / beat_interval).floor() as usize % 4;
            let local_beat = t / beat_interval;

            if kick_pattern[beat] && local_beat.fract() < 0.1 {
                let env = 1.0 - local_beat.fract() / 0.1;
                let kick_freq = 150.0 * (1.0 - local_beat.fract() / 0.1);
                let s = env * (TAU * kick_freq * t).sin() * 0.5;
                samples[i] += s;
            }
        }
    }

    // Convertir a i16 y WAV
    let samples_i16: Vec<i16> = samples
        .iter()
        .map(|s| (s.clamp(-1.0, 1.0) * i16::MAX as f32) as i16)
        .collect();

    let data_bytes = (n * 2) as u32;
    let mut wav = Vec::with_capacity(44 + data_bytes as usize);
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + data_bytes).to_le_bytes());
    wav.extend_from_slice(b"WAVE");
    wav.extend_from_slice(b"fmt ");
    wav.extend_from_slice(&16u32.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&sr.to_le_bytes());
    wav.extend_from_slice(&(sr * 2).to_le_bytes());
    wav.extend_from_slice(&2u16.to_le_bytes());
    wav.extend_from_slice(&16u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_bytes.to_le_bytes());
    for s in &samples_i16 {
        wav.extend_from_slice(&s.to_le_bytes());
    }
    wav
}

/// Patrón de bass (determinístico)
fn generate_bass_pattern(hash: u64, scale: Scale) -> Vec<u32> {
    let mut pattern = Vec::new();
    for i in 0..4 {
        let note = ((hash >> (i * 8)) % scale.intervals.len() as u64) as u32;
        pattern.push(note);
    }
    pattern
}

/// Patrón de melody (determinístico)
fn generate_melody_pattern(hash: u64, scale: Scale) -> Vec<u32> {
    let mut pattern = Vec::new();
    for i in 0..8 {
        let note = ((hash >> (i * 4 + 16)) % scale.intervals.len() as u64) as u32;
        pattern.push(note);
    }
    pattern
}

/// Patrón de kick (determinístico)
fn generate_kick_pattern(hash: u64) -> Vec<bool> {
    let mut pattern = Vec::new();
    for i in 0..4 {
        let has_kick = ((hash >> (i * 2 + 32)) & 1) == 1;
        pattern.push(has_kick);
    }
    pattern
}

/// Hash de prompt
fn prompt_hash(prompt: &str) -> u64 {
    prompt.bytes()
        .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64))
}
