// audio_generator.rs
//! AudioGenerator — Generación de audio standalone (SFX, Background Music, Voiceover placeholder)
//!
//! Módulo de síntesis de audio 100% local sin dependencias de APIs externas.
//! Implementa:
//! - SFX: Sonidos de UI (clicks, notificaciones, alerts) usando osciladores
//! - Background Music: Música generativa con ADSR, armonías y patrones rítmicos
//! - Voiceover: Placeholder para integración TTS futura
//!
//! Formatos de export: WAV, MP3 (requiere libmp3lame), OGG (requiere libogg/libvorbis)
//!
//! Determinístico: mismo prompt → mismo audio (hash-driven)

use serde::{Deserialize, Serialize};
use std::f32::consts::PI;
use std::time::Instant;
use tracing::{info, warn};

// ============================================================================
// TIPOS PÚBLICOS
// ============================================================================

/// Tipo de audio a generar
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AudioType {
    /// Sonidos de UI: clicks, notificaciones, alerts
    Sfx,
    /// Música de fondo generativa con ADSR
    Background,
    /// Voiceover (placeholder para TTS futuro)
    Voiceover,
}

impl AudioType {
    pub fn from_str(s: &str) -> Self {
        match s.to_lowercase().as_str() {
            "sfx" | "ui" | "sound" => Self::Sfx,
            "background" | "music" | "bgm" => Self::Background,
            "voiceover" | "voice" | "tts" => Self::Voiceover,
            _ => Self::Background, // Default
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Sfx => "sfx",
            Self::Background => "background",
            Self::Voiceover => "voiceover",
        }
    }
}

/// Formato de audio de exportación
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AudioFormat {
    /// WAV (PCM sin compresión - siempre disponible)
    Wav,
    /// MP3 (requiere libmp3lame - fallback a WAV si no disponible)
    Mp3,
    /// OGG Vorbis (requiere libogg/libvorbis - fallback a WAV si no disponible)
    Ogg,
}

impl AudioFormat {
    pub fn from_str(s: &str) -> Self {
        match s.to_lowercase().as_str() {
            "wav" | "wave" => Self::Wav,
            "mp3" => Self::Mp3,
            "ogg" | "vorbis" => Self::Ogg,
            _ => Self::Wav, // Default
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Wav => "wav",
            Self::Mp3 => "mp3",
            Self::Ogg => "ogg",
        }
    }

    pub fn mime_type(&self) -> &'static str {
        match self {
            Self::Wav => "audio/wav",
            Self::Mp3 => "audio/mpeg",
            Self::Ogg => "audio/ogg",
        }
    }

    pub fn extension(&self) -> &'static str {
        match self {
            Self::Wav => ".wav",
            Self::Mp3 => ".mp3",
            Self::Ogg => ".ogg",
        }
    }
}

/// Solicitud de generación de audio
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioRequest {
    /// Prompt descriptivo del audio
    pub prompt: String,
    /// Tipo de audio a generar
    pub audio_type: AudioType,
    /// Duración en segundos
    pub duration_secs: u32,
    /// Formato de exportación
    pub format: AudioFormat,
    /// Estilo: minimal, energetic, calm, corporate, etc.
    pub style: Option<String>,
}

impl Default for AudioRequest {
    fn default() -> Self {
        Self {
            prompt: "default audio".to_string(),
            audio_type: AudioType::Background,
            duration_secs: 5,
            format: AudioFormat::Wav,
            style: None,
        }
    }
}

/// Resultado de generación de audio
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioResult {
    /// Bytes del archivo de audio generado
    pub audio_bytes: Vec<u8>,
    /// Formato del audio generado
    pub format: AudioFormat,
    /// Duración real en segundos
    pub duration_secs: u32,
    /// Tiempo de generación en ms
    pub generation_time_ms: u64,
    /// Hash del prompt (para verificación de determinismo)
    pub prompt_hash: String,
    /// MIME type
    pub mime_type: String,
    /// Error si ocurrió
    pub error: Option<String>,
}

