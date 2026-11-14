//! Error Pattern Database - Base de Datos de Errores Conocidos y Fixes
//!
//! Este módulo implementa un sistema de base de datos de patrones de error
//! conocidos con sus soluciones correspondientes. Es el corazón del sistema
//! de reparación autónoma.
//!
//! # Características
//!
//! - Patrones de error para múltiples lenguajes (Rust, Python, JavaScript/TypeScript, Go, Java)
//! - Matches por regex sobre mensajes de error
//! - Fixes sugeridos con explicaciones
//! - Estadísticas de éxito de cada fix
//! - Sistema de aprendizaje (aprende de fixes exitosos)
//! - Persistencia opcional en disco

use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use tracing::{debug, info, warn};

/// Lenguaje de programación
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    Rust,
    Python,
    JavaScript,
    TypeScript,
    Go,
    Java,
    Cpp,
    Other,
}

impl Language {
    /// Detectar lenguaje desde extensión de archivo
    pub fn from_extension(ext: &str) -> Self {
        match ext.to_lowercase().as_str() {
            "rs" => Language::Rust,
            "py" => Language::Python,
            "js" | "jsx" => Language::JavaScript,
            "ts" | "tsx" => Language::TypeScript,
            "go" => Language::Go,
            "java" => Language::Java,
            "cpp" | "cc" | "cxx" | "hpp" | "h" => Language::Cpp,
            _ => Language::Other,
        }
    }

    /// Detectar lenguaje desde nombre de archivo
    pub fn from_filename(filename: &str) -> Self {
        if let Some(ext) = filename.rsplit('.').next() {
            Self::from_extension(ext)
        } else {
            Language::Other
        }
    }
}

/// Patrón de error con su solución
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ErrorPattern {
    /// ID único del patrón
    pub pattern_id: String,
    /// Lenguaje
    pub language: Language,
    /// Regex para matchear el error
    pub error_pattern: String,
    /// Descripción del error
    pub description: String,
    /// Sugerencia de fix (puede contener placeholders {file}, {line}, {error})
    pub fix_suggestion: String,
    /// Explicación de por qué funciona el fix
    pub fix_explanation: String,
    /// Severidad del error
    pub severity: ErrorSeverity,
    /// Número de veces que este fix fue exitoso
    pub success_count: u32,
    /// Número de veces que este fix fue intentado
    pub attempt_count: u32,
    /// Timestamp de última actualización
    pub last_updated: String,
}

/// Severidad del error
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ErrorSeverity {
    Low,
    Medium,
    High,
    Critical,
}

/// Resultado de búsqueda de patrón
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PatternMatch {
    pub pattern: ErrorPattern,
    pub match_groups: HashMap<String, String>,
    pub confidence: f64, // 0.0 - 1.0
}

/// Configuración de la base de datos
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ErrorPatternDatabaseConfig {
    /// Habilitar persistencia en disco
    pub enable_persistence: bool,
    /// Ruta del archivo de persistencia
    pub persistence_path: String,
    /// Habilitar aprendizaje automático
    pub enable_learning: bool,
    /// Umbral de confianza mínimo para sugerir un fix
    pub min_confidence_threshold: f64,
}

impl Default for ErrorPatternDatabaseConfig {
    fn default() -> Self {
        Self {
            enable_persistence: false,
            persistence_path: ".error_patterns.json".to_string(),
            enable_learning: true,
            min_confidence_threshold: 0.7,
        }
    }
}

/// Base de datos de patrones de error
pub struct ErrorPatternDatabase {
    patterns: Arc<RwLock<HashMap<String, ErrorPattern>>>,
    /// Índice por lenguaje
    patterns_by_language: Arc<RwLock<HashMap<Language, Vec<String>>>>,
    /// Regex cache (compilados)
    regex_cache: Arc<RwLock<HashMap<String, Regex>>>,
    config: ErrorPatternDatabaseConfig,
}

impl ErrorPatternDatabase {
    /// Crear nueva base de datos con patrones predefinidos
    pub fn new(config: ErrorPatternDatabaseConfig) -> Self {
        let db = Self {
            patterns: Arc::new(RwLock::new(HashMap::new())),
            patterns_by_language: Arc::new(RwLock::new(HashMap::new())),
            regex_cache: Arc::new(RwLock::new(HashMap::new())),
            config,
        };

        // Cargar patrones predefinidos
        db.load_predefined_patterns();

        db
    }

    /// Crear con configuración por defecto
    pub fn default() -> Self {
        Self::new(ErrorPatternDatabaseConfig::default())
    }

