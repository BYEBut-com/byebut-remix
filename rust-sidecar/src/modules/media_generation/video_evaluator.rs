//! Video Evaluator — métricas reales de calidad para video generado
//!
//! Decodifica el MP4 con ffmpeg a frames gray chicos (160px) y computa:
//! - validez de container (codec, resolución, fps, duración, frames)
//! - consistencia temporal: diff medio entre frames consecutivos,
//!   varianza del movimiento (suavidad), scene cuts, frames congelados
//! - calidad de imagen: brillo medio, contraste (stddev luma)
//! - scores 0..1 honestos derivados de las métricas
//!
//! No usa IA ni APIs externas — todo local con ffmpeg.

use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::Instant;
use tracing::info;

#[derive(Debug, Clone, serde::Serialize)]
pub struct VideoMetrics {
    pub valid_mp4: bool,
    pub codec: String,
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub duration_s: f64,
    pub frame_count: u64,
    pub size_bytes: usize,
    // temporal
    pub sampled_frames: usize,
    pub avg_frame_diff: f64,      // 0..255 — magnitud media de movimiento
    pub motion_variance: f64,     // varianza de los diffs — suavidad
    pub max_frame_diff: f64,
    pub scene_cuts: usize,        // cortes bruscos (diff > umbral)
    pub frozen_frames: usize,     // frames casi idénticos al anterior
    // imagen
    pub mean_luma: f64,           // 0..255
    pub luma_stddev: f64,         // contraste
    // scores derivados
    pub temporal_consistency: f64, // 0..1
    pub motion_smoothness: f64,    // 0..1
    pub overall_score: f64,        // 0..1
    pub eval_time_ms: u64,
}

pub struct VideoEvaluator;

impl VideoEvaluator {
    /// Evalúa bytes MP4 (o cualquier video que ffmpeg lea).
    pub fn evaluate(&self, video_bytes: &[u8]) -> Result<VideoMetrics, String> {
        let start = Instant::now();
        let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
        let input = dir.path().join("input.mp4");
        std::fs::write(&input, video_bytes).map_err(|e| e.to_string())?;
        self.evaluate_file(&input, video_bytes.len(), start)
    }

    /// Evalúa un archivo de video en disco (tests/CLI).
    pub fn evaluate_path(&self, path: &Path) -> Result<VideoMetrics, String> {
        let size = std::fs::metadata(path).map(|m| m.len() as usize).unwrap_or(0);
        self.evaluate_file(path, size, Instant::now())
    }

    fn evaluate_file(
        &self,
        input: &Path,
        size_bytes: usize,
        start: Instant,
    ) -> Result<VideoMetrics, String> {
        // ── 1. ffprobe metadata ──────────────────────────────────────
        let probe = Command::new("ffprobe")
            .args([
                "-v", "error",
                "-select_streams", "v:0",
                "-show_entries",
                "stream=codec_name,width,height,r_frame_rate,nb_frames,duration",
                "-of", "json",
            ])
            .arg(input)
            .output()
            .map_err(|e| format!("ffprobe: {}", e))?;
        if !probe.status.success() {
            return Err("ffprobe falló — archivo no es video válido".into());
        }
        let pj: serde_json::Value =
            serde_json::from_slice(&probe.stdout).map_err(|e| e.to_string())?;
        let st = &pj["streams"][0];
        let codec = st["codec_name"].as_str().unwrap_or("?").to_string();
        let width = st["width"].as_u64().unwrap_or(0) as u32;
        let height = st["height"].as_u64().unwrap_or(0) as u32;
        let (num, den) = st["r_frame_rate"]
            .as_str()
            .and_then(|s| s.split_once('/'))
            .map(|(a, b)| {
                (
                    a.parse::<f64>().unwrap_or(0.0),
                    b.parse::<f64>().unwrap_or(1.0),
                )
            })
            .unwrap_or((0.0, 1.0));
        let fps = if den > 0.0 { num / den } else { 0.0 };
        let duration_s = st["duration"]
            .as_str()
            .and_then(|s| s.parse::<f64>().ok())
            .or_else(|| st["duration"].as_f64())
            .unwrap_or(0.0);
        let frame_count = st["nb_frames"]
            .as_str()
            .and_then(|s| s.parse::<u64>().ok())
            .or_else(|| st["nb_frames"].as_u64())
            .unwrap_or(0);

        let valid_mp4 = codec == "h264" || codec == "hevc" || codec == "vp9" || codec == "av1";

        // ── 2. Decodificar a gray 160px para métricas ───────────────
        // rawvideo gray: bytes por frame = 160 * scaled_h
        let mut child = Command::new("ffmpeg")
            .args([
                "-v", "error",
                "-i",
            ])
            .arg(input)
            .args([
                "-vf", "scale=160:-2",
                "-f", "rawvideo",
                "-pix_fmt", "gray",
                "-",
            ])
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("ffmpeg spawn: {}", e))?;

