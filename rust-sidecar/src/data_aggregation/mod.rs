//! Data Aggregation Module
//!
//! Provides:
//! - ETL pipeline for anonymization
//! - Data quality checks
//! - Benchmarking calculations
//! - License management

pub mod etl;
pub mod license;

pub use etl::{ETLPipeline, ETLConfig, RawDeviceData, AnonymizedMetric};
pub use license::{LicenseManager, License, LicenseType, LicenseStatus};
