//! DIANA Remediation CLI - Auto-apply technical debt patches
//!
//! Usage:
//!   cargo run --bin diana-remediate -- scan <path>
//!   cargo run --bin diana-remediate -- apply <path>
//!
//! Scans codebase for technical debt and auto-applies safe patches.

use rust_shared_modules::diana::{DianaEngine, DianaReport, RemediationPatch, ScannerConfig};
use std::fs;
use std::path::{Path, PathBuf};
use std::process;
use tracing::{error, info, warn};
use tracing_subscriber::fmt;

#[derive(Debug, Clone)]
enum Command {
    Scan { path: PathBuf },
    Apply { path: PathBuf, dry_run: bool },
}

fn parse_args() -> Result<Command, String> {
    let args: Vec<String> = std::env::args().collect();

    if args.len() < 3 {
        return Err(format!(
            "Usage: {} <scan|apply> <path> [--dry-run]\nExample: {} scan .",
            args[0], args[0]
        ));
    }

    let command = &args[1];
    let path = PathBuf::from(&args[2]);

    match command.as_str() {
        "scan" => Ok(Command::Scan { path }),
        "apply" => {
            let dry_run = args.iter().any(|a| a == "--dry-run");
            Ok(Command::Apply { path, dry_run })
        }
        _ => Err(format!(
            "Unknown command: {}. Use 'scan' or 'apply'",
            command
        )),
    }
}

fn print_report(report: &DianaReport) {
    println!("\n╔══════════════════════════════════════════════════════════════════════════╗");
    println!("║                     DIANA DEBT INTELLIGENCE REPORT                      ║");
    println!("╚══════════════════════════════════════════════════════════════════════════╝\n");

    println!("Engine Version: {}", report.engine_version);
    println!("Timestamp: {}", report.timestamp);
    println!("Total Scanned Items: {}", report.total_scanned_items);
    println!("Available Auto-Patches: {}", report.available_auto_patches);
    println!("\n─ Summary ──────────────────────────────────────────────────────────────");
    println!("Critical: {}", report.summary.critical_count);
    println!("High: {}", report.summary.high_count);
    println!("Medium: {}", report.summary.medium_count);
    println!("Low: {}", report.summary.low_count);
    println!("Total Items: {}", report.summary.total_items);
    println!(
        "Overall Debt Score: {:.2}",
        report.summary.overall_debt_score
    );
    println!(
        "Total Remediation Hours: {:.2}",
        report.summary.total_remediation_hours
    );
    println!(
        "Business Hours at Risk: {:.2}",
        report.summary.business_hours_at_risk
    );

    if !report.top_priorities.is_empty() {
        println!("\n─ Top 10 Priorities ───────────────────────────────────────────────────────");
        for (idx, debt) in report.top_priorities.iter().take(10).enumerate() {
            println!(
                "{}. [Rank {}] {}:{} - {} (ROI: {:.2}, Effort: {:.2}h)",
                idx + 1,
                debt.priority_rank,
                debt.classified.item.file_path,
                debt.classified.item.line_number,
                debt.classified.item.debt_type.as_str(),
                debt.roi_ratio,
                debt.effort_hours
            );
        }
    }

    if !report.auto_patches.is_empty() {
        println!("\n─ Auto-Applicable Patches ──────────────────────────────────────────────────");
        let auto_patches: Vec<_> = report
            .auto_patches
            .iter()
            .filter(|p| p.can_auto_apply)
            .collect();

        for (idx, patch) in auto_patches.iter().enumerate() {
            println!(
                "{}. {}:{} - {}",
                idx + 1,
                patch.file_path,
                patch.line_number,
                patch.description
            );
        }
    }

    println!("\n");
}

fn apply_patch(patch: &RemediationPatch, dry_run: bool) -> Result<(), String> {
    let file_path = Path::new(&patch.file_path);

    if !file_path.exists() {
        return Err(format!("File not found: {}", patch.file_path));
    }

    let content =
        fs::read_to_string(file_path).map_err(|e| format!("Failed to read file: {}", e))?;

    let lines: Vec<&str> = content.lines().collect();

    if patch.line_number == 0 || patch.line_number > lines.len() {
        return Err(format!(
            "Invalid line number: {} (file has {} lines)",
            patch.line_number,
            lines.len()
        ));
    }

    let line_idx = patch.line_number - 1;
    let current_line = lines[line_idx].trim_end();

    if current_line != patch.original_content.trim_end() {
        warn!(
            "Line content mismatch in {}:{}.\nExpected: {}\nFound: {}",
            patch.file_path, patch.line_number, patch.original_content, current_line
        );
        return Err("Line content mismatch - file may have been modified".to_string());
    }

    if dry_run {
        info!(
            "[DRY-RUN] Would apply patch to {}:{}",
            patch.file_path, patch.line_number
        );
        println!("  Original: {}", patch.original_content.trim_end());
        println!("  Patched:  {}", patch.patched_content.trim_end());
        return Ok(());
    }

    // Preservar el EOL original del archivo (CRLF en Windows) — antes se
    // reescribía todo el archivo con LF y el diff se volvía ilegible.
    let eol = if content.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    };
    let mut new_lines = lines.clone();
    new_lines[line_idx] = patch.patched_content.trim_end();

    let new_content = new_lines.join(eol);
    fs::write(file_path, new_content).map_err(|e| format!("Failed to write file: {}", e))?;

    info!("Applied patch to {}:{}", patch.file_path, patch.line_number);
    Ok(())
}

fn main() {
    fmt().init();

    let command = match parse_args() {
        Ok(cmd) => cmd,
        Err(e) => {
            eprintln!("Error: {}", e);
            process::exit(1);
        }
    };

    let config = ScannerConfig::default();
    let diana = DianaEngine::new(config);

    match command {
        Command::Scan { path } => {
            info!("Scanning directory: {}", path.display());
            let report = diana.analyze_directory(&path);
            print_report(&report);

            if report.available_auto_patches > 0 {
                println!("To apply auto-applicable patches, run:");
                println!(
                    "  cargo run --bin diana-remediate -- apply {}",
                    path.display()
                );
            }
        }
        Command::Apply { path, dry_run } => {
            info!("Scanning directory for remediation: {}", path.display());
            let report = diana.analyze_directory(&path);

            let auto_patches: Vec<_> = report
                .auto_patches
                .iter()
                .filter(|p| p.can_auto_apply)
                .collect();

            if auto_patches.is_empty() {
                println!("No auto-applicable patches found.");
                return;
            }

            println!("Found {} auto-applicable patches\n", auto_patches.len());

            if dry_run {
                println!("DRY RUN MODE - No files will be modified\n");
            }

            let mut applied = 0;
            let mut failed = 0;

            for patch in auto_patches {
                match apply_patch(patch, dry_run) {
                    Ok(_) => applied += 1,
                    Err(e) => {
                        error!("Failed to apply patch: {}", e);
                        failed += 1;
                    }
                }
            }

            println!("\n─ Summary ──────────────────────────────────────────────────────────────");
            println!("Applied: {}", applied);
            println!("Failed: {}", failed);

            if !dry_run && applied > 0 {
                println!("\nNext steps:");
                println!("  1. Review the changes with: git diff");
                println!("  2. Run tests to verify: cargo test");
                println!("  3. Commit the fixes: git commit -m 'chore: apply DIANA auto-remediation patches'");
            }
        }
    }
}