    /// Cargar patrones predefinidos
    fn load_predefined_patterns(&self) {
        let predefined = Self::get_predefined_patterns();

        for pattern in predefined {
            self.add_pattern(pattern);
        }

        info!(
            "Loaded {} predefined error patterns",
            self.patterns
                .read()
                .unwrap_or_else(|e| e.into_inner())
                .len()
        );
    }

    /// Obtener patrones predefinidos
    fn get_predefined_patterns() -> Vec<ErrorPattern> {
        vec![
            // ===== RUST PATTERNS =====
            ErrorPattern {
                pattern_id: "rust_use_of_mutated_value".to_string(),
                language: Language::Rust,
                error_pattern: r"use of `(?:mut )?(\w+)`.*after move".to_string(),
                description: "Variable usada después de ser movida (ownership issue)".to_string(),
                fix_suggestion: "Clonar antes de mover: let {0}_clone = {0}.clone();".to_string(),
                fix_explanation: "Rust ownership: usa .clone() para crear una copia antes de mover el valor".to_string(),
                severity: ErrorSeverity::High,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "rust_borrow_must_live".to_string(),
                language: Language::Rust,
                error_pattern: r"borrowed value does not live long enough".to_string(),
                description: "Lifetime issue: referencia no vive lo suficiente".to_string(),
                fix_suggestion: "Usar 'a: Vec<T> en lugar de &'a Vec<T> o agregar lifetime parameters".to_string(),
                fix_explanation: "El borrow checker detectó que la referencia es usada después de que el dueño muere. Considera owned types o lifetimes explícitos".to_string(),
                severity: ErrorSeverity::High,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "rust_trait_not_implemented".to_string(),
                language: Language::Rust,
                error_pattern: r"the trait `(\w+)` is not implemented for `(\w+)`".to_string(),
                description: "Trait no implementado para el tipo".to_string(),
                fix_suggestion: "impl {0} for {1} {{ ... }}".to_string(),
                fix_explanation: "Implementa el trait {0} para el tipo {1}".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "rust_unused_variable".to_string(),
                language: Language::Rust,
                error_pattern: r"unused variable: `(\w+)`".to_string(),
                description: "Variable declarada pero no usada".to_string(),
                fix_suggestion: "Prefijar con underscore: let _{0} = ... o usar _{0} = ...".to_string(),
                fix_explanation: "Rust no permite variables no usadas. Prefija con _ para silenciar el warning".to_string(),
                severity: ErrorSeverity::Low,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "rust_missing_return".to_string(),
                language: Language::Rust,
                error_pattern: r"expected .*, found .*\nhelp: consider using `;` here".to_string(),
                description: "Missing return statement o semicolon".to_string(),
                fix_suggestion: "Agregar return explicito o remover ; si es una expresión".to_string(),
                fix_explanation: "Rust distingue entre statements (;) y expressions. Agrega return o ajusta la sintaxis".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "rust_type_mismatch".to_string(),
                language: Language::Rust,
                error_pattern: r"expected `(\w+)`, found `(\w+)`".to_string(),
                description: "Mismatch de tipos".to_string(),
                fix_suggestion: "Convertir tipo: let x: {0} = y as {0}; o cambiar el tipo declarado".to_string(),
                fix_explanation: "Los tipos no coinciden. Usa as casting o cambia el tipo".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "rust_missing_derive".to_string(),
                language: Language::Rust,
                error_pattern: r"the trait `(\w+)` is not implemented for `\w+`.*help: consider deriving".to_string(),
                description: "Trait no implementado pero puede derivarse".to_string(),
                fix_suggestion: "Agregar #[derive({0})] arriba de la struct/enum".to_string(),
                fix_explanation: "El trait {0} puede derivarse automáticamente con #[derive({0})]".to_string(),
                severity: ErrorSeverity::Low,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "rust_cannot_find".to_string(),
                language: Language::Rust,
                error_pattern: r"cannot find (\w+) in this scope".to_string(),
                description: "Variable o función no encontrada en scope".to_string(),
                fix_suggestion: "Verificar spelling, importar el módulo, o declarar la variable".to_string(),
                fix_explanation: "El nombre {0} no existe en el scope actual. Verifica imports, spelling o declaración".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },

            // ===== PYTHON PATTERNS =====
            ErrorPattern {
                pattern_id: "python_indentation_error".to_string(),
                language: Language::Python,
                error_pattern: r"IndentationError: (expected an indented block|unexpected indent)".to_string(),
                description: "Error de indentación en Python".to_string(),
                fix_suggestion: "Ajustar indentación: usar 4 espacios por nivel".to_string(),
                fix_explanation: "Python usa indentación estricta. Usa 4 espacios consistentemente".to_string(),
                severity: ErrorSeverity::High,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "python_name_error".to_string(),
                language: Language::Python,
                error_pattern: r"NameError: name '(\w+)' is not defined".to_string(),
                description: "Variable no definida".to_string(),
                fix_suggestion: "Definir la variable antes de usarla o verificar spelling".to_string(),
                fix_explanation: "La variable {0} no está definida en el scope actual".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "python_type_error".to_string(),
                language: Language::Python,
                error_pattern: r"TypeError: (unsupported operand type|can only concatenate)".to_string(),
                description: "Error de tipo en operación".to_string(),
                fix_suggestion: "Convertir tipos: str(x), int(x), float(x) antes de la operación".to_string(),
                fix_explanation: "Los tipos no son compatibles para la operación. Convierte antes de usar".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "python_attribute_error".to_string(),
                language: Language::Python,
                error_pattern: r"AttributeError: '(\w+)' object has no attribute '(\w+)'".to_string(),
                description: "Objeto no tiene el atributo solicitado".to_string(),
                fix_suggestion: "Verificar tipo del objeto o usar el atributo correcto".to_string(),
                fix_explanation: "El objeto de tipo {0} no tiene el atributo {1}".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "python_import_error".to_string(),
                language: Language::Python,
                error_pattern: r"ModuleNotFoundError: No module named '(\w+)'".to_string(),
                description: "Módulo no encontrado".to_string(),
                fix_suggestion: "Instalar el módulo: pip install {0} o verificar el import".to_string(),
                fix_explanation: "El módulo {0} no está instalado. Instálalo con pip install {0}".to_string(),
                severity: ErrorSeverity::High,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },

            // ===== JAVASCRIPT/TYPESCRIPT PATTERNS =====
            ErrorPattern {
                pattern_id: "js_undefined_property".to_string(),
                language: Language::JavaScript,
                error_pattern: r"Cannot read properties of (undefined|null)".to_string(),
                description: "Acceso a propiedad de undefined/null".to_string(),
                fix_suggestion: "Usar optional chaining: obj?.prop o validación previa".to_string(),
                fix_explanation: "El objeto es undefined/null. Usa optional chaining ?. o valida antes".to_string(),
                severity: ErrorSeverity::High,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "js_type_error_not_function".to_string(),
                language: Language::JavaScript,
                error_pattern: r"TypeError: (\w+) is not a function".to_string(),
                description: "Llamada a algo que no es función".to_string(),
                fix_suggestion: "Verificar que {0} sea una función o cambiar el método llamado".to_string(),
                fix_explanation: "{0} no es una función. Verifica que esté definida correctamente".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "ts_property_not_exists".to_string(),
                language: Language::TypeScript,
                error_pattern: r"Property '(\w+)' does not exist on type '(\w+)'".to_string(),
                description: "Propiedad no existe en el tipo TypeScript".to_string(),
                fix_suggestion: "Agregar la propiedad al tipo o usar type assertion (obj as any)".to_string(),
                fix_explanation: "La propiedad {0} no está definida en el tipo {1}".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "ts_type_assignability".to_string(),
                language: Language::TypeScript,
                error_pattern: r"Type '(\w+)' is not assignable to type '(\w+)'".to_string(),
                description: "Tipo no asignable en TypeScript".to_string(),
                fix_suggestion: "Usar type assertion: value as {1} o corregir el tipo".to_string(),
                fix_explanation: "El tipo {0} no es compatible con {1}".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },

            // ===== GO PATTERNS =====
            ErrorPattern {
                pattern_id: "go_undeclared_name".to_string(),
                language: Language::Go,
                error_pattern: r"undeclared name: (\w+)".to_string(),
                description: "Nombre no declarado en Go".to_string(),
                fix_suggestion: "Declarar la variable: var {0} ... o verificar spelling".to_string(),
                fix_explanation: "El nombre {0} no está declarado. Go requiere declaración explícita".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "go_package_not_found".to_string(),
                language: Language::Go,
                error_pattern: r"cannot find package".to_string(),
                description: "Paquete Go no encontrado".to_string(),
                fix_suggestion: "Ejecutar: go get package_name o verificar GOPATH".to_string(),
                fix_explanation: "El paquete no está disponible. Instálalo con go get".to_string(),
                severity: ErrorSeverity::High,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },

            // ===== JAVA PATTERNS =====
            ErrorPattern {
                pattern_id: "java_cannot_find_symbol".to_string(),
                language: Language::Java,
                error_pattern: r"cannot find symbol.*symbol:\s*(class|variable|method)\s+(\w+)".to_string(),
                description: "Símbolo no encontrado en Java".to_string(),
                fix_suggestion: "Importar la clase, declarar la variable o definir el método".to_string(),
                fix_explanation: "El símbolo {2} no existe. Verifica imports y definiciones".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
            ErrorPattern {
                pattern_id: "java_incompatible_types".to_string(),
                language: Language::Java,
                error_pattern: r"incompatible types: (\w+) cannot be converted to (\w+)".to_string(),
                description: "Tipos incompatibles en Java".to_string(),
                fix_suggestion: "Usar casting: ({1}) value o cambiar el tipo".to_string(),
                fix_explanation: "No se puede convertir {0} a {1}".to_string(),
                severity: ErrorSeverity::Medium,
                success_count: 0,
                attempt_count: 0,
                last_updated: chrono::Utc::now().to_rfc3339(),
            },
        ]
    }

    /// Agregar un patrón a la base de datos
    pub fn add_pattern(&self, pattern: ErrorPattern) {
        let pattern_id = pattern.pattern_id.clone();
        let language = pattern.language;

        // Agregar al mapa principal
        {
            let mut patterns = self.patterns.write().unwrap_or_else(|e| e.into_inner());
            patterns.insert(pattern_id.clone(), pattern);
        }

        // Actualizar índice por lenguaje
        {
            let mut by_lang = self
                .patterns_by_language
                .write()
                .unwrap_or_else(|e| e.into_inner());
            by_lang
                .entry(language)
                .or_insert_with(Vec::new)
                .push(pattern_id.clone());
        }

        debug!("Added error pattern: {}", pattern_id);
    }

    /// Buscar patrones que matcheen un mensaje de error
    pub fn find_patterns(&self, error_message: &str, language: Language) -> Vec<PatternMatch> {
        let mut matches = Vec::new();

        // Obtener patrones del lenguaje
        let pattern_ids = {
            let by_lang = self
                .patterns_by_language
                .read()
                .unwrap_or_else(|e| e.into_inner());
            by_lang.get(&language).cloned().unwrap_or_default()
        };

        let patterns = self.patterns.read().unwrap_or_else(|e| e.into_inner());

        for pattern_id in pattern_ids {
            if let Some(pattern) = patterns.get(&pattern_id) {
                if let Some(regex) = self.get_or_compile_regex(&pattern.error_pattern) {
                    if let Some(captures) = regex.captures(error_message) {
                        let mut match_groups = HashMap::new();
                        for (i, group) in captures.iter().enumerate() {
                            if let Some(g) = group {
                                match_groups.insert(i.to_string(), g.as_str().to_string());
                            }
                        }

                        // Calcular confianza basado en número de capturas
                        let confidence = if match_groups.is_empty() {
                            0.6
                        } else {
                            0.6 + (match_groups.len() as f64 * 0.1).min(0.4)
                        };

                        matches.push(PatternMatch {
                            pattern: pattern.clone(),
                            match_groups,
                            confidence,
                        });
                    }
                }
            }
        }

        // Ordenar por confianza y severidad
        matches.sort_by(|a, b| {
            b.confidence
                .partial_cmp(&a.confidence)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| b.pattern.severity.cmp(&a.pattern.severity).reverse())
        });

        matches
    }

