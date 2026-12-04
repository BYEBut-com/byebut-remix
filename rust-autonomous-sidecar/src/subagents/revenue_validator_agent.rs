/**
 * RevenueValidatorAgent - Valida revenue readiness de productos
 */

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct RevenueValidationRequest {
    pub asset_id: String,
    pub billing_endpoints: Vec<String>,
    pub pricing_config: Option<String>,
    pub checkout_implemented: bool,
    pub webhook_implemented: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RevenueValidationResult {
    pub asset_id: String,
    pub revenue_ready: bool,
    pub validation_checks: Vec<ValidationCheck>,
    pub overall_score: u8,
    pub validation_duration_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ValidationCheck {
    pub check_name: String,
    pub passed: bool,
    pub detail: String,
    pub weight: u8,
}

pub struct RevenueValidatorAgent;

impl Default for RevenueValidatorAgent {
    fn default() -> Self {
        Self::new()
    }
}

impl RevenueValidatorAgent {
    pub fn new() -> Self {
        Self
    }

    pub fn validate(&self, req: RevenueValidationRequest) -> RevenueValidationResult {
        let start = std::time::Instant::now();
        let mut checks = Vec::new();
        let mut total_score = 0u8;
        let mut total_weight = 0u8;

        // Check 1: Billing endpoints existen
        let billing_check = ValidationCheck {
            check_name: "Billing endpoints".to_string(),
            passed: !req.billing_endpoints.is_empty(),
            detail: format!("{} endpoints encontrados", req.billing_endpoints.len()),
            weight: 30,
        };
        if billing_check.passed {
            total_score += billing_check.weight;
        }
        total_weight += billing_check.weight;
        checks.push(billing_check);

        // Check 2: Pricing config existe
        let pricing_check = ValidationCheck {
            check_name: "Pricing config".to_string(),
            passed: req.pricing_config.is_some(),
            detail: if req.pricing_config.is_some() { "Configurado".to_string() } else { "No configurado".to_string() },
            weight: 25,
        };
        if pricing_check.passed {
            total_score += pricing_check.weight;
        }
        total_weight += pricing_check.weight;
        checks.push(pricing_check);

        // Check 3: Checkout implementado
        let checkout_check = ValidationCheck {
            check_name: "Checkout implemented".to_string(),
            passed: req.checkout_implemented,
            detail: if req.checkout_implemented { "Implementado".to_string() } else { "No implementado".to_string() },
            weight: 25,
        };
        if checkout_check.passed {
            total_score += checkout_check.weight;
        }
        total_weight += checkout_check.weight;
        checks.push(checkout_check);

        // Check 4: Webhook implementado
        let webhook_check = ValidationCheck {
            check_name: "Webhook implemented".to_string(),
            passed: req.webhook_implemented,
            detail: if req.webhook_implemented { "Implementado".to_string() } else { "No implementado".to_string() },
            weight: 20,
        };
        if webhook_check.passed {
            total_score += webhook_check.weight;
        }
        total_weight += webhook_check.weight;
        checks.push(webhook_check);

        let duration_ms = start.elapsed().as_millis() as u64;
        let overall_score = if total_weight > 0 {
            ((total_score as f64 / total_weight as f64) * 100.0) as u8
        } else {
            0
        };

        let revenue_ready = overall_score >= 70; // 70% para revenue ready

        RevenueValidationResult {
            asset_id: req.asset_id,
            revenue_ready,
            validation_checks: checks,
            overall_score,
            validation_duration_ms: duration_ms,
        }
    }
}

fn auto_detect_repo_revenue_request(asset_id: &str) -> RevenueValidationRequest {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    let routes_dir = root.join("server").join("routes");
    let mut billing_endpoints = Vec::new();
    let mut checkout_implemented = false;
    let mut webhook_implemented = false;
    if let Ok(entries) = std::fs::read_dir(&routes_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
            if name.contains("billing") || name.contains("stripe") || name.contains("payment") {
                billing_endpoints.push(format!("server/routes/{}", name));
                if let Ok(text) = std::fs::read_to_string(&p) {
                    if text.contains("checkout") {
                        checkout_implemented = true;
                    }
                    if text.contains("webhook") {
                        webhook_implemented = true;
                    }
                }
            }
        }
    }
    let pricing_path = root.join("packages").join("pricing");
    let pricing_config = pricing_path
        .exists()
        .then(|| "packages/pricing".to_string());
    RevenueValidationRequest {
        asset_id: asset_id.to_string(),
        billing_endpoints,
        pricing_config,
        checkout_implemented,
        webhook_implemented,
    }
}

#[async_trait]
impl Subagent for RevenueValidatorAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let asset_id = task
            .parameters
            .get("asset_id")
            .and_then(|v| v.as_str())
            .unwrap_or("byebut-platform");
        let billing_endpoints: Vec<String> = task
            .parameters
            .get("billing_endpoints")
            .and_then(|v| v.as_array())
            .map(|a| a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect())
            .unwrap_or_default();

        let req = if billing_endpoints.is_empty()
            && task
                .parameters
                .get("auto_repo")
                .and_then(|v| v.as_bool())
                .unwrap_or(true)
        {
            auto_detect_repo_revenue_request(asset_id)
        } else {
            RevenueValidationRequest {
                asset_id: asset_id.to_string(),
                billing_endpoints,
                pricing_config: task
                    .parameters
                    .get("pricing_config")
                    .and_then(|v| v.as_str())
                    .map(str::to_string),
                checkout_implemented: task
                    .parameters
                    .get("checkout_implemented")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false),
                webhook_implemented: task
                    .parameters
                    .get("webhook_implemented")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false),
            }
        };

        let result = self.validate(req);
        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            serde_json::json!({
                "agent": "RevenueValidatorAgent",
                "asset_id": result.asset_id,
                "revenue_ready": result.revenue_ready,
                "overall_score": result.overall_score,
                "validation_checks": result.validation_checks,
                "validation_duration_ms": result.validation_duration_ms,
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "RevenueValidatorAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "revenue_validation".to_string(),
            "monetization_check".to_string(),
            "billing_readiness".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(RevenueValidatorAgent::new())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_revenue_validation() {
        let agent = RevenueValidatorAgent::new();
        let req = RevenueValidationRequest {
            asset_id: "test-product".to_string(),
            billing_endpoints: vec!["/billing/checkout".to_string()],
            pricing_config: Some("pricing.ts".to_string()),
            checkout_implemented: true,
            webhook_implemented: true,
        };
        let result = agent.validate(req);
        assert_eq!(result.asset_id, "test-product");
        assert!(result.revenue_ready);
        assert!(result.overall_score >= 70);
    }
}
