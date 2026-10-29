//! Expand Dataset - Expandir dataset ByeBut de 577 a 1000+ entradas
//!
//! Sistema para extraer código de módulos, generar preguntas, y crear dataset expandido
//! con categorías: Neural Media, Blockchain, Prediction, AI Orchestrator
//!
//! 💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ

use byebut_sidecar::modules::ollama_client::OllamaClient;
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::PathBuf;

/// Configuración del Expand Dataset
struct ExpandDatasetConfig {
    /// Ruta al código fuente de ByeBut modules
    pub codebase_path: PathBuf,
    /// Archivo dataset original
    pub original_dataset: PathBuf,
    /// Archivo dataset expandido de salida
    pub output_dataset: PathBuf,
    /// Categorías para clasificar módulos
    pub categories: Vec<String>,
    /// Modelo Ollama para generar outputs
    pub ollama_model: String,
}

impl Default for ExpandDatasetConfig {
    fn default() -> Self {
        Self {
            codebase_path: PathBuf::from(
                "C:\\Users\\byebu\\Desktop\\ByeBut Remix\\rust-sidecar\\src\\modules",
            ),
            original_dataset: PathBuf::from("byebut_code_dataset.jsonl"),
            output_dataset: PathBuf::from("byebut_code_dataset_expanded.jsonl"),
            categories: vec![
                "Neural Media".to_string(),
                "Blockchain".to_string(),
                "Prediction".to_string(),
                "AI Orchestrator".to_string(),
                "Security".to_string(),
                "ESG".to_string(),
                "Core".to_string(),
            ],
            ollama_model: "mistral:7b-instruct-q4_K_M".to_string(),
        }
    }
}

/// Entrada de dataset de entrenamiento
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct TrainingEntry {
    pub instruction: String,
    pub input: String,
    pub output: String,
    pub category: Option<String>,
}

/// Categorías de módulos basadas en nombres de archivos
fn categorize_module(file_name: &str) -> &'static str {
    let name_lower = file_name.to_lowercase();

    if name_lower.contains("media")
        || name_lower.contains("generation")
        || name_lower.contains("image")
        || name_lower.contains("video")
    {
        "Neural Media"
    } else if name_lower.contains("blockchain")
        || name_lower.contains("layer2")
        || name_lower.contains("token")
        || name_lower.contains("proof")
        || name_lower.contains("chain")
    {
        "Blockchain"
    } else if name_lower.contains("prediction")
        || name_lower.contains("learning")
        || name_lower.contains("forecast")
        || name_lower.contains("anticipation")
    {
        "Prediction"
    } else if name_lower.contains("orchestrator")
        || name_lower.contains("agent")
        || name_lower.contains("executor")
        || name_lower.contains("autonomous")
    {
        "AI Orchestrator"
    } else if name_lower.contains("security")
        || name_lower.contains("crypto")
        || name_lower.contains("sentry")
        || name_lower.contains("auth")
    {
        "Security"
    } else if name_lower.contains("esg")
        || name_lower.contains("co2")
        || name_lower.contains("sustainable")
        || name_lower.contains("climate")
    {
        "ESG"
    } else {
        "Core"
    }
}

/// Mapeo de módulos importantes a categorías específicas
fn get_important_modules() -> Vec<(&'static str, &'static str)> {
    vec![
        // Neural Media
        ("media_generation", "Neural Media"),
        ("content_generation_engine", "Neural Media"),
        // Blockchain
        ("layer2_token_engine", "Blockchain"),
        ("proof_of_reserves", "Blockchain"),
        ("blockchain", "Blockchain"),
        // Prediction
        ("prediction_engine", "Prediction"),
        ("prediction_learning", "Prediction"),
        ("domain_prediction_engines", "Prediction"),
        ("anticipation", "Prediction"),
        ("fatigue_predictor", "Prediction"),
        ("timing_predictor", "Prediction"),
        // AI Orchestrator
        ("ai_orchestrator", "AI Orchestrator"),
        ("extraordinary_orchestrator", "AI Orchestrator"),
        ("orchestrator", "AI Orchestrator"),
        ("executor", "AI Orchestrator"),
        ("autonomous_mode", "AI Orchestrator"),
        ("meta_orchestrator", "AI Orchestrator"),
        // Security
        ("security_sentry", "Security"),
        ("crypto_envelope", "Security"),
        ("security_middleware", "Security"),
        ("sentinel_security", "Security"),
        // ESG
        ("esg_reporting_engine", "ESG"),
        ("co2_tracker", "ESG"),
        ("sustainable_materials", "ESG"),
        // Core
        ("intelligence_engine", "Core"),
        ("rule_engine", "Core"),
        ("curfew_engine", "Core"),
        ("local_ai", "Core"),
    ]
}

