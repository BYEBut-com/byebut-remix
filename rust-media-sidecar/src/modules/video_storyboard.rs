// video_storyboard.rs
//! Multi-shot Cinematic Video Pipeline (BSRE Scenes + Ken Burns + Transitions + Procedural Audio)
//!
//! Converts a prompt into a deterministic JSON storyboard of multiple shots,
//! renders each shot with BSRE Scenes and distinct Ken Burns camera transforms,
//! concatenates them via ffmpeg (with `xfade` crossfade and concat+fade fallback),
//! and synthesizes mood-matched procedural WAV audio synchronized to total duration.

use image::RgbaImage;
use serde::{Deserialize, Serialize};
use std::f32::consts::TAU;
use std::path::{Path, PathBuf};
use std::time::Instant;
use tracing::info;

use super::bsre_scenes::{self, SceneArchetype};
use super::sovereign_render_engine::{
    apply_vignette_grading, run_ffmpeg, SceneGraph, SovereignResult,
};

// ============================================================================
// CONSTANTS
// ============================================================================

/// Maximum total video duration in seconds (strictly < 10s by default cap).
pub const MAX_STORYBOARD_DURATION_SECS: u32 = 9;
/// Minimum FPS for smooth playback.
pub const MIN_FPS: u32 = 24;
/// Draft preview resolution (16:9).
pub const DRAFT_WIDTH: u32 = 640;
pub const DRAFT_HEIGHT: u32 = 360;
/// Production resolution (16:9).
pub const PRODUCTION_WIDTH: u32 = 1920;
pub const PRODUCTION_HEIGHT: u32 = 1080;

