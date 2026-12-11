//! Solidity Compiler - ByeBut Chain L1
//!
//! Este módulo implementa compilador de Solidity nativo:
//! - **Solidity Compiler Nativo**: Compilación de contratos Solidity
//! - **Bytecode Generation**: Generación de bytecode EVM
//! - **ABI Encoding/Decoding**: Codificación/decodificación de ABI
//! - **Gas Estimation**: Estimación de gas
//! - **Bytecode Optimization**: Optimización de bytecode
//!
//! ## Architecture
//!
//! - Compilación: <5s (para contratos medianos)
//! - Generación de bytecode: <100ms
//! - Estimación de gas: <50ms
//! - Optimización: <200ms
//!
//! ## Security
//!
//! - Análisis de seguridad estático
//! - Detección de vulnerabilidades comunes
//! - Validación de sintaxis
//! - Verificación de versiones
//! - Optimización segura

use serde::{Deserialize, Serialize};
use tracing::{debug, info};

/// Error específico de Solidity Compiler
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum SolidityCompilerError {
    /// Error de sintaxis
    SyntaxError(String),
    /// Error de parsing
    ParseError(String),
    /// Error en generación de bytecode
    BytecodeGenerationError(String),
    /// Error en generación de ABI
    AbiGenerationError(String),
    /// Error en estimación de gas
    GasEstimationError(String),
    /// Error en optimización
    OptimizationError(String),
    /// Versión de Solidity no soportada
    UnsupportedVersion(String),
    /// Error interno
    Internal(String),
}

impl std::fmt::Display for SolidityCompilerError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SolidityCompilerError::SyntaxError(msg) => write!(f, "Error de sintaxis: {}", msg),
            SolidityCompilerError::ParseError(msg) => write!(f, "Error de parsing: {}", msg),
            SolidityCompilerError::BytecodeGenerationError(msg) => {
                write!(f, "Error en generación de bytecode: {}", msg)
            }
            SolidityCompilerError::AbiGenerationError(msg) => {
                write!(f, "Error en generación de ABI: {}", msg)
            }
            SolidityCompilerError::GasEstimationError(msg) => {
                write!(f, "Error en estimación de gas: {}", msg)
            }
            SolidityCompilerError::OptimizationError(msg) => {
                write!(f, "Error en optimización: {}", msg)
            }
            SolidityCompilerError::UnsupportedVersion(ver) => {
                write!(f, "Versión de Solidity no soportada: {}", ver)
            }
            SolidityCompilerError::Internal(msg) => write!(f, "Error interno: {}", msg),
        }
    }
}

impl std::error::Error for SolidityCompilerError {}

/// Versión de Solidity
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SolidityVersion {
    /// Major version
    pub major: u32,
    /// Minor version
    pub minor: u32,
    /// Patch version
    pub patch: u32,
}

impl SolidityVersion {
    /// Crea una nueva versión
    pub fn new(major: u32, minor: u32, patch: u32) -> Self {
        Self {
            major,
            minor,
            patch,
        }
    }

    /// Parse desde string
    pub fn from_string(version: &str) -> Result<Self, SolidityCompilerError> {
        let parts: Vec<&str> = version.split('.').collect();
        if parts.len() != 3 {
            return Err(SolidityCompilerError::UnsupportedVersion(
                version.to_string(),
            ));
        }

        let major = parts[0]
            .parse::<u32>()
            .map_err(|_| SolidityCompilerError::UnsupportedVersion(version.to_string()))?;
        let minor = parts[1]
            .parse::<u32>()
            .map_err(|_| SolidityCompilerError::UnsupportedVersion(version.to_string()))?;
        let patch = parts[2]
            .parse::<u32>()
            .map_err(|_| SolidityCompilerError::UnsupportedVersion(version.to_string()))?;

        Ok(Self::new(major, minor, patch))
    }

    /// A string
    pub fn to_string(&self) -> String {
        format!("{}.{}.{}", self.major, self.minor, self.patch)
    }
}

