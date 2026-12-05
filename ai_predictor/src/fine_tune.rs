//! Fine-tuning de Mistral 7B con código ByeBut
//!
//! Entrena el modelo para entender la arquitectura específica de ByeBut
//! usando Candle (CPU-only, sin GPU)

use std::fs;
use std::io::Write;

fn main() {
    println!("[TRAIN] Fine-tuning de Mistral 7B con código ByeBut");
    println!("[!] ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
    println!();

    // Paso 1: Recolectar código ByeBut
    println!("[STEP 1] Recolectando código ByeBut...");
    let codebase = collect_codebase();
    println!("[OK] {} archivos de código recolectados", codebase.len());

    // Paso 1.5: Recolectar AGENTS.md (documentación de predictores y orquestadores)
    println!("[STEP 1.5] Recolectando AGENTS.md...");
    let agents_content = collect_agents_md();
    println!(
        "[OK] AGENTS.md recolectado ({} caracteres)",
        agents_content.len()
    );

    // Paso 2: Crear dataset de entrenamiento
    println!("[STEP 2] Creando dataset de entrenamiento...");
    let dataset = create_training_dataset(&codebase, &agents_content);
    println!("[OK] {} ejemplos de entrenamiento creados", dataset.len());

    // Paso 3: Guardar dataset
    println!("[STEP 3] Guardando dataset...");
    match save_dataset(&dataset, "byebut_training_data.jsonl") {
        Ok(_) => println!("[OK] Dataset guardado en byebut_training_data.jsonl"),
        Err(e) => eprintln!("[ERROR] Guardando dataset: {}", e),
    }

    // Paso 4: Instrucciones para fine-tuning
    println!("\n[INFO] Para completar el fine-tuning:");
    println!("1. Instalar ollama: curl -fsSL https://ollama.com/install.sh | sh");
    println!("2. Descargar Mistral 7B: ollama pull mistral:7b-instruct-q4_K_M");
    println!("3. Fine-tunar con ollama:");
    println!("   ollama create byebut-mistral -f Modelfile");
    println!("\n[INFO] Modelfile de ejemplo:");
    println!("FROM mistral:7b-instruct-q4_K_M");
    println!("PARAMETER temperature 0.7");
    println!("PARAMETER top_p 0.9");
    println!("PARAMETER num_ctx 4096");
    println!("LICENSE \"\"");
    println!("\n[!] ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
}

fn collect_codebase() -> Vec<(String, String)> {
    let mut codebase = Vec::new();

    // Recolectar proyectos del workspace - búsqueda recursiva.
    // NOTA: rust-sidecar/ es LEGACY (excluido del workspace Cargo, no compila
    // en CI) — entrenar con él ensucia el dataset con código muerto.
    let dirs = vec![
        "../rust-media-sidecar",
        "../rust-shared-modules",
        "../rust-autonomous-sidecar",
        "../rust-prediction-sidecar",
        "../rust-dev-core-gateway",
        "../rust-game-dev-sidecar",
        "../crates/byebut-chain-node",
        "../rust-sidecar-core",
        "../server",
        "../landing-next",
    ];

    println!(
        "[SCAN] Escaneando {} directorios recursivamente...",
        dirs.len()
    );

    for dir in dirs {
        if let Ok(entries) = fs::read_dir(dir) {
            let mut count = 0;
            for entry in entries.flatten() {
                let path = entry.path();

                // Si es directorio, buscar recursivamente
                if path.is_dir() {
                    count += collect_recursive(&path, &mut codebase);
                }
                // Si es archivo .rs, agregar
                else if path.extension().is_some_and(|ext| ext == "rs") {
                    if let Ok(content) = fs::read_to_string(&path) {
                        let relative_path = path.to_string_lossy().to_string();
                        codebase.push((relative_path, content));
                        count += 1;
                    }
                }
            }
            println!("[OK] {}: {} archivos Rust", dir, count);
        } else {
            println!("[SKIP] {} (no existe)", dir);
        }
    }

    codebase
}

fn collect_recursive(dir: &std::path::Path, codebase: &mut Vec<(String, String)>) -> usize {
    let mut count = 0;

    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();

            if path.is_dir() {
                count += collect_recursive(&path, codebase);
            } else if path.extension().is_some_and(|ext| ext == "rs") {
                if let Ok(content) = fs::read_to_string(&path) {
                    let relative_path = path.to_string_lossy().to_string();
                    codebase.push((relative_path, content));
                    count += 1;
                }
            }
        }
    }

    count
}

fn collect_agents_md() -> String {
    if let Ok(content) = fs::read_to_string("../AGENTS.md") {
        content
    } else {
        println!("[WARN] AGENTS.md no encontrado, usando contenido vacío");
        String::new()
    }
}

fn create_training_dataset(codebase: &[(String, String)], agents_content: &str) -> Vec<String> {
    let mut dataset = Vec::new();

    // Primero agregar AGENTS.md como contexto base
    let agents_snippet = agents_content.chars().take(8000).collect::<String>();
    let agents_example = format!(
        r#"{{"instruction":"Conoce el inventario completo de predictores, orquestadores y capacidades extraordinarias de ByeBut","input":"AGENTS.md: {}","output":""}}"#,
        agents_snippet
    );
    dataset.push(agents_example);

    // Luego agregar archivos de código
    for (file_path, content) in codebase {
        let code_snippet = content.chars().take(2000).collect::<String>();

        // JSON simple sin anidación de llaves
        let example = format!(
            r#"{{"instruction":"Analiza código ByeBut","input":"Archivo: {} Codigo: {} Contexto: Unified Prediction Engine, Meta-Orchestrator, Fusión Divina, Blockchain L1, Neural Media, BSRE, Fusion Engine, $BYE Token, Supabase, Nuclear IAEA","output":""}}"#,
            file_path, code_snippet
        );

        dataset.push(example);
    }

    dataset
}

fn save_dataset(dataset: &[String], filename: &str) -> std::io::Result<()> {
    let mut file = fs::File::create(filename)?;
    for example in dataset {
        writeln!(file, "{}", example)?;
    }
    Ok(())
}
