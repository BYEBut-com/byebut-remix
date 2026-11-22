//! Carbon marketplace order book.
//!
//! Persistence: when `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set, listings
//! are stored in the `carbon_listings` table via PostgREST and survive restarts.
//! Otherwise falls back to in-memory storage (ephemeral demo).
//! Settlement (`buy`) remains disabled until verified credit custody + payments exist.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ListingStatus {
    Listed,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ListingVerificationStatus {
    /// Seller has a valid ESG certificate anchor AND telemetry covering the claim.
    Verified,
    /// No verifiable backing — honest demo/unverified state.
    UnverifiedDemo,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarbonListing {
    pub id: Uuid,
    pub seller_id: String,
    pub credits_amount: f64,
    pub price_usd_per_credit: f64,
    pub co2_offset_tonnes: f64,
    pub status: ListingStatus,
    pub verification_status: ListingVerificationStatus,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketStats {
    pub active_listings_count: usize,
    pub total_claimed_co2_offset_tonnes: f64,
    pub average_asking_price_per_credit: f64,
    pub settlement_available: bool,
    /// "supabase" when persisted, "ephemeral_in_memory_demo" otherwise.
    pub storage_scope: String,
}

#[derive(Debug, Clone)]
struct SupabaseConfig {
    url: String,
    service_key: String,
}

impl SupabaseConfig {
    fn from_env() -> Option<Self> {
        let url = std::env::var("SUPABASE_URL")
            .ok()
            .or_else(|| std::env::var("BYEBUT_SUPABASE_URL").ok())?;
        let service_key = std::env::var("SUPABASE_SERVICE_ROLE_KEY")
            .ok()
            .or_else(|| std::env::var("BYEBUT_SUPABASE_SERVICE_ROLE_KEY").ok())?;
        if url.trim().is_empty() || service_key.trim().is_empty() {
            return None;
        }
        Some(Self {
            url: url.trim_end_matches('/').to_string(),
            service_key,
        })
    }
}

#[derive(Debug, Clone, Default)]
pub struct CarbonMarketplace {
    listings: Arc<RwLock<HashMap<Uuid, CarbonListing>>>,
    supabase: Option<SupabaseConfig>,
    http: reqwest::Client,
}

/// Row shape returned by PostgREST on carbon_listings.
#[derive(Debug, Deserialize)]
struct ListingRow {
    id: Uuid,
    seller_id: String,
    credits_amount: f64,
    price_usd_per_credit: f64,
    co2_offset_tonnes: f64,
    status: String,
    created_at: DateTime<Utc>,
}

impl From<ListingRow> for CarbonListing {
    fn from(row: ListingRow) -> Self {
        CarbonListing {
            id: row.id,
            seller_id: row.seller_id,
            credits_amount: row.credits_amount,
            price_usd_per_credit: row.price_usd_per_credit,
            co2_offset_tonnes: row.co2_offset_tonnes,
            status: match row.status.as_str() {
                "cancelled" => ListingStatus::Cancelled,
                _ => ListingStatus::Listed,
            },
            verification_status: ListingVerificationStatus::UnverifiedDemo,
            created_at: row.created_at,
        }
    }
}

/// Minimal percent-encoding for PostgREST query values (UUIDs/timestamps are
/// already safe; this guards against `&`/`=`/spaces in free-form ids).
fn urlencoding_minimal(value: &str) -> String {
    value
        .chars()
        .map(|c| match c {
            'A'..='Z' | 'a'..='z' | '0'..='9' | '-' | '_' | '.' | '~' | ':' => c.to_string(),
            _ => format!("%{:02X}", c as u32),
        })
        .collect()
}

fn validate_listing_inputs(
    seller_id: &str,
    amount: f64,
    price_usd: f64,
    co2_offset: f64,
) -> Result<(), String> {
    if seller_id.trim().is_empty() {
        return Err("seller_id cannot be empty".to_string());
    }
    if !amount.is_finite() || amount <= 0.0 {
        return Err("credits amount must be finite and greater than zero".to_string());
    }
    if !price_usd.is_finite() || price_usd <= 0.0 {
        return Err("asking price must be finite and greater than zero".to_string());
    }
    if !co2_offset.is_finite() || co2_offset < 0.0 {
        return Err("claimed CO2 offset must be finite and non-negative".to_string());
    }
    Ok(())
}

fn stats_from_listings(active: &[CarbonListing], storage_scope: &str) -> MarketStats {
    MarketStats {
        active_listings_count: active.len(),
        total_claimed_co2_offset_tonnes: active.iter().map(|l| l.co2_offset_tonnes).sum(),
        average_asking_price_per_credit: if active.is_empty() {
            0.0
        } else {
            active.iter().map(|l| l.price_usd_per_credit).sum::<f64>() / active.len() as f64
        },
        settlement_available: false,
        storage_scope: storage_scope.to_string(),
    }
}

impl CarbonMarketplace {
    pub fn new() -> Self {
        Self {
            listings: Arc::new(RwLock::new(HashMap::new())),
            supabase: SupabaseConfig::from_env(),
            http: reqwest::Client::new(),
        }
    }

    /// True when listings persist to Supabase instead of memory.
    pub fn is_persistent(&self) -> bool {
        self.supabase.is_some()
    }

    pub async fn list_credits(
        &self,
        seller_id: String,
        amount: f64,
        price_usd: f64,
        co2_offset: f64,
    ) -> Result<CarbonListing, String> {
        validate_listing_inputs(&seller_id, amount, price_usd, co2_offset)?;

        if let Some(sb) = &self.supabase {
            return self.list_credits_supabase(sb, seller_id, amount, price_usd, co2_offset).await;
        }

        let listing = CarbonListing {
            id: Uuid::new_v4(),
            seller_id,
            credits_amount: amount,
            price_usd_per_credit: price_usd,
            co2_offset_tonnes: co2_offset,
            status: ListingStatus::Listed,
            verification_status: ListingVerificationStatus::UnverifiedDemo,
            created_at: Utc::now(),
        };

        self.listings
            .write()
            .map_err(|error| format!("market listing lock poisoned: {error}"))?
            .insert(listing.id, listing.clone());
        Ok(listing)
    }

    async fn list_credits_supabase(
        &self,
        sb: &SupabaseConfig,
        seller_id: String,
        amount: f64,
        price_usd: f64,
        co2_offset: f64,
    ) -> Result<CarbonListing, String> {
        let body = serde_json::json!({
            "seller_id": seller_id,
            "credits_amount": amount,
            "price_usd_per_credit": price_usd,
            "co2_offset_tonnes": co2_offset,
            "status": "listed",
        });

        let response = self
            .http
            .post(format!("{}/rest/v1/carbon_listings", sb.url))
            .header("apikey", &sb.service_key)
            .header("Authorization", format!("Bearer {}", sb.service_key))
            .header("Content-Type", "application/json")
            .header("Prefer", "return=representation")
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("supabase insert failed: {e}"))?;

        if !response.status().is_success() {
            let status = response.status();
            let text = response.text().await.unwrap_or_default();
            return Err(format!("supabase insert HTTP {status}: {text}"));
        }

        let rows: Vec<ListingRow> = response
            .json()
            .await
            .map_err(|e| format!("supabase insert parse failed: {e}"))?;
        let row = rows
            .into_iter()
            .next()
            .ok_or_else(|| "supabase insert returned no rows".to_string())?;
        Ok(CarbonListing::from(row))
    }

    pub async fn get_active_listings(&self) -> Result<Vec<CarbonListing>, String> {
        if let Some(sb) = &self.supabase {
            return self.get_active_listings_supabase(sb).await;
        }

        let listings = self
            .listings
            .read()
            .map_err(|error| format!("market listing lock poisoned: {error}"))?;

        Ok(listings
            .values()
            .filter(|listing| listing.status == ListingStatus::Listed)
            .cloned()
            .collect())
    }

    async fn get_active_listings_supabase(
        &self,
        sb: &SupabaseConfig,
    ) -> Result<Vec<CarbonListing>, String> {
        let response = self
            .http
            .get(format!(
                "{}/rest/v1/carbon_listings?status=eq.listed&order=created_at.desc",
                sb.url
            ))
            .header("apikey", &sb.service_key)
            .header("Authorization", format!("Bearer {}", sb.service_key))
            .send()
            .await
            .map_err(|e| format!("supabase listings fetch failed: {e}"))?;

        if !response.status().is_success() {
            let status = response.status();
            let text = response.text().await.unwrap_or_default();
            return Err(format!("supabase listings HTTP {status}: {text}"));
        }

        let rows: Vec<ListingRow> = response
            .json()
            .await
            .map_err(|e| format!("supabase listings parse failed: {e}"))?;

        let mut listings: Vec<CarbonListing> = rows.into_iter().map(CarbonListing::from).collect();
        for listing in &mut listings {
            listing.verification_status =
                self.check_seller_verification(sb, listing).await;
        }
        Ok(listings)
    }

    /// A listing is `verified` only when the seller holds at least one
    /// unexpired `esg_certificates` anchor AND their accumulated
    /// `carbon_logs` telemetry covers the claimed CO2 offset.
    /// Any lookup failure degrades to `unverified_demo` (fail-safe).
    async fn check_seller_verification(
        &self,
        sb: &SupabaseConfig,
        listing: &CarbonListing,
    ) -> ListingVerificationStatus {
        let seller = &listing.seller_id;
        let now = Utc::now().to_rfc3339();

        // 1) Valid certificate anchor for this user
        let cert_url = format!(
            "{}/rest/v1/esg_certificates?user_id=eq.{}&valid_until=gt.{}&select=id&limit=1",
            sb.url,
            urlencoding_minimal(seller),
            urlencoding_minimal(&now)
        );
        let has_cert = match self
            .http
            .get(&cert_url)
            .header("apikey", &sb.service_key)
            .header("Authorization", format!("Bearer {}", sb.service_key))
            .send()
            .await
        {
            Ok(resp) if resp.status().is_success() => resp
                .json::<Vec<serde_json::Value>>()
                .await
                .map(|rows| !rows.is_empty())
                .unwrap_or(false),
            _ => return ListingVerificationStatus::UnverifiedDemo,
        };
        if !has_cert {
            return ListingVerificationStatus::UnverifiedDemo;
        }

        // 2) Telemetry coverage: sum(co2_grams)/1e6 >= claimed tonnes
        let logs_url = format!(
            "{}/rest/v1/carbon_logs?user_id=eq.{}&select=co2_grams",
            sb.url,
            urlencoding_minimal(seller)
        );
        let covered = match self
            .http
            .get(&logs_url)
            .header("apikey", &sb.service_key)
            .header("Authorization", format!("Bearer {}", sb.service_key))
            .send()
            .await
        {
            Ok(resp) if resp.status().is_success() => resp
                .json::<Vec<serde_json::Value>>()
                .await
                .map(|rows| {
                    let grams: f64 = rows
                        .iter()
                        .filter_map(|r| r.get("co2_grams").and_then(|v| v.as_f64()))
                        .sum();
                    grams / 1_000_000.0 >= listing.co2_offset_tonnes
                })
                .unwrap_or(false),
            _ => return ListingVerificationStatus::UnverifiedDemo,
        };

        if covered {
            ListingVerificationStatus::Verified
        } else {
            ListingVerificationStatus::UnverifiedDemo
        }
    }

    pub async fn get_market_stats(&self) -> Result<MarketStats, String> {
        let scope = if self.supabase.is_some() {
            "supabase"
        } else {
            "ephemeral_in_memory_demo"
        };
        let active = self.get_active_listings().await?;
        Ok(stats_from_listings(&active, scope))
    }
}

#[cfg(test)]
mod tests {
    use super::{stats_from_listings, CarbonListing, CarbonMarketplace, ListingStatus, ListingVerificationStatus};
    use chrono::Utc;
    use uuid::Uuid;

    fn sample_listing() -> CarbonListing {
        CarbonListing {
            id: Uuid::new_v4(),
            seller_id: "seller-a".to_string(),
            credits_amount: 10.0,
            price_usd_per_credit: 2.5,
            co2_offset_tonnes: 5.0,
            status: ListingStatus::Listed,
            verification_status: ListingVerificationStatus::UnverifiedDemo,
            created_at: Utc::now(),
        }
    }

    #[tokio::test]
    async fn in_memory_listings_are_explicitly_unverified_and_have_no_settlement() {
        let market = CarbonMarketplace::new();
        // Tests run without SUPABASE env → in-memory path.
        let listing = market
            .list_credits("seller-a".to_string(), 10.0, 2.5, 5.0)
            .await
            .expect("valid demo listing");
        let stats = market.get_market_stats().await.expect("market stats");

        assert_eq!(
            listing.verification_status,
            ListingVerificationStatus::UnverifiedDemo
        );
        assert_eq!(stats.active_listings_count, 1);
        assert_eq!(stats.total_claimed_co2_offset_tonnes, 5.0);
        assert!(!stats.settlement_available);
        assert_eq!(stats.storage_scope, "ephemeral_in_memory_demo");
    }

    #[tokio::test]
    async fn rejects_non_finite_or_invalid_listing_values() {
        let market = CarbonMarketplace::new();

        assert!(market
            .list_credits("seller-a".to_string(), f64::NAN, 1.0, 0.0)
            .await
            .is_err());
        assert!(market
            .list_credits("seller-a".to_string(), 1.0, f64::INFINITY, 0.0)
            .await
            .is_err());
        assert!(market
            .list_credits("seller-a".to_string(), 1.0, 1.0, -1.0)
            .await
            .is_err());
    }

    #[test]
    fn stats_aggregate_active_listings() {
        let stats = stats_from_listings(&[sample_listing(), sample_listing()], "supabase");
        assert_eq!(stats.active_listings_count, 2);
        assert_eq!(stats.total_claimed_co2_offset_tonnes, 10.0);
        assert_eq!(stats.average_asking_price_per_credit, 2.5);
        assert!(!stats.settlement_available);
        assert_eq!(stats.storage_scope, "supabase");
    }
}
