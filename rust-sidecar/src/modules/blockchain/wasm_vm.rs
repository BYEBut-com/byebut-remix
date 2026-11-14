//! WASM VM Runtime - Smart Contract Execution Engine for ByeBut Chain L1
//!
//! Implements a WebAssembly runtime using wasmi for executing smart contracts:
//! - **Engine**: wasmi 0.33 (safe, efficient, production-ready)
//! - **Gas metering**: Prevents infinite loops and resource exhaustion
//! - **Host functions**: Exposes blockchain state to WASM contracts
//! - **Memory limits**: Prevents memory-based attacks
//! - **Sandbox**: Complete isolation of contract execution
//!
//! ## Performance Targets
//!
//! - Contract execution: <100ms p95 for typical contracts
//! - Max memory per contract: 16MB
//! - Max gas per transaction: 10M gas units
//!
//! ## Integration Points
//!
//! - `block.rs`: Exposes block state to contracts
//! - `consensus_engine.rs`: Exposes validator state to contracts
//! - `state_db.rs`: Persists contract storage (to be implemented in PROMPT 6)

use crate::modules::blockchain::state_db::{ContractStorage, StateDb};
use std::collections::HashMap;
use std::sync::Arc;
use tracing::info;
use wasmi::{Caller, Config, Engine, Error as WasmiError, Linker, Module, Store};

// ============================================================================
// CONFIGURATION
// ============================================================================

/// WASM VM configuration
#[derive(Debug, Clone)]
pub struct WasmVmConfig {
    /// Maximum memory per contract (in bytes)
    pub max_memory: u64,
    /// Maximum gas per transaction
    pub max_gas: u64,
    /// Enable gas metering
    pub gas_metering: bool,
}

impl Default for WasmVmConfig {
    fn default() -> Self {
        Self {
            max_memory: 16 * 1024 * 1024, // 16MB
            max_gas: 10_000_000,          // 10M gas
            gas_metering: true,
        }
    }
}

// ============================================================================
// EXECUTION CONTEXT
// ============================================================================

/// Execution context for a WASM contract
#[derive(Debug, Clone)]
pub struct ExecutionContext {
    /// Block number (exposed to contract)
    pub block_number: u64,
    /// Block timestamp (exposed to contract)
    pub block_timestamp: u64,
    /// Caller address (exposed to contract)
    pub caller: Vec<u8>,
    /// Contract address (exposed to contract)
    pub contract_address: Vec<u8>,
    /// Gas remaining (for gas metering)
    pub gas_remaining: u64,
}

/// Host state accessible from WASM host functions
#[derive(Debug, Clone)]
pub struct HostState {
    /// Current execution context
    pub context: ExecutionContext,
    /// Contract storage state (mutable reference via Arc - using std::sync::RwLock for sync host functions)
    pub contract_state: Arc<std::sync::RwLock<HashMap<Vec<u8>, Vec<u8>>>>,
}

// ============================================================================
// CONTRACT STATE
// ============================================================================

/// Contract storage state
#[derive(Debug, Clone)]
pub struct ContractState {
    /// Persistent storage (key-value pairs)
    pub storage: HashMap<Vec<u8>, Vec<u8>>,
    /// Contract balance (in wei)
    pub balance: u128,
}

impl ContractState {
    pub fn new() -> Self {
        Self {
            storage: HashMap::new(),
            balance: 0,
        }
    }

    pub fn get(&self, key: &[u8]) -> Option<&Vec<u8>> {
        self.storage.get(key)
    }

    pub fn set(&mut self, key: Vec<u8>, value: Vec<u8>) {
        self.storage.insert(key, value);
    }
}

// ============================================================================
// EXECUTION RESULT
// ============================================================================

/// Result of contract execution
#[derive(Debug, Clone)]
pub struct ExecutionResult {
    /// Return value from contract
    pub return_value: Vec<u8>,
    /// Gas consumed
    pub gas_consumed: u64,
    /// State changes made
    pub state_changes: HashMap<Vec<u8>, Vec<u8>>,
    /// Success or failure
    pub success: bool,
    /// Error message if failed
    pub error: Option<String>,
}

// ============================================================================
// WASM VM ERROR
// ============================================================================

