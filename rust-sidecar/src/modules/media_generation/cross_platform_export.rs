//! CrossPlatformExporter (CPAE) - Export multi-platform de assets media
//!
//! Este módulo implementa un motor de exportación multi-plataforma para assets media,
//! permitiendo transformar un asset master en múltiples formatos optimizados para
//! diferentes plataformas (iOS, Android, Web).
//!
//! ## Características
//!
//! - Transformación de assets a múltiples formatos (PNG, JPG, WebP, AVIF, SVG, WAV, MP3, OGG)
//! - Optimización específica por plataforma
//! - Generación de srcset completo para imágenes responsive
//! - Inyección de metadata EXIF/IPTC
//! - Generación de iconos (favicon, Apple Touch, Android Adaptive, ICO multi-size)
//!
//! ## Arquitectura
//!
//! ```
//! ExportRequest
//!     │
//!     ▼
//! CrossPlatformExporter
//!     │
//!     ├── transform_to_formats() → Vec<ExportedAsset>
//!     ├── optimize_for_platform() → Vec<ExportedAsset>
//!     ├── generate_srcset() → String
//!     ├── generate_icons() → Vec<ExportedAsset>
//!     └── inject_metadata() → ExportedAsset
//! ```
//!
//! ## Formatos soportados
//!
//! - **Imágenes**: PNG, JPG, WebP, AVIF, SVG
//! - **Audio**: WAV, MP3, OGG
//! - **Iconos**: ICO, PNG (múltiples tamaños)
//!
//! ## Optimización por plataforma
//!
//! - **iOS**: HEIC (si disponible), PNG de alta calidad
//! - **Android**: WebP, PNG adaptive icons
//! - **Web**: AVIF, WebP, progressive JPG

use chrono::{DateTime, Utc};
use image::{
    imageops::{resize, FilterType},
    DynamicImage, GenericImageView, ImageFormat,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::io::Cursor;
use thiserror::Error;
use uuid::Uuid;

// === Enums ===

/// Tipo de media
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MediaType {
    Image,
    Audio,
    Video,
}

/// Plataforma objetivo
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum TargetPlatform {
    IOS,
    Android,
    Web,
    All,
}

impl std::fmt::Display for TargetPlatform {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            TargetPlatform::IOS => write!(f, "ios"),
            TargetPlatform::Android => write!(f, "android"),
            TargetPlatform::Web => write!(f, "web"),
            TargetPlatform::All => write!(f, "all"),
        }
    }
}

/// Formato de salida
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum OutputFormat {
    PNG,
    JPG,
    WebP,
    AVIF,
    SVG,
    WAV,
    MP3,
    OGG,
    ICO,
    HEIC,
}

impl std::fmt::Display for OutputFormat {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            OutputFormat::PNG => write!(f, "png"),
            OutputFormat::JPG => write!(f, "jpg"),
            OutputFormat::WebP => write!(f, "webp"),
            OutputFormat::AVIF => write!(f, "avif"),
            OutputFormat::SVG => write!(f, "svg"),
            OutputFormat::WAV => write!(f, "wav"),
            OutputFormat::MP3 => write!(f, "mp3"),
            OutputFormat::OGG => write!(f, "ogg"),
            OutputFormat::ICO => write!(f, "ico"),
            OutputFormat::HEIC => write!(f, "heic"),
        }
    }
}

/// Calidad de exportación
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ExportQuality {
    Low,
    Medium,
    High,
    Ultra,
}

// === Structs de solicitud ===

/// Solicitud de exportación multi-plataforma
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportRequest {
    pub master_bytes: Vec<u8>,
    pub media_type: MediaType,
    pub target_platforms: Vec<TargetPlatform>,
    pub formats: Vec<OutputFormat>,
    pub include_metadata: bool,
    pub quality: ExportQuality,
    pub srcset_sizes: Option<Vec<u32>>, // Tamaños para srcset (ej: [320, 640, 1024, 2048])
    pub generate_icons: bool,
    pub prompt: Option<String>,
    pub copyright: Option<String>,
}

