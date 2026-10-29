mod audio;
mod capture;
mod sidecars;

use audio::AudioRecorder;
use capture::capture_screen;
use sidecars::SidecarManager;
use std::sync::Arc;
use tauri::State;
use tokio::sync::Mutex as TokioMutex;

// Global state - Send + Sync required by Tauri
struct AppState {
    audio_recorder: Arc<TokioMutex<AudioRecorder>>,
    sidecar_manager: Arc<TokioMutex<SidecarManager>>,
}

unsafe impl Send for AppState {}
unsafe impl Sync for AppState {}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let audio_recorder = Arc::new(TokioMutex::new(AudioRecorder::new()));
  let sidecar_manager = Arc::new(TokioMutex::new(SidecarManager::new()));

  tauri::Builder::default()
    .manage(AppState {
      audio_recorder,
      sidecar_manager,
    })
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      start_audio_recording,
      stop_audio_recording,
      get_audio_state,
      get_audio_waveform,
      capture_screen_command,
      start_sidecar,
      stop_sidecar,
      get_sidecar_status,
      start_all_sidecars,
      stop_all_sidecars,
    ])
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}

// ─── Audio Commands ─────────────────────────────────────────────────────────────

#[tauri::command]
async fn start_audio_recording(state: State<'_, AppState>) -> Result<(), String> {
  let recorder = state.audio_recorder.lock().await;
  recorder.start_recording().await
}

#[tauri::command]
async fn stop_audio_recording(state: State<'_, AppState>) -> Result<String, String> {
  let recorder = state.audio_recorder.lock().await;
  recorder.stop_recording().await
}

#[tauri::command]
async fn get_audio_state(state: State<'_, AppState>) -> Result<audio::AudioState, String> {
  let recorder = state.audio_recorder.lock().await;
  Ok(recorder.get_state().await)
}

#[tauri::command]
async fn get_audio_waveform(state: State<'_, AppState>) -> Result<audio::WaveformData, String> {
  let recorder = state.audio_recorder.lock().await;
  Ok(recorder.get_waveform_data().await)
}

// ─── Screen Capture Commands ────────────────────────────────────────────────────

#[tauri::command]
async fn capture_screen_command() -> Result<capture::CaptureResult, String> {
  capture_screen().await
}

// ─── Sidecar Commands ───────────────────────────────────────────────────────────

#[tauri::command]
async fn start_sidecar(state: State<'_, AppState>, sidecar_id: String) -> Result<(), String> {
  let manager = state.sidecar_manager.lock().await;
  manager.start_sidecar(&sidecar_id).await
}

#[tauri::command]
async fn stop_sidecar(state: State<'_, AppState>, sidecar_id: String) -> Result<(), String> {
  let manager = state.sidecar_manager.lock().await;
  manager.stop_sidecar(&sidecar_id).await
}

#[tauri::command]
async fn get_sidecar_status(state: State<'_, AppState>, sidecar_id: String) -> Result<Option<sidecars::SidecarInfo>, String> {
  let manager = state.sidecar_manager.lock().await;
  Ok(manager.get_status(&sidecar_id).await)
}

#[tauri::command]
async fn start_all_sidecars(state: State<'_, AppState>) -> Result<(), String> {
  let manager = state.sidecar_manager.lock().await;
  manager.start_all().await
}

#[tauri::command]
async fn stop_all_sidecars(state: State<'_, AppState>) -> Result<(), String> {
  let manager = state.sidecar_manager.lock().await;
  manager.stop_all().await
}