/// Configuración del compilador
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompilerConfig {
    /// Versión de Solidity
    pub solidity_version: SolidityVersion,
    /// Nivel de optimización (0-3)
    pub optimization_level: u32,
    /// Habilitar optimización
    pub enable_optimization: bool,
    /// Habilitar análisis de seguridad
    pub enable_security_analysis: bool,
    /// Target EVM version
    pub evm_version: EvmVersion,
}

impl Default for CompilerConfig {
    fn default() -> Self {
        Self {
            solidity_version: SolidityVersion::new(0, 8, 20),
            optimization_level: 2,
            enable_optimization: true,
            enable_security_analysis: true,
            evm_version: EvmVersion::London,
        }
    }
}

/// Versión de EVM
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum EvmVersion {
    /// Byzantium
    Byzantium,
    /// Constantinople
    Constantinople,
    /// Petersburg
    Petersburg,
    /// Istanbul
    Istanbul,
    /// Berlin
    Berlin,
    /// London
    London,
    /// Paris (Merge)
    Paris,
    /// Shanghai
    Shanghai,
}

/// ABI de contrato
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContractAbi {
    /// Nombre del contrato
    pub contract_name: String,
    /// Funciones del contrato
    pub functions: Vec<FunctionAbi>,
    /// Eventos del contrato
    pub events: Vec<EventAbi>,
    /// Errores del contrato
    pub errors: Vec<ErrorAbi>,
}

/// ABI de función
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FunctionAbi {
    /// Nombre de la función
    pub name: String,
    /// Inputs
    pub inputs: Vec<ParamAbi>,
    /// Outputs
    pub outputs: Vec<ParamAbi>,
    /// Si es payable
    pub payable: bool,
    /// Si es view
    pub view: bool,
    /// Si es pure
    pub pure: bool,
}

/// ABI de parámetro
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParamAbi {
    /// Nombre del parámetro
    pub name: String,
    /// Tipo del parámetro
    pub param_type: String,
    /// Si es interno
    pub internal_type: Option<String>,
}

/// ABI de evento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventAbi {
    /// Nombre del evento
    pub name: String,
    /// Inputs
    pub inputs: Vec<ParamAbi>,
    /// Si es anónimo
    pub anonymous: bool,
}

/// ABI de error
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ErrorAbi {
    /// Nombre del error
    pub name: String,
    /// Inputs
    pub inputs: Vec<ParamAbi>,
}

/// Resultado de compilación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompilationResult {
    /// Bytecode del contrato
    pub bytecode: Vec<u8>,
    /// ABI del contrato
    pub abi: ContractAbi,
    /// Gas estimado para deployment
    pub deployment_gas: u64,
    /// Tamaño del bytecode
    pub bytecode_size: usize,
    /// Tiempo de compilación en ms
    pub compilation_time_ms: u64,
    /// Advertencias de seguridad
    pub security_warnings: Vec<String>,
    /// Compilador real utilizado (ej. "solc-js 0.8.26+commit.8a97fa7a")
    pub compiler: String,
}

/// Resultado de estimación de gas
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GasEstimationResult {
    /// Gas estimado
    pub gas_estimate: u64,
    /// Gas mínimo
    pub min_gas: u64,
    /// Gas máximo
    pub max_gas: u64,
    /// Tiempo de estimación en ms
    pub estimation_time_ms: u64,
}

/// Compilador de Solidity
pub struct SolidityCompiler {
    /// Configuración
    config: CompilerConfig,
}

impl SolidityCompiler {
    /// Crea un nuevo compilador
    pub fn new(config: CompilerConfig) -> Self {
        Self { config }
    }