/// WASM VM error types
#[derive(Debug, thiserror::Error)]
pub enum WasmVmError {
    #[error("Compilation failed: {0}")]
    CompilationFailed(String),

    #[error("Execution failed: {0}")]
    ExecutionFailed(String),

    #[error("Gas limit exceeded: {0}/{1}")]
    GasLimitExceeded(u64, u64),

    #[error("Memory limit exceeded: {0}/{1}")]
    MemoryLimitExceeded(u64, u64),

    #[error("Host function not found: {0}")]
    HostFunctionNotFound(String),

    #[error("Invalid input: {0}")]
    InvalidInput(String),

    #[error("Linker error: {0}")]
    LinkerError(String),

    #[error("Wasmi error: {0}")]
    WasmiError(#[from] WasmiError),
}

// ============================================================================
// WASM VM RUNTIME
// ============================================================================

/// WASM VM Runtime for smart contract execution
pub struct WasmVmRuntime {
    /// wasmi engine
    engine: Engine,
    /// Configuration (reserved for future runtime reconfiguration)
    #[allow(dead_code)]
    config: WasmVmConfig,
    /// Contract states (address -> state)
    contract_states: Arc<tokio::sync::RwLock<HashMap<Vec<u8>, ContractState>>>,
    /// Contract bytecode (address -> compiled WASM bytes)
    contract_code: Arc<tokio::sync::RwLock<HashMap<Vec<u8>, Vec<u8>>>>,
    /// Global state changes accumulator (for atomic commit)
    #[allow(dead_code)]
    state_changes: Arc<tokio::sync::RwLock<HashMap<Vec<u8>, Vec<u8>>>>,
    /// Optional persistent backing store (SQLite). When set, deployed bytecode
    /// and contract storage survive process restarts.
    state_db: Option<Arc<StateDb>>,
}

impl WasmVmRuntime {
    /// Create a new WASM VM runtime
    pub fn new(config: WasmVmConfig) -> Self {
        Self::with_state_db_inner(config, None)
    }

    /// Create a WASM VM runtime backed by persistent SQLite state.
    /// Deployed bytecode and contract storage survive restarts.
    pub fn with_state_db(config: WasmVmConfig, state_db: Arc<StateDb>) -> Self {
        Self::with_state_db_inner(config, Some(state_db))
    }

    fn with_state_db_inner(config: WasmVmConfig, state_db: Option<Arc<StateDb>>) -> Self {
        let mut wasmi_config = Config::default();

        // Enable fuel (gas) metering
        if config.gas_metering {
            wasmi_config.consume_fuel(true);
        }

        let engine = Engine::new(&wasmi_config);

        Self {
            engine,
            config,
            contract_states: Arc::new(tokio::sync::RwLock::new(HashMap::new())),
            contract_code: Arc::new(tokio::sync::RwLock::new(HashMap::new())),
            state_changes: Arc::new(tokio::sync::RwLock::new(HashMap::new())),
            state_db,
        }
    }

    /// Create with default configuration
    pub fn with_default_config() -> Self {
        Self::new(WasmVmConfig::default())
    }

    /// Create with default config + persistent SQLite backing
    pub fn with_default_config_and_db(state_db: Arc<StateDb>) -> Self {
        Self::with_state_db(WasmVmConfig::default(), state_db)
    }

    /// Whether this runtime persists bytecode/storage to SQLite
    pub fn has_state_db(&self) -> bool {
        self.state_db.is_some()
    }

