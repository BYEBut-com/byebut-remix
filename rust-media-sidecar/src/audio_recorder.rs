//! Audio Recorder - Grabación local de audio (micrófono)
//!
//! Zero-egress: toda la grabación es local, sin envío a servicios externos.
//! Usa rodio con feature `recording` para captura del mic y hound para WAV.
//!
//! Uso:
//! - start_recording() → comienza a capturar del mic
//! - stop_recording() → guarda a archivo WAV
//! - get_recording() → retorna el grabación por ID

use anyhow::{Context, Result};
use rodio::microphone::{Microphone, MicrophoneBuilder};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use uuid::Uuid;

/// Estado de una grabación activa
#[derive(Debug, Clone)]
pub struct RecordingSession {
    pub id: String,
    pub started_at: chrono::DateTime<chrono::Utc>,
    pub sample_rate: u32,
    pub channels: u16,
    pub file_path: PathBuf,
    pub transcript_path: PathBuf,
    pub stt_enabled: bool,
    pub save_audio: bool,
    pub handle: Option<Arc<thread::JoinHandle<()>>>,
    pub stop_flag: Arc<Mutex<bool>>,
}

/// Configuración de STT en tiempo real
#[derive(Debug, Clone)]
pub struct SttConfig {
    /// URL del servidor STT (scripts/audio/stt_server.py)
    pub server_url: String,
    /// Segundos de audio por chunk
    pub chunk_seconds: u32,
}

impl Default for SttConfig {
    fn default() -> Self {
        Self {
            server_url: std::env::var("STT_SERVER_URL")
                .unwrap_or_else(|_| "http://127.0.0.1:8095".to_string()),
            chunk_seconds: 4,
        }
    }
}

/// Codifica PCM i16 interleaved como WAV 16-bit PCM en memoria.
fn pcm_i16_to_wav(pcm: &[i16], sample_rate: u32, channels: u16) -> Vec<u8> {
    let data_len = (pcm.len() * 2) as u32;
    let byte_rate = sample_rate * channels as u32 * 2;
    let block_align = channels * 2;
    let mut buf = Vec::with_capacity(44 + data_len as usize);
    buf.extend_from_slice(b"RIFF");
    buf.extend_from_slice(&(36u32 + data_len).to_le_bytes());
    buf.extend_from_slice(b"WAVE");
    buf.extend_from_slice(b"fmt ");
    buf.extend_from_slice(&16u32.to_le_bytes());
    buf.extend_from_slice(&1u16.to_le_bytes()); // PCM
    buf.extend_from_slice(&channels.to_le_bytes());
    buf.extend_from_slice(&sample_rate.to_le_bytes());
    buf.extend_from_slice(&byte_rate.to_le_bytes());
    buf.extend_from_slice(&block_align.to_le_bytes());
    buf.extend_from_slice(&16u16.to_le_bytes());
    buf.extend_from_slice(b"data");
    buf.extend_from_slice(&data_len.to_le_bytes());
    for &s in pcm {
        buf.extend_from_slice(&s.to_le_bytes());
    }
    buf
}

/// Audio Recorder local
pub struct AudioRecorder {
    active_sessions: Arc<Mutex<HashMap<String, RecordingSession>>>,
    output_dir: PathBuf,
}

impl AudioRecorder {
    /// Crea un nuevo AudioRecorder
    pub fn new(output_dir: PathBuf) -> Self {
        Self {
            active_sessions: Arc::new(Mutex::new(HashMap::new())),
            output_dir,
        }
    }

    /// Crea un AudioRecorder con directorio por defecto
    pub fn default() -> Self {
        let output_dir = std::env::current_dir()
            .unwrap_or_else(|_| PathBuf::from("."))
            .join("recordings");
        std::fs::create_dir_all(&output_dir).ok();
        Self::new(output_dir)
    }