    /// Compila código fuente de Solidity con solc real (binario nativo o solc-js vía Node).
    ///
    /// Devuelve error explícito si no hay solc disponible — nunca bytecode falso.
    pub fn compile(&self, source_code: &str) -> Result<CompilationResult, SolidityCompilerError> {
        let start = std::time::Instant::now();

        info!("Iniciando compilación de contrato Solidity (solc real)");

        // Validar versión de Solidity
        self.validate_solidity_version(source_code)?;

        // Compilación real vía solc
        let solc_out = self.compile_with_solc(source_code)?;

        // Parse el nombre del contrato (para elegir el contrato correcto del output)
        let contract_name = self.parse_contract_name(source_code).unwrap_or_default();

        // Generar ABI desde el output real de solc
        let abi = self.parse_solc_abi(&solc_out, &contract_name)?;

        // Bytecode real del output de solc
        let bytecode = self.extract_bytecode(&solc_out, &contract_name)?;
        let bytecode_size = bytecode.len();

        // Estimar gas de deployment (heurística estándar, no es medición real)
        let deployment_gas = self.estimate_deployment_gas(&bytecode);

        // Análisis de seguridad estático (heurístico, sobre el fuente)
        let security_warnings = if self.config.enable_security_analysis {
            self.analyze_security(source_code)?
        } else {
            Vec::new()
        };

        let compiler_version = solc_out
            .get("solc_version")
            .and_then(|v| v.as_str())
            .unwrap_or("solc")
            .to_string();

        let elapsed = start.elapsed();

        info!(
            "Compilación completada en {}ms ({} bytes, {})",
            elapsed.as_millis(),
            bytecode_size,
            compiler_version
        );

        Ok(CompilationResult {
            bytecode,
            abi,
            deployment_gas,
            bytecode_size,
            compilation_time_ms: elapsed.as_millis() as u64,
            security_warnings,
            compiler: compiler_version,
        })
    }

    /// ¿Hay un solc utilizable? (binario en PATH/SOLC_PATH o solc-js vía node)
    pub fn solc_available(&self) -> bool {
        self.find_solc_binary().is_some() || self.find_solc_js_dir().is_some()
    }

    /// Localiza `solc` binario: SOLC_PATH env o PATH del sistema.
    fn find_solc_binary(&self) -> Option<std::path::PathBuf> {
        if let Ok(p) = std::env::var("SOLC_PATH") {
            let pb = std::path::PathBuf::from(p);
            if pb.exists() {
                return Some(pb);
            }
        }
        // Buscar en PATH (Windows: where; Unix: which)
        let which = if cfg!(windows) { "where" } else { "which" };
        if let Ok(out) = crate::hidden_command::hidden_command(which).arg("solc").output() {
            if out.status.success() {
                let first = String::from_utf8_lossy(&out.stdout)
                    .lines()
                    .next()
                    .unwrap_or("")
                    .trim()
                    .to_string();
                if !first.is_empty() {
                    return Some(std::path::PathBuf::from(first));
                }
            }
        }
        None
    }

    /// Directorios candidatos con solc-js (node_modules/solc)
    fn solc_js_candidates(&self) -> Vec<std::path::PathBuf> {
        let mut dirs = Vec::new();
        if let Ok(d) = std::env::var("SOLC_JS_DIR") {
            dirs.push(std::path::PathBuf::from(d));
        }
        // Workspace root relative to this crate: rust-sidecar/../blockchain/node_modules
        let manifest = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        dirs.push(manifest.join("../blockchain/node_modules"));
        dirs.push(manifest.join("../node_modules"));
        dirs.push(std::path::PathBuf::from("node_modules"));
        dirs.push(std::path::PathBuf::from("../node_modules"));
        dirs
    }

    /// Primer directorio que contiene un solc-js usable
    fn find_solc_js_dir(&self) -> Option<std::path::PathBuf> {
        for dir in self.solc_js_candidates() {
            let solc_pkg = dir.join("solc");
            if solc_pkg.join("package.json").exists() {
                return Some(dir);
            }
            // El dir puede apuntar directo al paquete solc
            if dir.join("package.json").exists()
                && dir.file_name().map(|n| n == "solc").unwrap_or(false)
            {
                return dir.parent().map(|p| p.to_path_buf());
            }
        }
        None
    }

