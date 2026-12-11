//! Local Diffusion Engine — Stable Diffusion 100% local en Vulkan/iGPU
//!
//! Independencia total de servicios externos:
//! - Imagen: SD-Turbo (1-4 steps) vía `sd-cli.exe -M img_gen -m models/sd-turbo-diffusers`
//!   (layout diffusers con hardlinks a los safetensors sueltos — sd.cpp no
//!   detecta la versión SD desde archivos separados)
//! - Video: AnimateDiff v3 + Realistic Vision V6 (SD 1.5 + motion module)
//!   vía `sd-cli.exe -M vid_gen` — texto→video neuronal local
//!
//! Modelos en `models/` (raíz del repo), binario en `tools/sdcpp/`.
//! NOTA: el driver Vulkan actual no llega a Vulkan 1.2 → corre en CPU
//! (~110s por imagen 512x512, ~3s por step). Funciona pero lento.

use std::path::{Path, PathBuf};

use std::time::Instant;
use tracing::{info, warn};

#[derive(Debug)]
pub enum LocalSdError {
    BinaryNotFound,
    ModelNotFound(String),
    Generation(String),
    Io(std::io::Error),
}

impl std::fmt::Display for LocalSdError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::BinaryNotFound => write!(f, "sd-cli.exe no encontrado en tools/sdcpp/"),
            Self::ModelNotFound(m) => write!(f, "modelo no encontrado: {}", m),
            Self::Generation(e) => write!(f, "sd-cli: {}", e),
            Self::Io(e) => write!(f, "io: {}", e),
        }
    }
}

pub struct LocalSdAdapter {
    sd_cli: PathBuf,
    turbo_unet: PathBuf,
    turbo_clip: PathBuf,
    turbo_vae: PathBuf,
    turbo_model_dir: PathBuf,
    anim_model: PathBuf,
    anim_vae: PathBuf,
    motion_module: PathBuf,
}

impl LocalSdAdapter {
    pub fn new() -> Result<Self, LocalSdError> {
        let sd_cli = find_sd_cli().ok_or(LocalSdError::BinaryNotFound)?;
        let sd_cli = strip_verbatim_prefix(&sd_cli.canonicalize().unwrap_or(sd_cli));
        let models = repo_root().join("models");
        // sd-cli/ffmpeg corren con cwd=temporal: paths de modelos absolutos
        let models = strip_verbatim_prefix(&models.canonicalize().unwrap_or(models));
        let a = Self {
            sd_cli,
            turbo_unet: models.join("sd-turbo-unet.safetensors"),
            turbo_clip: models.join("sd-turbo-clip.safetensors"),
            turbo_vae: models.join("sd-turbo-vae.safetensors"),
            turbo_model_dir: models.join("sd-turbo-diffusers"),
            anim_model: models.join("rv_v60b1_fp16.safetensors"),
            anim_vae: models.join("sd15-vae-fp16.safetensors"),
            motion_module: models.join("mm_sd15_v3.safetensors"),
        };
        Ok(a)
    }

