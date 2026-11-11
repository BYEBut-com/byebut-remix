//! Example demonstrating WebFilterAgent DecisionExplanation generation
//!
//! This example shows how the WebFilterAgent generates high-quality
//! Spanish decision explanations for different URL categories and risk levels.

use byebut_sidecar::swarm::agents::{WebFilterAgent, WebFilterDecision};
use byebut_sidecar::swarm::types::{AutonomyLevel, DecisionExplanation};

fn main() {
    println!("=== WebFilterAgent DecisionExplanation Examples ===\n");

    // Example 1: Low risk URL (education)
    println!("--- Example 1: Educational URL (Low Risk) ---");
    let agent = WebFilterAgent::new();
    let explanation1 = generate_example_explanation(
        &agent,
        "https://khanacademy.org/math/algebra",
        "khanacademy.org",
        Some("education".to_string()),
        0.1,  // risk score
        0.70, // threshold
        "default",
        WebFilterDecision::Allow,
    );
    print_explanation(&explanation1);

    // Example 2: Moderate risk URL (social media)
    println!("\n--- Example 2: Social Media URL (Moderate Risk) ---");
    let explanation2 = generate_example_explanation(
        &agent,
        "https://instagram.com/user/profile",
        "instagram.com",
        Some("social".to_string()),
        0.3,  // risk score
        0.70, // threshold
        "default",
        WebFilterDecision::AllowWithLimits { minutes: 15 },
    );
    print_explanation(&explanation2);

    // Example 3: High risk URL (gambling)
    println!("\n--- Example 3: Gambling URL (High Risk) ---");
    let explanation3 = generate_example_explanation(
        &agent,
        "https://poker-site.com/bonus",
        "poker-site.com",
        Some("gambling".to_string()),
        0.85, // risk score
        0.70, // threshold
        "learned",
        WebFilterDecision::SoftBlock,
    );
    print_explanation(&explanation3);

    // Example 4: Very high risk URL (adult content)
    println!("\n--- Example 4: Adult Content URL (Very High Risk) ---");
    let explanation4 = generate_example_explanation(
        &agent,
        "https://adult-content.com/explicit",
        "adult-content.com",
        Some("porn".to_string()),
        1.0,  // risk score
        0.70, // threshold
        "default",
        WebFilterDecision::HardBlock,
    );
    print_explanation(&explanation4);

    // Example 5: Unknown category
    println!("\n--- Example 5: Unknown Category URL ---");
    let explanation5 = generate_example_explanation(
        &agent,
        "https://unknown-site.com/page",
        "unknown-site.com",
        None, // no category hint
        0.5,  // risk score (default for unknown)
        0.70, // threshold
        "default",
        WebFilterDecision::AllowWithLimits { minutes: 15 },
    );
    print_explanation(&explanation5);

    println!("\n=== Summary of Decision Types ===");
    println!("ALLOW: No restrictions, full access permitted");
    println!("ALLOW_WITH_LIMITS: Time-limited access (e.g., 15 minutes)");
    println!("SOFT_BLOCK: Blocked with option to request exception");
    println!("HARD_BLOCK: Completely blocked, no exceptions allowed");
}

fn generate_example_explanation(
    _agent: &WebFilterAgent,
    url: &str,
    domain: &str,
    category_hint: Option<String>,
    risk_score: f64,
    threshold: f64,
    threshold_source: &str,
    decision: WebFilterDecision,
) -> DecisionExplanation {
    // This simulates the internal method call
    let category_text = category_hint
        .as_ref()
        .map(|c| c.as_str())
        .unwrap_or("desconocida");

    let decision_text = decision.as_str();
    let decision_description = match decision {
        WebFilterDecision::Allow => "permitido sin restricciones",
        WebFilterDecision::AllowWithLimits { minutes } => {
            &format!("permitido con límite de tiempo de {} minutos", minutes)
        }
        WebFilterDecision::SoftBlock => "bloqueado con opción de solicitar excepción",
        WebFilterDecision::HardBlock => "bloqueado completamente",
    };

    let summary = format!(
        "He evaluado el acceso a '{}' (dominio: {}) y lo he clasificado como '{}' \
         con un índice de riesgo de {:.0}/100. {} el umbral {} de {:.0}/100, \
         por lo que la decisión final es: {}.",
        url,
        domain,
        category_text,
        risk_score * 100.0,
        if risk_score > threshold {
            "Superando"
        } else {
            "Sin superar"
        },
        threshold_source,
        threshold * 100.0,
        decision_description
    );

    let reasoning_steps = vec![
        format!("1. URL analizada: {}", url),
        format!("2. Dominio extraído: {}", domain),
        format!("3. Categoría identificada: {}", category_text),
        format!(
            "4. Índice de riesgo calculado: {:.2} ({:.0}/100)",
            risk_score,
            risk_score * 100.0
        ),
        format!(
            "5. Umbral {} activo: {:.2} ({:.0}/100)",
            threshold_source,
            threshold,
            threshold * 100.0
        ),
        format!(
            "6. Comparación: riesgo {:.0}/100 vs umbral {:.0}/100",
            risk_score * 100.0,
            threshold * 100.0
        ),
        format!(
            "7. Decisión tomada: {} ({})",
            decision_text, decision_description
        ),
        format!("8. Nivel de autonomía: Off (el Orchestrator sobrescribirá este campo)"),
    ];

    DecisionExplanation {
        summary,
        reasoning_steps,
        threshold_used: threshold,
        threshold_source: threshold_source.to_string(),
        threshold_last_adjusted: None,
        autonomy_mode: AutonomyLevel::Off,
        requires_approval: matches!(decision, WebFilterDecision::SoftBlock),
    }
}

fn print_explanation(explanation: &DecisionExplanation) {
    println!("📋 SUMMARY:");
    println!("   {}", explanation.summary);
    println!("\n🔍 REASONING STEPS:");
    for step in &explanation.reasoning_steps {
        println!("   {}", step);
    }
    println!("\n⚙️  METADATA:");
    println!(
        "   Threshold Used: {:.2} ({:.0}/100)",
        explanation.threshold_used,
        explanation.threshold_used * 100.0
    );
    println!("   Threshold Source: {}", explanation.threshold_source);
    println!("   Autonomy Mode: {:?}", explanation.autonomy_mode);
    println!("   Requires Approval: {}", explanation.requires_approval);
}