/// Estilo musical para audio
#[derive(Debug, Clone, Copy, PartialEq)]
enum MusicStyle {
    Minimal,
    Energetic,
    Calm,
    Corporate,
    Cosmic,
    Cyberpunk,
}

impl MusicStyle {
    fn from_prompt(prompt: &str, hash: u64) -> Self {
        let p = prompt.to_lowercase();
        if p.contains("minimal") || p.contains("clean") || p.contains("simple") {
            return Self::Minimal;
        }
        if p.contains("energetic") || p.contains("fast") || p.contains("upbeat") {
            return Self::Energetic;
        }
        if p.contains("calm") || p.contains("relax") || p.contains("peaceful") {
            return Self::Calm;
        }
        if p.contains("corporate") || p.contains("business") || p.contains("professional") {
            return Self::Corporate;
        }
        if p.contains("cosmic") || p.contains("space") || p.contains("galaxy") {
            return Self::Cosmic;
        }
        if p.contains("cyber") || p.contains("neon") || p.contains("digital") {
            return Self::Cyberpunk;
        }
        // Fallback determinístico
        let styles = [
            Self::Minimal,
            Self::Energetic,
            Self::Calm,
            Self::Corporate,
            Self::Cosmic,
            Self::Cyberpunk,
        ];
        styles[(hash % styles.len() as u64) as usize]
    }

    /// BPM base para el estilo
    fn bpm(&self) -> f32 {
        match self {
            Self::Minimal => 60.0,
            Self::Energetic => 140.0,
            Self::Calm => 70.0,
            Self::Corporate => 90.0,
            Self::Cosmic => 80.0,
            Self::Cyberpunk => 130.0,
        }
    }

    /// Escala musical (intervalos en semitonos desde la raíz)
    fn scale(&self) -> Vec<i32> {
        match self {
            Self::Minimal => vec![0, 2, 4, 7, 9], // Pentatónica menor
            Self::Energetic => vec![0, 2, 4, 5, 7, 9, 11], // Diatónica mayor
            Self::Calm => vec![0, 3, 5, 7, 10],   // Pentatónica mayor
            Self::Corporate => vec![0, 2, 4, 5, 7, 9], // Diatónica mayor (sin 7ma)
            Self::Cosmic => vec![0, 2, 5, 7, 10], // Hexatónica
            Self::Cyberpunk => vec![0, 1, 4, 6, 7, 10], // Cromática parcial
        }
    }
}

// ============================================================================
// UTILIDADES DE HASH
// ============================================================================

/// Hash determinístico del prompt
fn hash_prompt(prompt: &str) -> u64 {
    prompt.bytes().fold(0u64, |acc, b| {
        acc.wrapping_mul(6364136223846793005u64)
            .wrapping_add(b as u64 + 1)
    })
}

/// Hash determinístico 2D
#[allow(dead_code)]
fn hash_2d(ix: i64, iy: i64, seed: u64) -> f32 {
    let h = (ix as u64)
        .wrapping_mul(1000003)
        .wrapping_add((iy as u64).wrapping_mul(1000033))
        .wrapping_add(seed)
        .wrapping_mul(6364136223846793005)
        .wrapping_add(1442695040888963407);
    ((h >> 32) as f32) / (u32::MAX as f32)
}

// ============================================================================
// SÍNTESIS DE AUDIO
// ============================================================================

const SAMPLE_RATE: u32 = 44100;

/// Generador de ondas
#[allow(dead_code)]
enum Waveform {
    Sine,
    Square,
    Sawtooth,
    Triangle,
    Noise,
}

impl Waveform {
    fn sample(&self, phase: f32) -> f32 {
        match self {
            Self::Sine => (phase * 2.0 * PI).sin(),
            Self::Square => {
                if phase < 0.5 {
                    1.0
                } else {
                    -1.0
                }
            }
            Self::Sawtooth => 2.0 * (phase - 0.5),
            Self::Triangle => {
                if phase < 0.5 {
                    4.0 * phase - 1.0
                } else {
                    3.0 - 4.0 * phase
                }
            }
            Self::Noise => rand::random::<f32>() * 2.0 - 1.0,
        }
    }
}