    /// Obtener o compilar regex del cache
    fn get_or_compile_regex(&self, pattern: &str) -> Option<Regex> {
        {
            let cache = self.regex_cache.read().unwrap_or_else(|e| e.into_inner());
            if let Some(regex) = cache.get(pattern) {
                return Some(regex.clone());
            }
        }

        // Compilar y cachear
        match Regex::new(pattern) {
            Ok(regex) => {
                let mut cache = self.regex_cache.write().unwrap_or_else(|e| e.into_inner());
                cache.insert(pattern.to_string(), regex.clone());
                Some(regex)
            }
            Err(e) => {
                warn!("Failed to compile regex pattern '{}': {}", pattern, e);
                None
            }
        }
    }

    /// Registrar éxito de un fix (learning)
    pub fn record_fix_success(&self, pattern_id: &str) {
        if self.config.enable_learning {
            let mut patterns = self.patterns.write().unwrap_or_else(|e| e.into_inner());
            if let Some(pattern) = patterns.get_mut(pattern_id) {
                pattern.success_count += 1;
                pattern.attempt_count += 1;
                pattern.last_updated = chrono::Utc::now().to_rfc3339();
                info!(
                    "Recorded success for pattern {}: {}/{} success rate",
                    pattern_id, pattern.success_count, pattern.attempt_count
                );
            }
        }
    }

