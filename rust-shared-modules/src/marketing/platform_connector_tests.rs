#[cfg(test)]
mod integration_tests {
    use crate::marketing::{XConnector, XConnectorConfig, PlatformConnector, PlatformContent};

    #[tokio::test]
    #[ignore] // Corre solo con credenciales reales
    async fn test_x_publish_real() {
        let config = XConnectorConfig {
            consumer_key: std::env::var("X_CONSUMER_KEY").unwrap_or_default(),
            consumer_secret: std::env::var("X_CONSUMER_SECRET").unwrap_or_default(),
            access_token: std::env::var("X_ACCESS_TOKEN").unwrap_or_default(),
            access_token_secret: std::env::var("X_ACCESS_TOKEN_SECRET").unwrap_or_default(),
        };

        let connector = XConnector::new(config);
        
        let content = PlatformContent {
            platform: "x".to_string(),
            text: "Test tweet from ByeBut integration test".to_string(),
            media_urls: vec![],
            reply_to_id: None,
            metadata: serde_json::json!({}),
        };

        match connector.publish(content).await {
            Ok(result) => {
                println!("Published to X: {}", result.url);
                
                // Esperar un segundo para que X registre la métrica
                tokio::time::sleep(tokio::time::Duration::from_secs(1)).await;
                
                match connector.get_metrics(result.post_id).await {
                    Ok(metrics) => println!("Metrics: {:?}", metrics),
                    Err(e) => eprintln!("Metrics error: {}", e),
                }
            }
            Err(e) => eprintln!("Publish error: {}", e),
        }
    }
}
