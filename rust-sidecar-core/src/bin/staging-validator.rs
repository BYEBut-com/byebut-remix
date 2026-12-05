//! P1 STAGING VALIDATOR BIN
//! Ejecuta: cargo run --bin staging-validator --release

use rust_sidecar_core::staging_validator::StagingValidator;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    eprintln!("\n🧪 ByeBut P1: Staging Validation Suite");
    eprintln!("═════════════════════════════════════════\n");

    let mut validator = StagingValidator::new();
    let report = validator.execute_full_validation().await?;

    // Output JSON report
    let json = serde_json::to_string_pretty(&report)?;
    println!("\n{}", json);

    // Save to file
    std::fs::write("staging_validation_report.json", json)?;
    eprintln!("📋 Report saved to: staging_validation_report.json");

    // Exit code based on readiness
    let readiness = report.summary.estimated_production_readiness;
    if readiness >= 0.9 {
        eprintln!(
            "\n✅ PRODUCTION READY (readiness: {:.1}%)",
            readiness * 100.0
        );
        Ok(())
    } else if readiness >= 0.7 {
        eprintln!(
            "\n⚠️  STAGING READY WITH WARNINGS (readiness: {:.1}%)",
            readiness * 100.0
        );
        eprintln!("   Blockers: {}", report.blockers.len());
        Ok(())
    } else {
        eprintln!("\n❌ NOT READY (readiness: {:.1}%)", readiness * 100.0);
        eprintln!(
            "   Critical blockers: {}",
            report
                .blockers
                .iter()
                .filter(|b| b.severity
                    == rust_sidecar_core::staging_validator::BlockerSeverity::Critical)
                .count()
        );
        Err(anyhow::anyhow!("Staging validation failed"))
    }
}
