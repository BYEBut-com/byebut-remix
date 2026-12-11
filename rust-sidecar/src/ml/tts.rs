//! Local text-to-speech backed by FFmpeg's built-in Flite filter.

use anyhow::Result;
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File},
    io::Write,
    path::{Path, PathBuf},
    process::Stdio,
    sync::Arc,
    thread,
    time::{Duration, Instant},
};
use thiserror::Error;
use tokio::sync::Semaphore;
use uuid::Uuid;

const MAX_TEXT_BYTES: usize = 2_048;
const OUTPUT_SAMPLE_RATE: u32 = 24_000;
const MAX_OUTPUT_BYTES: u64 = 64 * 1024 * 1024;
const FLITE_VOICE_ALLOWLIST: &[&str] = &["awb", "kal", "kal16", "rms", "slt"];
const MAX_CONCURRENT_SYNTHESIS: usize = 2;
const FFMPEG_TIMEOUT: Duration = Duration::from_secs(30);
const FFMPEG_POLL_INTERVAL: Duration = Duration::from_millis(50);
static SYNTHESIS_SEMAPHORE: Lazy<Arc<Semaphore>> =
    Lazy::new(|| Arc::new(Semaphore::new(MAX_CONCURRENT_SYNTHESIS)));

/// Configuration for local TTS.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TTSConfig {
    pub voice_profile: VoiceProfile,
    pub speed: f32,
    pub pitch: f32,
}

/// Voice profile requested by the caller.
///
/// Only these English Flite profiles are supported: neutral/neutral (kal),
/// male/american (kal16), male/british (rms), male/scottish (awb), and
/// female/american (slt). Accent labels are restricted to those tested Flite
/// voices; this engine does not provide Spanish or arbitrary accents.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VoiceProfile {
    pub gender: String,
    pub accent: String,
}

impl Default for TTSConfig {
    fn default() -> Self {
        Self {
            voice_profile: VoiceProfile {
                gender: "neutral".to_string(),
                accent: "neutral".to_string(),
            },
            speed: 1.0,
            pitch: 1.0,
        }
    }
}

/// Failures that can be safely categorized by the speech API.
#[derive(Debug, Error)]
pub enum TtsError {
    #[error("text must contain between 1 and {MAX_TEXT_BYTES} UTF-8 bytes and no NUL characters")]
    InvalidText,
    #[error("unsupported gender/accent voice profile")]
    UnsupportedVoice,
    #[error("speed must be finite and between 0.5 and 2.0")]
    InvalidSpeed,
    #[error("pitch must be finite and between 0.5 and 2.0")]
    InvalidPitch,
    #[error("FFmpeg is not installed or cannot be started")]
    FfmpegUnavailable,
    #[error("local FFmpeg speech synthesis failed")]
    FfmpegFailed,
    #[error("local FFmpeg speech synthesis exceeded the 30-second timeout")]
    FfmpegTimeout,
    #[error("FFmpeg returned invalid or oversized WAV audio")]
    InvalidOutput,
    #[error("local speech synthesis worker failed")]
    WorkerFailed,
    #[error("local speech synthesis capacity is full")]
    CapacityExceeded,
}

impl TtsError {
    pub fn is_invalid_input(&self) -> bool {
        matches!(
            self,
            Self::InvalidText | Self::UnsupportedVoice | Self::InvalidSpeed | Self::InvalidPitch
        )
    }
}

/// TTS engine trait.
#[allow(async_fn_in_trait)]
pub trait TTSEngine {
    async fn synthesize(&self, text: &str, config: TTSConfig) -> Result<Vec<u8>>;
}

/// Local FFmpeg Flite TTS engine; it does not download models or contact a network service.
pub struct TextToSpeechEngine;

impl TextToSpeechEngine {
    pub fn new() -> Self {
        Self
    }
}

impl TTSEngine for TextToSpeechEngine {
    async fn synthesize(&self, text: &str, config: TTSConfig) -> Result<Vec<u8>> {
        let text = text.to_owned();
        let permit = SYNTHESIS_SEMAPHORE
            .clone()
            .try_acquire_owned()
            .map_err(|_| TtsError::CapacityExceeded)?;
        tokio::task::spawn_blocking(move || {
            let _permit = permit;
            synthesize_local(&text, config)
        })
        .await
        .map_err(|_| TtsError::WorkerFailed)?
        .map_err(Into::into)
    }
}