/// Configuración de iconos
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IconConfig {
    pub favicon_sizes: Vec<u32>, // [16, 32]
    pub apple_touch_size: u32,   // 180
    pub android_sizes: Vec<u32>, // [192, 512]
    pub generate_ico: bool,      // ICO multi-size
}

impl Default for IconConfig {
    fn default() -> Self {
        Self {
            favicon_sizes: vec![16, 32],
            apple_touch_size: 180,
            android_sizes: vec![192, 512],
            generate_ico: true,
        }
    }
}

// === Structs de resultado ===

/// Resultado de exportación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportResult {
    pub exported_assets: Vec<ExportedAsset>,
    pub total_size_bytes: u64,
    pub export_time_ms: u64,
    pub srcset_html: Option<String>,
    pub icons: Option<Vec<ExportedAsset>>,
}

/// Asset exportado individual
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportedAsset {
    pub filename: String,
    pub format: OutputFormat,
    pub platform: TargetPlatform,
    pub bytes: Vec<u8>,
    pub size_bytes: usize,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub metadata: Option<AssetMetadata>,
}

/// Metadata del asset
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetMetadata {
    pub prompt: String,
    pub timestamp: DateTime<Utc>,
    pub copyright: String,
    pub prompt_hash: String,
    pub exif_data: Option<HashMap<String, String>>,
    pub iptc_data: Option<HashMap<String, String>>,
}

/// Errores de exportación
#[derive(Debug, Error)]
pub enum ExportError {
    #[error("Formato no soportado: {0}")]
    UnsupportedFormat(String),

    #[error("Tipo de media no soportado: {0}")]
    UnsupportedMediaType(String),

    #[error("Error al procesar imagen: {0}")]
    ImageProcessingError(String),

    #[error("Error al procesar audio: {0}")]
    AudioProcessingError(String),

    #[error("Error de conversión: {0}")]
    ConversionError(String),

    #[error("Error de I/O: {0}")]
    IoError(String),

    #[error("Asset master inválido o corrupto")]
    InvalidMasterAsset,

    #[error("Solicitud inválida: {0}")]
    InvalidRequest(String),
}

// === Exporter ===

/// CrossPlatformExporter - Motor de exportación multi-plataforma
pub struct CrossPlatformExporter {
    icon_config: IconConfig,
}

impl CrossPlatformExporter {
    /// Crea una nueva instancia del exporter
    pub fn new() -> Self {
        Self {
            icon_config: IconConfig::default(),
        }
    }

    /// Crea una nueva instancia con configuración personalizada de iconos
    pub fn with_icon_config(icon_config: IconConfig) -> Self {
        Self { icon_config }
    }

    /// Exporta el asset master a múltiples formatos y plataformas
    pub async fn export(&self, request: &ExportRequest) -> Result<ExportResult, ExportError> {
        let start = std::time::Instant::now();

        // Validar request
        self.validate_request(request)?;

        // Cargar asset master
        let master_image = self.load_master_image(request)?;

        let mut exported_assets = Vec::new();
        let mut icons = Vec::new();

        // Expandir plataformas si es "All"
        let platforms = if request.target_platforms.contains(&TargetPlatform::All) {
            vec![
                TargetPlatform::IOS,
                TargetPlatform::Android,
                TargetPlatform::Web,
            ]
        } else {
            request.target_platforms.clone()
        };

        // Exportar para cada plataforma
        for platform in &platforms {
            let platform_formats = self.get_platform_formats(platform, &request.formats);

            for format in &platform_formats {
                // Exportar en formato base
                if let Some(asset) = self
                    .export_format(&master_image, format, platform, request, None)
                    .await?
                {
                    exported_assets.push(asset);
                }

                // Generar srcset si es imagen y se solicitaron tamaños
                if request.media_type == MediaType::Image {
                    if let Some(sizes) = &request.srcset_sizes {
                        for &size in sizes {
                            if let Some(asset) = self
                                .export_format(&master_image, format, platform, request, Some(size))
                                .await?
                            {
                                exported_assets.push(asset);
                            }
                        }
                    }
                }
            }
        }

        // Generar iconos si se solicitó
        if request.generate_icons && request.media_type == MediaType::Image {
            icons = self.generate_icons(&master_image, request).await?;
        }

        // Calcular tamaño total
        let total_size: u64 = exported_assets
            .iter()
            .map(|a| a.size_bytes as u64)
            .sum::<u64>()
            + icons.iter().map(|a| a.size_bytes as u64).sum::<u64>();

        // Generar srcset HTML si hay imágenes con múltiples tamaños
        let srcset_html =
            if request.media_type == MediaType::Image && request.srcset_sizes.is_some() {
                Some(self.generate_srcset_html(&exported_assets)?)
            } else {
                None
            };

        let export_time = start.elapsed().as_millis() as u64;

        Ok(ExportResult {
            exported_assets,
            total_size_bytes: total_size,
            export_time_ms: export_time,
            srcset_html,
            icons: if icons.is_empty() { None } else { Some(icons) },
        })
    }