// ============================================================================
// PUBLIC TYPES
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum KenBurnsMode {
    ZoomIn,
    ZoomOut,
    PanLeft,
    PanRight,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KenBurnsParams {
    pub mode: KenBurnsMode,
    /// Starting zoom factor (e.g. 1.0 or 1.15).
    pub zoom_start: f32,
    /// Ending zoom factor (e.g. 1.15 or 1.0).
    pub zoom_end: f32,
    /// Horizontal pan start in [-1.0, 1.0].
    pub pan_x_start: f32,
    /// Horizontal pan end in [-1.0, 1.0].
    pub pan_x_end: f32,
    /// Vertical pan offset in [-1.0, 1.0].
    pub pan_y: f32,
}

impl KenBurnsParams {
    pub fn for_mode(mode: KenBurnsMode) -> Self {
        match mode {
            KenBurnsMode::ZoomIn => Self {
                mode,
                zoom_start: 1.0,
                zoom_end: 1.18,
                pan_x_start: 0.0,
                pan_x_end: 0.0,
                pan_y: 0.0,
            },
            KenBurnsMode::ZoomOut => Self {
                mode,
                zoom_start: 1.18,
                zoom_end: 1.0,
                pan_x_start: 0.0,
                pan_x_end: 0.0,
                pan_y: 0.0,
            },
            KenBurnsMode::PanLeft => Self {
                mode,
                zoom_start: 1.12,
                zoom_end: 1.12,
                pan_x_start: 0.8,
                pan_x_end: -0.8,
                pan_y: 0.0,
            },
            KenBurnsMode::PanRight => Self {
                mode,
                zoom_start: 1.12,
                zoom_end: 1.12,
                pan_x_start: -0.8,
                pan_x_end: 0.8,
                pan_y: 0.0,
            },
        }
    }

    pub fn cycle(index: usize) -> Self {
        let mode = match index % 4 {
            0 => KenBurnsMode::ZoomIn,
            1 => KenBurnsMode::PanRight,
            2 => KenBurnsMode::ZoomOut,
            _ => KenBurnsMode::PanLeft,
        };
        Self::for_mode(mode)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransitionSpec {
    /// "fade" | "crossfade" | "cut"
    pub kind: String,
    /// Fade/crossfade duration in seconds (e.g. 0.2 or 0.5).
    pub duration_secs: f32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AudioMood {
    Upbeat,
    Corporate,
    Tech,
    Ambient,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoryboardShot {
    pub index: usize,
    pub label: String,
    /// BSRE archetype name: space | landscape | city | ocean | ui | poster | abstract
    pub scene_archetype: String,
    pub duration_secs: f32,
    pub ken_burns_params: KenBurnsParams,
    pub transition: TransitionSpec,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VideoStoryboard {
    pub prompt: String,
    pub total_duration_secs: u32,
    pub fps: u32,
    pub width: u32,
    pub height: u32,
    pub quality: String,
    pub audio_mood: AudioMood,
    pub with_audio: bool,
    pub shots: Vec<StoryboardShot>,
}

impl VideoStoryboard {
    /// Serialize storyboard to pretty JSON string.
    pub fn to_json(&self) -> Result<String, String> {
        serde_json::to_string_pretty(self).map_err(|e| format!("Storyboard serialize error: {e}"))
    }

    /// Parse storyboard from JSON string.
    pub fn from_json(json: &str) -> Result<Self, String> {
        serde_json::from_str(json).map_err(|e| format!("Storyboard parse error: {e}"))
    }

    /// Save storyboard JSON to disk.
    pub fn save_json(&self, path: &Path) -> Result<(), String> {
        let json = self.to_json()?;
        std::fs::write(path, json).map_err(|e| format!("Storyboard write error: {e}"))
    }

    /// Load storyboard JSON from disk.
    pub fn load_json(path: &Path) -> Result<Self, String> {
        let data = std::fs::read_to_string(path).map_err(|e| format!("Storyboard read error: {e}"))?;
        Self::from_json(&data)
    }
}

// ============================================================================
// STORYBOARD GENERATION
// ============================================================================

/// Detect audio mood from prompt keywords.
pub fn detect_audio_mood(prompt: &str) -> AudioMood {
    let p = prompt.to_lowercase();
    if p.contains("feliz")
        || p.contains("energético")
        || p.contains("energetico")
        || p.contains("upbeat")
        || p.contains("happy")
        || p.contains("alegre")
        || p.contains("fiesta")
    {
        AudioMood::Upbeat
    } else if p.contains("serio")
        || p.contains("corporativo")
        || p.contains("corporate")
        || p.contains("executive")
        || p.contains("profesional")
        || p.contains("drone")
    {
        AudioMood::Corporate
    } else if p.contains("tecnológico")
        || p.contains("tecnologico")
        || p.contains("tech")
        || p.contains("cyber")
        || p.contains("app")
        || p.contains("dashboard")
        || p.contains("data")
        || p.contains("ai")
        || p.contains("digital")
    {
        AudioMood::Tech
    } else {
        AudioMood::Ambient
    }
}

fn archetype_from_str(name: &str) -> SceneArchetype {
    match name.to_lowercase().as_str() {
        "space" => SceneArchetype::Space,
        "landscape" => SceneArchetype::Landscape,
        "city" => SceneArchetype::City,
        "ocean" => SceneArchetype::Ocean,
        "ui" => SceneArchetype::Ui,
        "poster" => SceneArchetype::Poster,
        _ => SceneArchetype::Abstract,
    }
}

/// Map prompt keywords to an ordered list of (archetype_name, shot_label).
fn parse_prompt_sequence(prompt: &str) -> Vec<(&'static str, &'static str)> {
    let p = prompt.to_lowercase();

    // Named narrative templates first
    if p.contains("onboarding") {
        return vec![
            ("space", "intro"),
            ("ui", "dashboard"),
            ("city", "growth"),
        ];
    }
    if p.contains("demo app") || (p.contains("demo") && p.contains("app")) {
        return vec![
            ("ui", "login"),
            ("ui", "dashboard"),
            ("landscape", "success"),
        ];
    }
    if p.contains("tour") {
        return vec![
            ("landscape", "wide"),
            ("city", "detail"),
            ("ocean", "reflection"),
        ];
    }

    // Keyword-based multi-shot extraction
    let mut seq: Vec<(&'static str, &'static str)> = Vec::new();
    let mappings: &[(&[&str], &'static str, &'static str)] = &[
        (&["espacio", "galaxia", "universo", "space", "galaxy", "universe", "cosmos"], "space", "space_scene"),
        (&["ciudad", "tech", "moderno", "city", "urban", "cyber"], "city", "city_scene"),
        (&["naturaleza", "montaña", "montana", "landscape", "nature", "forest"], "landscape", "landscape_scene"),
        (&["ocean", "oceano", "océano", "mar", "sea", "playa", "beach"], "ocean", "ocean_scene"),
        (&["dashboard", "app", "interfaz", "ui", "interface", "panel", "login"], "ui", "ui_scene"),
        (&["promocion", "promoción", "anuncio", "poster", "banner", "ad"], "poster", "poster_scene"),
        (&["abstract", "data", "flujo", "flow", "datos", "abstracto"], "abstract", "abstract_scene"),
    ];

    let padded = format!(" {} ", p);
    for (keywords, archetype, label) in mappings {
        let matched = keywords.iter().any(|w| {
            if w.chars().count() <= 3 {
                padded.contains(&format!(" {} ", w))
            } else {
                p.contains(w)
            }
        });
        if matched && !seq.iter().any(|(a, _)| *a == *archetype) {
            seq.push((archetype, label));
        }
    }

    // Guarantee at least 3 shots for cinematic variety
    if seq.is_empty() {
        seq = vec![
            ("space", "establishing"),
            ("city", "midpoint"),
            ("landscape", "outro"),
        ];
    } else if seq.len() == 1 {
        let first = seq[0].0;
        let second = if first == "ui" { "abstract" } else { "ui" };
        let third = if first == "landscape" { "city" } else { "landscape" };
        seq.push((second, "development"));
        seq.push((third, "resolution"));
    } else if seq.len() == 2 {
        let third = if seq[0].0 != "landscape" && seq[1].0 != "landscape" {
            "landscape"
        } else {
            "abstract"
        };
        seq.push((third, "outro"));
    }

    seq
}

/// Generate a deterministic storyboard JSON object from a prompt and requested duration.
///
/// Total duration is capped at `MAX_STORYBOARD_DURATION_SECS` (9s, strictly < 10s)
/// to avoid overloading ffmpeg. Each shot lasts roughly 1–3s (typically 3–4 shots).
pub fn generate_video_storyboard(prompt: &str, duration_secs: u32) -> VideoStoryboard {
    generate_video_storyboard_with_quality(prompt, duration_secs, "draft", true)
}

/// Generate a storyboard with explicit quality ("draft" = 640x360, "production" = 1920x1080).
pub fn generate_video_storyboard_with_quality(
    prompt: &str,
    duration_secs: u32,
    quality: &str,
    with_audio: bool,
) -> VideoStoryboard {
    let total_duration = duration_secs.clamp(3, MAX_STORYBOARD_DURATION_SECS);
    let (width, height) = match quality {
        "production" | "cinematic" | "final" => (PRODUCTION_WIDTH, PRODUCTION_HEIGHT),
        _ => (DRAFT_WIDTH, DRAFT_HEIGHT),
    };
    let fps = MIN_FPS;
    let audio_mood = detect_audio_mood(prompt);

    let mut sequence = parse_prompt_sequence(prompt);
    // For longer videos (>= 6s) and 3-shot templates, add a 4th closing shot
    if total_duration >= 6 && sequence.len() == 3 {
        let closing = if sequence.iter().any(|(a, _)| *a == "abstract") {
            ("poster", "outro")
        } else {
            ("abstract", "data_outro")
        };
        sequence.push(closing);
    }

    let n = sequence.len() as f32;
    let shot_dur = ((total_duration as f32 / n) * 100.0).round() / 100.0;

    let shots = sequence
        .into_iter()
        .enumerate()
        .map(|(i, (arch, label))| {
            let transition = if i == 0 {
                TransitionSpec {
                    kind: "fade".to_string(),
                    duration_secs: 0.2,
                }
            } else {
                TransitionSpec {
                    kind: "crossfade".to_string(),
                    duration_secs: 0.35,
                }
            };
            StoryboardShot {
                index: i,
                label: label.to_string(),
                scene_archetype: arch.to_string(),
                duration_secs: shot_dur,
                ken_burns_params: KenBurnsParams::cycle(i),
                transition,
            }
        })
        .collect();

    VideoStoryboard {
        prompt: prompt.to_string(),
        total_duration_secs: total_duration,
        fps,
        width,
        height,
        quality: quality.to_string(),
        audio_mood,
        with_audio,
        shots,
    }
}

// ============================================================================
// KEN BURNS TRANSFORM
// ============================================================================

/// Apply a parameterized Ken Burns camera transform for a frame at `progress` ∈ [0, 1].
pub fn apply_ken_burns_params(img: RgbaImage, params: &KenBurnsParams, progress: f32) -> RgbaImage {
    let (w, h) = (img.width(), img.height());
    if w < 32 || h < 32 {
        return img;
    }
    let p = progress.clamp(0.0, 1.0);
    let zoom = (params.zoom_start + (params.zoom_end - params.zoom_start) * p).max(1.0);
    let zw = (((w as f32 / zoom) as u32).max(2)) & !1;
    let zh = (((h as f32 / zoom) as u32).max(2)) & !1;
    let zw = zw.min(w);
    let zh = zh.min(h);

    let max_pan_x = (w - zw) as i32;
    let max_pan_y = (h - zh) as i32;
    let pan_x = params.pan_x_start + (params.pan_x_end - params.pan_x_start) * p;
    let x = ((max_pan_x as f32 * 0.5) * (1.0 + pan_x.clamp(-1.0, 1.0))) as i32;
    let y = ((max_pan_y as f32 * 0.5) * (1.0 + params.pan_y.clamp(-1.0, 1.0))) as i32;

    let x = x.clamp(0, max_pan_x) as u32;
    let y = y.clamp(0, max_pan_y) as u32;

    let cropped = image::imageops::crop_imm(&img, x, y, zw, zh).to_image();
    image::imageops::resize(&cropped, w, h, image::imageops::FilterType::Triangle)
}

/// Apply fade in/out envelope to a frame based on shot duration and frame time.
fn apply_shot_fade(img: &mut RgbaImage, t_secs: f32, shot_dur_secs: f32, fade_secs: f32) {
    let fade = if fade_secs <= 0.001 {
        1.0
    } else if t_secs < fade_secs {
        (t_secs / fade_secs).clamp(0.0, 1.0)
    } else if t_secs > shot_dur_secs - fade_secs {
        ((shot_dur_secs - t_secs) / fade_secs).clamp(0.0, 1.0)
    } else {
        1.0
    };
    if fade < 0.999 {
        for pixel in img.pixels_mut() {
            pixel[0] = (pixel[0] as f32 * fade) as u8;
            pixel[1] = (pixel[1] as f32 * fade) as u8;
            pixel[2] = (pixel[2] as f32 * fade) as u8;
        }
    }
}

// ============================================================================
// PROCEDURAL AUDIO SYNTHESIS (mood-matched)
// ============================================================================

/// Synthesize mono 16-bit PCM WAV audio matched to `AudioMood` and exact `duration_secs`.
pub fn synthesize_mood_audio(mood: AudioMood, duration_secs: f32) -> Vec<u8> {
    let sr: u32 = 44100;
    let n = (sr as f32 * duration_secs.max(0.5)) as u32;
    let dur_f = n as f32 / sr as f32;
    let vol = 0.16f32;
    let mut samples: Vec<i16> = Vec::with_capacity(n as usize);

    for i in 0..n {
        let t = i as f32 / sr as f32;
        // Smooth master fade in/out
        let master_env = if t < 0.08 {
            t / 0.08
        } else if t > dur_f - 0.18 {
            ((dur_f - t) / 0.18).max(0.0)
        } else {
            1.0
        };

        let sig = match mood {
            AudioMood::Upbeat => {
                // Ascending major arpeggio (C4, E4, G4, C5)
                let notes = [261.63f32, 329.63, 392.00, 523.25];
                let beat = (t * 4.0) as usize;
                let note_t = (t * 4.0).fract();
                let freq = notes[beat % notes.len()];
                let env = (1.0 - note_t * 0.75).max(0.0);
                env * ((TAU * freq * t).sin() * 0.65 + (TAU * freq * 2.0 * t).sin() * 0.20)
            }
            AudioMood::Corporate => {
                // Subtle low drone (A2 + E3)
                let f1 = 110.0f32;
                let f2 = 164.81f32;
                let lfo = 0.85 + 0.15 * (TAU * 0.35 * t).sin();
                lfo * ((TAU * f1 * t).sin() * 0.6 + (TAU * f2 * t).sin() * 0.35)
            }
            AudioMood::Tech => {
                // Fast synth arpeggio + subtle bleeps
                let notes = [440.0f32, 554.37, 659.25, 880.0];
                let step = (t * 6.0) as usize;
                let step_t = (t * 6.0).fract();
                let freq = notes[step % notes.len()];
                let env = (-step_t * 4.0).exp();
                let beep = if (t * 2.0).fract() < 0.08 {
                    (TAU * 1320.0 * t).sin() * 0.25
                } else {
                    0.0
                };
                env * ((TAU * freq * t).sin() * 0.6 + (TAU * freq * 1.5 * t).sin() * 0.2) + beep
            }
            AudioMood::Ambient => {
                // Warm harmonic pad
                let f1 = 220.0f32;
                let f2 = 277.18f32;
                let f3 = 329.63f32;
                (TAU * f1 * t).sin() * 0.4 + (TAU * f2 * t).sin() * 0.3 + (TAU * f3 * t).sin() * 0.25
            }
        };

        let val = (sig * master_env * vol).clamp(-1.0, 1.0);
        samples.push((val * i16::MAX as f32) as i16);
    }

    let data_bytes = n * 2;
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
    for s in &samples {
        wav.extend_from_slice(&s.to_le_bytes());
    }
    wav
}

// ============================================================================
// FFMPEG CONCAT + XFADE WRAPPER
// ============================================================================

/// Concatenate shot clips with `xfade` crossfade if supported, falling back to `concat` demuxer.
fn concat_clips_ffmpeg(
    clips: &[(PathBuf, f32)],
    audio_path: Option<&Path>,
    output_path: &Path,
    tmp_dir: &Path,
) -> bool {
    if clips.is_empty() {
        return false;
    }

    // Attempt xfade filter_complex when there are >= 2 clips
    if clips.len() >= 2 {
        let mut args: Vec<String> = vec!["-y".into()];
        for (p, _) in clips {
            args.push("-i".into());
            args.push(p.to_string_lossy().into_owned());
        }
        if let Some(ap) = audio_path {
            args.push("-i".into());
            args.push(ap.to_string_lossy().into_owned());
        }

        let fade_d = 0.25f32;
        let mut filter = String::new();
        let mut prev_label = "[0:v]".to_string();
        let mut offset = clips[0].1 - fade_d;

        for i in 1..clips.len() {
            let out_label = format!("[v{i}]");
            let safe_offset = offset.max(0.1);
            filter.push_str(&format!(
                "{prev_label}[{i}:v]xfade=transition=fade:duration={fade_d:.2}:offset={safe_offset:.2}{out_label}"
            ));
            if i + 1 < clips.len() {
                filter.push(';');
            }
            prev_label = out_label;
            offset += clips[i].1 - fade_d;
        }

        args.push("-filter_complex".into());
        args.push(filter);
        args.push("-map".into());
        args.push(prev_label);
        if audio_path.is_some() {
            args.push("-map".into());
            args.push(format!("{}:a", clips.len()));
            args.push("-c:a".into());
            args.push("aac".into());
            args.push("-b:a".into());
            args.push("128k".into());
            args.push("-shortest".into());
        }
        args.extend_from_slice(&[
            "-c:v".into(),
            "libx264".into(),
            "-pix_fmt".into(),
            "yuv420p".into(),
            "-preset".into(),
            "ultrafast".into(),
            "-movflags".into(),
            "+faststart".into(),
            output_path.to_string_lossy().into_owned(),
        ]);

        if run_ffmpeg(&args) {
            return true;
        }
    }

    // Fallback: simple concat demuxer (clips already have fade in/out baked in)
    let list_path = tmp_dir.join("clips.txt");
    let mut list_content = String::new();
    for (p, _) in clips {
        let escaped = p.to_string_lossy().replace('\\', "/");
        list_content.push_str(&format!("file '{escaped}'\n"));
    }
    if std::fs::write(&list_path, list_content).is_err() {
        return false;
    }

    let mut args: Vec<String> = vec![
        "-y".into(),
        "-f".into(),
        "concat".into(),
        "-safe".into(),
        "0".into(),
        "-i".into(),
        list_path.to_string_lossy().into_owned(),
    ];
    if let Some(ap) = audio_path {
        args.push("-i".into());
        args.push(ap.to_string_lossy().into_owned());
    }
    args.extend_from_slice(&[
        "-c:v".into(),
        "libx264".into(),
        "-pix_fmt".into(),
        "yuv420p".into(),
        "-preset".into(),
        "ultrafast".into(),
        "-movflags".into(),
        "+faststart".into(),
    ]);
    if audio_path.is_some() {
        args.extend_from_slice(&[
            "-c:a".into(),
            "aac".into(),
            "-b:a".into(),
            "128k".into(),
            "-shortest".into(),
        ]);
    }
    args.push(output_path.to_string_lossy().into_owned());

    run_ffmpeg(&args)
}

// ============================================================================
// MULTI-SHOT RENDER ENTRY POINT
// ============================================================================

/// Render a full multi-shot MP4 video from a `VideoStoryboard`.
///
/// Calls `bsre_scenes::render_scene` per shot with distinct Ken Burns camera transforms,
/// encodes each shot clip, concatenates via ffmpeg (`xfade` with `concat` fallback),
/// and muxes mood-matched procedural WAV audio when enabled.
pub async fn render_video_with_storyboard(storyboard: &VideoStoryboard) -> SovereignResult {
    let t0 = Instant::now();
    let fps = storyboard.fps.max(MIN_FPS);
    let width = storyboard.width + storyboard.width % 2;
    let height = storyboard.height + storyboard.height % 2;
    let scene = SceneGraph::from_prompt(&storyboard.prompt);

    let tmp_dir = std::env::temp_dir().join(format!("bsre_sb_{}", uuid::Uuid::new_v4()));
    if let Err(e) = std::fs::create_dir_all(&tmp_dir) {
        return SovereignResult {
            bytes: Vec::new(),
            mime_type: "video/mp4".to_string(),
            generation_time_ms: t0.elapsed().as_millis() as u64,
            width,
            height,
            techniques: vec![],
            style: "storyboard".to_string(),
            size_kb: 0,
            has_audio: false,
            error: Some(format!("Cannot create temp dir: {e}")),
        };
    }

    // Persist storyboard JSON alongside temp workspace
    let _ = storyboard.save_json(&tmp_dir.join("storyboard.json"));

    let mut clip_paths: Vec<(PathBuf, f32)> = Vec::new();
    let mut techniques: Vec<String> = vec![
        "bsre_storyboard_multishot".to_string(),
        "ken_burns_parameterized".to_string(),
        "ffmpeg_xfade_concat".to_string(),
    ];

    for shot in &storyboard.shots {
        let archetype = archetype_from_str(&shot.scene_archetype);
        let shot_dir = tmp_dir.join(format!("shot_{:02}", shot.index));
        let _ = std::fs::create_dir_all(&shot_dir);

        let frame_count = ((shot.duration_secs * fps as f32).round() as u32).max(2);
        techniques.push(format!("shot_{}_{}", shot.index, shot.scene_archetype));

        for fi in 0..frame_count {
            let progress = fi as f32 / (frame_count - 1).max(1) as f32;
            let t_secs = progress * shot.duration_secs;
            let mut frame = bsre_scenes::render_scene(&scene, archetype, 0.0, progress, width, height);
            apply_vignette_grading(&mut frame, t_secs, scene.theme);
            let mut frame = apply_ken_burns_params(frame, &shot.ken_burns_params, progress);
            apply_shot_fade(&mut frame, t_secs, shot.duration_secs, 0.2);

            let frame_path = shot_dir.join(format!("frame_{:06}.png", fi));
            if let Err(e) = frame.save(&frame_path) {
                let _ = std::fs::remove_dir_all(&tmp_dir);
                return SovereignResult {
                    bytes: Vec::new(),
                    mime_type: "video/mp4".to_string(),
                    generation_time_ms: t0.elapsed().as_millis() as u64,
                    width,
                    height,
                    techniques,
                    style: "storyboard".to_string(),
                    size_kb: 0,
                    has_audio: storyboard.with_audio,
                    error: Some(format!("Shot frame save error: {e}")),
                };
            }
        }

        let clip_path = tmp_dir.join(format!("clip_{:02}.mp4", shot.index));
        let input_pattern = shot_dir.join("frame_%06d.png");
        let clip_args: Vec<String> = vec![
            "-y".into(),
            "-framerate".into(),
            fps.to_string(),
            "-i".into(),
            input_pattern.to_string_lossy().into_owned(),
            "-c:v".into(),
            "libx264".into(),
            "-pix_fmt".into(),
            "yuv420p".into(),
            "-preset".into(),
            "ultrafast".into(),
            clip_path.to_string_lossy().into_owned(),
        ];
        if !run_ffmpeg(&clip_args) {
            let _ = std::fs::remove_dir_all(&tmp_dir);
            return SovereignResult {
                bytes: Vec::new(),
                mime_type: "video/mp4".to_string(),
                generation_time_ms: t0.elapsed().as_millis() as u64,
                width,
                height,
                techniques,
                style: "storyboard".to_string(),
                size_kb: 0,
                has_audio: storyboard.with_audio,
                error: Some(format!("ffmpeg shot {} encoding failed", shot.index)),
            };
        }

        clip_paths.push((clip_path, shot.duration_secs));
    }

    // Audio synced to total storyboard duration
    let total_dur: f32 = storyboard.shots.iter().map(|s| s.duration_secs).sum();
    let audio_path = if storyboard.with_audio {
        let wav = synthesize_mood_audio(storyboard.audio_mood, total_dur);
        let p = tmp_dir.join("audio.wav");
        std::fs::write(&p, &wav).ok();
        Some(p)
    } else {
        None
    };

    let output_path = tmp_dir.join("storyboard_output.mp4");
    let ok = concat_clips_ffmpeg(&clip_paths, audio_path.as_deref(), &output_path, &tmp_dir);
    if !ok {
        let _ = std::fs::remove_dir_all(&tmp_dir);
        return SovereignResult {
            bytes: Vec::new(),
            mime_type: "video/mp4".to_string(),
            generation_time_ms: t0.elapsed().as_millis() as u64,
            width,
            height,
            techniques,
            style: "storyboard".to_string(),
            size_kb: 0,
            has_audio: storyboard.with_audio,
            error: Some("ffmpeg concat/xfade failed".to_string()),
        };
    }

    let bytes = std::fs::read(&output_path).unwrap_or_default();
    let _ = std::fs::remove_dir_all(&tmp_dir);
    let elapsed = t0.elapsed().as_millis() as u64;
    let size_kb = bytes.len() as u64 / 1024;

    info!(
        "BSRE storyboard video ready: {} shots, {}KB MP4 in {}ms",
        storyboard.shots.len(),
        size_kb,
        elapsed
    );

    SovereignResult {
        bytes,
        mime_type: "video/mp4".to_string(),
        generation_time_ms: elapsed,
        width,
        height,
        techniques,
        style: format!("{:?}", storyboard.audio_mood).to_lowercase(),
        size_kb,
        has_audio: storyboard.with_audio,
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
    fn test_storyboard_onboarding_sequence() {
        let sb = generate_video_storyboard("onboarding de 30s", 30);
        assert!(sb.total_duration_secs <= MAX_STORYBOARD_DURATION_SECS);
        assert!(sb.shots.len() >= 3 && sb.shots.len() <= 4);
        assert_eq!(sb.shots[0].scene_archetype, "space");
        assert_eq!(sb.shots[1].scene_archetype, "ui");
        assert_eq!(sb.shots[2].scene_archetype, "city");
        assert!(sb.fps >= MIN_FPS);
    }

    #[test]
    fn test_storyboard_demo_app_sequence() {
        let sb = generate_video_storyboard("demo app", 6);
        assert!(sb.shots.len() >= 3);
        assert_eq!(sb.shots[0].scene_archetype, "ui");
        assert_eq!(sb.shots[0].label, "login");
        assert_eq!(sb.shots[1].scene_archetype, "ui");
        assert_eq!(sb.shots[1].label, "dashboard");
        assert_eq!(sb.shots[2].scene_archetype, "landscape");
    }

    #[test]
    fn test_storyboard_tour_sequence() {
        let sb = generate_video_storyboard("tour", 5);
        assert_eq!(sb.shots[0].scene_archetype, "landscape");
        assert_eq!(sb.shots[1].scene_archetype, "city");
        assert_eq!(sb.shots[2].scene_archetype, "ocean");
    }

    #[test]
    fn test_storyboard_json_roundtrip() {
        let sb = generate_video_storyboard("onboarding", 6);
        let json = sb.to_json().expect("serialize");
        let parsed = VideoStoryboard::from_json(&json).expect("deserialize");
        assert_eq!(parsed.shots.len(), sb.shots.len());
        assert_eq!(parsed.prompt, sb.prompt);
        assert_eq!(parsed.total_duration_secs, sb.total_duration_secs);
    }

    #[test]
    fn test_audio_mood_detection() {
        assert_eq!(detect_audio_mood("video feliz y energético"), AudioMood::Upbeat);
        assert_eq!(detect_audio_mood("presentación serio corporativo"), AudioMood::Corporate);
        assert_eq!(detect_audio_mood("dashboard tecnológico con data"), AudioMood::Tech);
    }

    #[test]
    fn test_mood_audio_wav_duration() {
        let wav = synthesize_mood_audio(AudioMood::Tech, 2.0);
        assert_eq!(&wav[0..4], b"RIFF");
        assert_eq!(&wav[8..12], b"WAVE");
        // 44100 Hz * 2s * 2 bytes + 44 header
        let expected = 44 + 44100 * 2 * 2;
        assert_eq!(wav.len(), expected);
    }

    #[test]
    fn test_ken_burns_params_preserves_size() {
        let img = RgbaImage::new(64, 36);
        for mode in [
            KenBurnsMode::ZoomIn,
            KenBurnsMode::ZoomOut,
            KenBurnsMode::PanLeft,
            KenBurnsMode::PanRight,
        ] {
            let out = apply_ken_burns_params(img.clone(), &KenBurnsParams::for_mode(mode), 0.5);
            assert_eq!(out.width(), 64);
            assert_eq!(out.height(), 36);
        }
    }

    #[test]
    fn test_resolution_draft_and_production() {
        let draft = generate_video_storyboard_with_quality("tour", 4, "draft", true);
        assert_eq!((draft.width, draft.height), (640, 360));
        let prod = generate_video_storyboard_with_quality("tour", 4, "production", true);
        assert_eq!((prod.width, prod.height), (1920, 1080));
    }
}
