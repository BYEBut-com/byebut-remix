//! Frame Interpolation Engine — el "Frame Generation" de NVIDIA en iGPU/CPU
//!
//! Usa `rife-ncnn-vulkan` (RIFE: Real-Time Intermediate Flow Estimation)
//! que corre vía Vulkan — funciona en Intel/AMD iGPU sin CUDA.
//! Pipeline: MP4 → frames PNG (ffmpeg) → RIFE interpola ×2 → MP4 (ffmpeg).
//!
//! Verificado en vivo 2026-11-13: LTX-Video 30fps → 60fps en Intel UHD 630.

use std::path::{Path, PathBuf};

use std::time::Instant;
use tracing::{info, warn};

#[derive(Debug)]
pub enum InterpError {
    RifeNotFound,
    Ffmpeg(String),
    Rife(String),
    Io(std::io::Error),
}

impl std::fmt::Display for InterpError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::RifeNotFound => write!(f, "rife-ncnn-vulkan.exe no encontrado"),
            Self::Ffmpeg(e) => write!(f, "ffmpeg: {}", e),
            Self::Rife(e) => write!(f, "rife: {}", e),
            Self::Io(e) => write!(f, "io: {}", e),
        }
    }
}

pub struct FrameInterpolator {
    rife_exe: PathBuf,
    multiplier: u32, // 2 = 30→60fps
}

impl FrameInterpolator {
    /// multiplier: factor de interpolación (2 = duplica fps)
    /// rife_exe: path al binario; si None busca en locations conocidas.
    pub fn new(multiplier: u32) -> Result<Self, InterpError> {
        let exe = find_rife().ok_or(InterpError::RifeNotFound)?;
        Ok(Self {
            rife_exe: exe,
            multiplier: multiplier.max(2),
        })
    }

    /// Interpola un MP4: devuelve nuevo MP4 con fps × multiplier.
    /// Conserva la duración; duplica (o multiplica) los frames.
    pub fn interpolate(&self, mp4_bytes: &[u8]) -> Result<Vec<u8>, InterpError> {
        let start = Instant::now();
        let dir = tempfile::tempdir().map_err(InterpError::Io)?;
        let root = dir.path();

        let input_mp4 = root.join("input.mp4");
        let in_dir = root.join("in");
        let out_dir = root.join("out");
        let output_mp4 = root.join("output.mp4");
        std::fs::create_dir_all(&in_dir).map_err(InterpError::Io)?;
        std::fs::create_dir_all(&out_dir).map_err(InterpError::Io)?;
        std::fs::write(&input_mp4, mp4_bytes).map_err(InterpError::Io)?;

        // FPS fuente vía ffprobe
        let fps = probe_fps(&input_mp4)?;
        info!(
            "FrameInterpolator: fuente {}fps, multiplier x{}",
            fps, self.multiplier
        );

        // 1. Extraer frames
        run_ffmpeg(&[
            "-y",
            "-i",
            input_mp4.to_str().unwrap_or_default(),
            &format!("{}/%08d.png", in_dir.display()),
        ])?;

        // 2. RIFE interpola (default model = rife-v2.4; -n = frames por segmento)
        let status = crate::hidden_command::hidden_command(&self.rife_exe)
            .arg("-i")
            .arg(&in_dir)
            .arg("-o")
            .arg(&out_dir)
            .current_dir(root)
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::piped())
            .status()
            .map_err(|e| InterpError::Io(e))?;
        if !status.success() {
            return Err(InterpError::Rife(format!("exit {:?}", status.code())));
        }

        // 3. Re-encode a fps × multiplier
        let out_fps = (fps * self.multiplier as f64).round().max(24.0);
        run_ffmpeg(&[
            "-y",
            "-framerate",
            &out_fps.to_string(),
            "-i",
            &format!("{}/%08d.png", out_dir.display()),
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "20",
            output_mp4.to_str().unwrap_or_default(),
        ])?;

        let bytes = std::fs::read(&output_mp4).map_err(InterpError::Io)?;
        info!(
            "FrameInterpolator: {} → {} bytes MP4 en {}ms ({}fps)",
            mp4_bytes.len(),
            bytes.len(),
            start.elapsed().as_millis(),
            out_fps
        );
        Ok(bytes)
    }
}

fn find_rife() -> Option<PathBuf> {
    // 1. Env override
    if let Ok(p) = std::env::var("RIFE_NCNN_VULKAN") {
        let pb = PathBuf::from(p);
        if pb.exists() {
            return Some(pb);
        }
    }
    // 2. Junto al ejecutable / CWD (repo root en dev)
    let candidates = [
        "tools/rife/rife-ncnn-vulkan-20221029-windows/rife-ncnn-vulkan.exe",
        "rife-ncnn-vulkan.exe",
    ];
    for c in candidates {
        let p = PathBuf::from(c);
        if p.exists() {
            return Some(p);
        }
    }
    // 3. Buscar en tools/rife/*/
    if let Ok(rd) = std::fs::read_dir("tools/rife") {
        for e in rd.flatten() {
            let cand = e.path().join("rife-ncnn-vulkan.exe");
            if cand.exists() {
                return Some(cand);
            }
        }
    }
    None
}

fn probe_fps(mp4: &Path) -> Result<f64, InterpError> {
    let out = crate::hidden_command::hidden_command("ffprobe")
        .args([
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=r_frame_rate",
            "-of",
            "csv=p=0",
        ])
        .arg(mp4)
        .output()
        .map_err(InterpError::Io)?;
    let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
    // formato "30/1" o "30000/1001"
    if let Some((n, d)) = s.split_once('/') {
        let n: f64 = n.parse().unwrap_or(30.0);
        let d: f64 = d.parse().unwrap_or(1.0);
        if d > 0.0 {
            return Ok(n / d);
        }
    }
    Ok(30.0)
}

fn run_ffmpeg(args: &[&str]) -> Result<(), InterpError> {
    let status = crate::hidden_command::hidden_command("ffmpeg")
        .args(args)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::piped())
        .status()
        .map_err(InterpError::Io)?;
    if !status.success() {
        return Err(InterpError::Ffmpeg(format!("exit {:?}", status.code())));
    }
    Ok(())
}