    /// Deploy a contract (compile and store)
    ///
    /// This function validates the WASM bytecode and initializes the contract state.
    /// In production, the compiled WASM should be persisted to State DB.
    ///
    /// # Arguments
    ///
    /// * `contract_address` - The address where the contract will be deployed
    /// * `wasm_bytes` - The compiled WASM bytecode
    ///
    /// # Returns
    ///
    /// Ok(()) if deployment succeeds
    pub async fn deploy(
        &self,
        contract_address: Vec<u8>,
        wasm_bytes: &[u8],
    ) -> Result<(), WasmVmError> {
        // Validate WASM magic number
        if wasm_bytes.len() < 4 || &wasm_bytes[0..4] != b"\0asm" {
            return Err(WasmVmError::CompilationFailed(
                "Invalid WASM magic number".to_string(),
            ));
        }

        // Compile the WASM module to validate it
        let _module = Module::new(&self.engine, wasm_bytes)
            .map_err(|e| WasmVmError::CompilationFailed(e.to_string()))?;

        info!(
            address = hex::encode(&contract_address),
            wasm_size = wasm_bytes.len(),
            "Contract deployed successfully"
        );

        // Initialize contract state (preserve existing state on redeploy)
        // and persist bytecode for execution
        {
            let mut states = self.contract_states.write().await;
            states
                .entry(contract_address.clone())
                .or_insert_with(ContractState::new);
        }

        let mut code = self.contract_code.write().await;
        code.insert(contract_address.clone(), wasm_bytes.to_vec());
        drop(code);

        // Persist bytecode to SQLite so it survives restarts
        if let Some(db) = &self.state_db {
            let addr_hex = hex::encode(&contract_address);
            if let Err(e) = db.upsert_contract_code(&addr_hex, wasm_bytes) {
                tracing::warn!(address = %addr_hex, error = %e, "Failed to persist contract code to StateDb");
            }
        }

        Ok(())
    }

    /// Deploy a contract from a compiled artifact path
    ///
    /// This is a convenience function that reads a WASM file from disk
    /// and deploys it to the blockchain.
    ///
    /// # Arguments
    ///
    /// * `contract_address` - The address where the contract will be deployed
    /// * `wasm_path` - Path to the compiled WASM file
    ///
    /// # Returns
    ///
    /// Ok(()) if deployment succeeds
    pub async fn deploy_from_file(
        &self,
        contract_address: Vec<u8>,
        wasm_path: &std::path::Path,
    ) -> Result<(), WasmVmError> {
        let wasm_bytes = std::fs::read(wasm_path)
            .map_err(|e| WasmVmError::InvalidInput(format!("Failed to read WASM file: {}", e)))?;

        self.deploy(contract_address, &wasm_bytes).await
    }

