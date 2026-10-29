//! Test del análisis monetario del código de ByeBut
//!
//! Este test ejecuta el ImperialIntelligenceEngine para calcular el valor
//! monetario del código y del proyecto completo.

use byebut_sidecar::modules::imperial_intelligence_engine::ImperialIntelligenceEngine;

#[test]
fn test_monetary_value_analysis() {
    println!("💰 ================================================");
    println!("💰 IMPERIAL INTELLIGENCE ENGINE - MONETARY VALUE");
    println!("💰 ================================================\n");

    let engine = ImperialIntelligenceEngine::new();

    // Ejecutar análisis monetario
    match engine.analyze_monetary_value() {
        Ok(analysis) => {
            println!("✅ Análisis monetario completado exitosamente\n");

            println!("💰 VALOR DEL CÓDIGO");
            println!("─────────────────────────────────────────────");
            println!(
                "💵 Valor estimado del código: ${:.2}M USD",
                analysis.estimated_code_value_usd / 1_000_000.0
            );
            println!(
                "💎 Valor estimado del proyecto: ${:.2}M USD",
                analysis.estimated_project_value_usd / 1_000_000.0
            );
            println!(
                "📝 Valor por línea de código: ${:.2} USD",
                analysis.value_per_line_usd
            );
            println!(
                "🧠 Valor de IP (propiedad intelectual): ${:.2}M USD",
                analysis.ip_value_usd / 1_000_000.0
            );
            println!(
                "💰 Costo de desarrollo ahorrado: ${:.2}M USD",
                analysis.development_cost_saved_usd / 1_000_000.0
            );
            println!(
                "📈 Valor anual potencial del negocio: ${:.2}M USD",
                analysis.annual_business_value_usd / 1_000_000.0
            );
            println!(
                "🚀 Multiplicador de innovación: {:.1}x",
                analysis.innovation_multiplier
            );
            println!(
                "📊 Score de monetización: {:.1}/100",
                analysis.monetization_score
            );
            println!();

            // Imprimir estrategia de marketing masivo global
            if let Some(marketing) = &analysis.global_marketing_strategy {
                println!("📣 ESTRATEGIA DE MARKETING MASIVO GLOBAL");
                println!("─────────────────────────────────────────────────────────────────────────────\n");

                println!("🧠 NEUROMARKETING");
                println!(
                    "─────────────────────────────────────────────────────────────────────────────"
                );
                println!("Triggers emocionales:");
                for trigger in &marketing.neuromarketing_plan.emotional_triggers {
                    println!("   • {}", trigger);
                }
                println!();
                println!("Psicología del usuario:");
                for psych in &marketing.neuromarketing_plan.user_psychology {
                    println!("   • {}", psych);
                }
                println!();
                println!(
                    "Storytelling: {}",
                    marketing.neuromarketing_plan.storytelling_framework
                );
                println!();
                println!("Técnicas de persuasión:");
                for technique in &marketing.neuromarketing_plan.persuasion_techniques {
                    println!("   • {}", technique);
                }
                println!();

                println!("🤝 SISTEMA DE REFERIDOS");
                println!(
                    "─────────────────────────────────────────────────────────────────────────────"
                );
                println!(
                    "Programa: {}",
                    marketing.referral_system.referral_program.name
                );
                println!(
                    "Reward por referral: ${}",
                    marketing
                        .referral_system
                        .referral_program
                        .reward_per_referral_usd
                );
                println!(
                    "Reward para referido: ${}",
                    marketing
                        .referral_system
                        .referral_program
                        .reward_for_referee_usd
                );
                println!("Tiers:");
                for tier in &marketing.referral_system.referral_program.tiers {
                    println!(
                        "   {}: {}+ referrals, bonus: {:.1}x",
                        tier.tier_name, tier.min_referrals, tier.bonus_multiplier
                    );
                }
                println!();
                println!("Incentivos:");
                for incentive in &marketing.referral_system.incentives {
                    println!(
                        "   • {}: ${} - {}",
                        incentive.incentive_type, incentive.value_usd, incentive.description
                    );
                }
                println!();
                println!("Tracking: {}", marketing.referral_system.tracking_mechanism);
                println!(
                    "Coeficiente viral: {:.1}",
                    marketing.referral_system.viral_coefficient
                );
                println!();

                println!("📝 ESTRATEGIA DE CONTENIDO GLOBAL");
                println!(
                    "─────────────────────────────────────────────────────────────────────────────"
                );
                println!("Content pillars:");
                for pillar in &marketing.content_strategy.content_pillars {
                    println!("   • {}", pillar);
                }
                println!();
                println!("SEO Keywords:");
                for keyword in &marketing.content_strategy.seo_keywords {
                    println!("   • {}", keyword);
                }
                println!();
                println!(
                    "Idiomas: {}",
                    marketing.content_strategy.languages.join(", ")
                );
                println!();

                println!("📱 PRESENCIA EN REDES SOCIALES");
                println!(
                    "─────────────────────────────────────────────────────────────────────────────"
                );
                for platform in &marketing.social_media_presence.platforms {
                    println!(
                        "{} ({:.0}M users)",
                        platform.platform,
                        platform.audience_size / 1_000_000.0
                    );
                    println!("   Content: {}", platform.content_type);
                    println!("   KPIs: {}", platform.kpis.join(", "));
                    println!();
                }
                println!(
                    "Posting frequency: {}",
                    marketing.social_media_presence.posting_frequency
                );
                println!(
                    "Engagement strategy: {}",
                    marketing.social_media_presence.engagement_strategy
                );
                println!();

                println!("🐙 ESTRATEGIA GITHUB");
                println!(
                    "─────────────────────────────────────────────────────────────────────────────"
                );
                println!(
                    "Open source approach: {}",
                    marketing.github_strategy.open_source_approach
                );
                println!();
                println!("Community building:");
                for strategy in &marketing.github_strategy.community_building {
                    println!("   • {}", strategy);
                }
                println!();
                println!("Target stars: {}", marketing.github_strategy.stars_target);
                println!("Target forks: {}", marketing.github_strategy.forks_target);
                println!();
            }

            println!("🎯 OPORTUNIDADES DE MERCADO");
            println!("─────────────────────────────────────────────");
            for (i, opp) in analysis.market_opportunities.iter().enumerate() {
                println!("{}. {}", i + 1, opp.opportunity_name);
                println!(
                    "   📊 Tamaño del mercado: ${:.2}B USD",
                    opp.market_size_usd / 1_000_000_000.0
                );
                println!("   🎯 % Addressable: {:.1}%", opp.addressable_percentage);
                println!(
                    "   💰 Revenue potencial anual: ${:.2}M USD",
                    opp.annual_revenue_potential_usd / 1_000_000.0
                );
                println!("   📈 CAGR: {:.1}%", opp.growth_rate_pct);
                println!("   ⚡ Dificultad: {}", opp.difficulty);
                println!();
            }

            println!("🏆 VENTAJAS COMPETITIVAS");
            println!("─────────────────────────────────────────────");
            for (i, adv) in analysis.competitive_advantages.iter().enumerate() {
                println!("{}. {}", i + 1, adv.advantage_name);
                println!("   💥 Impacto: {}", adv.impact);
                println!("   🎯 Diferenciación: {}", adv.differentiation);
                println!(
                    "   🛡️ Sostenible: {}",
                    if adv.sustainable {
                        "SÍ - Difícil de copiar"
                    } else {
                        "NO - Fácil de copiar"
                    }
                );
                println!();
            }

            println!("💰 ================================================");
            println!("💰 RESUMEN EJECUTIVO");
            println!("💰 ================================================");
            println!(
                "💎 Valor total del proyecto: ${:.2}M USD",
                analysis.estimated_project_value_usd / 1_000_000.0
            );
            println!(
                "📈 Revenue potencial anual: ${:.2}M USD",
                analysis.annual_business_value_usd / 1_000_000.0
            );
            println!(
                "🧠 Valor de IP única: ${:.2}M USD",
                analysis.ip_value_usd / 1_000_000.0
            );
            println!(
                "💰 Costo de desarrollo ahorrado: ${:.2}M USD",
                analysis.development_cost_saved_usd / 1_000_000.0
            );
            println!(
                "📊 Score de monetización: {:.1}/100",
                analysis.monetization_score
            );
            println!("💰 ================================================\n");

            assert!(analysis.estimated_project_value_usd > 0.0);
            assert!(analysis.monetization_score > 0.0);
            assert!(!analysis.market_opportunities.is_empty());
            assert!(!analysis.competitive_advantages.is_empty());
        }
        Err(e) => {
            panic!("❌ Error en análisis monetario: {}", e);
        }
    }
}
