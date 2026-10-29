//! Code Trainer - Entrenar modelo con código ByeBut
//!
//! Sistema para extraer código, generar preguntas, y crear dataset de entrenamiento
//!
//! 💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ

use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::PathBuf;

/// Configuración del Code Trainer
struct CodeTrainerConfig {
    /// Ruta al código fuente de ByeBut
    pub codebase_path: PathBuf,
    /// Archivos Rust a incluir
    pub rust_files: Vec<String>,
    /// Directorios a excluir
    pub exclude_dirs: Vec<String>,
    /// Modelo Ollama para generar preguntas
    pub ollama_model: String,
}

impl Default for CodeTrainerConfig {
    fn default() -> Self {
        Self {
            codebase_path: PathBuf::from(
                "C:\\Users\\byebu\\Desktop\\ByeBut Remix\\rust-sidecar\\src",
            ),
            rust_files: vec!["*.rs".to_string()],
            exclude_dirs: vec!["target".to_string(), ".git".to_string()],
            ollama_model: "mistral:7b-instruct-q4_K_M".to_string(),
        }
    }
}

/// Entrada de dataset de entrenamiento
struct TrainingEntry {
    pub instruction: String,
    pub input: String,
    pub output: String,
}

struct CodeTrainer {
    config: CodeTrainerConfig,
}

impl CodeTrainer {
    fn new(config: CodeTrainerConfig) -> Self {
        Self { config }
    }

    /// Extraer código de los archivos Rust
    fn extract_code(&self) -> HashMap<String, String> {
        println!("📂 Extrayendo código de: {:?}", self.config.codebase_path);
        let mut code_map = HashMap::new();

        // Buscar archivos .rs recursivamente
        if let Ok(entries) = fs::read_dir(&self.config.codebase_path) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().map_or(false, |ext| ext == "rs") {
                    if let Ok(content) = fs::read_to_string(&path) {
                        let file_name = path
                            .file_name()
                            .and_then(|n| n.to_str())
                            .unwrap_or("unknown")
                            .to_string();
                        code_map.insert(file_name.clone(), content);
                        println!("   ✅ Extraído: {}", file_name);
                    }
                }
            }
        }

        println!("📊 Total archivos extraídos: {}", code_map.len());
        code_map
    }

    /// Generar preguntas sobre el código
    fn generate_questions(&self, code_map: &HashMap<String, String>) -> Vec<TrainingEntry> {
        println!("🤖 Generando preguntas sobre el código...");
        let mut entries = Vec::new();

        for (file_name, code) in code_map {
            // Generar pregunta sobre el archivo
            let instruction = format!("Explica el archivo {} de ByeBut", file_name);
            let input = code.clone();
            let output = "TO BE GENERATED".to_string(); // Placeholder

            entries.push(TrainingEntry {
                instruction,
                input,
                output,
            });
        }

        println!("📊 Total preguntas generadas: {}", entries.len());
        entries
    }

    /// Generar respuestas usando Ollama
    async fn generate_responses(&self, entries: &mut Vec<TrainingEntry>) {
        println!("🤖 Generando respuestas con Ollama...");

        let client = reqwest::Client::new();
        let ollama_url = "http://localhost:11434/api/generate";

        let total_entries = entries.len();
        for (i, entry) in entries.iter_mut().enumerate() {
            println!("   Procesando {}/{}...", i + 1, total_entries);

            let prompt = format!(
                "Instruction: {}\n\nCode:\n{}\n\nExplica este código en 3-5 frases.",
                entry.instruction,
                entry.input.chars().take(2000).collect::<String>() // Limitar código
            );

            let body = serde_json::json!({
                "model": self.config.ollama_model,
                "prompt": prompt,
                "stream": false,
                "options": {
                    "temperature": 0.7,
                    "top_p": 0.9,
                    "top_k": 40,
                    "num_predict": 512
                }
            });

            match client.post(ollama_url).json(&body).send().await {
                Ok(response) => {
                    if response.status().is_success() {
                        if let Ok(json) = response.json::<serde_json::Value>().await {
                            if let Some(response_text) =
                                json.get("response").and_then(|r| r.as_str())
                            {
                                entry.output = response_text.to_string();
                                println!("      ✅ Respuesta generada");
                            }
                        }
                    } else {
                        println!("      ❌ Error HTTP: {}", response.status());
                        entry.output = "ERROR".to_string();
                    }
                }
                Err(e) => {
                    println!("      ❌ Error: {}", e);
                    entry.output = format!("ERROR: {}", e);
                }
            }
        }

        println!("✅ Respuestas generadas");
    }

    /// Guardar dataset en formato JSONL
    fn save_dataset(&self, entries: &Vec<TrainingEntry>, output_path: &str) {
        println!("💾 Guardando dataset en: {}", output_path);

        let mut file = fs::File::create(output_path).expect("No se pudo crear el archivo");

        for entry in entries {
            let json_line = serde_json::json!({
                "instruction": entry.instruction,
                "input": entry.input.chars().take(1000).collect::<String>(), // Limitar input
                "output": entry.output
            });

            writeln!(file, "{}", json_line).expect("No se pudo escribir");
        }

        println!("✅ Dataset guardado: {} entradas", entries.len());
    }
}

#[tokio::main]
async fn main() {
    println!("🧠 Code Trainer - Entrenar modelo con código ByeBut");
    println!("💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
    println!();

    let config = CodeTrainerConfig::default();
    let trainer = CodeTrainer::new(config);

    // Paso 1: Extraer código
    let code_map = trainer.extract_code();

    if code_map.is_empty() {
        println!("❌ No se encontraron archivos Rust");
        return;
    }

    // Paso 2: Generar preguntas
    let mut entries = trainer.generate_questions(&code_map);

    // Paso 3: Generar respuestas con Ollama
    trainer.generate_responses(&mut entries).await;

    // Paso 4: Guardar dataset
    trainer.save_dataset(&entries, "byebut_code_dataset.jsonl");

    println!();
    println!("🎯 Dataset creado: byebut_code_dataset.jsonl");
    println!("   Este dataset puede usarse para fine-tuning del modelo");
    println!();
    println!("💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
}
