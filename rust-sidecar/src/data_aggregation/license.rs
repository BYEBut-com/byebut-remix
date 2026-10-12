//! License Management System
//!
//! Manages data product licenses, validation, and expiration

use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// License type
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum LicenseType {
    SingleUse,
    Annual,
    Unlimited,
}

/// License status
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum LicenseStatus {
    Active,
    Expired,
    Revoked,
}

/// Data product license
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct License {
    pub license_key: String,
    pub product_id: String,
    pub organization_id: String,
    pub license_type: LicenseType,
    pub status: LicenseStatus,
    pub created_at: i64,
    pub expires_at: Option<i64>,
    pub access_count: i32,
    pub max_access: Option<i32>, // For single_use licenses
}

/// License manager
pub struct LicenseManager {
    licenses: Arc<RwLock<HashMap<String, License>>>,
}

impl LicenseManager {
    pub fn new() -> Self {
        Self {
            licenses: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Generate a new license
    pub async fn generate_license(
        &self,
        product_id: String,
        organization_id: String,
        license_type: LicenseType,
    ) -> Result<License, Box<dyn std::error::Error>> {
        let license_key = format!("BYEBUT-LICENSE-{}", uuid::Uuid::new_v4());

        let now = Utc::now();
        let expires_at = match license_type {
            LicenseType::SingleUse => None,
            LicenseType::Annual => Some((now + Duration::days(365)).timestamp()),
            LicenseType::Unlimited => None,
        };

        let max_access = match license_type {
            LicenseType::SingleUse => Some(1),
            LicenseType::Annual => None,
            LicenseType::Unlimited => None,
        };

        let license = License {
            license_key: license_key.clone(),
            product_id,
            organization_id,
            license_type,
            status: LicenseStatus::Active,
            created_at: now.timestamp(),
            expires_at,
            access_count: 0,
            max_access,
        };

        let mut licenses = self.licenses.write().await;
        licenses.insert(license_key.clone(), license.clone());

        Ok(license)
    }

    /// Validate a license
    pub async fn validate_license(
        &self,
        license_key: &str,
    ) -> Result<bool, Box<dyn std::error::Error>> {
        let licenses = self.licenses.read().await;

        if let Some(license) = licenses.get(license_key) {
            let now = Utc::now().timestamp();

            // Check if expired
            if let Some(expires_at) = license.expires_at {
                if now > expires_at {
                    let mut licenses = self.licenses.write().await;
                    if let Some(lic) = licenses.get_mut(license_key) {
                        lic.status = LicenseStatus::Expired;
                    }
                    return Ok(false);
                }
            }

            // Check if revoked
            if license.status == LicenseStatus::Revoked {
                return Ok(false);
            }

            // Check max access for single-use licenses
            if let Some(max) = license.max_access {
                if license.access_count >= max {
                    let mut licenses = self.licenses.write().await;
                    if let Some(lic) = licenses.get_mut(license_key) {
                        lic.status = LicenseStatus::Revoked;
                    }
                    return Ok(false);
                }
            }

            Ok(true)
        } else {
            Ok(false) // License not found
        }
    }

    /// Revoke a license
    pub async fn revoke_license(
        &self,
        license_key: &str,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let mut licenses = self.licenses.write().await;
        if let Some(license) = licenses.get_mut(license_key) {
            license.status = LicenseStatus::Revoked;
        }
        Ok(())
    }

    /// Increment access count
    pub async fn increment_access(
        &self,
        license_key: &str,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let mut licenses = self.licenses.write().await;
        if let Some(license) = licenses.get_mut(license_key) {
            license.access_count += 1;
        }
        Ok(())
    }
}

impl Default for LicenseManager {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generate_license() {
        let manager = LicenseManager::new();
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let license = manager
                .generate_license(
                    "test_product".to_string(),
                    "test_org".to_string(),
                    LicenseType::Annual,
                )
                .await
                .unwrap();

            assert_eq!(license.license_type, LicenseType::Annual);
            assert_eq!(license.status, LicenseStatus::Active);
            assert!(license.expires_at.is_some());
        });
    }

    #[test]
    fn test_validate_license() {
        let manager = LicenseManager::new();
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let license = manager
                .generate_license(
                    "test_product".to_string(),
                    "test_org".to_string(),
                    LicenseType::Annual,
                )
                .await
                .unwrap();

            let valid = manager
                .validate_license(&license.license_key)
                .await
                .unwrap();
            assert!(valid);
        });
    }
}