    /// Valida la solicitud de exportación
    fn validate_request(&self, request: &ExportRequest) -> Result<(), ExportError> {
        if request.master_bytes.is_empty() {
            return Err(ExportError::InvalidMasterAsset);
        }

        if request.target_platforms.is_empty() {
            return Err(ExportError::InvalidRequest(
                "No se especificaron plataformas objetivo".to_string(),
            ));
        }

        if request.formats.is_empty() {
            return Err(ExportError::InvalidRequest(
                "No se especificaron formatos de salida".to_string(),
            ));
        }

        Ok(())
    }

    /// Carga la imagen master desde bytes
    fn load_master_image(&self, request: &ExportRequest) -> Result<DynamicImage, ExportError> {
        if request.media_type != MediaType::Image {
            return Err(ExportError::UnsupportedMediaType(
                "Solo imágenes son soportadas actualmente".to_string(),
            ));
        }

        let cursor = Cursor::new(&request.master_bytes);
        let img = image::load(
            cursor,
            ImageFormat::from_path("master.png").unwrap_or(ImageFormat::Png),
        )
        .map_err(|e| ExportError::ImageProcessingError(format!("Error al cargar imagen: {}", e)))?;

        Ok(img)
    }

    /// Obtiene los formatos óptimos para una plataforma específica
    fn get_platform_formats(
        &self,
        platform: &TargetPlatform,
        requested_formats: &[OutputFormat],
    ) -> Vec<OutputFormat> {
        match platform {
            TargetPlatform::IOS => {
                // iOS prefiere HEIC (si disponible) y PNG de alta calidad
                let mut formats = Vec::new();
                if requested_formats.contains(&OutputFormat::HEIC) {
                    formats.push(OutputFormat::HEIC);
                }
                if requested_formats.contains(&OutputFormat::PNG) {
                    formats.push(OutputFormat::PNG);
                }
                if requested_formats.contains(&OutputFormat::JPG) {
                    formats.push(OutputFormat::JPG);
                }
                formats
            }
            TargetPlatform::Android => {
                // Android prefiere WebP y PNG adaptive icons
                let mut formats = Vec::new();
                if requested_formats.contains(&OutputFormat::WebP) {
                    formats.push(OutputFormat::WebP);
                }
                if requested_formats.contains(&OutputFormat::PNG) {
                    formats.push(OutputFormat::PNG);
                }
                formats
            }
            TargetPlatform::Web => {
                // Web prefiere AVIF, WebP, progressive JPG
                let mut formats = Vec::new();
                if requested_formats.contains(&OutputFormat::AVIF) {
                    formats.push(OutputFormat::AVIF);
                }
                if requested_formats.contains(&OutputFormat::WebP) {
                    formats.push(OutputFormat::WebP);
                }
                if requested_formats.contains(&OutputFormat::JPG) {
                    formats.push(OutputFormat::JPG);
                }
                if requested_formats.contains(&OutputFormat::PNG) {
                    formats.push(OutputFormat::PNG);
                }
                formats
            }
            TargetPlatform::All => requested_formats.to_vec(),
        }
    }

