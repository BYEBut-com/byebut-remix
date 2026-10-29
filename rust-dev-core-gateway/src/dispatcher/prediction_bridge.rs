// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Prediction Bridge

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionQuery {
    pub domain: String,
    pub payload: serde_json::Value,
}

pub struct PredictionBridge;

impl PredictionBridge {
    pub async fn query_prediction_engine(query: &PredictionQuery) -> Option<serde_json::Value> {
        let client = reqwest::Client::new();
        let res = client.post("http://127.0.0.1:8087/api/v1/predictions/analyze")
            .json(&query.payload)
            .send()
            .await
            .ok()?;
        
        res.json::<serde_json::Value>().await.ok()
    }
}
