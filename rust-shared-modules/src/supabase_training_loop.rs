// Training Loop Integration - Entrenamiento extraordinario del sistema
// Se conecta a Supabase y ejecuta feedback loop autónomo

use reqwest::Client;
use serde_json::json;
use std::time::Duration;

pub struct SupabaseTrainingLoop {
    supabase_url: String,
    supabase_key: String,
    http_client: Client,
}

impl SupabaseTrainingLoop {
    pub fn new(url: String, key: String) -> Self {
        Self {
            supabase_url: url,
            supabase_key: key,
            http_client: Client::new(),
        }
    }

    /// Paso 1: Enviar predicción a Supabase para tracking
    pub async fn register_prediction(
        &self,
        prediction_id: &str,
        predictor_name: &str,
        dimension: &str,
        predicted_value: f64,
        confidence: f64,
    ) -> Result<String, String> {
        let url = format!("{}/rest/v1/predictions", self.supabase_url);
        let body = json!({
            "prediction_id": prediction_id,
            "predictor_name": predictor_name,
            "dimension": dimension,
            "predicted_value": predicted_value,
            "confidence": confidence,
            "status": "pending",
            "created_at": chrono::Utc::now().to_rfc3339(),
        });

        match self
            .http_client
            .post(&url)
            .header("apikey", &self.supabase_key)
            .header("Authorization", format!("Bearer {}", self.supabase_key))
            .json(&body)
            .timeout(Duration::from_secs(10))
            .send()
            .await
        {
            Ok(resp) if resp.status().is_success() => Ok(prediction_id.to_string()),
            Ok(resp) => Err(format!(
                "HTTP {}: Failed to register prediction",
                resp.status()
            )),
            Err(e) => Err(format!("Request error: {}", e)),
        }
    }

    /// Paso 2: Enviar feedback (outcome real) para actualizar predicción
    pub async fn send_feedback(
        &self,
        prediction_id: &str,
        real_value: f64,
        measurement_error: Option<f64>,
    ) -> Result<f64, String> {
        self.send_feedback_with_prediction(prediction_id, None, real_value, measurement_error)
            .await
    }

    /// Enviar feedback con valor predicho conocido para cálculo exacto de MAE
    pub async fn send_feedback_with_prediction(
        &self,
        prediction_id: &str,
        predicted_value: Option<f64>,
        real_value: f64,
        measurement_error: Option<f64>,
    ) -> Result<f64, String> {
        let predicted_val = match predicted_value {
            Some(v) => v,
            None => self.get_predicted_value(prediction_id).await?,
        };
        let mae = (predicted_val - real_value).abs();

        let url = format!(
            "{}/rest/v1/predictions?prediction_id=eq.{}",
            self.supabase_url, prediction_id
        );
        let body = json!({
            "status": "validated",
            "actual_value": real_value,
            "measurement_error": measurement_error.unwrap_or(0.0),
            "mae": mae,
            "updated_at": chrono::Utc::now().to_rfc3339(),
        });

        match self
            .http_client
            .patch(&url)
            .header("apikey", &self.supabase_key)
            .header("Authorization", format!("Bearer {}", self.supabase_key))
            .json(&body)
            .timeout(Duration::from_secs(10))
            .send()
            .await
        {
            Ok(resp) if resp.status().is_success() => Ok(mae),
            Ok(resp) => Err(format!("HTTP {}: Failed to send feedback", resp.status())),
            Err(e) => Err(format!("Request error: {}", e)),
        }
    }

    /// Obtener el valor predicho registrado para una predicción
    pub async fn get_predicted_value(&self, prediction_id: &str) -> Result<f64, String> {
        let url = format!(
            "{}/rest/v1/predictions?prediction_id=eq.{}&select=predicted_value",
            self.supabase_url, prediction_id
        );
        let resp = self
            .http_client
            .get(&url)
            .header("apikey", &self.supabase_key)
            .header("Authorization", format!("Bearer {}", self.supabase_key))
            .timeout(Duration::from_secs(5))
            .send()
            .await
            .map_err(|e| e.to_string())?;

        if !resp.status().is_success() {
            return Err(format!("HTTP {}", resp.status()));
        }

        let list: Vec<serde_json::Value> = resp.json().await.map_err(|e| e.to_string())?;
        if let Some(first) = list.first() {
            if let Some(v) = first.get("predicted_value").and_then(|val| val.as_f64()) {
                return Ok(v);
            }
        }
        Err("Predicted value not found in Supabase".to_string())
    }

    /// Paso 3: Obtener métricas de aprendizaje (MAE, calibration, etc)
    pub async fn get_learning_metrics(
        &self,
        predictor_name: &str,
    ) -> Result<serde_json::Value, String> {
        let url = format!(
            "{}/rest/v1/rpc/get_predictor_metrics?predictor_name={}",
            self.supabase_url, predictor_name
        );

        match self
            .http_client
            .get(&url)
            .header("apikey", &self.supabase_key)
            .header("Authorization", format!("Bearer {}", self.supabase_key))
            .timeout(Duration::from_secs(10))
            .send()
            .await
        {
            Ok(resp) if resp.status().is_success() => {
                match resp.json::<serde_json::Value>().await {
                    Ok(metrics) => Ok(metrics),
                    Err(e) => Err(format!("JSON parse error: {}", e)),
                }
            }
            Ok(resp) => Err(format!("HTTP {}: Failed to get metrics", resp.status())),
            Err(e) => Err(format!("Request error: {}", e)),
        }
    }

    /// Paso 4: Ejecutar loop completo de entrenamiento
    pub async fn run_training_iteration(
        &self,
        predictions: Vec<(String, String, String, f64, f64)>, // (id, predictor, dimension, pred_val, confidence)
        outcomes: Vec<(String, f64)>,                         // (prediction_id, actual_value)
    ) -> Result<serde_json::Map<String, serde_json::Value>, String> {
        let _training_report = serde_json::json!({});

        // Registrar todas las predicciones
        for (pred_id, predictor, dim, pred_val, conf) in &predictions {
            match self
                .register_prediction(pred_id, predictor, dim, *pred_val, *conf)
                .await
            {
                Ok(_) => {
                    println!("  ✓ Predicción registrada: {} ({})", pred_id, predictor);
                }
                Err(e) => {
                    println!("  ✗ Error al registrar {}: {}", pred_id, e);
                }
            }
        }

        // Enviar feedback y actualizar
        let mut mae_sum = 0.0;
        let mut mae_count = 0;
        for (pred_id, actual) in &outcomes {
            match self.send_feedback(pred_id, *actual, None).await {
                Ok(mae) => {
                    mae_sum += mae;
                    mae_count += 1;
                    println!("  ✓ Feedback enviado: {} → MAE {:.4}", pred_id, mae);
                }
                Err(e) => {
                    println!("  ✗ Error al enviar feedback {}: {}", pred_id, e);
                }
            }
        }

        // Obtener métricas agregadas
        let avg_mae = if mae_count > 0 {
            mae_sum / mae_count as f64
        } else {
            0.0
        };

        Ok(serde_json::json!({
            "predictions_registered": predictions.len(),
            "outcomes_processed": outcomes.len(),
            "average_mae": avg_mae,
            "training_iterations": 1,
        })
        .as_object()
        .expect("json! literal is always an object")
        .clone())
    }
}