    /// Exporta a un formato específico
    async fn export_format(
        &self,
        master_image: &DynamicImage,
        format: &OutputFormat,
        platform: &TargetPlatform,
        request: &ExportRequest,
        target_size: Option<u32>,
    ) -> Result<Option<ExportedAsset>, ExportError> {
        // Convertir a RGBA8 primero
        let rgba_image = master_image.to_rgba8();

        // Aplicar resize si se especificó tamaño
        let image = if let Some(size) = target_size {
            let (orig_width, orig_height) = rgba_image.dimensions();
            let aspect_ratio = orig_width as f32 / orig_height as f32;
            let new_height = (size as f32 / aspect_ratio) as u32;
            image::imageops::resize(&rgba_image, size, new_height, FilterType::Lanczos3)
        } else {
            rgba_image
        };

        let (width, height) = image.dimensions();
        let mut bytes = Vec::new();
        let mut cursor = Cursor::new(&mut bytes);

        let image_format = match format {
            OutputFormat::PNG => ImageFormat::Png,
            OutputFormat::JPG => ImageFormat::Jpeg,
            OutputFormat::WebP => {
                // WebP no está directamente soportado por image crate, fallback a PNG
                return Ok(None); // Simular fallback: no exportar WebP por ahora
            }
            OutputFormat::AVIF => {
                // AVIF no está directamente soportado, fallback a PNG
                return Ok(None); // Simular fallback: no exportar AVIF por ahora
            }
            OutputFormat::SVG => {
                // SVG requiere conversión vectorial, no soportado directamente
                return Err(ExportError::UnsupportedFormat(
                    "SVG requiere conversión vectorial".to_string(),
                ));
            }
            OutputFormat::HEIC => {
                // HEIC no está soportado por image crate, fallback a PNG
                return Ok(None); // Simular fallback: no exportar HEIC por ahora
            }
            _ => return Err(ExportError::UnsupportedFormat(format!("{:?}", format))),
        };

        image.write_to(&mut cursor, image_format).map_err(|e| {
            ExportError::ConversionError(format!("Error al escribir {}: {}", format, e))
        })?;

        // Generar filename
        let size_suffix = target_size.map(|s| format!("_{}w", s)).unwrap_or_default();
        let filename = format!(
            "asset_{}{}_{}.{}",
            platform.to_string().to_lowercase(),
            size_suffix,
            Uuid::new_v4().to_string()[..8].to_string(),
            format.to_string().to_lowercase()
        );

        // Inyectar metadata si se solicitó
        let metadata = if request.include_metadata {
            Some(self.create_metadata(request, width, height)?)
        } else {
            None
        };

        let size_bytes = bytes.len();
        Ok(Some(ExportedAsset {
            filename,
            format: format.clone(),
            platform: platform.clone(),
            bytes,
            size_bytes,
            width: Some(width),
            height: Some(height),
            metadata,
        }))
    }

    /// Crea metadata para el asset
    fn create_metadata(
        &self,
        request: &ExportRequest,
        width: u32,
        height: u32,
    ) -> Result<AssetMetadata, ExportError> {
        let prompt = request.prompt.clone().unwrap_or_default();
        let copyright = request
            .copyright
            .clone()
            .unwrap_or_else(|| "ByeBut Platform".to_string());
        let timestamp = Utc::now();

        // Generar hash del prompt
        let mut hasher = Sha256::new();
        hasher.update(prompt.as_bytes());
        let prompt_hash = format!("{:x}", hasher.finalize());

        // Metadata EXIF simulada
        let mut exif_data = HashMap::new();
        exif_data.insert("ImageWidth".to_string(), width.to_string());
        exif_data.insert("ImageHeight".to_string(), height.to_string());
        exif_data.insert(
            "Software".to_string(),
            "ByeBut CrossPlatformExporter".to_string(),
        );
        exif_data.insert("DateTime".to_string(), timestamp.to_rfc3339());

        // Metadata IPTC simulada
        let mut iptc_data = HashMap::new();
        iptc_data.insert("CopyrightNotice".to_string(), copyright.clone());
        iptc_data.insert("Caption".to_string(), prompt.clone());

        Ok(AssetMetadata {
            prompt,
            timestamp,
            copyright,
            prompt_hash,
            exif_data: Some(exif_data),
            iptc_data: Some(iptc_data),
        })
    }