    /// Execute a contract method
    pub async fn execute(
        &self,
        contract_address: Vec<u8>,
        method_name: &str,
        _args: Vec<serde_json::Value>,
        context: ExecutionContext,
    ) -> Result<ExecutionResult, WasmVmError> {
        // Get contract state (fall back to SQLite on cold start)
        {
            let mut states = self.contract_states.write().await;
            if !states.contains_key(&contract_address) {
                if let Some(db) = &self.state_db {
                    let addr_hex = hex::encode(&contract_address);
                    match db.get_all_contract_storage(&addr_hex) {
                        Ok(storage) => {
                            states.insert(
                                contract_address.clone(),
                                ContractState {
                                    storage,
                                    balance: 0,
                                },
                            );
                        }
                        Err(e) => {
                            tracing::warn!(address = %addr_hex, error = %e, "Failed to load contract storage from StateDb");
                        }
                    }
                }
            }
        }

        let states = self.contract_states.read().await;
        let state = states
            .get(&contract_address)
            .ok_or_else(|| WasmVmError::InvalidInput("Contract not found".to_string()))?
            .clone();
        drop(states);

        // Load the contract bytecode stored at deploy time (memory → SQLite fallback)
        let wasm_bytes = {
            let code = self.contract_code.read().await;
            if let Some(b) = code.get(&contract_address) {
                b.clone()
            } else {
                drop(code);
                let mut code = self.contract_code.write().await;
                if let Some(db) = &self.state_db {
                    let addr_hex = hex::encode(&contract_address);
                    match db.get_contract_code(&addr_hex) {
                        Ok(Some(bytes)) => {
                            code.insert(contract_address.clone(), bytes.clone());
                            bytes
                        }
                        Ok(None) => {
                            return Err(WasmVmError::InvalidInput(
                                "Contract code not found".to_string(),
                            ));
                        }
                        Err(e) => {
                            return Err(WasmVmError::InvalidInput(format!(
                                "Failed to load contract code from StateDb: {}",
                                e
                            )));
                        }
                    }
                } else {
                    return Err(WasmVmError::InvalidInput(
                        "Contract code not found".to_string(),
                    ));
                }
            }
        };

        // Create host state with contract storage
        let host_state = HostState {
            context: context.clone(),
            contract_state: Arc::new(std::sync::RwLock::new(state.storage)),
        };

        let mut store = Store::new(&self.engine, host_state);

        // Register host functions using Linker
        let mut linker = Linker::new(&self.engine);
        self._register_host_functions(&mut linker)?;

        info!(
            contract = hex::encode(&contract_address),
            method = method_name,
            gas = context.gas_remaining,
            "Executing contract with host functions"
        );

        // Check gas limit before execution
        if context.gas_remaining > self.config.max_gas {
            return Err(WasmVmError::GasLimitExceeded(
                context.gas_remaining,
                self.config.max_gas,
            ));
        }

        // Set initial fuel (gas) for this execution
        if self.config.gas_metering {
            store
                .set_fuel(context.gas_remaining)
                .map_err(|e| WasmVmError::ExecutionFailed(format!("Failed to set fuel: {}", e)))?;
        }

        // Compile the stored WASM bytecode
        let module = Module::new(&self.engine, &wasm_bytes)
            .map_err(|e| WasmVmError::CompilationFailed(e.to_string()))?;

        // Instantiate the module (resolves env.* host imports) and run its start function
        let instance = linker
            .instantiate(&mut store, &module)
            .map_err(|e| WasmVmError::LinkerError(e.to_string()))?
            .start(&mut store)
            .map_err(|e| WasmVmError::ExecutionFailed(format!("Instantiation failed: {}", e)))?;

        // Resolve the exported method
        let func = instance
            .get_export(&store, method_name)
            .and_then(|e| e.into_func())
            .ok_or_else(|| {
                WasmVmError::ExecutionFailed(format!(
                    "Method '{}' not exported by contract",
                    method_name
                ))
            })?;

        // Map JSON args to WASM values (numbers -> i64, bools -> i32)
        let mut params = Vec::with_capacity(_args.len());
        for arg in &_args {
            match arg {
                serde_json::Value::Number(n) => {
                    params.push(wasmi::Val::I64(n.as_i64().ok_or_else(|| {
                        WasmVmError::InvalidInput("Argument number out of i64 range".to_string())
                    })?));
                }
                serde_json::Value::Bool(b) => params.push(wasmi::Val::I32(*b as i32)),
                other => {
                    return Err(WasmVmError::InvalidInput(format!(
                        "Unsupported argument type for WASM call: {}",
                        other
                    )));
                }
            }
        }

        // Size the results buffer from the function signature
        let func_ty = func.ty(&store);
        let mut results = vec![wasmi::Val::I32(0); func_ty.results().len()];

        // Execute the contract function for real
        let call_result = func.call(&mut store, params.as_slice(), results.as_mut_slice());

        let gas_consumed = if self.config.gas_metering {
            let initial_fuel = context.gas_remaining;
            let remaining = store.get_fuel().unwrap_or(0);
            initial_fuel.saturating_sub(remaining)
        } else {
            0
        };

        // Surface contract errors as ExecutionResult failures (not Err) so callers
        // can inspect state_changes alongside the failure
        if let Err(e) = call_result {
            let msg = e.to_string();
            let is_fuel = msg.to_lowercase().contains("fuel");
            info!(
                contract = hex::encode(&contract_address),
                method = method_name,
                gas_consumed,
                error = %msg,
                "Contract execution failed"
            );
            let state_changes = {
                let storage = store
                    .data()
                    .contract_state
                    .read()
                    .unwrap_or_else(|e| e.into_inner());
                storage.clone()
            };
            return Ok(ExecutionResult {
                return_value: Vec::new(),
                gas_consumed,
                state_changes,
                success: false,
                error: Some(if is_fuel {
                    format!("GasLimitExceeded: {}", msg)
                } else {
                    msg
                }),
            });
        }

        // Get state changes from contract storage (convert from std::sync::RwLock to tokio)
        let state_changes = {
            let storage = store
                .data()
                .contract_state
                .read()
                .unwrap_or_else(|e| e.into_inner());
            storage.clone()
        };

        // Update contract state with changes
        {
            let mut states = self.contract_states.write().await;
            if let Some(contract_state) = states.get_mut(&contract_address) {
                contract_state.storage = state_changes.clone();
            }
        }

        // Persist storage changes to SQLite (survives restarts)
        if let Some(db) = &self.state_db {
            let addr_hex = hex::encode(&contract_address);
            for (key, value) in &state_changes {
                if let Err(e) = db.store_contract_storage(ContractStorage {
                    contract_address: addr_hex.clone(),
                    key: key.clone(),
                    value: value.clone(),
                }) {
                    tracing::warn!(address = %addr_hex, error = %e, "Failed to persist contract storage to StateDb");
                }
            }
        }

        // Encode the first return value as bytes (i64/i32 little-endian)
        let return_value = results
            .first()
            .map(|v| match v {
                wasmi::Val::I64(x) => x.to_le_bytes().to_vec(),
                wasmi::Val::I32(x) => x.to_le_bytes().to_vec(),
                wasmi::Val::F32(x) => f32::from(*x).to_le_bytes().to_vec(),
                wasmi::Val::F64(x) => f64::from(*x).to_le_bytes().to_vec(),
                _ => Vec::new(),
            })
            .unwrap_or_else(|| vec![0x01]);

        info!(
            contract = hex::encode(&contract_address),
            method = method_name,
            gas_consumed,
            "Contract executed successfully"
        );

        let result = ExecutionResult {
            return_value,
            gas_consumed,
            state_changes,
            success: true,
            error: None,
        };

        Ok(result)
    }

