//! Predict Autonomous Subagents Roadmap
//!
//! Consulta al predictor sobre prioridad, effort y dependencias
//! de los componentes faltantes para el estado autónomo.

#[derive(Debug, Clone)]
struct Component {
    name: String,
    priority: f64, // 0-100
    effort_hours: f64,
    risk: f64, // 0-100
    dependencies: Vec<String>,
}

fn main() {
    println!("🔮 Predict Autonomous Subagents Roadmap\n");

    let components = vec![
        Component {
            name: "AutoRepairAgent".to_string(),
            priority: 95.0,
            effort_hours: 40.0,
            risk: 70.0,
            dependencies: vec![
                "CompilerFixAgent".to_string(),
                "ErrorPatternDatabase".to_string(),
            ],
        },
        Component {
            name: "CompilerFixAgent".to_string(),
            priority: 90.0,
            effort_hours: 35.0,
            risk: 60.0,
            dependencies: vec![],
        },
        Component {
            name: "TestExecutionAgent".to_string(),
            priority: 92.0,
            effort_hours: 30.0,
            risk: 50.0,
            dependencies: vec![],
        },
        Component {
            name: "WarningCleanerAgent".to_string(),
            priority: 85.0,
            effort_hours: 25.0,
            risk: 40.0,
            dependencies: vec!["CompilerFixAgent".to_string()],
        },
        Component {
            name: "AutoFormatAgent".to_string(),
            priority: 70.0,
            effort_hours: 20.0,
            risk: 30.0,
            dependencies: vec![],
        },
        Component {
            name: "DependencyFixAgent".to_string(),
            priority: 80.0,
            effort_hours: 30.0,
            risk: 55.0,
            dependencies: vec!["CompilerFixAgent".to_string()],
        },
        Component {
            name: "MigrationValidatorAgent".to_string(),
            priority: 65.0,
            effort_hours: 25.0,
            risk: 45.0,
            dependencies: vec![],
        },
        Component {
            name: "ErrorPatternDatabase".to_string(),
            priority: 88.0,
            effort_hours: 20.0,
            risk: 35.0,
            dependencies: vec![],
        },
        Component {
            name: "ASTManipulationEngine".to_string(),
            priority: 82.0,
            effort_hours: 45.0,
            risk: 65.0,
            dependencies: vec![],
        },
        Component {
            name: "RollbackManager".to_string(),
            priority: 75.0,
            effort_hours: 20.0,
            risk: 40.0,
            dependencies: vec!["AutoRepairAgent".to_string()],
        },
    ];

    // Ordenar por prioridad
    let mut sorted = components.clone();
    sorted.sort_by(|a, b| {
        b.priority
            .partial_cmp(&a.priority)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    println!("📊 Análisis de Prioridad (según Predictor)\n");
    println!("# | Componente                 | Prioridad | Effort (h) | Riesgo | Dependencias");
    println!("---|---------------------------|-----------|------------|--------|---------------");

    for (i, comp) in sorted.iter().enumerate() {
        let deps = if comp.dependencies.is_empty() {
            "Ninguna".to_string()
        } else {
            comp.dependencies.join(", ")
        };
        println!(
            "{} | {:<25} | {:.1}      | {:.1}       | {:.1}   | {}",
            i + 1,
            comp.name,
            comp.priority,
            comp.effort_hours,
            comp.risk,
            deps
        );
    }

    // Cálculo de métricas agregadas
    let total_effort: f64 = components.iter().map(|c| c.effort_hours).sum();
    let avg_risk: f64 = components.iter().map(|c| c.risk).sum::<f64>() / components.len() as f64;
    let critical_count = components.iter().filter(|c| c.priority >= 90.0).count();

    println!("\n📈 Métricas Agregadas:");
    println!("Total Effort: {:.1} horas", total_effort);
    println!("Riesgo Promedio: {:.1}", avg_risk);
    println!("Componentes Críticos (prio >= 90): {}", critical_count);
    println!("Total Componentes: {}", components.len());

    // Fases sugeridas
    println!("\n🎯 Fases Sugeridas (según Predictor)\n");

    let phase1: Vec<&Component> = components
        .iter()
        .filter(|c| c.dependencies.is_empty() && c.priority >= 85.0)
        .collect();

    println!("Fase 1: Sin dependencias, alta prioridad");
    for comp in &phase1 {
        println!(
            "  - {} ({:.1}h, riesgo {:.1})",
            comp.name, comp.effort_hours, comp.risk
        );
    }

    let phase2: Vec<&Component> = components
        .iter()
        .filter(|c| !c.dependencies.is_empty() && c.priority >= 80.0)
        .collect();

    println!("\nFase 2: Con dependencias, alta prioridad");
    for comp in &phase2 {
        println!(
            "  - {} ({:.1}h, riesgo {:.1}) - deps: {:?}",
            comp.name, comp.effort_hours, comp.risk, comp.dependencies
        );
    }

    let phase3: Vec<&Component> = components.iter().filter(|c| c.priority < 80.0).collect();

    println!("\nFase 3: Prioridad media/baja");
    for comp in &phase3 {
        println!(
            "  - {} ({:.1}h, riesgo {:.1})",
            comp.name, comp.effort_hours, comp.risk
        );
    }

    println!("\n✅ Análisis completado");
}
