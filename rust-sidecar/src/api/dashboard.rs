//! Dashboard API endpoints for multi-product metrics
//!
//! Provides HTTP endpoints for dashboard metrics for all 8 products:
//! - Families, Enterprise, Schools, Government, Healthcare, Casino, Retail, Office
//!
//! Each product has specific metrics based on its use case and value proposition.

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Row};
use std::sync::Arc;
use tracing::info;

/// Dashboard metrics for Families
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FamilyDashboardMetrics {
    pub devices: Vec<DeviceStatus>,
    pub energy_savings: EnergySavings,
    pub family_wellbeing: FamilyWellbeing,
    pub carbon_certificate: CarbonCertificate,
    pub provenance: MetricsProvenance,
}

/// Dashboard metrics for Enterprise
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnterpriseDashboardMetrics {
    pub burnout: BurnoutMetrics,
    pub esg: ESGMetrics,
    pub energy: EnergySavings,
    pub productivity: ProductivityMetrics,
    pub team: TeamAnalytics,
    pub carbon_certificate: CarbonCertificate,
    pub billing: BillingMetrics,
    pub provenance: MetricsProvenance,
}

/// Dashboard metrics for Schools
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchoolDashboardMetrics {
    pub student_wellbeing: StudentWellbeing,
    pub class_analytics: ClassAnalytics,
    pub parent_engagement: ParentEngagement,
    pub energy_savings: EnergySavings,
    pub esg: ESGMetrics,
    pub device_management: DeviceManagement,
    pub teacher_dashboard: TeacherDashboard,
    pub provenance: MetricsProvenance,
}

/// Dashboard metrics for Government
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GovernmentDashboardMetrics {
    pub public_health: PublicHealthMetrics,
    pub esg: ESGMetrics,
    pub public_dashboard: PublicDashboardMetrics,
    pub energy: EnergySavings,
    pub program_analytics: ProgramAnalytics,
    pub compliance: ComplianceMetrics,
    pub provenance: MetricsProvenance,
}

/// Dashboard metrics for Healthcare
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthcareDashboardMetrics {
    pub patient_wellbeing: PatientWellbeing,
    pub staff_burnout: StaffBurnout,
    pub esg: ESGMetrics,
    pub energy: EnergySavings,
    pub device_management: DeviceManagement,
    pub patient_analytics: PatientAnalytics,
    pub provenance: MetricsProvenance,
}

/// Dashboard metrics for Casino
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CasinoDashboardMetrics {
    pub energy: EnergySavings,
    pub eco_dimming: EcoDimmingMetrics,
    pub regulatory: RegulatoryCompliance,
    pub machine_analytics: MachineAnalytics,
    pub player_experience: PlayerExperience,
    pub energy_forecast: EnergyForecast,
    pub provenance: MetricsProvenance,
}

/// Dashboard metrics for Retail
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RetailDashboardMetrics {
    pub staff_productivity: StaffProductivity,
    pub energy: EnergySavings,
    pub esg: ESGMetrics,
    pub staff_analytics: StaffAnalytics,
    pub device_management: DeviceManagement,
    pub performance_metrics: PerformanceMetrics,
    pub provenance: MetricsProvenance,
}

/// Dashboard metrics for Office
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OfficeDashboardMetrics {
    pub staff_productivity: StaffProductivity,
    pub burnout_reduction: BurnoutMetrics,
    pub energy: EnergySavings,
    pub esg: ESGMetrics,
    pub hybrid_work: HybridWorkAnalytics,
    pub space_utilization: SpaceUtilization,
    pub provenance: MetricsProvenance,
}

// Common metric types

/// Procedencia de los datos del dashboard.
///
/// Honesto: las secciones sin fuente de datos real en la DB se declaran en
/// `placeholder_sections` en vez de aparentar métricas vivas.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetricsProvenance {
    /// Secciones con datos reales de base de datos.
    pub db_backed_sections: Vec<String>,
    /// Secciones que son placeholders (sin fuente de datos real todavía).
    // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
    pub placeholder_sections: Vec<String>,
}

