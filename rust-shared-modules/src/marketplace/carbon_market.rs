//! In-memory demonstration order book; it is not a verified carbon registry or settlement system.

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
}

#[derive(Debug, Clone, Default)]
pub struct CarbonMarketplace {
    listings: Arc<RwLock<HashMap<Uuid, CarbonListing>>>,
}

impl CarbonMarketplace {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn list_credits(
        &self,
        seller_id: String,
        amount: f64,
        price_usd: f64,
        co2_offset: f64,
    ) -> Result<CarbonListing, String> {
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

    pub fn get_active_listings(&self) -> Result<Vec<CarbonListing>, String> {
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

    pub fn get_market_stats(&self) -> Result<MarketStats, String> {
        let listings = self
            .listings
            .read()
            .map_err(|error| format!("market listing lock poisoned: {error}"))?;
        let active: Vec<_> = listings
            .values()
            .filter(|listing| listing.status == ListingStatus::Listed)
            .collect();
        let active_count = active.len();

        Ok(MarketStats {
            active_listings_count: active_count,
            total_claimed_co2_offset_tonnes: active
                .iter()
                .map(|listing| listing.co2_offset_tonnes)
                .sum(),
            average_asking_price_per_credit: if active_count == 0 {
                0.0
            } else {
                active
                    .iter()
                    .map(|listing| listing.price_usd_per_credit)
                    .sum::<f64>()
                    / active_count as f64
            },
            settlement_available: false,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::{CarbonMarketplace, ListingVerificationStatus};

    #[test]
    fn listings_are_explicitly_unverified_and_have_no_settlement() {
        let market = CarbonMarketplace::new();
        let listing = market
            .list_credits("seller-a".to_string(), 10.0, 2.5, 5.0)
            .expect("valid demo listing");
        let stats = market.get_market_stats().expect("market stats");

        assert_eq!(
            listing.verification_status,
            ListingVerificationStatus::UnverifiedDemo
        );
        assert_eq!(stats.active_listings_count, 1);
        assert_eq!(stats.total_claimed_co2_offset_tonnes, 5.0);
        assert!(!stats.settlement_available);
    }

    #[test]
    fn rejects_non_finite_or_invalid_listing_values() {
        let market = CarbonMarketplace::new();

        assert!(market
            .list_credits("seller-a".to_string(), f64::NAN, 1.0, 0.0)
            .is_err());
        assert!(market
            .list_credits("seller-a".to_string(), 1.0, f64::INFINITY, 0.0)
            .is_err());
        assert!(market
            .list_credits("seller-a".to_string(), 1.0, 1.0, -1.0)
            .is_err());
    }
}