/// Envelope ADSR
struct AdsrEnvelope {
    attack: f32,
    decay: f32,
    sustain: f32,
    release: f32,
}

impl AdsrEnvelope {
    fn new(style: MusicStyle) -> Self {
        match style {
            MusicStyle::Minimal => Self {
                attack: 0.1,
                decay: 0.2,
                sustain: 0.7,
                release: 0.3,
            },
            MusicStyle::Energetic => Self {
                attack: 0.05,
                decay: 0.1,
                sustain: 0.8,
                release: 0.15,
            },
            MusicStyle::Calm => Self {
                attack: 0.3,
                decay: 0.4,
                sustain: 0.6,
                release: 0.5,
            },
            MusicStyle::Corporate => Self {
                attack: 0.1,
                decay: 0.2,
                sustain: 0.7,
                release: 0.2,
            },
            MusicStyle::Cosmic => Self {
                attack: 0.5,
                decay: 0.5,
                sustain: 0.5,
                release: 0.8,
            },
            MusicStyle::Cyberpunk => Self {
                attack: 0.02,
                decay: 0.05,
                sustain: 0.9,
                release: 0.1,
            },
        }
    }

    fn apply(&self, t: f32, duration: f32) -> f32 {
        let total = self.attack + self.decay + self.release;
        let sustain_dur = duration - total;

        if t < self.attack {
            // Percussive attack: fast initial rise (sqrt curve), still 0 at t=0.
            (t / self.attack).sqrt()
        } else if t < self.attack + self.decay {
            let decay_progress = (t - self.attack) / self.decay;
            1.0 - decay_progress * (1.0 - self.sustain)
        } else if t < self.attack + self.decay + sustain_dur.max(0.0) {
            self.sustain
        } else {
            let release_progress =
                (t - (self.attack + self.decay + sustain_dur.max(0.0))) / self.release;
            self.sustain * (1.0 - release_progress).max(0.0)
        }
    }
}

/// Genera muestras de audio PCM mono (f32 -1.0 a 1.0)
fn generate_samples(
    prompt: &str,
    audio_type: AudioType,
    duration_secs: u32,
    style: Option<String>,
) -> Vec<f32> {
    let hash = hash_prompt(prompt);
    let sample_count = SAMPLE_RATE * duration_secs;
    let mut samples = Vec::with_capacity(sample_count as usize);

    match audio_type {
        AudioType::Sfx => generate_sfx_samples(prompt, duration_secs, hash, &mut samples),
        AudioType::Background => {
            generate_background_samples(prompt, duration_secs, style, hash, &mut samples)
        }
        AudioType::Voiceover => generate_voiceover_placeholder(duration_secs, &mut samples),
    }

    samples
}

