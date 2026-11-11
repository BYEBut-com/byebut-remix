//! Infographic Generation
//!
//! Generates visual infographics from sources.

use crate::ml::{TopicExtractionConfig, TopicModeler};
use anyhow::Result;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// An infographic
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Infographic {
    pub id: Uuid,
    pub format: ImageFormat,
    pub sections: Vec<InfographicSection>,
    pub data_points: Vec<DataPoint>,
}

/// Image format
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ImageFormat {
    Png,
    Svg,
    Jpeg,
}

/// A section of the infographic
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InfographicSection {
    pub title: String,
    pub visual_type: VisualType,
    pub content: String,
}

/// Type of visualization
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum VisualType {
    BarChart,
    PieChart,
    Timeline,
    IconList,
    ComparisonTable,
}

/// A data point for visualization
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataPoint {
    pub label: String,
    pub value: f64,
    pub category: String,
}

/// Configuration for infographic generation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InfographicConfig {
    pub format: ImageFormat,
    pub visual_type: VisualType,
}

/// Generator for infographics
pub struct InfographicGenerator;

impl InfographicGenerator {
    pub fn new() -> Self {
        Self
    }

    /// Generate infographic from sources using topic modeling
    pub async fn generate(
        &self,
        sources: Vec<super::Source>,
        config: InfographicConfig,
    ) -> Result<Infographic> {
        // Extract text from sources
        let combined_text: String = sources
            .iter()
            .map(|source| match source {
                super::Source::Pdf { content, .. } => content.clone(),
                super::Source::Docx { content, .. } => content.clone(),
                super::Source::Web { content, .. } => content.clone(),
                super::Source::Audio { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Video { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Text { content, .. } => content.clone(),
            })
            .collect::<Vec<_>>()
            .join("\n\n");

        // Extract topics using ML module
        let topic_modeler = TopicModeler::new();
        let topic_config = TopicExtractionConfig::default();
        let topics = topic_modeler
            .extract_topics(&combined_text, topic_config)
            .await?;

        // Generate sections from topics
        let sections: Vec<InfographicSection> = topics
            .iter()
            .map(|topic| InfographicSection {
                title: topic.label.clone(),
                visual_type: config.visual_type,
                content: topic.keywords.join(", "),
            })
            .collect();

        // Generate data points from topic importance
        let data_points: Vec<DataPoint> = topics
            .iter()
            .map(|topic| DataPoint {
                label: topic.label.clone(),
                value: topic.importance * 100.0,
                category: topic.category.clone(),
            })
            .collect();

        Ok(Infographic {
            id: Uuid::new_v4(),
            format: config.format,
            sections,
            data_points,
        })
    }

    /// Export as PNG using image crate
    pub async fn export_png(&self, infographic: &Infographic) -> Result<Vec<u8>> {
        use image::{ImageBuffer, Rgb, RgbImage};
        use std::io::Cursor;

        // Create a white background image (800x600)
        let width = 800;
        let height = 600;
        let mut img: RgbImage = ImageBuffer::new(width, height);

        // Fill with white background
        for pixel in img.pixels_mut() {
            *pixel = Rgb([255, 255, 255]);
        }

        // Draw data points as bars
        let mut x = 50;
        for (i, dp) in infographic.data_points.iter().enumerate() {
            let bar_height = (dp.value * 2.0) as u32;
            let bar_width = 80;
            let y = height - bar_height - 50;

            // Generate color based on index
            let r = ((i * 60) % 255) as u8;
            let g = 100;
            let b = 200;

            // Draw bar
            for py in y..(y + bar_height) {
                for px in x..(x + bar_width) {
                    if px < width && py < height {
                        img.put_pixel(px, py, Rgb([r, g, b]));
                    }
                }
            }

            x += 150;
        }

        // Convert to PNG bytes
        let mut buffer = Cursor::new(Vec::new());
        img.write_to(&mut buffer, image::ImageFormat::Png)
            .map_err(|e| anyhow::anyhow!("Failed to write PNG: {}", e))?;

        Ok(buffer.into_inner())
    }

    /// Export as SVG (simple text-based format)
    pub async fn export_svg(&self, infographic: &Infographic) -> Result<String> {
        let mut svg = String::from("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
        svg.push_str("<svg width=\"800\" height=\"600\" xmlns=\"http://www.w3.org/2000/svg\">\n");
        svg.push_str("  <rect width=\"100%\" height=\"100%\" fill=\"white\"/>\n");

        // Add data points as bars
        let mut x = 50;
        for (i, dp) in infographic.data_points.iter().enumerate() {
            let bar_height = dp.value * 2.0;
            let bar_width = 80;
            let y = 550.0 - bar_height;

            let color = format!("rgb({}, {}, {})", (i * 60) % 255, 100, 200);
            svg.push_str(&format!(
                "  <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"{}\"/>\n",
                x, y, bar_width, bar_height, color
            ));

            // Add label
            svg.push_str(&format!(
                "  <text x=\"{}\" y=\"570\" font-size=\"12\">{}</text>\n",
                x, dp.label
            ));

            x += 150;
        }

        svg.push_str("</svg>");
        Ok(svg)
    }
}

impl Default for InfographicGenerator {
    fn default() -> Self {
        Self::new()
    }
}
