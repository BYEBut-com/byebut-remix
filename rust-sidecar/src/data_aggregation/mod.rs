//! Data Aggregation Module
//!
//! Provides:
//! - ETL pipeline for anonymization
//! - Data quality checks
//! - Benchmarking calculations
//! - License management

pub mod etl;
pub mod license;

pub use etl::{AnonymizedMetric, ETLConfig, ETLPipeline, RawDeviceData};
pub use license::{License, LicenseManager, LicenseStatus, LicenseType};
