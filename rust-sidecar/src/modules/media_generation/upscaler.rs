//! Super-Resolution Engine — el "DLSS Super Resolution" en iGPU/CPU
//!
//! Usa `realesrgan-ncnn-vulkan` (Real-ESRGAN) que corre vía Vulkan —
//! funciona en Intel/AMD iGPU sin CUDA. Upscale ×2/×4 de frames de video.
//!
//! Pipeline: MP4 → frames PNG (ffmpeg) → Real-ESRGAN por frame → MP4.
//! Complementa FrameInterpolator: interpolar (más frames) + upscaler (más pixels).

use std::path::{Path, PathBuf};

use std::time::Instant;
use tracing::info;

#[derive(Debug)]
pub enum UpscaleError {
    EsrganNotFound,
    Ffmpeg(String),
    Esrgan(String),
    Io(std::io::Error),
}

impl std::fmt::Display for UpscaleError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::EsrganNotFound => write!(f, "realesrgan-ncnn-vulkan.exe no encontrado"),
            Self::Ffmpeg(e) => write!(f, "ffmpeg: {}", e),
            Self::Esrgan(e) => write!(f, "esrgan: {}", e),
            Self::Io(e) => write!(f, "io: {}", e),
        }
    }
}

pub struct FrameUpscaler {
    esrgan_exe: PathBuf,
    scale: u32, // 2 o 4
}

impl FrameUpscaler {
    /// scale: factor de upscale (2 o 4). Default recomendado: 2 (x4 es lento en iGPU).
    pub fn new(scale: u32) -> Result<Self, UpscaleError> {
        let exe = find_esrgan().ok_or(UpscaleError::EsrganNotFound)?;
        Ok(Self {
            esrgan_exe: exe,
            scale: if scale >= 4 { 4 } else { 2 },
        })
    }

    /// Upscalea un MP4 frame a frame. Devuelve nuevo MP4 a resolución ×scale.
    pub fn upscale(&self, mp4_bytes: &[u8]) -> Result<Vec<u8>, UpscaleError> {
        let start = Instant::now();
        let dir = tempfile::tempdir().map_err(UpscaleError::Io)?;
        let root = dir.path();

        let input_mp4 = root.join("input.mp4");
        let in_dir = root.join("in");
        let out_dir = root.join("out");
        let output_mp4 = root.join("output.mp4");
        std::fs::create_dir_all(&in_dir).map_err(UpscaleError::Io)?;
        std::fs::create_dir_all(&out_dir).map_err(UpscaleError::Io)?;
        std::fs::write(&input_mp4, mp4_bytes).map_err(UpscaleError::Io)?;

        let fps = probe_fps(&input_mp4)?;

        // 1. Extraer frames
        run_ffmpeg(&[
            "-y",
            "-i",
            input_mp4.to_str().unwrap_or_default(),
            &format!("{}/%08d.png", in_dir.display()),
        ])?;

        // 2. Real-ESRGAN batch: -i dir -o dir -s scale -n realesrgan-x4plus
        let model = if self.scale >= 4 {
            "realesrgan-x4plus"
        } else {
            "realesrgan-x4plus-anime" // más rápido; para foto real usar x4plus con -s 2
        };
        let status = crate::hidden_command::hidden_command(&self.esrgan_exe)
            .arg("-i")
            .arg(&in_dir)
            .arg("-o")
            .arg(&out_dir)
            .arg("-s")
            .arg(self.scale.to_string())
            .arg("-n")
            .arg(model)
            .current_dir(root)
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::piped())
            .status()
            .map_err(UpscaleError::Io)?;
        if !status.success() {
            return Err(UpscaleError::Esrgan(format!("exit {:?}", status.code())));
        }

        // 3. Re-encode a fps original
        run_ffmpeg(&[
            "-y",
            "-framerate",
            &fps.to_string(),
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

        let bytes = std::fs::read(&output_mp4).map_err(UpscaleError::Io)?;
        info!(
            "FrameUpscaler: {} → {} bytes MP4 en {}ms (x{})",
            mp4_bytes.len(),
            bytes.len(),
            start.elapsed().as_millis(),
            self.scale
        );
        Ok(bytes)
    }
}

fn find_esrgan() -> Option<PathBuf> {
    if let Ok(p) = std::env::var("REALESRGAN_NCNN_VULKAN") {
        let pb = PathBuf::from(p);
        if pb.exists() {
            return Some(pb);
        }
    }
    let candidates = [
        "tools/realesrgan/realesrgan-ncnn-vulkan.exe",
        "realesrgan-ncnn-vulkan.exe",
    ];
    for c in candidates {
        let p = PathBuf::from(c);
        if p.exists() {
            return Some(p);
        }
    }
    // buscar en subdirs de tools/realesrgan
    if let Ok(rd) = std::fs::read_dir("tools/realesrgan") {
        for e in rd.flatten() {
            let cand = e.path().join("realesrgan-ncnn-vulkan.exe");
            if cand.exists() {
                return Some(cand);
            }
        }
    }
    None
}

fn probe_fps(mp4: &Path) -> Result<f64, UpscaleError> {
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
        .map_err(UpscaleError::Io)?;
    let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if let Some((n, d)) = s.split_once('/') {
        let n: f64 = n.parse().unwrap_or(30.0);
        let d: f64 = d.parse().unwrap_or(1.0);
        if d > 0.0 {
            return Ok(n / d);
        }
    }
    Ok(30.0)
}

fn run_ffmpeg(args: &[&str]) -> Result<(), UpscaleError> {
    let status = crate::hidden_command::hidden_command("ffmpeg")
        .args(args)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::piped())
        .status()
        .map_err(UpscaleError::Io)?;
    if !status.success() {
        return Err(UpscaleError::Ffmpeg(format!("exit {:?}", status.code())));
    }
    Ok(())
}