        let mut stdout = child.stdout.take().ok_or("sin stdout")?;
        // dims del stream escalado: probe con scale aplicado
        let small_h = ((height as f64) * (160.0 / width.max(1) as f64)).round() as usize;
        let small_h = if small_h % 2 == 1 { small_h + 1 } else { small_h };
        let frame_bytes = 160usize * small_h.max(2);

        let mut diffs: Vec<f64> = Vec::new();
        let mut lumas: Vec<f64> = Vec::new();
        let mut prev: Option<Vec<u8>> = None;
        let mut buf = vec![0u8; frame_bytes];
        let mut sampled = 0usize;
        const MAX_FRAMES: usize = 300; // cap para no colgar en videos largos

        loop {
            match stdout.read_exact(&mut buf) {
                Ok(_) => {}
                Err(_) => break,
            }
            sampled += 1;
            if sampled > MAX_FRAMES {
                break;
            }
            // luma stats del frame
            let sum: u64 = buf.iter().map(|&b| b as u64).sum();
            let mean = sum as f64 / buf.len() as f64;
            lumas.push(mean);
            if let Some(p) = &prev {
                let mut acc = 0u64;
                for (a, b) in buf.iter().zip(p.iter()) {
                    acc += (*a as i32 - *b as i32).unsigned_abs() as u64;
                }
                diffs.push(acc as f64 / buf.len() as f64);
            }
            prev = Some(buf.clone());
        }
        let _ = child.kill();

        // ── 3. Métricas derivadas ───────────────────────────────────
        let (avg_diff, var_diff, max_diff) = if diffs.is_empty() {
            (0.0, 0.0, 0.0)
        } else {
            let avg = diffs.iter().sum::<f64>() / diffs.len() as f64;
            let var = diffs.iter().map(|d| (d - avg).powi(2)).sum::<f64>() / diffs.len() as f64;
            (avg, var, diffs.iter().cloned().fold(0.0, f64::max))
        };
        // umbral scene cut: diff > ~18/255 ≈ cambio de plano
        let scene_cuts = diffs.iter().filter(|&&d| d > 18.0).count();
        let frozen = diffs.iter().filter(|&&d| d < 0.4).count();
        let frozen_ratio = if diffs.is_empty() {
            0.0
        } else {
            frozen as f64 / diffs.len() as f64
        };

        let mean_luma = if lumas.is_empty() {
            0.0
        } else {
            lumas.iter().sum::<f64>() / lumas.len() as f64
        };
        let luma_var = if lumas.len() > 1 {
            lumas.iter().map(|l| (l - mean_luma).powi(2)).sum::<f64>() / lumas.len() as f64
        } else {
            0.0
        };

        // Scores 0..1 — heurísticos honestos:
        // temporal_consistency: penaliza scene cuts y frames congelados
        let cut_rate = scene_cuts as f64 / diffs.len().max(1) as f64;
        let temporal_consistency = (1.0 - cut_rate * 4.0 - frozen_ratio * 0.5).clamp(0.0, 1.0);
        // motion_smoothness: diffs parecidos entre sí = movimiento uniforme
        let cv = if avg_diff > 0.5 {
            var_diff.sqrt() / avg_diff // coef. de variación
        } else {
            1.0
        };
        let motion_smoothness = (1.0 - (cv - 0.3).max(0.0) / 2.0).clamp(0.0, 1.0);
        // overall: mezcla + validez
        let overall = if valid_mp4 {
            (temporal_consistency * 0.5 + motion_smoothness * 0.3 + 0.2).min(1.0)
        } else {
            0.0
        };

        let m = VideoMetrics {
            valid_mp4,
            codec,
            width,
            height,
            fps,
            duration_s,
            frame_count,
            size_bytes,
            sampled_frames: sampled,
            avg_frame_diff: avg_diff,
            motion_variance: var_diff,
            max_frame_diff: max_diff,
            scene_cuts,
            frozen_frames: frozen,
            mean_luma,
            luma_stddev: luma_var.sqrt(),
            temporal_consistency,
            motion_smoothness,
            overall_score: overall,
            eval_time_ms: start.elapsed().as_millis() as u64,
        };
        info!(
            "VideoEvaluator: {}x{} {}fps, {} frames, score {:.2}, cuts {}, frozen {}",
            m.width, m.height, m.fps, m.frame_count, m.overall_score, m.scene_cuts, m.frozen_frames
        );
        Ok(m)
    }
}