    /// Comienza una nueva grabación del micrófono
    pub fn start_recording(
        &self,
        max_duration_secs: Option<u64>,
        stt_enabled: bool,
        save_audio: bool,
    ) -> Result<RecordingSession> {
        let id = Uuid::new_v4().to_string();
        let started_at = chrono::Utc::now();
        let file_name = format!("recording_{}.wav", id);
        let file_path = self.output_dir.join(&file_name);
        let transcript_path = self
            .output_dir
            .join(format!("recording_{}.transcript.jsonl", id));

        // Verificar dispositivos de entrada disponibles
        let inputs = rodio::microphone::available_inputs()
            .context("Failed to list input devices")?;
        if inputs.is_empty() {
            return Err(anyhow::anyhow!("No input devices found"));
        }
        tracing::info!("Available input devices: {}", inputs.len());
        for (i, input) in inputs.iter().enumerate() {
            tracing::info!("  Input {}: {}", i, input);
        }

        // Abrir micrófono
        let mic = MicrophoneBuilder::new()
            .default_device()
            .context("No input device found")?
            .default_config()
            .context("Failed to get default config")?
            .open_stream()
            .context("Failed to open input stream")?;

        // Obtener configuración real del mic
        let config = mic.config();
        let sample_rate = config.sample_rate.get();
        let channels = config.channel_count.get() as u16;

        tracing::info!(
            "Starting recording: id={}, sample_rate={}, channels={}, path={:?}",
            id, sample_rate, channels, file_path
        );

        let session = RecordingSession {
            id: id.clone(),
            started_at,
            sample_rate,
            channels,
            file_path: file_path.clone(),
            transcript_path: transcript_path.clone(),
            stt_enabled,
            save_audio,
            handle: None,
            stop_flag: Arc::new(Mutex::new(false)),
        };

        // Clonar datos para el thread de grabación
        let file_path_clone = file_path.clone();
        let transcript_path_clone = transcript_path.clone();
        let stop_flag_clone = session.stop_flag.clone();
        let sample_rate_clone = sample_rate;
        let channels_clone = channels;
        let max_duration_secs_clone = max_duration_secs.unwrap_or(300); // Default 5 min
        let stt_config = if stt_enabled {
            Some(SttConfig::default())
        } else {
            None
        };

        // Spawnear thread de grabación con panic handler
        let handle = thread::spawn(move || {
            let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                Self::record_audio(
                    mic,
                    file_path_clone,
                    transcript_path_clone,
                    sample_rate_clone,
                    channels_clone,
                    stop_flag_clone,
                    max_duration_secs_clone,
                    stt_config,
                    save_audio,
                )
            }));
            match result {
                Ok(Ok(_)) => tracing::info!("Recording thread completed successfully"),
                Ok(Err(e)) => tracing::error!("Recording thread error: {}", e),
                Err(e) => tracing::error!("Recording thread panicked: {:?}", e),
            }
        });

        let mut session = session;
        session.handle = Some(Arc::new(handle));

        // Registrar sesión activa
        let mut sessions = self.active_sessions.lock()
            .map_err(|e| anyhow::anyhow!("Error acquiring lock: {}", e))?;
        sessions.insert(id.clone(), session.clone());

        Ok(session)
    }

    /// Detiene una grabación y guarda el archivo
    pub fn stop_recording(&self, id: &str) -> Result<RecordingSession> {
        let mut sessions = self.active_sessions.lock()
            .map_err(|e| anyhow::anyhow!("Error acquiring lock: {}", e))?;

        let mut session = sessions.get(id)
            .ok_or_else(|| anyhow::anyhow!("Recording session not found: {}", id))?
            .clone();

        // Señalizar al thread de grabación que pare
        if let Ok(mut stop) = session.stop_flag.lock() {
            *stop = true;
        }

        // Esperar a que el thread termine
        if let Some(handle) = session.handle.take() {
            // Arc<JoinHandle> no tiene join directo, usamos unwrap
            if let Ok(handle_ref) = Arc::try_unwrap(handle) {
                let _ = handle_ref.join();
            }
        }

        // Remover de sesiones activas
        sessions.remove(id);

        tracing::info!("Recording stopped: {} -> {:?}", id, session.file_path);
        Ok(session)
    }

    /// Obtiene una sesión de grabación por ID
    pub fn get_session(&self, id: &str) -> Option<RecordingSession> {
        let sessions = self.active_sessions.lock().ok()?;
        sessions.get(id).cloned()
    }

    /// Lista todas las sesiones activas
    pub fn list_active_sessions(&self) -> Vec<RecordingSession> {
        let sessions = self.active_sessions.lock().ok();
        match sessions {
            Some(s) => s.values().cloned().collect(),
            None => vec![],
        }
    }

    /// Función de grabación que corre en thread separado
    fn record_audio(
        mut mic: Microphone,
        file_path: PathBuf,
        transcript_path: PathBuf,
        sample_rate: u32,
        channels: u16,
        stop_flag: Arc<Mutex<bool>>,
        max_duration_secs: u64,
        stt_config: Option<SttConfig>,
        save_audio: bool,
    ) -> Result<()> {
        // Crear archivo WAV con hound (solo si save_audio)
        let mut writer = if save_audio {
            let spec = hound::WavSpec {
                channels,
                sample_rate,
                bits_per_sample: 16,
                sample_format: hound::SampleFormat::Int,
            };
            Some(
                hound::WavWriter::create(&file_path, spec)
                    .context("Failed to create WAV file")?,
            )
        } else {
            None
        };

        // Buffer STT: acumula samples i16 hasta chunk_seconds de audio
        let chunk_len = stt_config
            .as_ref()
            .map(|c| (sample_rate as usize) * (channels as usize) * (c.chunk_seconds as usize));
        let mut pcm_buf: Vec<i16> = Vec::with_capacity(chunk_len.unwrap_or(0));
        let mut stt_segment_index = 0u64;
        let mut stt_samples_sent = 0u64; // samples i16 ya enviados (para timestamps)

        // Capturar samples hasta que se señale stop o se alcance max_duration
        let mut sample_count = 0u64;
        let mut consecutive_none = 0u32;
        let max_consecutive_none = 100; // Si 100 iteraciones sin samples, asumir error
        let start_time = std::time::Instant::now();
        let max_duration = Duration::from_secs(max_duration_secs);

        loop {
            // Verificar flag de stop
            let should_stop = stop_flag.lock()
                .map(|s| *s)
                .unwrap_or(false);
            if should_stop {
                tracing::info!("Stop flag detected, finishing recording. Samples captured: {}", sample_count);
                break;
            }

            // Verificar límite de duración
            if start_time.elapsed() >= max_duration {
                tracing::info!("Max duration reached ({}s), finishing recording. Samples captured: {}", max_duration_secs, sample_count);
                break;
            }

            // Leer samples del mic con timeout implícito
            // mic.next() puede bloquear si buffer está vacío, así que usamos
            // un approach de polling con límite de iteraciones
            let mut got_sample = false;
            for _ in 0..1024 { // Buffer de 1024 samples por iteración
                // Verificar stop flag antes de cada sample
                let should_stop = stop_flag.lock()
                    .map(|s| *s)
                    .unwrap_or(false);
                if should_stop {
                    break;
                }

                // Verificar límite de duración dentro del loop
                if start_time.elapsed() >= max_duration {
                    break;
                }

                match mic.next() {
                    Some(sample) => {
                        // Convertir f32 a i16 (rodio usa f32 en el Iterator)
                        let sample_i16 = (sample * i16::MAX as f32) as i16;
                        if let Some(w) = writer.as_mut() {
                            w.write_sample(sample_i16)?;
                        }
                        if chunk_len.is_some() {
                            pcm_buf.push(sample_i16);
                        }
                        sample_count += 1;
                        got_sample = true;
                        consecutive_none = 0;
                    }
                    None => {
                        consecutive_none += 1;
                        if consecutive_none >= max_consecutive_none {
                            tracing::warn!("Mic returned None {} times consecutively - assuming error", consecutive_none);
                            break;
                        }
                        break; // Salir del for loop, esperar un poco
                    }
                }
            }

            // Flushear chunk STT completo (en thread separado — nunca bloquea captura)
            if let (Some(cfg), Some(len)) = (stt_config.as_ref(), chunk_len) {
                if pcm_buf.len() >= len {
                    let chunk: Vec<i16> = pcm_buf.drain(..len).collect();
                    let frames_per_sample = channels as f64;
                    let start_offset = (stt_samples_sent as f64 / frames_per_sample)
                        / sample_rate as f64;
                    let seg_start = stt_segment_index;
                    let seg_path = transcript_path.clone();
                    let seg_cfg = cfg.clone();
                    let sr = sample_rate;
                    let ch = channels;
                    thread::spawn(move || {
                        Self::send_stt_chunk(
                            &chunk, sr, ch, seg_start, start_offset, &seg_path, &seg_cfg,
                        );
                    });
                    stt_samples_sent += len as u64;
                    stt_segment_index += 1;
                }
            }

            // Si no obtuvimos samples, esperar más tiempo
            if !got_sample {
                thread::sleep(Duration::from_millis(50));
            } else {
                thread::sleep(Duration::from_millis(1));
            }
        }

        tracing::info!("Total samples captured: {}", sample_count);

        // Flush final del buffer STT (resto < chunk completo)
        if stt_config.is_some() && !pcm_buf.is_empty() {
            let min_len = (sample_rate as usize) * (channels as usize) / 4; // >=250ms
            if pcm_buf.len() >= min_len {
                let cfg = stt_config.clone().unwrap();
                let chunk = std::mem::take(&mut pcm_buf);
                let seg_path = transcript_path.clone();
                let seg_idx = stt_segment_index;
                let start_offset = (stt_samples_sent as f64 / channels as f64)
                    / sample_rate as f64;
                Self::send_stt_chunk(
                    &chunk, sample_rate, channels, seg_idx, start_offset, &seg_path, &cfg,
                );
            }
        }

        // Finalizar WAV file
        if let Some(w) = writer {
            w.finalize()
                .context("Failed to finalize WAV file")?;
            tracing::info!("Recording finalized: {:?}", file_path);
        } else {
            tracing::info!("Recording finished (save_audio=false, no WAV written)");
        }

        if stt_config.is_some() {
            tracing::info!("STT transcript: {:?}", transcript_path);
        }
        Ok(())
    }

    /// Envía un chunk PCM i16 al servidor STT y appenda el resultado al JSONL.
    /// Corre en thread separado — los errores se loguean, nunca propagan.
    fn send_stt_chunk(
        pcm_i16: &[i16],
        sample_rate: u32,
        channels: u16,
        segment_index: u64,
        start_offset_s: f64,
        transcript_path: &PathBuf,
        cfg: &SttConfig,
    ) {
        // Codificar chunk como WAV en memoria (header PCM estándar + datos i16 LE)
        let wav_bytes = pcm_i16_to_wav(pcm_i16, sample_rate, channels);

        use base64::Engine;
        let audio_b64 = base64::engine::general_purpose::STANDARD.encode(&wav_bytes);
        let body = serde_json::json!({ "audio_b64": audio_b64 });
        let url = format!("{}/transcribe", cfg.server_url.trim_end_matches('/'));

        // Runtime mínimo para el POST bloqueante desde este thread
        let rt = match tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
        {
            Ok(rt) => rt,
            Err(e) => {
                tracing::warn!("STT tokio runtime failed: {}", e);
                return;
            }
        };

        let result = rt.block_on(async {
            let client = reqwest::Client::builder()
                .timeout(Duration::from_secs(30))
                .build()
                .ok()?;
            client
                .post(&url)
                .json(&body)
                .send()
                .await
                .ok()?
                .json::<serde_json::Value>()
                .await
                .ok()
        });

        let line = match result {
            Some(v) => serde_json::json!({
                "index": segment_index,
                "start_s": (start_offset_s * 100.0).round() / 100.0,
                "text": v.get("text").and_then(|t| t.as_str()).unwrap_or(""),
                "language": v.get("language"),
                "language_probability": v.get("language_probability"),
                "infer_ms": v.get("infer_ms"),
                "error": v.get("error"),
            }),
            None => serde_json::json!({
                "index": segment_index,
                "start_s": (start_offset_s * 100.0).round() / 100.0,
                "text": "",
                "error": "stt_request_failed",
            }),
        };

        use std::io::Write;
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(transcript_path)
        {
            let _ = writeln!(f, "{}", serde_json::to_string(&line).unwrap_or_default());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_recorder_creation() {
        let recorder = AudioRecorder::default();
        assert!(recorder.output_dir.exists());
    }

    #[test]
    fn test_start_recording() {
        let recorder = AudioRecorder::default();
        let session = recorder.start_recording(None, false, true).unwrap();
        assert!(!session.id.is_empty());
        assert!(session.file_path.exists());
    }

    #[test]
    fn test_stop_recording() {
        let recorder = AudioRecorder::default();
        let session = recorder.start_recording(None, false, true).unwrap();
        let id = session.id.clone();
        let stopped = recorder.stop_recording(&id).unwrap();
        assert_eq!(stopped.id, id);
        assert!(recorder.get_session(&id).is_none());
    }
}
