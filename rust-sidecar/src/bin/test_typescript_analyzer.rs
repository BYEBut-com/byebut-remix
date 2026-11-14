//! TypeScript Analyzer Test Binary
//!
//! Prueba el TypeScriptAnalyzer analizando los dashboards ESG y Predictions

use byebut_sidecar::modules::typescript_analyzer::{TypeScriptAnalyzer, TypeScriptAnalyzerConfig};
use std::env;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    println!("🔬 TypeScript Analyzer Test Binary");
    println!("===================================\n");

    let args: Vec<String> = env::args().collect();

    let target_path = if args.len() > 1 {
        &args[1]
    } else {
        "../landing-next/src/app/dashboard/esg"
    };

    println!("📁 Target path: {}", target_path);
    println!();

    // Crear analyzer con configuración completa
    let config = TypeScriptAnalyzerConfig {
        enable_hook_analysis: true,
        enable_prop_analysis: true,
        enable_chart_detection: true,
        enable_debt_detection: true,
        max_file_size_mb: 5,
    };

    let analyzer = TypeScriptAnalyzer::new(Some(config));

    // Analizar directorio
    println!("🔍 Analyzing directory...");
    let results = analyzer.analyze_directory(target_path).await?;

    println!("\n✅ Analysis complete!");
    println!("📊 Files analyzed: {}", results.len());
    println!();

    // Mostrar resumen
    let mut react_components = 0;
    let mut chart_components = 0;
    let mut total_hooks = 0;
    let mut total_props = 0;
    let mut with_recharts = 0;

    for result in &results {
        if result.is_react_component {
            react_components += 1;
        }
        chart_components += result.chart_components.len();
        total_hooks += result.hooks.len();
        total_props += result.props.len();
        if result.visualization_library
            != byebut_sidecar::modules::typescript_analyzer::VisualizationLibrary::None
        {
            with_recharts += 1;
        }
    }

    println!("📈 Summary:");
    println!("  React components: {}", react_components);
    println!("  Chart components: {}", chart_components);
    println!("  Total hooks: {}", total_hooks);
    println!("  Total props: {}", total_props);
    println!("  Files with Recharts: {}", with_recharts);
    println!();

    // Mostrar componentes de chart detectados
    println!("🎨 Chart Components Detected:");
    for result in &results {
        if !result.chart_components.is_empty() {
            println!("  📄 {}", result.file_path);
            for chart in &result.chart_components {
                println!("    - {} ({:?})", chart.component_name, chart.chart_type);
            }
        }
    }

    // Detectar deuda visual en archivos
    println!("\n🔍 Detecting visual debt...");
    let file_paths: Vec<String> = results.iter().map(|r| r.file_path.clone()).collect();
    let debt_map = analyzer.detect_visual_debt_batch(&file_paths).await?;

    if debt_map.is_empty() {
        println!("✅ No visual debt detected!");
    } else {
        println!("⚠️  Visual debt found in {} files:", debt_map.len());
        for (file_path, debt_items) in &debt_map {
            println!("  📄 {}", file_path);
            for debt in debt_items {
                println!(
                    "    - [{:?}] {} (Severity: {:?})",
                    debt.debt_type, debt.description, debt.severity
                );
                println!("      💡 Suggestion: {}", debt.suggestion);
            }
        }
    }

    println!("\n✨ Test completed successfully!");
    Ok(())
}
