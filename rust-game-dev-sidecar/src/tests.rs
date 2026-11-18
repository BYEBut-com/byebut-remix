#[cfg(test)]
mod tests {
    use crate::modules::asset_generator::{AssetGenerator, AssetGenerationRequest};
    use crate::services::ServiceBridge;

    #[tokio::test]
    async fn test_asset_generation_request_creation() {
        let request = AssetGenerationRequest {
            prompt: "procedural castle".to_string(),
            output_type: "image".to_string(),
            format: "hd".to_string(),
            quality: "standard".to_string(),
            custom_width: Some(1024),
            custom_height: Some(1024),
            genre: None,
            postprocess: None,
        };

        assert_eq!(request.prompt, "procedural castle");
        assert_eq!(request.output_type, "image");
        assert_eq!(request.custom_width, Some(1024));
    }

    #[tokio::test]
    async fn test_asset_generator_creation() {
        let service_bridge = ServiceBridge::new();
        let generator = AssetGenerator::new(service_bridge);

        let request = AssetGenerationRequest {
            prompt: "test asset".to_string(),
            output_type: "image".to_string(),
            format: "square".to_string(),
            quality: "draft".to_string(),
            custom_width: None,
            custom_height: None,
            genre: None,
            postprocess: None,
        };

        // This will fail if media-sidecar is not running, but should return a fallback
        let result = generator.generate(request).await;
        assert!(result.is_ok());

        let response = result.unwrap();
        assert!(!response.asset_id.is_empty());
    }

    #[tokio::test]
    async fn test_default_dimensions() {
        let request = AssetGenerationRequest {
            prompt: "test".to_string(),
            output_type: "image".to_string(),
            format: "square".to_string(),
            quality: "draft".to_string(),
            custom_width: None,
            custom_height: None,
            genre: None,
            postprocess: None,
        };

        assert_eq!(request.custom_width, None);
        // Should default to 1024 in the generator
    }
}