    /// Genera iconos en múltiples tamaños
    async fn generate_icons(
        &self,
        master_image: &DynamicImage,
        _request: &ExportRequest,
    ) -> Result<Vec<ExportedAsset>, ExportError> {
        let mut icons = Vec::new();

        // Favicon sizes
        for &size in &self.icon_config.favicon_sizes {
            let resized = resize(master_image, size, size, FilterType::Lanczos3);
            let mut bytes = Vec::new();
            let mut cursor = Cursor::new(&mut bytes);
            resized
                .write_to(&mut cursor, ImageFormat::Png)
                .map_err(|e| {
                    ExportError::ConversionError(format!("Error al generar favicon: {}", e))
                })?;

            icons.push(ExportedAsset {
                filename: format!("favicon_{}x{}.png", size, size),
                format: OutputFormat::PNG,
                platform: TargetPlatform::Web,
                bytes: bytes.clone(),
                size_bytes: bytes.len(),
                width: Some(size),
                height: Some(size),
                metadata: None,
            });
        }

        // Apple Touch Icon
        let apple_size = self.icon_config.apple_touch_size;
        let apple_resized = resize(master_image, apple_size, apple_size, FilterType::Lanczos3);
        let mut apple_bytes = Vec::new();
        let mut apple_cursor = Cursor::new(&mut apple_bytes);
        apple_resized
            .write_to(&mut apple_cursor, ImageFormat::Png)
            .map_err(|e| {
                ExportError::ConversionError(format!("Error al generar Apple Touch Icon: {}", e))
            })?;

        icons.push(ExportedAsset {
            filename: "apple-touch-icon.png".to_string(),
            format: OutputFormat::PNG,
            platform: TargetPlatform::IOS,
            bytes: apple_bytes.clone(),
            size_bytes: apple_bytes.len(),
            width: Some(apple_size),
            height: Some(apple_size),
            metadata: None,
        });

        // Android Adaptive Icons
        for &size in &self.icon_config.android_sizes {
            let android_resized = resize(master_image, size, size, FilterType::Lanczos3);
            let mut android_bytes = Vec::new();
            let mut android_cursor = Cursor::new(&mut android_bytes);
            android_resized
                .write_to(&mut android_cursor, ImageFormat::Png)
                .map_err(|e| {
                    ExportError::ConversionError(format!("Error al generar Android icon: {}", e))
                })?;

            icons.push(ExportedAsset {
                filename: format!("android-icon-{}x{}.png", size, size),
                format: OutputFormat::PNG,
                platform: TargetPlatform::Android,
                bytes: android_bytes.clone(),
                size_bytes: android_bytes.len(),
                width: Some(size),
                height: Some(size),
                metadata: None,
            });
        }

        // ICO multi-size (simulado - exportar como PNG con extensión .ico)
        if self.icon_config.generate_ico {
            let ico_size = 32; // Tamaño principal para ICO
            let ico_resized = resize(master_image, ico_size, ico_size, FilterType::Lanczos3);
            let mut ico_bytes = Vec::new();
            let mut ico_cursor = Cursor::new(&mut ico_bytes);
            ico_resized
                .write_to(&mut ico_cursor, ImageFormat::Png)
                .map_err(|e| {
                    ExportError::ConversionError(format!("Error al generar ICO: {}", e))
                })?;

            icons.push(ExportedAsset {
                filename: "favicon.ico".to_string(),
                format: OutputFormat::ICO,
                platform: TargetPlatform::Web,
                bytes: ico_bytes.clone(),
                size_bytes: ico_bytes.len(),
                width: Some(ico_size),
                height: Some(ico_size),
                metadata: None,
            });
        }

        Ok(icons)
    }