/// Genera SFX (sonidos de UI)
fn generate_sfx_samples(prompt: &str, duration_secs: u32, hash: u64, samples: &mut Vec<f32>) {
    let sample_count = SAMPLE_RATE * duration_secs;
    let p = prompt.to_lowercase();

    // Detectar tipo de SFX
    let (waveform, freq_start, freq_end, envelope_type) =
        if p.contains("click") || p.contains("tap") {
            (Waveform::Sine, 800.0, 1200.0, "short")
        } else if p.contains("notification") || p.contains("bell") || p.contains("chime") {
            (Waveform::Sine, 523.25, 659.25, "medium") // C5 -> E5
        } else if p.contains("alert") || p.contains("warning") || p.contains("error") {
            (Waveform::Square, 440.0, 880.0, "medium")
        } else if p.contains("success") || p.contains("complete") {
            (Waveform::Triangle, 523.25, 783.99, "long") // C5 -> G5
        } else {
            // Default click
            (Waveform::Sine, 800.0, 1200.0, "short")
        };

    let envelope = match envelope_type {
        "short" => AdsrEnvelope {
            attack: 0.001,
            decay: 0.01,
            sustain: 0.0,
            release: 0.005,
        },
        "medium" => AdsrEnvelope {
            attack: 0.01,
            decay: 0.1,
            sustain: 0.3,
            release: 0.1,
        },
        "long" => AdsrEnvelope {
            attack: 0.05,
            decay: 0.2,
            sustain: 0.5,
            release: 0.3,
        },
        _ => AdsrEnvelope {
            attack: 0.01,
            decay: 0.1,
            sustain: 0.0,
            release: 0.05,
        },
    };

    // Deterministic variation driven by the prompt hash so different prompts
    // produce different audio even when they map to the same SFX type.
    let detune = 1.0 + ((hash % 200) as f32 - 100.0) / 2000.0; // ±5%
    let freq_start = freq_start * detune;
    let freq_end = freq_end * detune;
    let mut phase = ((hash >> 8) % 1024) as f32 / 1024.0;
    for i in 0..sample_count {
        let t = i as f32 / SAMPLE_RATE as f32;
        let env = envelope.apply(t, duration_secs as f32);

        // Frequency sweep
        let progress = t / duration_secs as f32;
        let freq = freq_start + (freq_end - freq_start) * progress;

        phase += freq / SAMPLE_RATE as f32;
        phase %= 1.0;

        let sample = waveform.sample(phase) * env * 0.5;
        samples.push(sample);
    }
}

/// Genera música de fondo generativa
fn generate_background_samples(
    prompt: &str,
    duration_secs: u32,
    style: Option<String>,
    hash: u64,
    samples: &mut Vec<f32>,
) {
    let style_str = style.unwrap_or_else(|| "default".to_string());
    let music_style = MusicStyle::from_prompt(&style_str, hash);
    let sample_count = SAMPLE_RATE * duration_secs;
    let scale = music_style.scale();
    let bpm = music_style.bpm();
    let beat_duration = 60.0 / bpm;

    // Determinar nota raíz desde hash
    let root_freq = 220.0 * (2.0_f32).powf((hash % 12) as f32 / 12.0);

    // Número de notas a generar
    let num_notes = ((duration_secs as f32) / beat_duration) as usize + 1;

    // Generar secuencia de notas determinística
    let mut notes: Vec<(f32, f32, f32)> = Vec::new(); // (start_time, duration, frequency)
    for i in 0..num_notes {
        let start_time = i as f32 * beat_duration;
        let note_idx = ((hash.wrapping_mul(i as u64 + 1)) % scale.len() as u64) as usize;
        let semitone = scale[note_idx];
        let freq = root_freq * (2.0_f32).powf(semitone as f32 / 12.0);
        let duration = beat_duration * (0.5 + (hash & 3) as f32 * 0.25); // 0.5x a 1.25x beat
        notes.push((start_time, duration, freq));
    }

    let envelope = AdsrEnvelope::new(music_style);

    // Renderizar cada nota
    for (start_time, note_duration, freq) in notes {
        let start_sample = (start_time * SAMPLE_RATE as f32) as usize;
        let note_samples = (note_duration * SAMPLE_RATE as f32) as usize;

        let mut phase = 0.0f32;
        for i in 0..note_samples {
            let sample_idx = start_sample + i;
            if sample_idx >= sample_count as usize {
                break;
            }

            let t = i as f32 / SAMPLE_RATE as f32;
            let env = envelope.apply(t, note_duration);

            phase += freq / SAMPLE_RATE as f32;
            phase %= 1.0;

            // Mezclar onda seno con armónicos
            let sample = (Waveform::Sine.sample(phase) * 0.7
                + Waveform::Sine.sample((phase * 2.0) % 1.0) * 0.2
                + Waveform::Sine.sample((phase * 3.0) % 1.0) * 0.1)
                * env
                * 0.3;

            // Acumular en buffer (sumar si ya existe)
            if sample_idx < samples.len() {
                samples[sample_idx] += sample;
            } else {
                while samples.len() <= sample_idx {
                    samples.push(0.0);
                }
                samples[sample_idx] = sample;
            }
        }
    }

    // Pad con silencio si faltan samples
    while samples.len() < sample_count as usize {
        samples.push(0.0);
    }

    // Aplicar limiter suave
    for sample in samples.iter_mut() {
        *sample = sample.tanh();
    }
}