    /// Registrar fallo de un fix (learning)
    pub fn record_fix_failure(&self, pattern_id: &str) {
        if self.config.enable_learning {
            let mut patterns = self.patterns.write().unwrap_or_else(|e| e.into_inner());
            if let Some(pattern) = patterns.get_mut(pattern_id) {
                pattern.attempt_count += 1;
                pattern.last_updated = chrono::Utc::now().to_rfc3339();
                debug!("Recorded failure for pattern {}", pattern_id);
            }
        }
    }

    /// Obtener estadísticas de la base de datos
    pub fn get_stats(&self) -> serde_json::Value {
        let patterns = self.patterns.read().unwrap_or_else(|e| e.into_inner());
        let by_lang = self
            .patterns_by_language
            .read()
            .unwrap_or_else(|e| e.into_inner());

        let total_patterns = patterns.len();
        let mut lang_counts = HashMap::new();

        for (lang, ids) in by_lang.iter() {
            lang_counts.insert(format!("{:?}", lang), ids.len());
        }

        let total_attempts: u32 = patterns.values().map(|p| p.attempt_count).sum();
        let total_successes: u32 = patterns.values().map(|p| p.success_count).sum();
        let success_rate = if total_attempts > 0 {
            total_successes as f64 / total_attempts as f64
        } else {
            0.0
        };

        serde_json::json!({
            "total_patterns": total_patterns,
            "patterns_by_language": lang_counts,
            "total_fix_attempts": total_attempts,
            "total_fix_successes": total_successes,
            "overall_success_rate": success_rate,
        })
    }