    /// Compila vía solc binario (`--standard-json`, JSON por stdin/stdout)
    fn compile_with_solc_binary(
        &self,
        source_code: &str,
    ) -> Result<serde_json::Value, SolidityCompilerError> {
        let solc_path = self
            .find_solc_binary()
            .ok_or_else(|| SolidityCompilerError::Internal("solc binary not found".to_string()))?;

        let input = serde_json::json!({
            "language": "Solidity",
            "sources": { "Contract.sol": { "content": source_code } },
            "settings": {
                "outputSelection": { "*": { "*": ["abi", "evm.bytecode.object"] } },
                "optimizer": { "enabled": self.config.enable_optimization, "runs": 200 }
            }
        });

        let mut child = crate::hidden_command::hidden_command(&solc_path)
            .arg("--standard-json")
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped())
            .spawn()
            .map_err(|e| SolidityCompilerError::Internal(format!("failed to spawn solc: {}", e)))?;

        use std::io::Write;
        child
            .stdin
            .as_mut()
            .unwrap()
            .write_all(input.to_string().as_bytes())
            .map_err(|e| {
                SolidityCompilerError::Internal(format!("failed to write solc stdin: {}", e))
            })?;

        let output = child
            .wait_with_output()
            .map_err(|e| SolidityCompilerError::Internal(format!("solc wait failed: {}", e)))?;

        if !output.status.success() {
            return Err(SolidityCompilerError::Internal(format!(
                "solc exited with {}: {}",
                output.status,
                String::from_utf8_lossy(&output.stderr)
            )));
        }

        let mut parsed: serde_json::Value = serde_json::from_slice(&output.stdout)
            .map_err(|e| SolidityCompilerError::Internal(format!("invalid solc output: {}", e)))?;

        // Anotar versión si podemos
        if let Ok(ver) = crate::hidden_command::hidden_command(&solc_path)
            .arg("--version")
            .output()
        {
            if ver.status.success() {
                let v = String::from_utf8_lossy(&ver.stdout);
                let vline = v.lines().find(|l| l.contains("Version")).unwrap_or("");
                parsed["solc_version"] = serde_json::Value::String(vline.trim().to_string());
            }
        }