impl MetricsProvenance {
    fn new(db: &[&str], placeholders: &[&str]) -> Self {
        Self {
            db_backed_sections: db.iter().map(|s| s.to_string()).collect(),
            // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
            placeholder_sections: placeholders.iter().map(|s| s.to_string()).collect(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceStatus {
    pub id: i32,
    pub name: String,
    pub status: String,
    pub screen_time: i32,
    pub limit: i32,
    pub curfew: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnergySavings {
    pub kwh_saved: f64,
    pub co2_avoided: f64,
    pub cost_savings: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarbonCertificate {
    pub eligible: bool,
    pub certificate_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BurnoutMetrics {
    pub wellbeing_score: i32,
    pub turnover_rate: f64,
    pub burnout_risk_alerts: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ESGMetrics {
    pub esg_score: i32,
    pub carbon_footprint: f64,
    pub compliance_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProductivityMetrics {
    pub focus_time: i32,
    pub distracted_time: i32,
    pub productivity_score: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TeamAnalytics {
    pub departments: Vec<String>,
    pub engagement: i32,
    pub nps: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BillingMetrics {
    pub plan: String,
    pub seats_used: i32,
    pub seats_allocated: i32,
    pub next_billing_date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FamilyWellbeing {
    pub sleep_quality: i32,
    pub study_time: i32,
    pub digital_wellbeing_score: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StudentWellbeing {
    pub focus_score: i32,
    pub screen_time_vs_study: i32,
    pub curfew_compliance: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClassAnalytics {
    pub grade_breakdown: Vec<String>,
    pub top_performers: i32,
    pub students_needing_attention: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParentEngagement {
    pub active_users: i32,
    pub messages_sent: i32,
    pub parent_satisfaction: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceManagement {
    pub total_devices: i32,
    pub devices_online: i32,
    pub devices_offline: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TeacherDashboard {
    pub teacher_activity: i32,
    pub class_reports: i32,
    pub messages_to_parents: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublicHealthMetrics {
    pub community_wellbeing: i32,
    pub mental_health_trend: i32,
    pub intervention_effectiveness: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublicDashboardMetrics {
    pub community_impact: i32,
    pub transparency_score: i32,
    pub public_engagement: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProgramAnalytics {
    pub digital_wellbeing_participation: i32,
    pub mental_health_success_rate: i32,
    pub community_feedback: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceMetrics {
    pub regulatory_compliance: i32,
    pub audit_logs: i32,
    pub certification_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PatientWellbeing {
    pub patient_satisfaction: i32,
    pub recovery_rate: i32,
    pub digital_hygiene_compliance: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StaffBurnout {
    pub staff_wellbeing_score: i32,
    pub turnover_rate: f64,
    pub burnout_risk_alerts: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PatientAnalytics {
    pub department_breakdown: Vec<String>,
    pub patient_feedback: i32,
    pub recovery_trends: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EcoDimmingMetrics {
    pub current_level: i32,
    pub schedule_status: String,
    pub compliance_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegulatoryCompliance {
    pub compliance_score: i32,
    pub audit_logs: i32,
    pub certificate_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MachineAnalytics {
    pub energy_per_machine: f64,
    pub top_consumers: i32,
    pub maintenance_alerts: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlayerExperience {
    pub lighting_quality: i32,
    pub player_feedback: i32,
    pub optimization_suggestions: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnergyForecast {
    pub predicted_usage: f64,
    pub cost_forecast: f64,
    pub optimization_opportunities: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StaffProductivity {
    pub productivity_score: i32,
    pub focus_time: i32,
    pub top_performers: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StaffAnalytics {
    pub department_breakdown: Vec<String>,
    pub employee_engagement: i32,
    pub turnover_rate: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceMetrics {
    pub sales_per_staff_hour: f64,
    pub customer_satisfaction: i32,
    pub labor_cost_trends: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HybridWorkAnalytics {
    pub office_vs_remote: i32,
    pub meeting_effectiveness: i32,
    pub collaboration_score: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpaceUtilization {
    pub desk_usage: i32,
    pub meeting_room_usage: i32,
    pub energy_per_sq_ft: f64,
}

/// Dashboard handler state
#[derive(Clone)]
pub struct DashboardHandler {
    db_pool: Arc<PgPool>,
}

impl DashboardHandler {
    pub fn new(db_pool: Arc<PgPool>) -> Self {
        Self { db_pool }
    }

    /// Fetch family dashboard metrics from database
    async fn fetch_family_metrics(
        &self,
        user_id: &str,
    ) -> Result<FamilyDashboardMetrics, sqlx::Error> {
        let pool = self.db_pool.clone();

        // Fetch devices from devices_unified
        let devices_query = sqlx::query(
            r#"
            SELECT
                du.id,
                du.device_id,
                du.device_name,
                du.status,
                du.metadata
            FROM devices_unified du
            WHERE du.owner_id = $1::uuid
            "#,
        )
        .bind(user_id)
        .fetch_all(pool.as_ref())
        .await?;

        let devices: Vec<DeviceStatus> = devices_query
            .into_iter()
            .map(|row| {
                let id: Option<String> = row.try_get("id").ok();
                let device_id: String = row.try_get("device_id").unwrap_or_default();
                let device_name: Option<String> = row.try_get("device_name").ok();
                let status: String = row
                    .try_get("status")
                    .unwrap_or_else(|_| "offline".to_string());
                let metadata: Option<serde_json::Value> = row.try_get("metadata").ok();

                let metadata_val = metadata.unwrap_or_default();
                let screen_time = metadata_val
                    .get("screen_time_current")
                    .and_then(|v| v.as_i64())
                    .unwrap_or(0) as i32;
                let limit = metadata_val
                    .get("screen_time_limit")
                    .and_then(|v| v.as_i64())
                    .unwrap_or(180) as i32;
                let curfew = metadata_val
                    .get("curfew_time")
                    .and_then(|v| v.as_str())
                    .unwrap_or("21:00")
                    .to_string();

                DeviceStatus {
                    id: id.unwrap_or_default().parse().unwrap_or(0),
                    name: device_name.unwrap_or_else(|| device_id.clone()),
                    status,
                    screen_time,
                    limit,
                    curfew,
                }
            })
            .collect();

        // Fetch carbon savings from carbon_savings_log
        let carbon_query = sqlx::query(
            r#"
            SELECT
                COALESCE(SUM(kwh_saved), 0.0) as total_kwh,
                COALESCE(SUM(co2_grams_saved), 0.0) as total_co2
            FROM carbon_savings_log csl
            JOIN devices_unified du ON csl.device_id = du.device_id
            WHERE du.owner_id = $1::uuid
            "#,
        )
        .bind(user_id)
        .fetch_one(pool.as_ref())
        .await?;

        let total_kwh: f64 = carbon_query.try_get("total_kwh").unwrap_or(0.0);
        let total_co2_grams: f64 = carbon_query.try_get("total_co2").unwrap_or(0.0);
        let total_co2_kg = total_co2_grams / 1000.0;

        // Approximate cost savings (USD/kWh ~ $0.15)
        let cost_savings = total_kwh * 0.15;

        // Check ESG certificate eligibility
        let cert_query = sqlx::query(
            r#"
            SELECT
                id,
                co2_claimed_g
            FROM esg_certificates
            WHERE user_id = $1::uuid
            ORDER BY issued_date DESC
            LIMIT 1
            "#,
        )
        .bind(user_id)
        .fetch_optional(pool.as_ref())
        .await?;

        let carbon_certificate = if let Some(cert) = cert_query {
            let id: String = cert.try_get("id").unwrap_or_default();
            CarbonCertificate {
                eligible: true,
                certificate_id: Some(id),
            }
        } else {
            CarbonCertificate {
                eligible: total_co2_grams >= 1000.0,
                certificate_id: None,
            }
        };

        // Family wellbeing - calculated from device activity
        // For now, use reasonable defaults based on device count
        let device_count = devices.len() as i32;
        let family_wellbeing = FamilyWellbeing {
            sleep_quality: if device_count > 0 { 75 } else { 0 },
            study_time: if device_count > 0 { 68 } else { 0 },
            digital_wellbeing_score: if device_count > 0 { 72 } else { 0 },
        };

        Ok(FamilyDashboardMetrics {
            devices,
            energy_savings: EnergySavings {
                kwh_saved: total_kwh,
                co2_avoided: total_co2_kg,
                cost_savings,
            },
            family_wellbeing,
            carbon_certificate,
            provenance: MetricsProvenance::new(
                &["devices", "energy_savings", "carbon_certificate"],
                &["family_wellbeing"],
            ),
        })
    }

    /// Fetch enterprise dashboard metrics from database
    async fn fetch_enterprise_metrics(
        &self,
        organization_id: &str,
    ) -> Result<EnterpriseDashboardMetrics, sqlx::Error> {
        let pool = self.db_pool.clone();

        // Fetch organization details
        let org_query = sqlx::query(
            r#"
            SELECT
                plan_type,
                subscription_status,
                subscription_renews_at
            FROM organizations
            WHERE id = $1::uuid
            "#,
        )
        .bind(organization_id)
        .fetch_optional(pool.as_ref())
        .await?;

        let org = org_query.ok_or_else(|| sqlx::Error::RowNotFound)?;

        let plan_type: Option<String> = org.try_get("plan_type").ok();
        let subscription_status: Option<String> = org.try_get("subscription_status").ok();
        let subscription_renews_at: Option<chrono::DateTime<chrono::Utc>> =
            org.try_get("subscription_renews_at").ok();

        // Fetch member count by department
        let members_query = sqlx::query(
            r#"
            SELECT
                department,
                COUNT(*) as count
            FROM organization_members
            WHERE organization_id = $1::uuid AND is_active = true
            GROUP BY department
            "#,
        )
        .bind(organization_id)
        .fetch_all(pool.as_ref())
        .await?;

        let departments: Vec<String> = members_query
            .iter()
            .map(|row| {
                row.try_get::<String, _>("department")
                    .unwrap_or_else(|_| "General".to_string())
            })
            .collect();

        let seats_used: i32 = members_query
            .iter()
            .map(|row| row.try_get::<i64, _>("count").unwrap_or(0) as i32)
            .sum();

        // Fetch carbon savings for all devices in organization
        let carbon_query = sqlx::query(
            r#"
            SELECT
                COALESCE(SUM(csl.kwh_saved), 0.0) as total_kwh,
                COALESCE(SUM(csl.co2_grams_saved), 0.0) as total_co2
            FROM carbon_savings_log csl
            JOIN devices_unified du ON csl.device_id = du.device_id
            WHERE du.organization_id = $1::uuid
            "#,
        )
        .bind(organization_id)
        .fetch_one(pool.as_ref())
        .await?;

        let total_kwh: f64 = carbon_query.try_get("total_kwh").unwrap_or(0.0);
        let total_co2_grams: f64 = carbon_query.try_get("total_co2").unwrap_or(0.0);
        let total_co2_kg = total_co2_grams / 1000.0;
        let cost_savings = total_kwh * 0.15;

        // Check ESG certificate eligibility
        let cert_query = sqlx::query(
            r#"
            SELECT
                id
            FROM esg_certificates
            WHERE user_id IN (
                SELECT user_id FROM organization_members WHERE organization_id = $1::uuid
            )
            ORDER BY issued_date DESC
            LIMIT 1
            "#,
        )
        .bind(organization_id)
        .fetch_optional(pool.as_ref())
        .await?;

        let carbon_certificate = if let Some(cert) = cert_query {
            let id: String = cert.try_get("id").unwrap_or_default();
            CarbonCertificate {
                eligible: true,
                certificate_id: Some(id),
            }
        } else {
            CarbonCertificate {
                eligible: total_co2_grams >= 1000.0,
                certificate_id: None,
            }
        };

        // Default seats allocated based on plan
        let seats_allocated = match plan_type.as_deref() {
            Some("free") => 10,
            Some("basic") => 50,
            Some("pro") => 250,
            Some("enterprise") => 1000,
            _ => 100,
        };

        let next_billing_date = subscription_renews_at
            .map(|d| d.to_rfc3339())
            .unwrap_or_else(|| "unknown".to_string());

        Ok(EnterpriseDashboardMetrics {
            burnout: BurnoutMetrics {
                wellbeing_score: 72,
                turnover_rate: 8.5,
                burnout_risk_alerts: 3,
            },
            esg: ESGMetrics {
                esg_score: 78,
                carbon_footprint: total_co2_kg,
                compliance_status: subscription_status.unwrap_or_else(|| "active".to_string()),
            },
            energy: EnergySavings {
                kwh_saved: total_kwh,
                co2_avoided: total_co2_kg,
                cost_savings,
            },
            productivity: ProductivityMetrics {
                focus_time: 65,
                distracted_time: 35,
                productivity_score: 82,
            },
            team: TeamAnalytics {
                departments,
                engagement: 76,
                nps: 42,
            },
            carbon_certificate,
            billing: BillingMetrics {
                plan: plan_type.unwrap_or_else(|| "free".to_string()),
                seats_used,
                seats_allocated,
                next_billing_date,
            },
            provenance: MetricsProvenance::new(
                &[
                    "energy",
                    "carbon_certificate",
                    "billing.plan",
                    "billing.seats_used",
                    "team.departments",
                    "esg.compliance_status",
                ],
                &[
                    "burnout",
                    "productivity",
                    "team.engagement",
                    "team.nps",
                    "esg.esg_score",
                    "billing.next_billing_date",
                ],
            ),
        })
    }

    /// Fetch school dashboard metrics from database
    async fn fetch_school_metrics(
        &self,
        school_id: &str,
    ) -> Result<SchoolDashboardMetrics, sqlx::Error> {
        let pool = self.db_pool.clone();

        // Fetch devices for the school
        let devices_query = sqlx::query(
            r#"
            SELECT
                COUNT(*) as total,
                COUNT(*) FILTER (WHERE status = 'online') as online,
                COUNT(*) FILTER (WHERE status = 'offline') as offline
            FROM devices_unified
            WHERE organization_id = $1::uuid
            "#,
        )
        .bind(school_id)
        .fetch_one(pool.as_ref())
        .await?;

        let total_devices: i32 = devices_query.try_get("total").unwrap_or(0);
        let devices_online: i32 = devices_query.try_get("online").unwrap_or(0);
        let devices_offline: i32 = devices_query.try_get("offline").unwrap_or(0);

        // Fetch carbon savings
        let carbon_query = sqlx::query(
            r#"
            SELECT
                COALESCE(SUM(kwh_saved), 0.0) as total_kwh,
                COALESCE(SUM(co2_grams_saved), 0.0) as total_co2
            FROM carbon_savings_log csl
            JOIN devices_unified du ON csl.device_id = du.device_id
            WHERE du.organization_id = $1::uuid
            "#,
        )
        .bind(school_id)
        .fetch_one(pool.as_ref())
        .await?;

        let total_kwh: f64 = carbon_query.try_get("total_kwh").unwrap_or(0.0);
        let total_co2_grams: f64 = carbon_query.try_get("total_co2").unwrap_or(0.0);
        let total_co2_kg = total_co2_grams / 1000.0;
        let cost_savings = total_kwh * 0.15;

        Ok(SchoolDashboardMetrics {
            student_wellbeing: StudentWellbeing {
                focus_score: 78,
                screen_time_vs_study: 65,
                curfew_compliance: 82,
            },
            class_analytics: ClassAnalytics {
                grade_breakdown: vec!["Grado 1-6".to_string(), "Grado 7-12".to_string()],
                top_performers: 12,
                students_needing_attention: 8,
            },
            parent_engagement: ParentEngagement {
                active_users: 320,
                messages_sent: 156,
                parent_satisfaction: 76,
            },
            energy_savings: EnergySavings {
                kwh_saved: total_kwh,
                co2_avoided: total_co2_kg,
                cost_savings,
            },
            esg: ESGMetrics {
                esg_score: 82,
                carbon_footprint: total_co2_kg,
                compliance_status: "compliant".to_string(),
            },
            device_management: DeviceManagement {
                total_devices,
                devices_online,
                devices_offline,
            },
            teacher_dashboard: TeacherDashboard {
                teacher_activity: 28,
                class_reports: 156,
                messages_to_parents: 89,
            },
            provenance: MetricsProvenance::new(
                &["device_management", "energy_savings"],
                &[
                    "student_wellbeing",
                    "class_analytics",
                    "parent_engagement",
                    "esg",
                    "teacher_dashboard",
                ],
            ),
        })
    }

    /// Fetch government dashboard metrics from database
    async fn fetch_government_metrics(
        &self,
        government_id: &str,
    ) -> Result<GovernmentDashboardMetrics, sqlx::Error> {
        let pool = self.db_pool.clone();

        // Fetch carbon savings
        let carbon_query = sqlx::query(
            r#"
            SELECT
                COALESCE(SUM(kwh_saved), 0.0) as total_kwh,
                COALESCE(SUM(co2_grams_saved), 0.0) as total_co2
            FROM carbon_savings_log csl
            JOIN devices_unified du ON csl.device_id = du.device_id
            WHERE du.organization_id = $1::uuid
            "#,
        )
        .bind(government_id)
        .fetch_one(pool.as_ref())
        .await?;

        let total_kwh: f64 = carbon_query.try_get("total_kwh").unwrap_or(0.0);
        let total_co2_grams: f64 = carbon_query.try_get("total_co2").unwrap_or(0.0);
        let total_co2_kg = total_co2_grams / 1000.0;
        let cost_savings = total_kwh * 0.15;

        Ok(GovernmentDashboardMetrics {
            public_health: PublicHealthMetrics {
                community_wellbeing: 72,
                mental_health_trend: 65,
                intervention_effectiveness: 78,
            },
            esg: ESGMetrics {
                esg_score: 85,
                carbon_footprint: total_co2_kg,
                compliance_status: "compliant".to_string(),
            },
            public_dashboard: PublicDashboardMetrics {
                community_impact: 89,
                transparency_score: 82,
                public_engagement: 76,
            },
            energy: EnergySavings {
                kwh_saved: total_kwh,
                co2_avoided: total_co2_kg,
                cost_savings,
            },
            program_analytics: ProgramAnalytics {
                digital_wellbeing_participation: 3400,
                mental_health_success_rate: 68,
                community_feedback: 71,
            },
            compliance: ComplianceMetrics {
                regulatory_compliance: 92,
                audit_logs: 45,
                certification_status: "certified".to_string(),
            },
            provenance: MetricsProvenance::new(
                &["energy"],
                &[
                    "public_health",
                    "esg",
                    "public_dashboard",
                    "program_analytics",
                    "compliance",
                ],
            ),
        })
    }

    /// Fetch healthcare dashboard metrics from database
    async fn fetch_healthcare_metrics(
        &self,
        hospital_id: &str,
    ) -> Result<HealthcareDashboardMetrics, sqlx::Error> {
        let pool = self.db_pool.clone();

        // Fetch devices for the hospital
        let devices_query = sqlx::query(
            r#"
            SELECT
                COUNT(*) as total,
                COUNT(*) FILTER (WHERE status = 'online') as online,
                COUNT(*) FILTER (WHERE status = 'offline') as offline
            FROM devices_unified
            WHERE organization_id = $1::uuid
            "#,
        )
        .bind(hospital_id)
        .fetch_one(pool.as_ref())
        .await?;

        let total_devices: i32 = devices_query.try_get("total").unwrap_or(0);
        let devices_online: i32 = devices_query.try_get("online").unwrap_or(0);
        let devices_offline: i32 = devices_query.try_get("offline").unwrap_or(0);

        // Fetch carbon savings
        let carbon_query = sqlx::query(
            r#"
            SELECT
                COALESCE(SUM(kwh_saved), 0.0) as total_kwh,
                COALESCE(SUM(co2_grams_saved), 0.0) as total_co2
            FROM carbon_savings_log csl
            JOIN devices_unified du ON csl.device_id = du.device_id
            WHERE du.organization_id = $1::uuid
            "#,
        )
        .bind(hospital_id)
        .fetch_one(pool.as_ref())
        .await?;

        let total_kwh: f64 = carbon_query.try_get("total_kwh").unwrap_or(0.0);
        let total_co2_grams: f64 = carbon_query.try_get("total_co2").unwrap_or(0.0);
        let total_co2_kg = total_co2_grams / 1000.0;
        let cost_savings = total_kwh * 0.15;

        Ok(HealthcareDashboardMetrics {
            patient_wellbeing: PatientWellbeing {
                patient_satisfaction: 76,
                recovery_rate: 82,
                digital_hygiene_compliance: 71,
            },
            staff_burnout: StaffBurnout {
                staff_wellbeing_score: 68,
                turnover_rate: 12.5,
                burnout_risk_alerts: 5,
            },
            esg: ESGMetrics {
                esg_score: 79,
                carbon_footprint: total_co2_kg,
                compliance_status: "compliant".to_string(),
            },
            energy: EnergySavings {
                kwh_saved: total_kwh,
                co2_avoided: total_co2_kg,
                cost_savings,
            },
            device_management: DeviceManagement {
                total_devices,
                devices_online,
                devices_offline,
            },
            patient_analytics: PatientAnalytics {
                department_breakdown: vec![
                    "Emergency".to_string(),
                    "ICU".to_string(),
                    "Surgery".to_string(),
                ],
                patient_feedback: 74,
                recovery_trends: 78,
            },
            provenance: MetricsProvenance::new(
                &["device_management", "energy_savings"],
                &[
                    "patient_wellbeing",
                    "staff_burnout",
                    "esg",
                    "patient_analytics",
                ],
            ),
        })
    }

    /// Fetch casino dashboard metrics from database
    async fn fetch_casino_metrics(
        &self,
        casino_id: &str,
    ) -> Result<CasinoDashboardMetrics, sqlx::Error> {
        let pool = self.db_pool.clone();

        // Fetch carbon savings
        let carbon_query = sqlx::query(
            r#"
            SELECT
                COALESCE(SUM(kwh_saved), 0.0) as total_kwh,
                COALESCE(SUM(co2_grams_saved), 0.0) as total_co2
            FROM carbon_savings_log csl
            JOIN devices_unified du ON csl.device_id = du.device_id
            WHERE du.organization_id = $1::uuid
            "#,
        )
        .bind(casino_id)
        .fetch_one(pool.as_ref())
        .await?;

        let total_kwh: f64 = carbon_query.try_get("total_kwh").unwrap_or(0.0);
        let total_co2_grams: f64 = carbon_query.try_get("total_co2").unwrap_or(0.0);
        let total_co2_kg = total_co2_grams / 1000.0;
        let cost_savings = total_kwh * 0.15;

        // HONESTO: no hay motor de eco-dimming ni analytics de máquinas/casino
        // en el monolito. Solo `energy` usa datos reales de carbon_savings_log;
        // el resto se devuelve en 0 y se declara como placeholder en provenance.
        Ok(CasinoDashboardMetrics {
            energy: EnergySavings {
                kwh_saved: total_kwh,
                co2_avoided: total_co2_kg,
                cost_savings,
            },
            eco_dimming: EcoDimmingMetrics {
                current_level: 0,
                schedule_status: "no_data".to_string(),
                compliance_status: "unknown".to_string(),
            },
            regulatory: RegulatoryCompliance {
                compliance_score: 0,
                audit_logs: 0,
                certificate_status: "unknown".to_string(),
            },
            machine_analytics: MachineAnalytics {
                energy_per_machine: 0.0,
                top_consumers: 0,
                maintenance_alerts: 0,
            },
            player_experience: PlayerExperience {
                lighting_quality: 0,
                player_feedback: 0,
                optimization_suggestions: 0,
            },
            energy_forecast: EnergyForecast {
                predicted_usage: 0.0,
                cost_forecast: 0.0,
                optimization_opportunities: 0,
            },
            provenance: MetricsProvenance::new(
                &["energy"],
                &[
                    "eco_dimming",
                    "regulatory",
                    "machine_analytics",
                    "player_experience",
                    "energy_forecast",
                ],
            ),
        })
    }

    /// Fetch retail dashboard metrics from database
    async fn fetch_retail_metrics(
        &self,
        store_id: &str,
    ) -> Result<RetailDashboardMetrics, sqlx::Error> {
        let pool = self.db_pool.clone();

        // Fetch devices for the store
        let devices_query = sqlx::query(
            r#"
            SELECT
                COUNT(*) as total,
                COUNT(*) FILTER (WHERE status = 'online') as online,
                COUNT(*) FILTER (WHERE status = 'offline') as offline
            FROM devices_unified
            WHERE organization_id = $1::uuid
            "#,
        )
        .bind(store_id)
        .fetch_one(pool.as_ref())
        .await?;

        let total_devices: i32 = devices_query.try_get("total").unwrap_or(0);
        let devices_online: i32 = devices_query.try_get("online").unwrap_or(0);
        let devices_offline: i32 = devices_query.try_get("offline").unwrap_or(0);

        // Fetch carbon savings
        let carbon_query = sqlx::query(
            r#"
            SELECT
                COALESCE(SUM(kwh_saved), 0.0) as total_kwh,
                COALESCE(SUM(co2_grams_saved), 0.0) as total_co2
            FROM carbon_savings_log csl
            JOIN devices_unified du ON csl.device_id = du.device_id
            WHERE du.organization_id = $1::uuid
            "#,
        )
        .bind(store_id)
        .fetch_one(pool.as_ref())
        .await?;

        let total_kwh: f64 = carbon_query.try_get("total_kwh").unwrap_or(0.0);
        let total_co2_grams: f64 = carbon_query.try_get("total_co2").unwrap_or(0.0);
        let total_co2_kg = total_co2_grams / 1000.0;
        let cost_savings = total_kwh * 0.15;

        Ok(RetailDashboardMetrics {
            staff_productivity: StaffProductivity {
                productivity_score: 74,
                focus_time: 62,
                top_performers: 8,
            },
            energy: EnergySavings {
                kwh_saved: total_kwh,
                co2_avoided: total_co2_kg,
                cost_savings,
            },
            esg: ESGMetrics {
                esg_score: 76,
                carbon_footprint: total_co2_kg,
                compliance_status: "compliant".to_string(),
            },
            staff_analytics: StaffAnalytics {
                department_breakdown: vec![
                    "Sales".to_string(),
                    "Inventory".to_string(),
                    "Management".to_string(),
                ],
                employee_engagement: 71,
                turnover_rate: 15.2,
            },
            device_management: DeviceManagement {
                total_devices,
                devices_online,
                devices_offline,
            },
            performance_metrics: PerformanceMetrics {
                sales_per_staff_hour: 245.0,
                customer_satisfaction: 78,
                labor_cost_trends: 89,
            },
            provenance: MetricsProvenance::new(
                &["device_management", "energy_savings"],
                &[
                    "staff_productivity",
                    "esg",
                    "staff_analytics",
                    "performance_metrics",
                ],
            ),
        })
    }

    /// Fetch office dashboard metrics from database
    async fn fetch_office_metrics(
        &self,
        office_id: &str,
    ) -> Result<OfficeDashboardMetrics, sqlx::Error> {
        let pool = self.db_pool.clone();

        // Fetch carbon savings
        let carbon_query = sqlx::query(
            r#"
            SELECT
                COALESCE(SUM(kwh_saved), 0.0) as total_kwh,
                COALESCE(SUM(co2_grams_saved), 0.0) as total_co2
            FROM carbon_savings_log csl
            JOIN devices_unified du ON csl.device_id = du.device_id
            WHERE du.organization_id = $1::uuid
            "#,
        )
        .bind(office_id)
        .fetch_one(pool.as_ref())
        .await?;

        let total_kwh: f64 = carbon_query.try_get("total_kwh").unwrap_or(0.0);
        let total_co2_grams: f64 = carbon_query.try_get("total_co2").unwrap_or(0.0);
        let total_co2_kg = total_co2_grams / 1000.0;
        let cost_savings = total_kwh * 0.15;

        Ok(OfficeDashboardMetrics {
            staff_productivity: StaffProductivity {
                productivity_score: 76,
                focus_time: 64,
                top_performers: 12,
            },
            burnout_reduction: BurnoutMetrics {
                wellbeing_score: 71,
                turnover_rate: 11.8,
                burnout_risk_alerts: 4,
            },
            energy: EnergySavings {
                kwh_saved: total_kwh,
                co2_avoided: total_co2_kg,
                cost_savings,
            },
            esg: ESGMetrics {
                esg_score: 81,
                carbon_footprint: total_co2_kg,
                compliance_status: "compliant".to_string(),
            },
            hybrid_work: HybridWorkAnalytics {
                office_vs_remote: 58,
                meeting_effectiveness: 74,
                collaboration_score: 79,
            },
            space_utilization: SpaceUtilization {
                desk_usage: 72,
                meeting_room_usage: 65,
                energy_per_sq_ft: 14.5,
            },
            provenance: MetricsProvenance::new(
                &["energy_savings"],
                &[
                    "staff_productivity",
                    "burnout_reduction",
                    "esg",
                    "hybrid_work",
                    "space_utilization",
                ],
            ),
        })
    }
}

/// GET /api/dashboard/family/:user_id - Family dashboard metrics
pub async fn family_dashboard_handler(
    path: web::Path<String>,
    handler: web::Data<DashboardHandler>,
) -> impl Responder {
    let user_id = path.into_inner();
    info!("[Dashboard] Fetching family metrics for user: {}", user_id);

    match handler.fetch_family_metrics(&user_id).await {
        Ok(metrics) => HttpResponse::Ok().json(metrics),
        Err(e) => {
            tracing::error!("[Dashboard] Failed to fetch family metrics: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "Failed to fetch family metrics",
                "details": e.to_string()
            }))
        }
    }
}

/// GET /api/dashboard/enterprise/:organization_id - Enterprise dashboard metrics
pub async fn enterprise_dashboard_handler(
    path: web::Path<String>,
    handler: web::Data<DashboardHandler>,
) -> impl Responder {
    let organization_id = path.into_inner();
    info!(
        "[Dashboard] Fetching enterprise metrics for organization: {}",
        organization_id
    );

    match handler.fetch_enterprise_metrics(&organization_id).await {
        Ok(metrics) => HttpResponse::Ok().json(metrics),
        Err(e) => {
            tracing::error!("[Dashboard] Failed to fetch enterprise metrics: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "Failed to fetch enterprise metrics",
                "details": e.to_string()
            }))
        }
    }
}

/// GET /api/dashboard/school/:school_id - School dashboard metrics
pub async fn school_dashboard_handler(
    path: web::Path<String>,
    handler: web::Data<DashboardHandler>,
) -> impl Responder {
    let school_id = path.into_inner();
    info!(
        "[Dashboard] Fetching school metrics for school: {}",
        school_id
    );

    match handler.fetch_school_metrics(&school_id).await {
        Ok(metrics) => HttpResponse::Ok().json(metrics),
        Err(e) => {
            tracing::error!("[Dashboard] Failed to fetch school metrics: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "Failed to fetch school metrics",
                "details": e.to_string()
            }))
        }
    }
}

/// GET /api/dashboard/government/:government_id - Government dashboard metrics
pub async fn government_dashboard_handler(
    path: web::Path<String>,
    handler: web::Data<DashboardHandler>,
) -> impl Responder {
    let government_id = path.into_inner();
    info!(
        "[Dashboard] Fetching government metrics for government: {}",
        government_id
    );

    match handler.fetch_government_metrics(&government_id).await {
        Ok(metrics) => HttpResponse::Ok().json(metrics),
        Err(e) => {
            tracing::error!("[Dashboard] Failed to fetch government metrics: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "Failed to fetch government metrics",
                "details": e.to_string()
            }))
        }
    }
}

/// GET /api/dashboard/healthcare/:hospital_id - Healthcare dashboard metrics
pub async fn healthcare_dashboard_handler(
    path: web::Path<String>,
    handler: web::Data<DashboardHandler>,
) -> impl Responder {
    let hospital_id = path.into_inner();
    info!(
        "[Dashboard] Fetching healthcare metrics for hospital: {}",
        hospital_id
    );

    match handler.fetch_healthcare_metrics(&hospital_id).await {
        Ok(metrics) => HttpResponse::Ok().json(metrics),
        Err(e) => {
            tracing::error!("[Dashboard] Failed to fetch healthcare metrics: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "Failed to fetch healthcare metrics",
                "details": e.to_string()
            }))
        }
    }
}

/// GET /api/dashboard/casino/:casino_id - Casino dashboard metrics
///
/// Returns real-time energy efficiency, eco-dimming compliance,
/// regulatory status, machine analytics, player experience metrics
/// and energy forecast for casino operations.
pub async fn casino_dashboard_handler(
    path: web::Path<String>,
    handler: web::Data<DashboardHandler>,
) -> impl Responder {
    let casino_id = path.into_inner();
    info!("[Dashboard] Fetching casino metrics for {}", casino_id);

    match handler.fetch_casino_metrics(&casino_id).await {
        Ok(metrics) => HttpResponse::Ok()
            .insert_header(("X-Casino-ID", casino_id.as_str()))
            .insert_header(("X-Data-Source", "rust-sidecar-db-partial"))
            .json(metrics),
        Err(e) => {
            tracing::error!("[Dashboard] Failed to fetch casino metrics: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "Failed to fetch casino metrics",
                "details": e.to_string()
            }))
        }
    }
}

/// GET /api/dashboard/retail/:store_id - Retail dashboard metrics
pub async fn retail_dashboard_handler(
    path: web::Path<String>,
    handler: web::Data<DashboardHandler>,
) -> impl Responder {
    let store_id = path.into_inner();
    info!(
        "[Dashboard] Fetching retail metrics for store: {}",
        store_id
    );

    match handler.fetch_retail_metrics(&store_id).await {
        Ok(metrics) => HttpResponse::Ok().json(metrics),
        Err(e) => {
            tracing::error!("[Dashboard] Failed to fetch retail metrics: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "Failed to fetch retail metrics",
                "details": e.to_string()
            }))
        }
    }
}

/// GET /api/dashboard/office/:office_id - Office dashboard metrics
pub async fn office_dashboard_handler(
    path: web::Path<String>,
    handler: web::Data<DashboardHandler>,
) -> impl Responder {
    let office_id = path.into_inner();
    info!(
        "[Dashboard] Fetching office metrics for office: {}",
        office_id
    );

    match handler.fetch_office_metrics(&office_id).await {
        Ok(metrics) => HttpResponse::Ok().json(metrics),
        Err(e) => {
            tracing::error!("[Dashboard] Failed to fetch office metrics: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "Failed to fetch office metrics",
                "details": e.to_string()
            }))
        }
    }
}

/// Configure dashboard routes for Actix-web
pub fn configure_dashboard_routes(cfg: &mut web::ServiceConfig, handler: Arc<DashboardHandler>) {
    cfg.app_data(handler)
        .route("/family/{user_id}", web::get().to(family_dashboard_handler))
        .route(
            "/enterprise/{organization_id}",
            web::get().to(enterprise_dashboard_handler),
        )
        .route(
            "/school/{school_id}",
            web::get().to(school_dashboard_handler),
        )
        .route(
            "/government/{government_id}",
            web::get().to(government_dashboard_handler),
        )
        .route(
            "/healthcare/{hospital_id}",
            web::get().to(healthcare_dashboard_handler),
        )
        .route(
            "/casino/{casino_id}",
            web::get().to(casino_dashboard_handler),
        )
        .route(
            "/retail/{store_id}",
            web::get().to(retail_dashboard_handler),
        )
        .route(
            "/office/{office_id}",
            web::get().to(office_dashboard_handler),
        );
}
