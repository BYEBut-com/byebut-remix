//! CO2 Tracker - Environmental impact calculations
//!
//! This module handles:
//! - CO2 savings calculations
//! - Carbon credit validation
//! - ESG reporting metrics
//! - Environmental impact tracking
//!
//! # Examples
//!
//! ```rust
//! use byebut_sidecar::modules::co2_tracker::{Co2Tracker, Co2CalculationParams, DeviceType, CarbonCredit, CertificationStandard};
//! use chrono::Utc;
//!
//! let mut tracker = Co2Tracker::new();
//!
//! // Calculate CO2 savings from reduced screen time
//! let params = Co2CalculationParams {
//!     screen_time_hours: 1000.0,
//!     device_type: DeviceType::Smartphone,
//!     energy_efficiency: 0.5, // kWh per hour
//!     carbon_intensity: 0.5,  // kg CO2 per kWh
//! };
//!
//! let savings = tracker.calculate_savings(&params).unwrap();
//! println!("CO2 saved: {:.2} kg", savings.avoided_kg);
//!
//! // Validate a carbon credit
//! let credit = CarbonCredit {
//!     id: "credit1".to_string(),
//!     project_id: "project1".to_string(),
//!     amount_kg: 1000.0,
//!     vintage_year: 2024,
//!     certification: CertificationStandard::Verra,
//!     issued_at: Utc::now(),
//! };
//!
//! let is_valid = tracker.validate_credit(&credit).unwrap();
//! println!("Credit valid: {}", is_valid);
//! ```

use chrono::{DateTime, Utc, Datelike};
use serde::{Deserialize, Serialize};
use crate::error::Result;
use tracing::{info, warn, debug};

/// CO2 calculation parameters
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Co2CalculationParams {
    pub screen_time_hours: f64,
    pub device_type: DeviceType,
    pub energy_efficiency: f64, // kWh per hour
    pub carbon_intensity: f64,  // kg CO2 per kWh
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DeviceType {
    Smartphone,
    Tablet,
    Laptop,
    Desktop,
    SmartTv,
    Server,
}

/// CO2 savings result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Co2Savings {
    pub avoided_kg: f64,
    pub avoided_tons: f64,
    pub equivalent_trees_planted: u32,
    pub equivalent_car_km: u32,
    pub calculation_method: String,
}

/// Carbon credit information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarbonCredit {
    pub id: String,
    pub project_id: String,
    pub amount_kg: f64,
    pub vintage_year: u32,
    pub certification: CertificationStandard,
    pub issued_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CertificationStandard {
    Verra,
    GoldStandard,
    Cdm,
    Custom(String),
}

/// ESG metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EsgMetrics {
    pub total_co2_saved_kg: f64,
    pub total_co2_saved_tons: f64,
    pub active_users: u32,
    pub avg_savings_per_user: f64,
    pub esg_score: f64,
    pub compliance_percentage: f64,
}

/// CO2 tracker engine
pub struct Co2Tracker {
    // In-memory storage for carbon credits (would be database in production)
    credits: Vec<CarbonCredit>,
    // Storage for user savings data
    user_savings: std::collections::HashMap<String, Vec<Co2Savings>>,
}

impl Co2Tracker {
    /// Create a new CO2 tracker instance
    pub fn new() -> Self {
        Self {
            credits: Vec::new(),
            user_savings: std::collections::HashMap::new(),
        }
    }

    /// Add a carbon credit to the registry
    pub fn add_credit(&mut self, credit: CarbonCredit) -> Result<()> {
        info!("Adding carbon credit {} for project {}", credit.id, credit.project_id);
        self.credits.push(credit);
        debug!("Total credits in registry: {}", self.credits.len());
        Ok(())
    }

    /// Record user CO2 savings
    pub fn record_savings(&mut self, user_id: String, savings: Co2Savings) -> Result<()> {
        info!("Recording CO2 savings for user {}: {:.2} kg", user_id, savings.avoided_kg);
        self.user_savings.entry(user_id).or_insert_with(Vec::new).push(savings);
        Ok(())
    }

    /// Calculate CO2 savings from reduced screen time
    pub fn calculate_savings(&self, params: &Co2CalculationParams) -> Result<Co2Savings> {
        let energy_kwh = params.screen_time_hours * params.energy_efficiency;
        let avoided_kg = energy_kwh * params.carbon_intensity;
        let avoided_tons = avoided_kg / 1000.0;
        
        // Equivalent calculations (approximate)
        let equivalent_trees_planted = (avoided_kg / 21.0) as u32; // 1 tree absorbs ~21kg CO2/year
        let equivalent_car_km = (avoided_kg / 0.12) as u32; // 0.12kg CO2 per km

        Ok(Co2Savings {
            avoided_kg,
            avoided_tons,
            equivalent_trees_planted,
            equivalent_car_km,
            calculation_method: "Screen time reduction method v1.0".to_string(),
        })
    }