impl Default for TextToSpeechEngine {
    fn default() -> Self {
        Self::new()
    }
}

fn synthesize_local(text: &str, config: TTSConfig) -> std::result::Result<Vec<u8>, TtsError> {
    let voice = validate_input(text, &config)?;
    let temp_dir = TempDirectory::create()?;
    let text_file = temp_dir.path().join("input.txt");
    let mut file = File::options()
        .write(true)
        .create_new(true)
        .open(&text_file)
        .map_err(|_| TtsError::FfmpegFailed)?;
    file.write_all(text.as_bytes())
        .map_err(|_| TtsError::FfmpegFailed)?;
    drop(file);

    let output_file = "output.wav";
    let pitch_rate = OUTPUT_SAMPLE_RATE as f32 * config.pitch;
    let filter = format!(
        "flite=textfile=input.txt:voice={},asetrate={:.3},aresample={},atempo={:.3}",
        voice, pitch_rate, OUTPUT_SAMPLE_RATE, config.speed
    );

    let mut child = crate::hidden_command::hidden_command("ffmpeg")
        .current_dir(temp_dir.path())
        .args([
            "-nostdin",
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            &filter,
            "-ac",
            "1",
            "-ar",
            "24000",
            "-c:a",
            "pcm_s16le",
            "-f",
            "wav",
        ])
        .arg(output_file)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|error| {
            if error.kind() == std::io::ErrorKind::NotFound {
                TtsError::FfmpegUnavailable
            } else {
                TtsError::FfmpegFailed
            }
        })?;

    let started_at = Instant::now();
    let status = loop {
        if started_at.elapsed() >= FFMPEG_TIMEOUT {
            let _ = child.kill();
            let _ = child.wait();
            return Err(TtsError::FfmpegTimeout);
        }

        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) => thread::sleep(FFMPEG_POLL_INTERVAL),
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(TtsError::FfmpegFailed);
            }
        }
    };

    if !status.success() {
        return Err(TtsError::FfmpegFailed);
    }

    let output_path = temp_dir.path().join(output_file);
    let metadata = fs::metadata(&output_path).map_err(|_| TtsError::InvalidOutput)?;
    if metadata.len() > MAX_OUTPUT_BYTES {
        return Err(TtsError::InvalidOutput);
    }
    let audio = fs::read(output_path).map_err(|_| TtsError::InvalidOutput)?;
    if audio.len() < 44 || &audio[..4] != b"RIFF" || &audio[8..12] != b"WAVE" {
        return Err(TtsError::InvalidOutput);
    }

    Ok(audio)
}

fn validate_input(text: &str, config: &TTSConfig) -> std::result::Result<&'static str, TtsError> {
    if text.trim().is_empty() || text.len() > MAX_TEXT_BYTES || text.contains('\0') {
        return Err(TtsError::InvalidText);
    }

    if !config.speed.is_finite() || !(0.5..=2.0).contains(&config.speed) {
        return Err(TtsError::InvalidSpeed);
    }
    if !config.pitch.is_finite() || !(0.5..=2.0).contains(&config.pitch) {
        return Err(TtsError::InvalidPitch);
    }

    let voice = match (
        config.voice_profile.gender.as_str(),
        config.voice_profile.accent.as_str(),
    ) {
        ("neutral", "neutral") => "kal",
        ("male", "american") => "kal16",
        ("male", "british") => "rms",
        ("male", "scottish") => "awb",
        ("female", "american") => "slt",
        _ => return Err(TtsError::UnsupportedVoice),
    };
    FLITE_VOICE_ALLOWLIST
        .contains(&voice)
        .then_some(voice)
        .ok_or(TtsError::UnsupportedVoice)
}

struct TempDirectory {
    path: PathBuf,
}

impl TempDirectory {
    fn create() -> std::result::Result<Self, TtsError> {
        let path = std::env::temp_dir().join(format!("byebut-tts-{}", Uuid::new_v4()));
        fs::create_dir(&path).map_err(|_| TtsError::FfmpegFailed)?;
        Ok(Self { path })
    }

    fn path(&self) -> &Path {
        &self.path
    }
}