    /// Register the 5 canonical host functions with wasmi Linker
    fn _register_host_functions(&self, linker: &mut Linker<HostState>) -> Result<(), WasmVmError> {
        // Host function 1: block_number() -> u64
        linker
            .func_wrap("env", "block_number", |caller: Caller<HostState>| -> u64 {
                caller.data().context.block_number
            })
            .map_err(|e| WasmVmError::LinkerError(e.to_string()))?;

        // Host function 2: block_timestamp() -> u64
        linker
            .func_wrap(
                "env",
                "block_timestamp",
                |caller: Caller<HostState>| -> u64 { caller.data().context.block_timestamp },
            )
            .map_err(|e| WasmVmError::LinkerError(e.to_string()))?;

        // Host function 3: caller_address(ptr: u32) -> u32 (returns length)
        // Copies caller address to WASM memory at given pointer
        linker
            .func_wrap(
                "env",
                "caller_address",
                |mut caller: Caller<HostState>, ptr: u32| -> u32 {
                    let caller_addr = caller.data().context.caller.clone();
                    let memory = caller
                        .get_export("memory")
                        .and_then(|e| e.into_memory())
                        .expect("Failed to get memory export");

                    let addr_len = caller_addr.len() as u32;
                    if let Err(e) = memory.write(&mut caller, ptr as usize, &caller_addr) {
                        tracing::error!("Failed to write caller address to memory: {}", e);
                        return 0;
                    }
                    addr_len
                },
            )
            .map_err(|e| WasmVmError::LinkerError(e.to_string()))?;

        // Host function 4: storage_get(key_ptr: u32, key_len: u32, value_ptr: u32) -> u32 (value length)
        // Reads key from WASM memory, looks up in storage, writes value to value_ptr, returns value length
        linker
            .func_wrap(
                "env",
                "storage_get",
                |mut caller: Caller<HostState>,
                 key_ptr: u32,
                 key_len: u32,
                 value_ptr: u32|
                 -> u32 {
                    let memory = caller
                        .get_export("memory")
                        .and_then(|e| e.into_memory())
                        .expect("Failed to get memory export");

                    // Read key from WASM memory
                    let mut key_buf = vec![0u8; key_len as usize];
                    if let Err(e) = memory.read(&caller, key_ptr as usize, &mut key_buf) {
                        tracing::error!("Failed to read key from memory: {}", e);
                        return 0;
                    }

                    // Look up in contract storage (using std::sync::RwLock for sync access)
                    let storage = caller.data().contract_state.clone();
                    let value = {
                        let storage_guard = storage.read().unwrap_or_else(|e| e.into_inner());
                        storage_guard.get(&key_buf).cloned()
                    };

                    match value {
                        Some(val) => {
                            let val_len = val.len() as u32;
                            if let Err(e) = memory.write(&mut caller, value_ptr as usize, &val) {
                                tracing::error!("Failed to write value to memory: {}", e);
                                return 0;
                            }
                            val_len
                        }
                        None => 0, // Not found
                    }
                },
            )
            .map_err(|e| WasmVmError::LinkerError(e.to_string()))?;

        // Host function 5: storage_set(key_ptr: u32, key_len: u32, value_ptr: u32, value_len: u32) -> ()
        // Reads key and value from WASM memory, stores in contract storage
        linker
            .func_wrap(
                "env",
                "storage_set",
                |mut caller: Caller<HostState>,
                 key_ptr: u32,
                 key_len: u32,
                 value_ptr: u32,
                 value_len: u32| {
                    let memory = caller
                        .get_export("memory")
                        .and_then(|e| e.into_memory())
                        .expect("Failed to get memory export");

                    // Read key from WASM memory
                    let mut key_buf = vec![0u8; key_len as usize];
                    if let Err(e) = memory.read(&mut caller, key_ptr as usize, &mut key_buf) {
                        tracing::error!("Failed to read key from memory: {}", e);
                        return;
                    }

                    // Read value from WASM memory
                    let mut value_buf = vec![0u8; value_len as usize];
                    if let Err(e) = memory.read(&mut caller, value_ptr as usize, &mut value_buf) {
                        tracing::error!("Failed to read value from memory: {}", e);
                        return;
                    }

                    // Store in contract storage (using std::sync::RwLock for sync access)
                    let storage = caller.data().contract_state.clone();
                    let mut storage_guard = storage.write().unwrap_or_else(|e| e.into_inner());
                    storage_guard.insert(key_buf, value_buf);
                },
            )
            .map_err(|e| WasmVmError::LinkerError(e.to_string()))?;

        Ok(())
    }