    /// Validate carbon credit
    pub fn validate_credit(&self, credit: &CarbonCredit) -> Result<bool> {
        debug!("Validating carbon credit {}", credit.id);
        
        // Check certification standard validity
        let is_valid_certification = match &credit.certification {
            CertificationStandard::Verra => true,
            CertificationStandard::GoldStandard => true,
            CertificationStandard::Cdm => true,
            CertificationStandard::Custom(name) => !name.is_empty(),
        };

        if !is_valid_certification {
            warn!("Invalid certification standard for credit {}", credit.id);
        }

        // Validate vintage year (should be reasonable)
        let current_year = Utc::now().year() as u32;
        let is_valid_vintage = credit.vintage_year >= 2000 && credit.vintage_year <= current_year + 1;

        if !is_valid_vintage {
            warn!("Invalid vintage year {} for credit {}", credit.vintage_year, credit.id);
        }

        // Check if amount is positive
        let is_valid_amount = credit.amount_kg > 0.0;

        if !is_valid_amount {
            warn!("Invalid amount {} for credit {}", credit.amount_kg, credit.id);
        }

        // Check if credit is not too old (max 10 years)
        let max_vintage = current_year.saturating_sub(10);
        let is_not_expired = credit.vintage_year >= max_vintage;

        if !is_not_expired {
            warn!("Credit {} is expired (vintage year {})", credit.id, credit.vintage_year);
        }

        let is_valid = is_valid_certification && is_valid_vintage && is_valid_amount && is_not_expired;
        info!("Credit {} validation result: {}", credit.id, is_valid);
        
        Ok(is_valid)
    }

    /// Calculate ESG metrics for organization
    pub fn calculate_esg_metrics(&self, organization_id: &str) -> Result<EsgMetrics> {
        // Calculate total CO2 saved across all users
        let total_co2_saved_kg: f64 = self.user_savings.values()
            .flat_map(|savings| savings.iter())
            .map(|s| s.avoided_kg)
            .sum();

        let total_co2_saved_tons = total_co2_saved_kg / 1000.0;

        // Count active users (users with at least one savings record)
        let active_users = self.user_savings.len() as u32;

        // Calculate average savings per user
        let avg_savings_per_user = if active_users > 0 {
            total_co2_saved_kg / active_users as f64
        } else {
            0.0
        };

        // Calculate ESG score (0-100) based on multiple factors
        let esg_score = self.calculate_esg_score(total_co2_saved_kg, active_users, avg_savings_per_user);

        // Calculate compliance percentage (based on carbon credits)
        let compliance_percentage = self.calculate_compliance_percentage(organization_id);

        Ok(EsgMetrics {
            total_co2_saved_kg,
            total_co2_saved_tons,
            active_users,
            avg_savings_per_user,
            esg_score,
            compliance_percentage,
        })
    }

    /// Generate ESG report
    pub fn generate_report(&self, organization_id: &str, period_start: DateTime<Utc>, period_end: DateTime<Utc>) -> Result<String> {
        let metrics = self.calculate_esg_metrics(organization_id)?;

        let report = format!(
            r#"ESG Report for Organization: {}
Generated: {}
Reporting Period: {} to {}

=== Environmental Impact ===
Total CO2 Saved: {:.2} kg ({:.2} tons)
Equivalent Trees Planted: {}
Equivalent Car KM: {}

=== Social Impact ===
Active Users: {}
Average Savings per User: {:.2} kg

=== Governance ===
ESG Score: {:.1}/100
Compliance Percentage: {:.1}%

=== Carbon Credits ===
Total Credits Registered: {}
Valid Credits: {}

=== Recommendations ===
- Continue promoting digital wellness to increase CO2 savings
- Consider expanding to corporate sustainability programs
- Monitor user engagement to optimize impact
"#,
            organization_id,
            Utc::now().format("%Y-%m-%d %H:%M:%S UTC"),
            period_start.format("%Y-%m-%d"),
            period_end.format("%Y-%m-%d"),
            metrics.total_co2_saved_kg,
            metrics.total_co2_saved_tons,
            (metrics.total_co2_saved_kg / 21.0) as u32, // Equivalent trees
            (metrics.total_co2_saved_kg / 0.12) as u32,    // Equivalent car km
            metrics.active_users,
            metrics.avg_savings_per_user,
            metrics.esg_score,
            metrics.compliance_percentage,
            self.credits.len(),
            self.credits.iter().filter(|c| self.validate_credit(c).unwrap_or(false)).count()
        );

        Ok(report)
    }