impl Drop for TempDirectory {
    fn drop(&mut self) {
        if let Err(error) = fs::remove_dir_all(&self.path) {
            tracing::warn!(
                path = %self.path.display(),
                %error,
                "Failed to clean up temporary TTS directory"
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_text_and_bounds_without_running_ffmpeg() {
        let config = TTSConfig::default();
        assert!(matches!(
            validate_input("", &config),
            Err(TtsError::InvalidText)
        ));
        assert!(matches!(
            validate_input(&"x".repeat(MAX_TEXT_BYTES + 1), &config),
            Err(TtsError::InvalidText)
        ));
        assert!(matches!(
            validate_input("bad\0text", &config),
            Err(TtsError::InvalidText)
        ));
    }

    #[test]
    fn validates_voice_speed_and_pitch_without_running_ffmpeg() {
        let mut config = TTSConfig::default();
        config.voice_profile.gender = "untrusted:voice".to_string();
        assert!(matches!(
            validate_input("hello", &config),
            Err(TtsError::UnsupportedVoice)
        ));

        config = TTSConfig::default();
        config.speed = f32::NAN;
        assert!(matches!(
            validate_input("hello", &config),
            Err(TtsError::InvalidSpeed)
        ));

        config.speed = 1.0;
        config.pitch = 2.1;
        assert!(matches!(
            validate_input("hello", &config),
            Err(TtsError::InvalidPitch)
        ));
    }

    #[test]
    fn accepts_only_explicitly_allowlisted_english_voice_profiles() {
        let profiles = [
            ("neutral", "neutral", "kal"),
            ("male", "american", "kal16"),
            ("male", "british", "rms"),
            ("male", "scottish", "awb"),
            ("female", "american", "slt"),
        ];
        for (gender, accent, expected_voice) in profiles {
            let config = TTSConfig {
                voice_profile: VoiceProfile {
                    gender: gender.to_string(),
                    accent: accent.to_string(),
                },
                ..TTSConfig::default()
            };
            assert_eq!(validate_input("hello", &config).unwrap(), expected_voice);
            assert!(FLITE_VOICE_ALLOWLIST.contains(&expected_voice));
        }

        for (gender, accent) in [
            ("female", "british"),
            ("neutral", "spanish"),
            ("male", "fr"),
        ] {
            let config = TTSConfig {
                voice_profile: VoiceProfile {
                    gender: gender.to_string(),
                    accent: accent.to_string(),
                },
                ..TTSConfig::default()
            };
            assert!(matches!(
                validate_input("hello", &config),
                Err(TtsError::UnsupportedVoice)
            ));
        }
    }

    #[tokio::test]
    async fn ffmpeg_reads_relative_textfile_and_generates_wav_for_each_supported_voice() {
        if crate::hidden_command::hidden_command("ffmpeg").arg("-version").output().is_err() {
            eprintln!("Skipping Flite end-to-end test: ffmpeg is not installed");
            return;
        }

        let engine = TextToSpeechEngine::new();
        for (gender, accent, _) in [
            ("neutral", "neutral", "kal"),
            ("male", "american", "kal16"),
            ("male", "british", "rms"),
            ("male", "scottish", "awb"),
            ("female", "american", "slt"),
        ] {
            let config = TTSConfig {
                voice_profile: VoiceProfile {
                    gender: gender.to_string(),
                    accent: accent.to_string(),
                },
                ..TTSConfig::default()
            };
            let audio = engine
                .synthesize("Local speech synthesis test.", config)
                .await
                .expect("FFmpeg should read the relative text file and synthesize audio");

            assert!(audio.len() > 44);
            assert_eq!(&audio[..4], b"RIFF");
            assert_eq!(&audio[8..12], b"WAVE");
            assert_eq!(&audio[12..16], b"fmt ");
            // ffmpeg puede insertar chunks extra (LIST/INFO) antes de data;
            // recorrer los chunks RIFF para localizar el chunk data.
            let mut offset = 12usize;
            let mut found_data = false;
            while offset + 8 <= audio.len() {
                let chunk_id = &audio[offset..offset + 4];
                let chunk_size =
                    u32::from_le_bytes(audio[offset + 4..offset + 8].try_into().unwrap()) as usize;
                if chunk_id == b"data" {
                    found_data = true;
                    break;
                }
                offset += 8 + chunk_size + (chunk_size & 1);
            }
            assert!(found_data, "WAV output should contain a data chunk");
        }
    }
}