    /// sd.cpp no detecta la versión SD desde archivos sueltos
    /// (--diffusion-model + --clip_l + --vae): necesita el layout
    /// diffusers (unet/ vae/ text_encoder/) vía `-m <dir>`.
    /// Si falta, crea hardlinks desde los safetensors sueltos.
    fn ensure_turbo_diffusers_layout(&self) -> Result<PathBuf, LocalSdError> {
        let unet = self
            .turbo_model_dir
            .join("unet/diffusion_pytorch_model.safetensors");
        if unet.exists() {
            let abs = self
                .turbo_model_dir
                .canonicalize()
                .unwrap_or_else(|_| self.turbo_model_dir.clone());
            return Ok(strip_verbatim_prefix(&abs));
        }
        if !(self.turbo_unet.exists() && self.turbo_clip.exists() && self.turbo_vae.exists()) {
            return Err(LocalSdError::ModelNotFound(
                "sd-turbo (unet/clip/vae)".into(),
            ));
        }
        let link = |src: &Path, dst: &Path| -> Result<(), LocalSdError> {
            if let Some(p) = dst.parent() {
                std::fs::create_dir_all(p).map_err(LocalSdError::Io)?;
            }
            if dst.exists() {
                return Ok(());
            }
            std::fs::hard_link(src, dst)
                .or_else(|_| std::fs::copy(src, dst).map(|_| ()))
                .map_err(LocalSdError::Io)?;
            Ok(())
        };
        link(&self.turbo_unet, &unet)?;
        link(
            &self.turbo_vae,
            &self
                .turbo_model_dir
                .join("vae/diffusion_pytorch_model.safetensors"),
        )?;
        link(
            &self.turbo_clip,
            &self.turbo_model_dir.join("text_encoder/model.safetensors"),
        )?;
        // sd-cli corre con cwd=temporal: el path del modelo debe ser absoluto.
        // canonicalize() en Windows devuelve prefijo \\?\ que sd-cli no traga — se recorta.
        let abs = self
            .turbo_model_dir
            .canonicalize()
            .unwrap_or_else(|_| self.turbo_model_dir.clone());
        Ok(strip_verbatim_prefix(&abs))
    }

    /// Qué capacidades están realmente disponibles (modelos descargados).
    pub fn capabilities(&self) -> serde_json::Value {
        serde_json::json!({
            "image_turbo": self.turbo_unet.exists() && self.turbo_clip.exists() && self.turbo_vae.exists(),
            "video_animatediff": self.anim_model.exists() && self.motion_module.exists(),
            "backend": "cpu (Vulkan 1.2 no soportado por el driver)",
        })
    }

    /// Imagen local: SD-Turbo, 4 steps, salida PNG.
    pub async fn generate_image(
        &self,
        prompt: &str,
        width: u32,
        height: u32,
    ) -> Result<Vec<u8>, LocalSdError> {
        let model_dir = self.ensure_turbo_diffusers_layout()?;
        let start = Instant::now();
        let dir = tempfile::tempdir().map_err(LocalSdError::Io)?;
        let out = dir.path().join("out.png");

        let status = crate::hidden_command::hidden_command(&self.sd_cli)
            .args([
                "-M",
                "img_gen",
                "-m",
                model_dir.to_str().unwrap_or_default(),
                "-p",
                prompt,
                "-n",
                "worst quality, blurry, lowres, jpeg artifacts",
                "-W",
                &width.to_string(),
                "-H",
                &height.to_string(),
                "--steps",
                "4",
                "--cfg-scale",
                "1.0",
                "-s",
                "42",
                "-o",
                out.to_str().unwrap_or_default(),
            ])
            .current_dir(dir.path())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::piped())
            .status()
            .map_err(LocalSdError::Io)?;

