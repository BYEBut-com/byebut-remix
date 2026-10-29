/**
 * Audio Module
 *
 * Handles audio recording, waveform visualization data, and timer management.
 * Uses cpal for audio capture and provides data for frontend visualization.
 */

use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::Mutex as TokioMutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioState {
    pub is_recording: bool,
    pub is_processing: bool,
    pub timer: u32, // 0-60 seconds
    pub transcript: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WaveformData {
    pub bars: Vec<f32>, // 12-24 bars for visualization
    pub timestamp: u64,
}

pub struct AudioRecorder {
    state: Arc<TokioMutex<AudioState>>,
    recording_start: Arc<TokioMutex<Option<Instant>>>,
}

impl AudioRecorder {
    pub fn new() -> Self {
        Self {
            state: Arc::new(TokioMutex::new(AudioState {
                is_recording: false,
                is_processing: false,
                timer: 0,
                transcript: String::new(),
            })),
            recording_start: Arc::new(TokioMutex::new(None)),
        }
    }

    pub async fn get_state(&self) -> AudioState {
        self.state.lock().await.clone()
    }

    pub async fn start_recording(&self) -> Result<(), String> {
        let mut state = self.state.lock().await;

        if state.is_recording {
            return Err("Already recording".to_string());
        }

        state.is_recording = true;
        state.timer = 0;
        state.transcript.clear();
        drop(state);

        *self.recording_start.lock().await = Some(Instant::now());

        // TODO: Initialize actual audio stream with cpal
        // For now, placeholder
        Ok(())
    }

    pub async fn stop_recording(&self) -> Result<String, String> {
        let mut state = self.state.lock().await;

        if !state.is_recording {
            return Err("Not recording".to_string());
        }

        state.is_recording = false;
        state.is_processing = true;

        let transcript = state.transcript.clone();
        drop(state);

        *self.recording_start.lock().await = None;

        Ok(transcript)
    }

    pub async fn update_timer(&self) -> u32 {
        let mut state = self.state.lock().await;

        if state.is_recording {
            if let Some(start) = self.recording_start.lock().await.as_ref() {
                let elapsed = start.elapsed().as_secs() as u32;
                state.timer = elapsed % 61; // 0-60, loop
            }
        }

        state.timer
    }

    pub async fn get_waveform_data(&self) -> WaveformData {
        // Generate synthetic waveform data for visualization
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs();

        let is_recording = {
            let state = self.state.lock().await;
            state.is_recording
        };

        let bars: Vec<f32> = (0..12)
            .map(|i| {
                let phase = (now as f32 * 0.1 + i as f32 * 0.5).sin();
                let amplitude = if is_recording {
                    0.3 + phase.abs() * 0.7
                } else {
                    0.05
                };
                amplitude
            })
            .collect();

        WaveformData { bars, timestamp: now }
    }

    pub async fn set_transcript(&self, text: String) {
        let mut state = self.state.lock().await;
        state.transcript = text;
    }

    pub async fn finish_processing(&self) {
        let mut state = self.state.lock().await;
        state.is_processing = false;
        state.timer = 0;
    }
}

impl Default for AudioRecorder {
    fn default() -> Self {
        Self::new()
    }
}