struct ExpandDataset {
    config: ExpandDatasetConfig,
}

impl ExpandDataset {
    fn new(config: ExpandDatasetConfig) -> Self {
        Self { config }
    }

    /// Leer dataset original
    fn load_original_dataset(&self) -> Vec<TrainingEntry> {
        println!(
            "📂 Leyendo dataset original: {:?}",
            self.config.original_dataset
        );

        let mut entries = Vec::new();

        if self.config.original_dataset.exists() {
            if let Ok(content) = fs::read_to_string(&self.config.original_dataset) {
                for line in content.lines() {
                    if let Ok(entry) = serde_json::from_str::<TrainingEntry>(line) {
                        entries.push(entry);
                    }
                }
            }
        }

        println!("📊 Dataset original: {} entradas", entries.len());
        entries
    }

    /// Extraer código de los archivos Rust en modules/
    fn extract_code(&self) -> HashMap<String, String> {
        println!("📂 Extrayendo código de: {:?}", self.config.codebase_path);
        let mut code_map = HashMap::new();

        // Lista de módulos importantes a procesar
        let important_modules = get_important_modules();
        let important_names: std::collections::HashSet<_> =
            important_modules.iter().map(|(name, _)| *name).collect();

        // Buscar archivos .rs en modules/
        if let Ok(entries) = fs::read_dir(&self.config.codebase_path) {
            for entry in entries.flatten() {
                let path = entry.path();

                // Ignorar directorios
                if path.is_dir() {
                    continue;
                }

                if path.extension().map_or(false, |ext| ext == "rs") {
                    if let Ok(content) = fs::read_to_string(&path) {
                        let file_name = path
                            .file_name()
                            .and_then(|n| n.to_str())
                            .unwrap_or("unknown")
                            .to_string();

                        // Remover extensión .rs
                        let module_name = file_name.replace(".rs", "");

                        // Priorizar módulos importantes
                        if important_names.contains(module_name.as_str()) || code_map.len() < 50 {
                            code_map.insert(module_name, content);
                            println!("   ✅ Extraído: {}", file_name);
                        }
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

        for (module_name, code) in code_map {
            // Generar pregunta sobre el módulo
            let instruction = format!("Explica cómo funciona {} en ByeBut", module_name);
            let input = code.clone();
            let category = Some(categorize_module(module_name).to_string());
            let output = "TO BE GENERATED".to_string(); // Placeholder

            entries.push(TrainingEntry {
                instruction,
                input,
                output,
                category,
            });
        }

        println!("📊 Total preguntas generadas: {}", entries.len());
        entries
    }

    /// Validar longitud de entrada y salida
    fn validate_entry(entry: &TrainingEntry) -> bool {
        // Input < 10k chars
        if entry.input.len() > 10000 {
            return false;
        }
        // Output < 5k chars
        if entry.output.len() > 5000 {
            return false;
        }
        true
    }

    /// Generar respuestas usando Ollama
    async fn generate_responses(&self, entries: &mut Vec<TrainingEntry>) {
        println!("🤖 Generando respuestas con Ollama...");

        let client = OllamaClient::default();

        // Verificar que Ollama esté corriendo
        match client.health_check().await {
            Ok(true) => println!("✅ Ollama está corriendo"),
            Ok(false) => {
                println!("❌ Ollama no está corriendo. Usando placeholders.");
                return;
            }
            Err(e) => {
                println!("❌ Error conectando a Ollama: {}. Usando placeholders.", e);
                return;
            }
        }

        let total_entries = entries.len();
        for (i, entry) in entries.iter_mut().enumerate() {
            println!(
                "   Procesando {}/{}: {}...",
                i + 1,
                total_entries,
                entry.instruction
            );

            // Limitar código a 2000 chars para el prompt
            let code_snippet = entry.input.chars().take(2000).collect::<String>();

            let prompt = format!(
                "Instruction: {}\n\nCategory: {}\n\nCode:\n{}\n\nExplica este código en 3-5 frases. Enfócate en su propósito y arquitectura.",
                entry.instruction,
                entry.category.as_deref().unwrap_or("General"),
                code_snippet
            );

            match client.generate(&prompt).await {
                Ok(response) => {
                    entry.output = response;
                    println!("      ✅ Respuesta generada");
                }
                Err(e) => {
                    println!("      ❌ Error: {}", e);
                    entry.output = format!("ERROR: {}", e);
                }
            }
        }

        println!("✅ Respuestas generadas");
    }

    /// Combinar dataset original con nuevas entradas
    fn combine_datasets(
        &self,
        original: Vec<TrainingEntry>,
        new_entries: Vec<TrainingEntry>,
    ) -> Vec<TrainingEntry> {
        println!("🔄 Combinando datasets...");

        let mut combined = original;

        // Filtrar entradas inválidas del dataset original
        combined.retain(|e| Self::validate_entry(e));

        // Filtrar entradas nuevas
        let valid_new: Vec<_> = new_entries
            .into_iter()
            .filter(|e| Self::validate_entry(e))
            .collect();

        combined.extend(valid_new);

        println!("📊 Dataset combinado: {} entradas", combined.len());
        combined
    }

    /// Guardar dataset en formato JSONL
    fn save_dataset(&self, entries: &Vec<TrainingEntry>) {
        println!("💾 Guardando dataset en: {:?}", self.config.output_dataset);

        let mut file =
            fs::File::create(&self.config.output_dataset).expect("No se pudo crear el archivo");

        for entry in entries {
            let json_line = serde_json::to_string(entry).expect("No se pudo serializar");
            writeln!(file, "{}", json_line).expect("No se pudo escribir");
        }

        println!("✅ Dataset guardado: {} entradas", entries.len());
    }

    /// Generar estadísticas del dataset
    fn print_statistics(&self, entries: &Vec<TrainingEntry>) {
        println!();
        println!("📊 ESTADÍSTICAS DEL DATASET");
        println!("═════════════════════════════");
        println!("Total entradas: {}", entries.len());

        // Contar por categoría
        let mut category_counts: HashMap<String, usize> = HashMap::new();
        for entry in entries {
            if let Some(category) = &entry.category {
                *category_counts.entry(category.clone()).or_insert(0) += 1;
            } else {
                *category_counts
                    .entry("Sin categoría".to_string())
                    .or_insert(0) += 1;
            }
        }

        println!();
        println!("Por categoría:");
        for (category, count) in category_counts.iter() {
            println!("  {}: {}", category, count);
        }

        // Estadísticas de longitud
        let total_input_len: usize = entries.iter().map(|e| e.input.len()).sum();
        let total_output_len: usize = entries.iter().map(|e| e.output.len()).sum();
        let avg_input_len = total_input_len / entries.len();
        let avg_output_len = total_output_len / entries.len();

        println!();
        println!("Longitud promedio:");
        println!("  Input: {} chars", avg_input_len);
        println!("  Output: {} chars", avg_output_len);
        println!();
    }
}

#[tokio::main]
async fn main() {
    println!("🧠 Expand Dataset - Expandir dataset ByeBut de 577 a 1000+ entradas");
    println!("💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
    println!();

    let config = ExpandDatasetConfig::default();
    let expander = ExpandDataset::new(config);

    // Paso 1: Leer dataset original
    let original_entries = expander.load_original_dataset();

    // Paso 2: Extraer código de módulos
    let code_map = expander.extract_code();

    if code_map.is_empty() {
        println!("❌ No se encontraron archivos Rust");
        return;
    }

    // Paso 3: Generar preguntas
    let mut new_entries = expander.generate_questions(&code_map);

    // Paso 4: Generar respuestas con Ollama
    expander.generate_responses(&mut new_entries).await;

    // Paso 5: Combinar datasets
    let combined_entries = expander.combine_datasets(original_entries, new_entries);

    // Paso 6: Guardar dataset expandido
    expander.save_dataset(&combined_entries);

    // Paso 7: Imprimir estadísticas
    expander.print_statistics(&combined_entries);

    println!("🎯 Dataset expandido creado: byebut_code_dataset_expanded.jsonl");
    println!("   Este dataset puede usarse para fine-tuning del modelo");
    println!();
    println!("💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
}