        if !status.success() {
            return Err(LocalSdError::Generation(format!(
                "exit {:?}",
                status.code()
            )));
        }
        let bytes = std::fs::read(&out).map_err(LocalSdError::Io)?;
        info!(
            "SD-Turbo local: {} bytes en {}ms",
            bytes.len(),
            start.elapsed().as_millis()
        );
        Ok(bytes)
    }

    /// Keyframe slideshow 100% local: N imágenes SD-Turbo (semillas
    /// distintas) → Ken Burns (zoompan) por segmento → concat → MP4.
    /// "Super animación" soberana: cada keyframe es IA real, el movimiento
    /// es cinematográfico procedural. Sin servicios externos.
    pub async fn generate_keyframe_video(
        &self,
        prompt: &str,
        n_keyframes: u32,
        seconds_per: f32,
    ) -> Result<Vec<u8>, LocalSdError> {
        let model_dir = self.ensure_turbo_diffusers_layout()?;
        let model_dir_s = model_dir.to_string_lossy().to_string();
        let start = Instant::now();
        let dir = tempfile::tempdir().map_err(LocalSdError::Io)?;
        let root = dir.path();
        let kf_dir = root.join("kf");
        std::fs::create_dir_all(&kf_dir).map_err(LocalSdError::Io)?;

        let n = n_keyframes.clamp(2, 6);
        // 1. Generar keyframes (secuencial — CPU no da para paralelo)
        for i in 0..n {
            let out = kf_dir.join(format!("kf_{:02}.png", i));
            let seed = 42 + i as i64 * 137;
            let status = crate::hidden_command::hidden_command(&self.sd_cli)
                .args([
                    "-M",
                    "img_gen",
                    "-m",
                    model_dir_s.as_str(),
                    "-p",
                    prompt,
                    "-n",
                    "worst quality, blurry, lowres",
                    "-W",
                    "768",
                    "-H",
                    "432",
                    "--steps",
                    "4",
                    "--cfg-scale",
                    "1.0",
                    "-s",
                    &seed.to_string(),
                    "-o",
                    out.to_str().unwrap_or_default(),
                ])
                .current_dir(root)
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .status()
                .map_err(LocalSdError::Io)?;
            if !status.success() {
                return Err(LocalSdError::Generation(format!(
                    "keyframe {} exit {:?}",
                    i,
                    status.code()
                )));
            }
            info!("keyframe {}/{} generado", i + 1, n);
        }

        // 2. Ken Burns por keyframe → segmentos MP4 → concat
        // zoompan: zoom alternado in/out, 24fps
        let seg_dir = root.join("seg");
        std::fs::create_dir_all(&seg_dir).map_err(LocalSdError::Io)?;
        let frames_per_seg = (seconds_per * 24.0) as u32;
        let mut segs = Vec::new();
        for i in 0..n {
            let img = kf_dir.join(format!("kf_{:02}.png", i));
            let seg = seg_dir.join(format!("seg_{:02}.mp4", i));
            // zoompan formula: d=frames, z alterna 1.0→1.15 (in) o 1.15→1.0 (out)
            let (z, dz) = if i % 2 == 0 {
                ("1.0", "0.15")
            } else {
                ("1.15", "-0.15")
            };
            let zexpr = format!(
                "zoompan=z='{}+({})*on/{}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={}:s=1280x720:fps=24",
                z, dz, frames_per_seg, frames_per_seg
            );
            let st = crate::hidden_command::hidden_command("ffmpeg")
                .args([
                    "-y",
                    "-loop",
                    "1",
                    "-i",
                    img.to_str().unwrap_or_default(),
                    "-vf",
                    &zexpr,
                    "-t",
                    &seconds_per.to_string(),
                    "-c:v",
                    "libx264",
                    "-pix_fmt",
                    "yuv420p",
                    "-crf",
                    "20",
                    seg.to_str().unwrap_or_default(),
                ])
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .status()
                .map_err(LocalSdError::Io)?;
            if !st.success() {
                return Err(LocalSdError::Generation(format!("zoompan seg {} falló", i)));
            }
            segs.push(seg.to_string_lossy().to_string());
        }

        // concat demuxer
        let list = root.join("list.txt");
        let list_txt = segs
            .iter()
            .map(|s| format!("file '{}'", s.replace('\\', "/")))
            .collect::<Vec<_>>()
            .join("\n");
        std::fs::write(&list, list_txt).map_err(LocalSdError::Io)?;
        let mp4 = root.join("kf_video.mp4");
        let st = crate::hidden_command::hidden_command("ffmpeg")
            .args([
                "-y",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                list.to_str().unwrap_or_default(),
                "-c",
                "copy",
                mp4.to_str().unwrap_or_default(),
            ])
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .map_err(LocalSdError::Io)?;
        if !st.success() {
            return Err(LocalSdError::Generation("concat falló".into()));
        }

        let bytes = std::fs::read(&mp4).map_err(LocalSdError::Io)?;
        info!(
            "keyframe video local: {} keyframes → {} bytes en {}ms",
            n,
            bytes.len(),
            start.elapsed().as_millis()
        );
        Ok(bytes)
    }

    /// Video local: AnimateDiff v3 (SD1.5 + motion module) → AVI → MP4.
    /// frames típico: 8-16 (cada frame = 1 step batch en iGPU, lento).
    pub async fn generate_video(
        &self,
        prompt: &str,
        frames: u32,
        fps: u32,
    ) -> Result<Vec<u8>, LocalSdError> {
        // rv_v60b1 es checkpoint completo (UNet + CLIP + VAE en un archivo):
        // no hace falta --vae separado. anim_vae queda como override opcional.
        if !(self.anim_model.exists() && self.motion_module.exists()) {
            return Err(LocalSdError::ModelNotFound(
                "animatediff (rv_v60b1 + mm_sd15_v3)".into(),
            ));
        }
        let start = Instant::now();
        let dir = tempfile::tempdir().map_err(LocalSdError::Io)?;
        let root = dir.path();
        let avi = root.join("out.avi");
        let mp4 = root.join("out.mp4");

        let mut args: Vec<String> = vec![
            "-M".into(),
            "vid_gen".into(),
            "--model".into(),
            self.anim_model.to_string_lossy().to_string(),
            "--motion-module".into(),
            self.motion_module.to_string_lossy().to_string(),
            "--offload-to-cpu".into(),
            "-p".into(),
            prompt.to_string(),
            "-n".into(),
            "worst quality, blurry, jittery, distorted, watermark".into(),
            "--cfg-scale".into(),
            "8.0".into(),
            "--sampling-method".into(),
            "euler".into(),
            "--scheduler".into(),
            "discrete".into(),
            "-H".into(),
            "512".into(),
            "-W".into(),
            "512".into(),
            "--video-frames".into(),
            frames.max(2).min(32).to_string(),
            "--fps".into(),
            fps.max(1).min(30).to_string(),
            "--steps".into(),
            "20".into(),
            "-s".into(),
            "42".into(),
            "-o".into(),
            avi.to_string_lossy().to_string(),
        ];
        if self.anim_vae.exists() {
            args.splice(
                4..4,
                ["--vae".into(), self.anim_vae.to_string_lossy().to_string()],
            );
        }

        let status = crate::hidden_command::hidden_command(&self.sd_cli)
            .args(&args)
            .current_dir(root)
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::piped())
            .status()
            .map_err(LocalSdError::Io)?;

        if !status.success() {
            return Err(LocalSdError::Generation(format!(
                "exit {:?}",
                status.code()
            )));
        }

        // AVI → MP4 (h264) para consistencia con el resto del pipeline
        let st = crate::hidden_command::hidden_command("ffmpeg")
            .args([
                "-y",
                "-i",
                avi.to_str().unwrap_or_default(),
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-crf",
                "20",
                mp4.to_str().unwrap_or_default(),
            ])
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .map_err(LocalSdError::Io)?;
        if !st.success() {
            // fallback: devolver el AVI crudo si ffmpeg falla
            warn!("ffmpeg remux falló, devolviendo AVI");
            return std::fs::read(&avi).map_err(LocalSdError::Io);
        }

        let bytes = std::fs::read(&mp4).map_err(LocalSdError::Io)?;
        info!(
            "AnimateDiff local: {} bytes MP4 en {}ms ({} frames @{}fps)",
            bytes.len(),
            start.elapsed().as_millis(),
            frames,
            fps
        );
        Ok(bytes)
    }
}

/// Quita el prefijo \\?\ que canonicalize() agrega en Windows.
fn strip_verbatim_prefix(p: &Path) -> PathBuf {
    let s = p.to_string_lossy();
    if let Some(rest) = s.strip_prefix(r"\\?\") {
        PathBuf::from(rest)
    } else {
        p.to_path_buf()
    }
}

fn repo_root() -> PathBuf {
    // sidecar corre desde la raíz del repo en dev; fallback a cwd
    PathBuf::from(".")
}

fn find_sd_cli() -> Option<PathBuf> {
    if let Ok(p) = std::env::var("SD_CPP_CLI") {
        let pb = PathBuf::from(p);
        if pb.exists() {
            return Some(pb);
        }
    }
    for c in ["tools/sdcpp/sd-cli.exe", "tools/sdcpp/sd-cli", "sd-cli.exe"] {
        let p = PathBuf::from(c);
        if p.exists() {
            return Some(p);
        }
    }
    None
}