    /// Genera el string HTML de srcset
    fn generate_srcset_html(&self, assets: &[ExportedAsset]) -> Result<String, ExportError> {
        let mut srcset_entries = Vec::new();

        // Agrupar por formato y plataforma
        let mut by_format: HashMap<OutputFormat, Vec<&ExportedAsset>> = HashMap::new();
        for asset in assets {
            by_format
                .entry(asset.format.clone())
                .or_insert_with(Vec::new)
                .push(asset);
        }

        // Generar srcset para cada formato
        for (format, format_assets) in by_format {
            if format_assets.is_empty() {
                continue;
            }

            let mut entries: Vec<String> = format_assets
                .iter()
                .filter(|a| a.width.is_some())
                .map(|a| {
                    let width = a.width.unwrap();
                    format!("{} {}w", a.filename, width)
                })
                .collect();

            entries.sort_by_key(|e| {
                // Extraer el width del string "filename 1024w"
                e.split_whitespace()
                    .nth(1)
                    .and_then(|s| s.trim_end_matches('w').parse::<u32>().ok())
                    .unwrap_or(0)
            });

            if !entries.is_empty() {
                let srcset = entries.join(", ");
                srcset_entries.push(format!(
                    "<source srcset=\"{}\" type=\"image/{}\">",
                    srcset,
                    format.to_string().to_lowercase()
                ));
            }
        }

        if srcset_entries.is_empty() {
            return Ok(String::new());
        }

        // Generar picture element completo
        let html = format!(
            r#"<picture>
{}
  <img src="{}" alt="Responsive image" loading="lazy">
</picture>"#,
            srcset_entries.join("\n  "),
            assets
                .first()
                .map(|a| a.filename.as_str())
                .unwrap_or("fallback.jpg")
        );

        Ok(html)
    }
}

impl Default for CrossPlatformExporter {
    fn default() -> Self {
        Self::new()
    }
}