/// Genera placeholder para voiceover (TTS futuro)
fn generate_voiceover_placeholder(duration_secs: u32, samples: &mut Vec<f32>) {
    let sample_count = SAMPLE_RATE * duration_secs;

    // Generar tono de placeholder (beep Morse-like)
    for i in 0..sample_count {
        let t = i as f32 / SAMPLE_RATE as f32;
        // Beep cada segundo
        let beep = if (t % 1.0) < 0.1 {
            (440.0 * 2.0 * PI * t).sin() * 0.3
        } else {
            0.0
        };
        samples.push(beep);
    }
}

// ============================================================================
// ENCODING DE FORMATOS
// ============================================================================

/// Convierte muestras f32 a WAV bytes
fn encode_wav(samples: &[f32]) -> Vec<u8> {
    let data_size = samples.len() * 2; // 16-bit PCM
    let mut wav = Vec::with_capacity(44 + data_size);

    // RIFF header
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + data_size as u32).to_le_bytes());
    wav.extend_from_slice(b"WAVE");

    // fmt chunk
    wav.extend_from_slice(b"fmt ");
    wav.extend_from_slice(&16u32.to_le_bytes()); // chunk size
    wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
    wav.extend_from_slice(&1u16.to_le_bytes()); // mono
    wav.extend_from_slice(&SAMPLE_RATE.to_le_bytes());
    wav.extend_from_slice(&(SAMPLE_RATE * 2).to_le_bytes()); // byte rate
    wav.extend_from_slice(&2u16.to_le_bytes()); // block align
    wav.extend_from_slice(&16u16.to_le_bytes()); // bits per sample

    // data chunk
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_size.to_le_bytes());

    // Convertir f32 a i16
    for &sample in samples {
        let s = (sample.clamp(-1.0, 1.0) * i16::MAX as f32) as i16;
        wav.extend_from_slice(&s.to_le_bytes());
    }

    wav
}

/// Convierte muestras f32 a MP3 (placeholder - fallback a WAV)
fn encode_mp3(samples: &[f32]) -> Vec<u8> {
    // Por ahora, fallback a WAV
    // En producción, integrar libmp3lame o usar proceso externo ffmpeg
    warn!("MP3 encoding not implemented, falling back to WAV");
    encode_wav(samples)
}

/// Convierte muestras f32 a OGG (placeholder - fallback a WAV)
fn encode_ogg(samples: &[f32]) -> Vec<u8> {
    // Por ahora, fallback a WAV
    // En producción, integrar libogg/libvorbis
    warn!("OGG encoding not implemented, falling back to WAV");
    encode_wav(samples)
}

// ============================================================================
// ENTRY POINT PÚBLICO
// ============================================================================