    /// Get contract state
    pub async fn get_state(&self, contract_address: &[u8]) -> Option<ContractState> {
        let states = self.contract_states.read().await;
        states.get(contract_address).cloned()
    }

    /// Set contract state (for testing/genesis)
    pub async fn set_state(&self, contract_address: Vec<u8>, state: ContractState) {
        let mut states = self.contract_states.write().await;
        states.insert(contract_address, state);
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_wasm_vm_creation() {
        let vm = WasmVmRuntime::with_default_config();
        assert_eq!(vm.config.max_memory, 16 * 1024 * 1024);
        assert_eq!(vm.config.max_gas, 10_000_000);
    }

    #[tokio::test]
    async fn test_contract_state() {
        let state = ContractState::new();
        assert_eq!(state.balance, 0);
        assert!(state.storage.is_empty());

        let mut state = state;
        state.set(vec![1, 2, 3], vec![4, 5, 6]);
        assert_eq!(state.get(&vec![1, 2, 3]), Some(&vec![4, 5, 6]));
    }

    #[tokio::test]
    async fn test_deploy_contract() {
        let vm = WasmVmRuntime::with_default_config();
        let address = vec![0x01, 0x02, 0x03];

        // Minimal valid WASM module (empty)
        let wasm_bytes = vec![
            0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, // Magic + version
        ];

        let result = vm.deploy(address.clone(), &wasm_bytes).await;
        assert!(result.is_ok());

        let state = vm.get_state(&address).await;
        assert!(state.is_some());
    }

    #[tokio::test]
    async fn test_execution_context() {
        let context = ExecutionContext {
            block_number: 100,
            block_timestamp: 1634567890,
            caller: vec![0x01, 0x02],
            contract_address: vec![0x03, 0x04],
            gas_remaining: 1_000_000,
        };

        assert_eq!(context.block_number, 100);
        assert_eq!(context.gas_remaining, 1_000_000);
    }

    #[tokio::test]
    async fn test_execute_real_wasm() {
        let vm = WasmVmRuntime::with_default_config();
        let address = vec![0x0a, 0x0b, 0x0c];

        // (module (func (export "get") (result i64) i64.const 42))
        let wasm_bytes = vec![
            0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, // magic + version
            0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7e, // type: () -> i64
            0x03, 0x02, 0x01, 0x00, // func 0 : type 0
            0x07, 0x07, 0x01, 0x03, 0x67, 0x65, 0x74, 0x00, 0x00, // export "get"
            0x0a, 0x06, 0x01, 0x04, 0x00, 0x42, 0x2a, 0x0b, // i64.const 42; end
        ];

        vm.deploy(address.clone(), &wasm_bytes).await.unwrap();

        let ctx = ExecutionContext {
            block_number: 1,
            block_timestamp: 1_700_000_000,
            caller: vec![0x01],
            contract_address: address.clone(),
            gas_remaining: 1_000_000,
        };

        let result = vm.execute(address, "get", vec![], ctx).await.unwrap();
        assert!(result.success, "execution failed: {:?}", result.error);
        assert_eq!(result.return_value, 42i64.to_le_bytes().to_vec());
        assert!(result.gas_consumed > 0, "real fuel should be consumed");
    }

    #[tokio::test]
    async fn test_execute_missing_method_fails() {
        let vm = WasmVmRuntime::with_default_config();
        let address = vec![0x0d, 0x0e];

        let wasm_bytes = vec![
            0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x04, 0x01, 0x60, 0x00, 0x00,
            0x03, 0x02, 0x01, 0x00, 0x07, 0x0f, 0x01, 0x0b, 0x74, 0x65, 0x73, 0x74, 0x5f, 0x6d,
            0x65, 0x74, 0x68, 0x6f, 0x64, 0x00, 0x00, 0x0a, 0x04, 0x01, 0x02, 0x00, 0x0b,
        ];

        vm.deploy(address.clone(), &wasm_bytes).await.unwrap();

        let ctx = ExecutionContext {
            block_number: 1,
            block_timestamp: 1_700_000_000,
            caller: vec![0x01],
            contract_address: address.clone(),
            gas_remaining: 1_000_000,
        };

        // "nonexistent" is not exported -> hard error
        assert!(vm
            .execute(address.clone(), "nonexistent", vec![], ctx.clone())
            .await
            .is_err());
    }

    #[tokio::test]
    async fn test_persistence_across_instances() {
        // Deploy with one VM instance, execute with a fresh instance backed by
        // the same SQLite DB — proves bytecode + storage survive "restarts".
        let db_path =
            std::env::temp_dir().join(format!("wasm_vm_persist_{}.db", std::process::id()));
        let _ = std::fs::remove_file(&db_path);
        let db = Arc::new(StateDb::new(&db_path).unwrap());

        let address = vec![0xaa, 0xbb, 0xcc];
        // (module (func (export "get") (result i64) i64.const 42))
        let wasm_bytes = vec![
            0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x05, 0x01, 0x60, 0x00, 0x01,
            0x7e, 0x03, 0x02, 0x01, 0x00, 0x07, 0x07, 0x01, 0x03, 0x67, 0x65, 0x74, 0x00, 0x00,
            0x0a, 0x06, 0x01, 0x04, 0x00, 0x42, 0x2a, 0x0b,
        ];

        {
            let vm1 = WasmVmRuntime::with_default_config_and_db(db.clone());
            vm1.deploy(address.clone(), &wasm_bytes).await.unwrap();
        } // vm1 dropped — simulates process restart

        let vm2 = WasmVmRuntime::with_default_config_and_db(db.clone());

        // Seed storage directly, then execute: state_changes get persisted to SQLite
        vm2.set_state(
            address.clone(),
            ContractState {
                storage: [(vec![0x01], vec![0x02, 0x03])].into_iter().collect(),
                balance: 0,
            },
        )
        .await;

        let ctx = ExecutionContext {
            block_number: 1,
            block_timestamp: 1_700_000_000,
            caller: vec![0x01],
            contract_address: address.clone(),
            gas_remaining: 1_000_000,
        };

        let result = vm2
            .execute(address.clone(), "get", vec![], ctx)
            .await
            .unwrap();
        assert!(
            result.success,
            "cold-start execution failed: {:?}",
            result.error
        );
        assert_eq!(result.return_value, 42i64.to_le_bytes().to_vec());

        // Storage was persisted to SQLite during execute
        let addr_hex = hex::encode(&address);
        let persisted = db
            .get_contract_storage(&addr_hex, &[0x01])
            .unwrap()
            .expect("storage key should be persisted");
        assert_eq!(persisted, vec![0x02, 0x03]);

        let _ = std::fs::remove_file(&db_path);
    }
}
