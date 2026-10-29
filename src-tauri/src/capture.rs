/**
 * Screen Capture Module
 *
 * Handles screen capture functionality.
 * Uses windows-capture on Windows, will add cross-platform support later.
 */

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CaptureResult {
    pub success: bool,
    pub image_path: Option<String>,
    pub width: u32,
    pub height: u32,
    pub error: Option<String>,
}

#[cfg(windows)]
pub async fn capture_screen() -> Result<CaptureResult, String> {
    // Windows implementation using windows-capture
    // For now, return a placeholder result
    Ok(CaptureResult {
        success: false,
        image_path: None,
        width: 0,
        height: 0,
        error: Some("Screen capture not yet implemented with windows-capture".to_string()),
    })
}

#[cfg(not(windows))]
pub async fn capture_screen() -> Result<CaptureResult, String> {
    Ok(CaptureResult {
        success: false,
        image_path: None,
        width: 0,
        height: 0,
        error: Some("Screen capture only implemented on Windows".to_string()),
    })
}
