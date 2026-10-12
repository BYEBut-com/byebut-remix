#![allow(deprecated)]
use byebut_sidecar::modules::local_ai::{LocalAiClassifier, LocalAiConfig};

fn main() {
    println!("\n=======================================================");
    println!("   BYEBUT RUST LOCAL-AI ENGINE - LIVE DEMONSTRATION    ");
    println!("   100% Zero-Cloud Egress | Sub-millisecond Latency    ");
    println!("=======================================================\n");

    let classifier = LocalAiClassifier::new(LocalAiConfig::default());

    let test_cases = vec![
        (
            "CASO 1 (Inofensivo)",
            "Hola ma, ya termine la tarea de matematicas, voy a merendar con tostadas.",
        ),
        (
            "CASO 2 (Bullying / Acoso)",
            "Sos un perdedor inutil, nadie te quiere aca, desaparece y no vuelvas.",
        ),
        (
            "CASO 3 (Riesgo Critico / Distress)",
            "Ya no aguanto mas esta vida, me quiero lastimar y desaparecer de verdad.",
        ),
    ];

    for (label, text) in test_cases {
        let eval = classifier.evaluate(text);

        println!("-------------------------------------------------------");
        println!("[{}]", label);
        println!("Texto evaluado: \"{}\"", text);
        println!("Severidad: {:?}", eval.highest_severity);
        println!("Polaridad de Sentimiento: {:?}", eval.sentiment_polarity);
        println!("Score de Sentimiento: {:.2}", eval.sentiment_score);
        println!("Accion recomendada: {:?}", eval.recommended_action);
        println!("Riesgos detectados: {:?}", eval.detected_risks);
        println!(
            "Tiempo de procesamiento: {} microsegundos ({:.3} ms)",
            eval.latency_micros,
            eval.latency_micros as f64 / 1000.0
        );
    }
    println!("-------------------------------------------------------\n");
    println!("DEMO COMPLETADA: Todos los casos procesados on-device.\n");
}