    fn calculate_esg_score(&self, total_co2_kg: f64, active_users: u32, avg_savings: f64) -> f64 {
        // Environmental factor (40% weight)
        let environmental_score = (total_co2_kg / 10000.0).min(1.0) * 40.0;

        // Social factor (30% weight) - based on user engagement
        let social_score = if active_users > 0 {
            (active_users as f64 / 1000.0).min(1.0) * 30.0
        } else {
            0.0
        };

        // Impact factor (30% weight) - based on average savings
        let impact_score = (avg_savings / 100.0).min(1.0) * 30.0;

        environmental_score + social_score + impact_score
    }

    fn calculate_compliance_percentage(&self, _organization_id: &str) -> f64 {
        if self.credits.is_empty() {
            return 100.0; // No credits means full compliance by default
        }

        let valid_count = self.credits.iter()
            .filter(|c| self.validate_credit(c).unwrap_or(false))
            .count();

        (valid_count as f64 / self.credits.len() as f64) * 100.0
    }
}

impl Default for Co2Tracker {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Duration;

    #[test]
    fn test_co2_calculation() {
        let tracker = Co2Tracker::new();
        let params = Co2CalculationParams {
            screen_time_hours: 1000.0,
            device_type: DeviceType::Smartphone,
            energy_efficiency: 0.5, // 500Wh per hour (más realista para dispositivos de alto consumo)
            carbon_intensity: 0.5,    // 0.5kg CO2 per kWh
        };
        let result = tracker.calculate_savings(&params).unwrap();
        assert!(result.avoided_kg > 0.0);
        assert!(result.equivalent_trees_planted > 0);
    }

    #[test]
    fn test_credit_validation() {
        let tracker = Co2Tracker::new();
        let credit = CarbonCredit {
            id: "credit1".to_string(),
            project_id: "project1".to_string(),
            amount_kg: 1000.0,
            vintage_year: 2024,
            certification: CertificationStandard::Verra,
            issued_at: Utc::now(),
        };
        assert!(tracker.validate_credit(&credit).is_ok());
    }

    #[test]
    fn test_credit_validation_invalid_amount() {
        let tracker = Co2Tracker::new();
        let credit = CarbonCredit {
            id: "credit1".to_string(),
            project_id: "project1".to_string(),
            amount_kg: -100.0, // Invalid negative amount
            vintage_year: 2024,
            certification: CertificationStandard::Verra,
            issued_at: Utc::now(),
        };
        let result = tracker.validate_credit(&credit).unwrap();
        assert!(!result, "Should reject negative amount");
    }

    #[test]
    fn test_credit_validation_expired() {
        let tracker = Co2Tracker::new();
        let credit = CarbonCredit {
            id: "credit1".to_string(),
            project_id: "project1".to_string(),
            amount_kg: 1000.0,
            vintage_year: 2000, // Too old
            certification: CertificationStandard::Verra,
            issued_at: Utc::now(),
        };
        let result = tracker.validate_credit(&credit).unwrap();
        assert!(!result, "Should reject expired credit");
    }

    #[test]
    fn test_esg_metrics_calculation() {
        let mut tracker = Co2Tracker::new();

        // Add some user savings
        for i in 0..5 {
            let savings = Co2Savings {
                avoided_kg: 100.0 * (i + 1) as f64,
                avoided_tons: 0.1 * (i + 1) as f64,
                equivalent_trees_planted: 5 * (i + 1),
                equivalent_car_km: 800 * (i + 1),
                calculation_method: "test".to_string(),
            };
            tracker.record_savings(format!("user{}", i), savings).unwrap();
        }

        let metrics = tracker.calculate_esg_metrics("org1").unwrap();
        assert!(metrics.total_co2_saved_kg > 0.0);
        assert_eq!(metrics.active_users, 5);
        assert!(metrics.esg_score >= 0.0 && metrics.esg_score <= 100.0);
    }

    #[test]
    fn test_report_generation() {
        let mut tracker = Co2Tracker::new();

        let savings = Co2Savings {
            avoided_kg: 500.0,
            avoided_tons: 0.5,
            equivalent_trees_planted: 25,
            equivalent_car_km: 4000,
            calculation_method: "test".to_string(),
        };
        tracker.record_savings("user1".to_string(), savings).unwrap();

        let credit = CarbonCredit {
            id: "credit1".to_string(),
            project_id: "project1".to_string(),
            amount_kg: 1000.0,
            vintage_year: 2024,
            certification: CertificationStandard::Verra,
            issued_at: Utc::now(),
        };
        tracker.add_credit(credit).unwrap();

        let report = tracker.generate_report("org1", Utc::now() - Duration::days(30), Utc::now()).unwrap();
        assert!(report.contains("ESG Report"));
        assert!(report.contains("Environmental Impact"));
        assert!(report.contains("Social Impact"));
    }
}