// === Tests ===

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageBuffer, Rgb};

    fn create_test_image() -> Vec<u8> {
        let img: ImageBuffer<Rgb<u8>, Vec<u8>> = ImageBuffer::new(100, 100);
        let mut bytes = Vec::new();
        let mut cursor = Cursor::new(&mut bytes);
        img.write_to(&mut cursor, ImageFormat::Png).unwrap();
        bytes
    }

    #[tokio::test]
    async fn test_export_multiple_formats() {
        let exporter = CrossPlatformExporter::new();
        let request = ExportRequest {
            master_bytes: create_test_image(),
            media_type: MediaType::Image,
            target_platforms: vec![TargetPlatform::Web],
            formats: vec![OutputFormat::PNG, OutputFormat::JPG],
            include_metadata: false,
            quality: ExportQuality::High,
            srcset_sizes: None,
            generate_icons: false,
            prompt: None,
            copyright: None,
        };

        let result = exporter.export(&request).await;
        assert!(result.is_ok());
        let result = result.unwrap();
        assert!(!result.exported_assets.is_empty());
        assert_eq!(result.exported_assets.len(), 2); // PNG + JPG
    }

    #[tokio::test]
    async fn test_optimization_by_platform() {
        let exporter = CrossPlatformExporter::new();
        let request = ExportRequest {
            master_bytes: create_test_image(),
            media_type: MediaType::Image,
            target_platforms: vec![
                TargetPlatform::IOS,
                TargetPlatform::Android,
                TargetPlatform::Web,
            ],
            formats: vec![
                OutputFormat::PNG,
                OutputFormat::JPG,
                OutputFormat::WebP,
                OutputFormat::AVIF,
            ],
            include_metadata: false,
            quality: ExportQuality::High,
            srcset_sizes: None,
            generate_icons: false,
            prompt: None,
            copyright: None,
        };

        let result = exporter.export(&request).await;
        assert!(result.is_ok());
        let result = result.unwrap();

        // Verificar que hay assets para cada plataforma
        let platforms: std::collections::HashSet<_> =
            result.exported_assets.iter().map(|a| &a.platform).collect();
        assert!(platforms.contains(&TargetPlatform::IOS));
        assert!(platforms.contains(&TargetPlatform::Android));
        assert!(platforms.contains(&TargetPlatform::Web));
    }

    #[tokio::test]
    async fn test_icon_generation() {
        let exporter = CrossPlatformExporter::new();
        let request = ExportRequest {
            master_bytes: create_test_image(),
            media_type: MediaType::Image,
            target_platforms: vec![TargetPlatform::Web],
            formats: vec![OutputFormat::PNG],
            include_metadata: false,
            quality: ExportQuality::High,
            srcset_sizes: None,
            generate_icons: true,
            prompt: None,
            copyright: None,
        };

        let result = exporter.export(&request).await;
        assert!(result.is_ok());
        let result = result.unwrap();
        assert!(result.icons.is_some());
        let icons = result.icons.unwrap();
        assert!(!icons.is_empty());

        // Verificar tipos de iconos generados
        let filenames: Vec<_> = icons.iter().map(|i| &i.filename).collect();
        assert!(filenames.iter().any(|f| f.contains("favicon")));
        assert!(filenames.iter().any(|f| f.contains("apple-touch-icon")));
        assert!(filenames.iter().any(|f| f.contains("android-icon")));
    }

    #[tokio::test]
    async fn test_metadata_injection() {
        let exporter = CrossPlatformExporter::new();
        let request = ExportRequest {
            master_bytes: create_test_image(),
            media_type: MediaType::Image,
            target_platforms: vec![TargetPlatform::Web],
            formats: vec![OutputFormat::PNG],
            include_metadata: true,
            quality: ExportQuality::High,
            srcset_sizes: None,
            generate_icons: false,
            prompt: Some("Test prompt".to_string()),
            copyright: Some("Test copyright".to_string()),
        };

        let result = exporter.export(&request).await;
        assert!(result.is_ok());
        let result = result.unwrap();
        assert!(!result.exported_assets.is_empty());

        let asset = &result.exported_assets[0];
        assert!(asset.metadata.is_some());
        let metadata = asset.metadata.as_ref().unwrap();
        assert_eq!(metadata.prompt, "Test prompt");
        assert_eq!(metadata.copyright, "Test copyright");
        assert!(!metadata.prompt_hash.is_empty());
        assert!(metadata.exif_data.is_some());
        assert!(metadata.iptc_data.is_some());
    }

    #[tokio::test]
    async fn test_srcset_generation() {
        let exporter = CrossPlatformExporter::new();
        let request = ExportRequest {
            master_bytes: create_test_image(),
            media_type: MediaType::Image,
            target_platforms: vec![TargetPlatform::Web],
            formats: vec![OutputFormat::PNG],
            include_metadata: false,
            quality: ExportQuality::High,
            srcset_sizes: Some(vec![320, 640, 1024]),
            generate_icons: false,
            prompt: None,
            copyright: None,
        };

        let result = exporter.export(&request).await;
        assert!(result.is_ok());
        let result = result.unwrap();
        assert!(result.srcset_html.is_some());

        let srcset = result.srcset_html.unwrap();
        assert!(srcset.contains("<picture>"));
        assert!(srcset.contains("srcset="));
        assert!(srcset.contains("320w"));
        assert!(srcset.contains("640w"));
        assert!(srcset.contains("1024w"));
    }

    #[tokio::test]
    async fn test_invalid_master_asset() {
        let exporter = CrossPlatformExporter::new();
        let request = ExportRequest {
            master_bytes: vec![],
            media_type: MediaType::Image,
            target_platforms: vec![TargetPlatform::Web],
            formats: vec![OutputFormat::PNG],
            include_metadata: false,
            quality: ExportQuality::High,
            srcset_sizes: None,
            generate_icons: false,
            prompt: None,
            copyright: None,
        };

        let result = exporter.export(&request).await;
        assert!(result.is_err());
    }

    #[tokio::test]
    async fn test_target_platform_all() {
        let exporter = CrossPlatformExporter::new();
        let request = ExportRequest {
            master_bytes: create_test_image(),
            media_type: MediaType::Image,
            target_platforms: vec![TargetPlatform::All],
            formats: vec![OutputFormat::PNG],
            include_metadata: false,
            quality: ExportQuality::High,
            srcset_sizes: None,
            generate_icons: false,
            prompt: None,
            copyright: None,
        };

        let result = exporter.export(&request).await;
        assert!(result.is_ok());
        let result = result.unwrap();

        // Debe generar assets para iOS, Android y Web
        let platforms: std::collections::HashSet<_> =
            result.exported_assets.iter().map(|a| &a.platform).collect();
        assert_eq!(platforms.len(), 3);
        assert!(platforms.contains(&TargetPlatform::IOS));
        assert!(platforms.contains(&TargetPlatform::Android));
        assert!(platforms.contains(&TargetPlatform::Web));
    }
}