        Ok(parsed)
    }

    /// Compila vía solc-js (Node + standard-json bridge script)
    fn compile_with_solc_js(
        &self,
        source_code: &str,
    ) -> Result<serde_json::Value, SolidityCompilerError> {
        let solc_dir = self.find_solc_js_dir().ok_or_else(|| {
            SolidityCompilerError::Internal("solc-js module not found".to_string())
        })?;

        // Escribir source + script + output en temp dir
        let tmp = std::env::temp_dir().join(format!(
            "solc_compile_{}_{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        ));
        std::fs::create_dir_all(&tmp)
            .map_err(|e| SolidityCompilerError::Internal(format!("tempdir: {}", e)))?;

        let src_path = tmp.join("Contract.sol");
        let out_path = tmp.join("output.json");
        let script_path = tmp.join("solc-compile.js");

        std::fs::write(&src_path, source_code)
            .map_err(|e| SolidityCompilerError::Internal(format!("write source: {}", e)))?;
        std::fs::write(&script_path, include_str!("solc-compile.js"))
            .map_err(|e| SolidityCompilerError::Internal(format!("write script: {}", e)))?;

        let result = crate::hidden_command::hidden_command("node")
            .arg(&script_path)
            .arg(&solc_dir)
            .arg(&src_path)
            .arg(&out_path)
            .output();

        let output = match result {
            Ok(o) => o,
            Err(e) => {
                let _ = std::fs::remove_dir_all(&tmp);
                return Err(SolidityCompilerError::Internal(format!(
                    "node spawn failed: {}",
                    e
                )));
            }
        };

        let code = output.status.code().unwrap_or(-1);
        let parsed = std::fs::read_to_string(&out_path)
            .ok()
            .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok());

        let _ = std::fs::remove_dir_all(&tmp);

        match (code, parsed) {
            (0, Some(v)) => Ok(v),
            (5, Some(v)) => {
                // Errores de compilación reales de solc
                let msgs: Vec<String> = v
                    .get("errors")
                    .and_then(|e| e.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter(|e| e.get("severity").and_then(|s| s.as_str()) == Some("error"))
                            .filter_map(|e| {
                                e.get("formattedMessage")
                                    .and_then(|m| m.as_str())
                                    .map(String::from)
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                Err(SolidityCompilerError::SyntaxError(if msgs.is_empty() {
                    "solc compilation failed".to_string()
                } else {
                    msgs.join("; ")
                }))
            }
            (_, Some(v)) => {
                let msgs: Vec<String> = v
                    .get("errors")
                    .and_then(|e| e.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|e| {
                                e.get("formattedMessage")
                                    .and_then(|m| m.as_str())
                                    .map(String::from)
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                Err(SolidityCompilerError::Internal(format!(
                    "solc-js failed: {}",
                    msgs.join("; ")
                )))
            }
            _ => Err(SolidityCompilerError::Internal(format!(
                "solc-js failed (exit {}): {}",
                code,
                String::from_utf8_lossy(&output.stderr)
            ))),
        }
    }

    /// Intenta solc binario; si no, solc-js. Error honesto si ninguno.
    fn compile_with_solc(
        &self,
        source_code: &str,
    ) -> Result<serde_json::Value, SolidityCompilerError> {
        if self.find_solc_binary().is_some() {
            match self.compile_with_solc_binary(source_code) {
                Ok(v) => return Ok(v),
                Err(e) => {
                    debug!("solc binary failed, trying solc-js: {}", e);
                }
            }
        }
        self.compile_with_solc_js(source_code)
    }

    /// Extrae el contrato compilado del output standard-json de solc.
    /// Devuelve (nombre_real, contrato). Elige el que matchea contract_name,
    /// o el primero disponible.
    fn solc_contract<'a>(
        &'a self,
        output: &'a serde_json::Value,
        contract_name: &str,
    ) -> Result<(&'a str, &'a serde_json::Value), SolidityCompilerError> {
        let contracts = output.get("contracts").ok_or_else(|| {
            SolidityCompilerError::Internal("solc output missing contracts".to_string())
        })?;

        let mut first: Option<(&str, &serde_json::Value)> = None;
        for (_file, file_contracts) in contracts.as_object().into_iter().flatten() {
            if let Some(map) = file_contracts.as_object() {
                for (name, c) in map {
                    if first.is_none() {
                        first = Some((name.as_str(), c));
                    }
                    if name == contract_name || name.ends_with(&format!(":{}", contract_name)) {
                        return Ok((name.as_str(), c));
                    }
                }
            }
        }
        first.ok_or_else(|| {
            SolidityCompilerError::Internal("solc produced no contracts".to_string())
        })
    }

    /// Bytecode de creación real (hex → bytes)
    fn extract_bytecode(
        &self,
        output: &serde_json::Value,
        contract_name: &str,
    ) -> Result<Vec<u8>, SolidityCompilerError> {
        let (_name, contract) = self.solc_contract(output, contract_name)?;
        let hex_str = contract
            .pointer("/evm/bytecode/object")
            .and_then(|v| v.as_str())
            .ok_or_else(|| {
                SolidityCompilerError::BytecodeGenerationError(
                    "solc output missing evm.bytecode.object".to_string(),
                )
            })?;

        if hex_str.contains("__") {
            return Err(SolidityCompilerError::BytecodeGenerationError(
                "Contract has unresolved library link references".to_string(),
            ));
        }

        let clean = hex_str.trim_start_matches("0x");
        hex::decode(clean).map_err(|e| {
            SolidityCompilerError::BytecodeGenerationError(format!("invalid bytecode hex: {}", e))
        })
    }

    /// Parsea el ABI real de solc (JSON) a ContractAbi
    fn parse_solc_abi(
        &self,
        output: &serde_json::Value,
        contract_name: &str,
    ) -> Result<ContractAbi, SolidityCompilerError> {
        let (_name, contract) = self.solc_contract(output, contract_name)?;
        let abi_json = contract.get("abi").ok_or_else(|| {
            SolidityCompilerError::AbiGenerationError("solc output missing abi".to_string())
        })?;

        let entries = abi_json.as_array().ok_or_else(|| {
            SolidityCompilerError::AbiGenerationError("abi is not an array".to_string())
        })?;

        let mut functions = Vec::new();
        let mut events = Vec::new();
        let mut errors = Vec::new();

        for entry in entries {
            let ty = entry.get("type").and_then(|t| t.as_str()).unwrap_or("");
            let name = entry
                .get("name")
                .and_then(|n| n.as_str())
                .unwrap_or("")
                .to_string();

            let parse_params = |key: &str| -> Vec<ParamAbi> {
                entry
                    .get(key)
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .map(|p| ParamAbi {
                                name: p
                                    .get("name")
                                    .and_then(|n| n.as_str())
                                    .unwrap_or("")
                                    .to_string(),
                                param_type: p
                                    .get("type")
                                    .and_then(|t| t.as_str())
                                    .unwrap_or("")
                                    .to_string(),
                                internal_type: p
                                    .get("internalType")
                                    .and_then(|t| t.as_str())
                                    .map(String::from),
                            })
                            .collect()
                    })
                    .unwrap_or_default()
            };

            match ty {
                "function" => {
                    let state_mut = entry
                        .get("stateMutability")
                        .and_then(|s| s.as_str())
                        .unwrap_or("");
                    functions.push(FunctionAbi {
                        name,
                        inputs: parse_params("inputs"),
                        outputs: parse_params("outputs"),
                        payable: state_mut == "payable",
                        view: state_mut == "view",
                        pure: state_mut == "pure",
                    });
                }
                "event" => {
                    events.push(EventAbi {
                        name,
                        inputs: parse_params("inputs"),
                        anonymous: entry
                            .get("anonymous")
                            .and_then(|a| a.as_bool())
                            .unwrap_or(false),
                    });
                }
                "error" => {
                    errors.push(ErrorAbi {
                        name,
                        inputs: parse_params("inputs"),
                    });
                }
                _ => {} // constructor, fallback, receive — no van al ABI de funciones
            }
        }

        Ok(ContractAbi {
            contract_name: if contract_name.is_empty() {
                self.solc_contract(output, contract_name)
                    .map(|(n, _)| n.to_string())
                    .unwrap_or_default()
            } else {
                contract_name.to_string()
            },
            functions,
            events,
            errors,
        })
    }

    /// Valida la versión de Solidity
    fn validate_solidity_version(&self, source_code: &str) -> Result<(), SolidityCompilerError> {
        // Buscar pragma solidity
        if let Some(line) = source_code.lines().find(|l| l.contains("pragma solidity")) {
            let version_str = line
                .split("pragma solidity")
                .nth(1)
                .ok_or_else(|| {
                    SolidityCompilerError::ParseError(
                        "No se pudo parsear pragma solidity".to_string(),
                    )
                })?
                .trim()
                .trim_end_matches(';')
                .trim();

            // Aceptar rangos/caret del pragma (^0.8.20, >=0.8.0 <0.9.0):
            // se toma el primer número de versión declarado
            let version_str = version_str
                .split_whitespace()
                .next()
                .unwrap_or(version_str)
                .trim_start_matches(|c: char| !c.is_ascii_digit());

            let version = SolidityVersion::from_string(version_str)?;

            // Verificar que la versión sea soportada
            if version.major == 0 && version.minor < 8 {
                return Err(SolidityCompilerError::UnsupportedVersion(format!(
                    "Versión {} no soportada, mínimo 0.8.0",
                    version.to_string()
                )));
            }

            debug!("Versión de Solidity validada: {}", version.to_string());
        }

        Ok(())
    }

    /// Parse el nombre del contrato
    fn parse_contract_name(&self, source_code: &str) -> Result<String, SolidityCompilerError> {
        source_code
            .lines()
            .find(|l| l.trim().starts_with("contract ") || l.trim().starts_with("library "))
            .and_then(|line| {
                line.split_whitespace()
                    .nth(1)
                    .map(|name| name.split('{').next().unwrap_or(name).trim().to_string())
            })
            .ok_or_else(|| {
                SolidityCompilerError::ParseError("No se encontró contrato o library".to_string())
            })
    }

    /// Estima gas de deployment (heurística estándar — NO es medición real de solc)
    fn estimate_deployment_gas(&self, bytecode: &[u8]) -> u64 {
        // Fórmula estándar: 21000 (base) + 200 * bytecode_length
        21000 + (bytecode.len() as u64 * 200)
    }

    /// Analiza seguridad del contrato
    fn analyze_security(&self, source_code: &str) -> Result<Vec<String>, SolidityCompilerError> {
        let mut warnings = Vec::new();

        // Detectar uso de tx.origin
        if source_code.contains("tx.origin") {
            warnings.push(
                "Uso de tx.origin detectado - posible vulnerabilidad de autenticación".to_string(),
            );
        }

        // Detectar falta de checks-effects-interactions
        if source_code.contains(".call") && !source_code.contains("nonReentrant") {
            warnings.push("Posible reentrancy - considere usar modifier nonReentrant".to_string());
        }

        // Detectar uso de block.timestamp para lógica crítica
        if source_code.contains("block.timestamp") {
            warnings.push("Uso de block.timestamp - puede ser manipulado por mineros".to_string());
        }

        // Detectar uso de delegatecall sin verificación
        if source_code.contains("delegatecall") && !source_code.contains("onlyOwner") {
            warnings.push("delegatecall sin autorización - posible pérdida de control".to_string());
        }

        Ok(warnings)
    }

    /// Estima gas para una llamada de función
    pub fn estimate_function_gas(
        &self,
        function_name: &str,
        input_data: &[u8],
    ) -> Result<GasEstimationResult, SolidityCompilerError> {
        let start = std::time::Instant::now();

        info!("Estimando gas para función {}", function_name);

        // Fórmula básica: 21000 (base) + 16 * data_length
        let base_gas = 21000;
        let data_gas = input_data.len() as u64 * 16;
        let gas_estimate = base_gas + data_gas;

        let min_gas = gas_estimate * 90 / 100;
        let max_gas = gas_estimate * 110 / 100;

        let elapsed = start.elapsed();

        Ok(GasEstimationResult {
            gas_estimate,
            min_gas,
            max_gas,
            estimation_time_ms: elapsed.as_millis() as u64,
        })
    }

    /// Obtiene configuración
    pub fn config(&self) -> &CompilerConfig {
        &self.config
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_solidity_version() {
        let version = SolidityVersion::new(0, 8, 20);
        assert_eq!(version.to_string(), "0.8.20");

        let parsed = SolidityVersion::from_string("0.8.20").unwrap();
        assert_eq!(parsed.major, 0);
        assert_eq!(parsed.minor, 8);
        assert_eq!(parsed.patch, 20);
    }

    #[test]
    fn test_compiler_creation() {
        let config = CompilerConfig::default();
        let compiler = SolidityCompiler::new(config);
        assert_eq!(compiler.config().solidity_version.to_string(), "0.8.20");
    }

    #[test]
    fn test_compile_simple_contract() {
        let config = CompilerConfig::default();
        let compiler = SolidityCompiler::new(config);

        let source_code = r#"
            // SPDX-License-Identifier: MIT
            pragma solidity ^0.8.20;

            contract SimpleStorage {
                uint256 public value;

                function setValue(uint256 _value) public {
                    value = _value;
                }

                function getValue() public view returns (uint256) {
                    return value;
                }
            }
        "#;

        if !compiler.solc_available() {
            // Sin solc: error honesto — nunca bytecode falso
            assert!(compiler.compile(source_code).is_err());
            return;
        }

        let result = compiler.compile(source_code).unwrap();

        // Bytecode EVM real de solc (creation bytecode, hex decodificado)
        assert!(
            result.bytecode.len() > 100,
            "bytecode too small: {}",
            result.bytecode.len()
        );
        assert!(
            result.compiler.contains("0.8"),
            "unexpected compiler: {}",
            result.compiler
        );
        assert_eq!(result.abi.contract_name, "SimpleStorage");
        // solc incluye el constructor en functions → >= 2 (setValue/getValue)
        assert!(
            result.abi.functions.len() >= 2,
            "functions: {}",
            result.abi.functions.len()
        );
        assert!(result.deployment_gas > 0);

        // ABI real: inputs/outputs/stateMutability parseados por solc
        let set_value = result
            .abi
            .functions
            .iter()
            .find(|f| f.name == "setValue")
            .unwrap();
        assert_eq!(set_value.inputs.len(), 1);
        assert_eq!(set_value.inputs[0].param_type, "uint256");
        let get_value = result
            .abi
            .functions
            .iter()
            .find(|f| f.name == "getValue")
            .unwrap();
        assert!(get_value.view);
        assert_eq!(get_value.outputs.len(), 1);
        assert_eq!(get_value.outputs[0].param_type, "uint256");
    }

    #[test]
    fn test_compile_syntax_error_is_real() {
        let config = CompilerConfig::default();
        let compiler = SolidityCompiler::new(config);
        if !compiler.solc_available() {
            return;
        }
        let bad = "pragma solidity ^0.8.20; contract Broken { function f( { }";
        let result = compiler.compile(bad);
        assert!(result.is_err(), "solc should reject invalid syntax");
    }

    #[test]
    fn test_parse_contract_name() {
        let config = CompilerConfig::default();
        let compiler = SolidityCompiler::new(config);

        let source_code = "contract MyContract { }";
        let name = compiler.parse_contract_name(source_code).unwrap();
        assert_eq!(name, "MyContract");
    }

    #[test]
    fn test_security_analysis() {
        let config = CompilerConfig::default();
        let compiler = SolidityCompiler::new(config);

        let source_code = r#"
            contract Vulnerable {
                function badAuth() public {
                    require(tx.origin == owner);
                }
            }
        "#;

        let warnings = compiler.analyze_security(source_code).unwrap();
        assert!(warnings.iter().any(|w| w.contains("tx.origin")));
    }

    #[test]
    fn test_gas_estimation() {
        let config = CompilerConfig::default();
        let compiler = SolidityCompiler::new(config);

        let result = compiler
            .estimate_function_gas("setValue", b"123456")
            .unwrap();

        assert!(result.gas_estimate > 21000);
        assert!(result.min_gas < result.gas_estimate);
        assert!(result.max_gas > result.gas_estimate);
    }

    #[test]
    fn test_unsupported_version() {
        let config = CompilerConfig::default();
        let compiler = SolidityCompiler::new(config);

        let source_code = "pragma solidity ^0.4.0;";
        let result = compiler.validate_solidity_version(source_code);
        assert!(matches!(
            result,
            Err(SolidityCompilerError::UnsupportedVersion(_))
        ));
    }

    #[test]
    fn test_no_contract_found() {
        let config = CompilerConfig::default();
        let compiler = SolidityCompiler::new(config);

        let source_code = "// Just a comment";
        let result = compiler.parse_contract_name(source_code);
        assert!(matches!(result, Err(SolidityCompilerError::ParseError(_))));
    }
}