    /// Persistir patrones en disco (si está habilitado)
    pub fn persist(&self) -> Result<(), String> {
        if !self.config.enable_persistence {
            return Ok(());
        }

        let patterns = self.patterns.read().unwrap_or_else(|e| e.into_inner());
        let patterns_vec: Vec<&ErrorPattern> = patterns.values().collect();

        let json = serde_json::to_string_pretty(&patterns_vec)
            .map_err(|e| format!("Failed to serialize patterns: {}", e))?;

        std::fs::write(&self.config.persistence_path, json)
            .map_err(|e| format!("Failed to write patterns to disk: {}", e))?;

        info!(
            "Persisted {} error patterns to {}",
            patterns_vec.len(),
            self.config.persistence_path
        );
        Ok(())
    }

    /// Cargar patrones desde disco (si está habilitado)
    pub fn load_from_disk(&self) -> Result<(), String> {
        if !self.config.enable_persistence {
            return Ok(());
        }

        let json = std::fs::read_to_string(&self.config.persistence_path)
            .map_err(|e| format!("Failed to read patterns from disk: {}", e))?;

        let patterns: Vec<ErrorPattern> = serde_json::from_str(&json)
            .map_err(|e| format!("Failed to deserialize patterns: {}", e))?;

        let count = patterns.len();
        for pattern in patterns {
            self.add_pattern(pattern);
        }

        info!("Loaded {} error patterns from disk", count);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_language_from_extension() {
        assert_eq!(Language::from_extension("rs"), Language::Rust);
        assert_eq!(Language::from_extension("py"), Language::Python);
        assert_eq!(Language::from_extension("js"), Language::JavaScript);
        assert_eq!(Language::from_extension("ts"), Language::TypeScript);
        assert_eq!(Language::from_extension("go"), Language::Go);
        assert_eq!(Language::from_extension("java"), Language::Java);
        assert_eq!(Language::from_extension("unknown"), Language::Other);
    }

    #[test]
    fn test_database_initialization() {
        let db = ErrorPatternDatabase::default();
        let stats = db.get_stats();
        assert!(stats["total_patterns"].as_u64().unwrap() > 0);
    }

    #[test]
    fn test_find_rust_pattern() {
        let db = ErrorPatternDatabase::default();
        let error_msg = "use of `x` after move";
        let matches = db.find_patterns(error_msg, Language::Rust);
        assert!(!matches.is_empty());
        assert!(matches[0].confidence >= 0.6);
    }

    #[test]
    fn test_find_python_pattern() {
        let db = ErrorPatternDatabase::default();
        let error_msg = "NameError: name 'foo' is not defined";
        let matches = db.find_patterns(error_msg, Language::Python);
        assert!(!matches.is_empty());
    }

    #[test]
    fn test_learning_system() {
        let db = ErrorPatternDatabase::default();
        db.record_fix_success("rust_use_of_mutated_value");
        db.record_fix_failure("rust_use_of_mutated_value");

        let stats = db.get_stats();
        assert!(stats["total_fix_attempts"].as_u64().unwrap() >= 2);
    }
}