/// Genera audio standalone según la solicitud
pub fn generate_audio(request: &AudioRequest) -> AudioResult {
    let t0 = Instant::now();
    let hash = hash_prompt(&request.prompt);
    let prompt_hash = format!("{:016x}", hash);

    info!(
        "AudioGenerator: type={} duration={}s format={} style={:?} prompt_hash={}",
        request.audio_type.as_str(),
        request.duration_secs,
        request.format.as_str(),
        request.style,
        prompt_hash
    );

    // Validar request
    if request.duration_secs == 0 {
        return AudioResult {
            audio_bytes: Vec::new(),
            format: request.format,
            duration_secs: 0,
            generation_time_ms: t0.elapsed().as_millis() as u64,
            prompt_hash,
            mime_type: request.format.mime_type().to_string(),
            error: Some("duration_secs must be > 0".to_string()),
        };
    }

    // Generar muestras
    let samples = generate_samples(
        &request.prompt,
        request.audio_type,
        request.duration_secs,
        request.style.clone(),
    );

    // Codificar al formato solicitado
    let audio_bytes = match request.format {
        AudioFormat::Wav => encode_wav(&samples),
        AudioFormat::Mp3 => encode_mp3(&samples),
        AudioFormat::Ogg => encode_ogg(&samples),
    };

    let elapsed = t0.elapsed().as_millis() as u64;

    info!(
        "AudioGenerator: generated {} bytes in {}ms",
        audio_bytes.len(),
        elapsed
    );

    AudioResult {
        audio_bytes,
        format: request.format,
        duration_secs: request.duration_secs,
        generation_time_ms: elapsed,
        prompt_hash,
        mime_type: request.format.mime_type().to_string(),
        error: None,
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_audio_type_from_str() {
        assert_eq!(AudioType::from_str("sfx"), AudioType::Sfx);
        assert_eq!(AudioType::from_str("background"), AudioType::Background);
        assert_eq!(AudioType::from_str("voiceover"), AudioType::Voiceover);
        assert_eq!(AudioType::from_str("music"), AudioType::Background);
        assert_eq!(AudioType::from_str("unknown"), AudioType::Background);
    }

    #[test]
    fn test_audio_format_from_str() {
        assert_eq!(AudioFormat::from_str("wav"), AudioFormat::Wav);
        assert_eq!(AudioFormat::from_str("mp3"), AudioFormat::Mp3);
        assert_eq!(AudioFormat::from_str("ogg"), AudioFormat::Ogg);
        assert_eq!(AudioFormat::from_str("unknown"), AudioFormat::Wav);
    }

    #[test]
    fn test_generate_sfx_click() {
        let request = AudioRequest {
            prompt: "ui click sound".to_string(),
            audio_type: AudioType::Sfx,
            duration_secs: 1,
            format: AudioFormat::Wav,
            style: None,
        };
        let result = generate_audio(&request);
        assert!(result.error.is_none());
        assert!(!result.audio_bytes.is_empty());
        assert_eq!(result.format, AudioFormat::Wav);
        assert_eq!(result.duration_secs, 1);
    }

    #[test]
    fn test_generate_background_music() {
        let request = AudioRequest {
            prompt: "calm background music".to_string(),
            audio_type: AudioType::Background,
            duration_secs: 5,
            format: AudioFormat::Wav,
            style: Some("calm".to_string()),
        };
        let result = generate_audio(&request);
        assert!(result.error.is_none());
        assert!(!result.audio_bytes.is_empty());
        assert_eq!(result.format, AudioFormat::Wav);
        assert_eq!(result.duration_secs, 5);
    }

    #[test]
    fn test_generate_voiceover_placeholder() {
        let request = AudioRequest {
            prompt: "voiceover placeholder".to_string(),
            audio_type: AudioType::Voiceover,
            duration_secs: 3,
            format: AudioFormat::Wav,
            style: None,
        };
        let result = generate_audio(&request);
        assert!(result.error.is_none());
        assert!(!result.audio_bytes.is_empty());
    }

    #[test]
    fn test_export_mp3_fallback() {
        let request = AudioRequest {
            prompt: "test mp3".to_string(),
            audio_type: AudioType::Sfx,
            duration_secs: 1,
            format: AudioFormat::Mp3,
            style: None,
        };
        let result = generate_audio(&request);
        assert!(result.error.is_none());
        // MP3 fallback a WAV por ahora
        assert!(!result.audio_bytes.is_empty());
    }

    #[test]
    fn test_export_ogg_fallback() {
        let request = AudioRequest {
            prompt: "test ogg".to_string(),
            audio_type: AudioType::Sfx,
            duration_secs: 1,
            format: AudioFormat::Ogg,
            style: None,
        };
        let result = generate_audio(&request);
        assert!(result.error.is_none());
        // OGG fallback a WAV por ahora
        assert!(!result.audio_bytes.is_empty());
    }

    #[test]
    fn test_determinism_same_prompt() {
        let request = AudioRequest {
            prompt: "deterministic test".to_string(),
            audio_type: AudioType::Sfx,
            duration_secs: 1,
            format: AudioFormat::Wav,
            style: None,
        };
        let r1 = generate_audio(&request);
        let r2 = generate_audio(&request);
        assert_eq!(
            r1.audio_bytes, r2.audio_bytes,
            "Audio should be deterministic"
        );
        assert_eq!(r1.prompt_hash, r2.prompt_hash);
    }

    #[test]
    fn test_determinism_different_prompts() {
        let req1 = AudioRequest {
            prompt: "test 1".to_string(),
            audio_type: AudioType::Sfx,
            duration_secs: 1,
            format: AudioFormat::Wav,
            style: None,
        };
        let req2 = AudioRequest {
            prompt: "test 2".to_string(),
            audio_type: AudioType::Sfx,
            duration_secs: 1,
            format: AudioFormat::Wav,
            style: None,
        };
        let r1 = generate_audio(&req1);
        let r2 = generate_audio(&req2);
        assert_ne!(
            r1.audio_bytes, r2.audio_bytes,
            "Different prompts should produce different audio"
        );
        assert_ne!(r1.prompt_hash, r2.prompt_hash);
    }

    #[test]
    fn test_wav_header() {
        let request = AudioRequest {
            prompt: "wav header test".to_string(),
            audio_type: AudioType::Sfx,
            duration_secs: 1,
            format: AudioFormat::Wav,
            style: None,
        };
        let result = generate_audio(&request);
        assert!(result.audio_bytes.len() > 44);
        assert_eq!(&result.audio_bytes[0..4], b"RIFF");
        assert_eq!(&result.audio_bytes[8..12], b"WAVE");
    }

    #[test]
    fn test_zero_duration_error() {
        let request = AudioRequest {
            prompt: "zero duration".to_string(),
            audio_type: AudioType::Sfx,
            duration_secs: 0,
            format: AudioFormat::Wav,
            style: None,
        };
        let result = generate_audio(&request);
        assert!(result.error.is_some());
        assert!(result.audio_bytes.is_empty());
    }

    #[test]
    fn test_music_style_detection() {
        assert_eq!(
            MusicStyle::from_prompt("minimal calm", 0),
            MusicStyle::Minimal
        );
        assert_eq!(
            MusicStyle::from_prompt("energetic upbeat", 0),
            MusicStyle::Energetic
        );
        assert_eq!(
            MusicStyle::from_prompt("corporate business", 0),
            MusicStyle::Corporate
        );
        assert_eq!(
            MusicStyle::from_prompt("cosmic space", 0),
            MusicStyle::Cosmic
        );
        assert_eq!(
            MusicStyle::from_prompt("cyber neon", 0),
            MusicStyle::Cyberpunk
        );
    }

    #[test]
    fn test_adsr_envelope() {
        let env = AdsrEnvelope::new(MusicStyle::Minimal);
        assert!(env.apply(0.0, 1.0) == 0.0); // Start at 0
        assert!(env.apply(0.05, 1.0) > 0.5); // Peak during attack
        assert!(env.apply(0.5, 1.0) < 1.0); // Sustain level
        assert!(env.apply(0.95, 1.0) < 0.5); // Release
    }

    #[test]
    fn test_waveform_samples() {
        let sine = Waveform::Sine.sample(0.0);
        assert!((sine - 0.0).abs() < 0.01);

        let sine_peak = Waveform::Sine.sample(0.25);
        assert!((sine_peak - 1.0).abs() < 0.01);

        let square = Waveform::Square.sample(0.25);
        assert!((square - 1.0).abs() < 0.01);

        let sawtooth = Waveform::Sawtooth.sample(0.5);
        assert!((sawtooth - 0.0).abs() < 0.01);
    }
}
