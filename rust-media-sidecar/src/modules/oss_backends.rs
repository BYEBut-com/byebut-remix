//! Open-Source Backends Registry — Detects locally available GitHub OSS tools
//! (Real-ESRGAN Vulkan, rembg, ffmpeg, Direct3D/AudioCraft/Coqui via Python)
//! so BSRE modules can upgrade automatically when installed.

use serde::Serialize;
use std::process::Command;

#[derive(Debug, Serialize)]
pub struct OssBackendStatus {
    pub id: &'static str,
    pub repo: &'static str,
    pub capability: &'static str,
    pub available: bool,
}

fn command_exists(bin: &str, arg: &str) -> bool {
    Command::new(bin)
        .arg(arg)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

pub fn detect_oss_backends() -> Vec<OssBackendStatus> {
    vec![
        OssBackendStatus {
            id: "realesrgan-ncnn-vulkan",
            repo: "xinntao/Real-ESRGAN-ncnn-vulkan",
            capability: "super-resolution",
            available: command_exists("realesrgan-ncnn-vulkan", "-h"),
        },
        OssBackendStatus {
            id: "rembg",
            repo: "danielgatis/rembg",
            capability: "background-swap",
            available: command_exists("rembg", "--help"),
        },
        OssBackendStatus {
            id: "ffmpeg",
            repo: "FFmpeg/FFmpeg",
            capability: "character-swap",
            available: command_exists("ffmpeg", "-version"),
        },
        OssBackendStatus {
            id: "coqui-tts",
            repo: "coqui-ai/TTS",
            capability: "tts",
            available: command_exists("tts", "--help"),
        },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_detect_oss_backends_returns_all() {
        let list = detect_oss_backends();
        assert_eq!(list.len(), 4);
    }
}
