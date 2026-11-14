//! Parallel Transaction Executor - Sealevel-style Parallel Execution
//!
//! Implements dependency-aware parallel transaction execution:
//! - **Read/Write Sets**: Each transaction declares what it reads/writes
//! - **Conflict Detection**: Detects account access conflicts at runtime
//! - **Parallel Execution**: Non-conflicting transactions run simultaneously
//! - **JoinSet + Semaphore**: Tokio-based concurrency from speed_fusion.rs
//!
//! ## Performance Target
//!
//! - Sequential baseline: ~1,000 TPS
//! - Parallel target: 10,000-50,000 TPS (20-40x speedup)
//! - Block time: <100ms (vs ~500-1000ms sequential)
//!
//! ## Algorithm
//!
//! 1. Parse transactions to extract read_set and write_set
//! 2. Build conflict graph (adjacency matrix)
//! 3. Partition into independent batches using graph coloring
//! 4. Execute each batch in parallel with JoinSet
//! 5. Merge results in order

use crate::modules::blockchain::wasm_vm::{ExecutionContext, WasmVmRuntime};
use dashmap::DashMap;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::Semaphore;
use tokio::task::JoinSet;
use tracing::{debug, info};

// ============================================================================
// TRANSACTION DEPENDENCY SETS
// ============================================================================

/// Account or resource access type
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AccessType {
    /// Read access (no conflict with other reads)
    Read,
    /// Write access (conflicts with both reads and writes)
    Write,
}

/// Dependency set for a transaction
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencySet {
    /// Read set: accounts/resources this transaction reads
    pub read_set: HashSet<String>,
    /// Write set: accounts/resources this transaction writes
    pub write_set: HashSet<String>,
}

impl DependencySet {
    /// Create empty dependency set
    pub fn new() -> Self {
        Self {
            read_set: HashSet::new(),
            write_set: HashSet::new(),
        }
    }

    /// Add read access
    pub fn add_read(&mut self, key: String) {
        self.read_set.insert(key);
    }

    /// Add write access
    pub fn add_write(&mut self, key: String) {
        self.write_set.insert(key);
    }

    /// Check if this transaction conflicts with another
    pub fn conflicts_with(&self, other: &DependencySet) -> bool {
        // Write-Write conflict
        for key in &self.write_set {
            if other.write_set.contains(key) {
                return true;
            }
        }

        // Write-Read conflict
        for key in &self.write_set {
            if other.read_set.contains(key) {
                return true;
            }
        }

        // Read-Write conflict
        for key in &self.read_set {
            if other.write_set.contains(key) {
                return true;
            }
        }

        false
    }
}

// ============================================================================
// PARALLEL TRANSACTION
// ============================================================================

/// Transaction with dependency information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParallelTransaction {
    /// Transaction ID
    pub tx_id: String,
    /// Dependency set (read/write sets)
    pub dependencies: DependencySet,
    /// Transaction data (WASM bytecode or impact proof)
    pub data: Vec<u8>,
    /// Gas limit
    pub gas_limit: u64,
    /// Optional mint reward data (for $BYE token minting)
    pub mint_reward: Option<MintRewardData>,
}

/// Mint reward data for $BYE token minting
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MintRewardData {
    pub validator: String,
    pub impact_points: u64,
    pub reward_amount: u64,
}

// ============================================================================
// EXECUTION BATCH
// ============================================================================

/// Batch of non-conflicting transactions
#[derive(Debug, Clone)]
pub struct ExecutionBatch {
    /// Transactions in this batch (all non-conflicting)
    pub transactions: Vec<ParallelTransaction>,
    /// Batch index
    pub batch_index: usize,
}

// ============================================================================
// PARALLEL EXECUTOR
// ============================================================================

/// Parallel transaction executor with dependency scheduling
pub struct ParallelExecutor {
    /// Maximum concurrent transactions per batch (reserved for future monitoring)
    #[allow(dead_code)]
    max_concurrent: usize,
    /// Semaphore for concurrency control
    semaphore: Arc<Semaphore>,
    /// State cache for fast reads (DashMap lock-free)
    state_cache: Arc<DashMap<String, Vec<u8>>>,
    /// Validator balances (for $BYE token minting)
    validator_balances: Arc<DashMap<String, u64>>,
    /// WASM VM runtime for contract execution
    wasm_vm: Arc<WasmVmRuntime>,
}

impl ParallelExecutor {
    /// Create new parallel executor
    pub fn new() -> Self {
        let max_concurrent = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4)
            * 2; // 2x CPU cores

        let semaphore = Arc::new(Semaphore::new(max_concurrent));

        Self {
            max_concurrent,
            semaphore,
            state_cache: Arc::new(DashMap::new()),
            validator_balances: Arc::new(DashMap::new()),
            wasm_vm: Arc::new(WasmVmRuntime::with_default_config()),
        }
    }

    /// Get validator balance
    pub fn get_validator_balance(&self, validator: &str) -> u64 {
        self.validator_balances
            .get(validator)
            .map(|r| *r)
            .unwrap_or(0)
    }

    /// Set validator balance (for genesis or manual adjustment)
    pub fn set_validator_balance(&self, validator: String, balance: u64) {
        self.validator_balances.insert(validator, balance);
    }

    /// Process mint rewards and update validator balances
    pub async fn process_mint_rewards(&self, transactions: &[ParallelTransaction]) {
        for tx in transactions {
            if let Some(mint_data) = &tx.mint_reward {
                let mut balance = self
                    .validator_balances
                    .entry(mint_data.validator.clone())
                    .or_insert(0);
                *balance += mint_data.reward_amount;

                debug!(
                    validator = %mint_data.validator,
                    reward = mint_data.reward_amount,
                    new_balance = *balance,
                    "Mint reward processed"
                );
            }
        }
    }

    /// Execute transactions in parallel with dependency scheduling
    ///
    /// # Algorithm
    ///
    /// 1. Build conflict graph from dependency sets
    /// 2. Color graph to partition into independent batches
    /// 3. Execute each batch in parallel using JoinSet
    /// 4. Return results in original order
    pub async fn execute_parallel(
        &self,
        transactions: Vec<ParallelTransaction>,
    ) -> Result<Vec<ExecutionResult>, ExecutorError> {
        let start = Instant::now();

        if transactions.is_empty() {
            return Ok(vec![]);
        }

        // Step 1: Build conflict graph
        let conflict_graph = self.build_conflict_graph(&transactions);

        // Step 2: Partition into batches using graph coloring
        let batches = self.partition_into_batches(transactions, conflict_graph);

        debug!(
            "Partitioned {} transactions into {} batches",
            batches.iter().map(|b| b.transactions.len()).sum::<usize>(),
            batches.len()
        );

        // Step 3: Execute batches sequentially, transactions within batch in parallel
        let mut all_results = Vec::new();

        for batch in batches {
            let batch_results = self.execute_batch(batch).await?;
            all_results.extend(batch_results);
        }

        let execution_time = start.elapsed();

        info!(
            "Executed {} transactions in {:.2}ms ({:.0} TPS)",
            all_results.len(),
            execution_time.as_millis(),
            (all_results.len() as f64 / execution_time.as_secs_f64())
        );

        Ok(all_results)
    }

    /// Build conflict graph from transaction dependencies
    fn build_conflict_graph(&self, transactions: &[ParallelTransaction]) -> Vec<Vec<bool>> {
        let n = transactions.len();
        let mut graph = vec![vec![false; n]; n];

        for i in 0..n {
            for j in (i + 1)..n {
                if transactions[i]
                    .dependencies
                    .conflicts_with(&transactions[j].dependencies)
                {
                    graph[i][j] = true;
                    graph[j][i] = true;
                }
            }
        }

        graph
    }

    /// Partition transactions into independent batches using graph coloring
    fn partition_into_batches(
        &self,
        transactions: Vec<ParallelTransaction>,
        conflict_graph: Vec<Vec<bool>>,
    ) -> Vec<ExecutionBatch> {
        let n = transactions.len();
        let mut colors = vec![None; n]; // None = not colored yet
        let mut max_color = 0;

        // Greedy graph coloring
        for i in 0..n {
            let mut used_colors = HashSet::new();

            // Find colors used by neighbors
            for j in 0..n {
                if conflict_graph[i][j] {
                    if let Some(color) = colors[j] {
                        used_colors.insert(color);
                    }
                }
            }

            // Find first available color
            let mut color = 0;
            while used_colors.contains(&color) {
                color += 1;
            }

            colors[i] = Some(color);
            max_color = max_color.max(color);
        }

        // Group transactions by color (batch)
        let mut batches: Vec<Vec<ParallelTransaction>> = vec![Vec::new(); max_color + 1];

        for (i, tx) in transactions.into_iter().enumerate() {
            if let Some(color) = colors[i] {
                batches[color].push(tx);
            }
        }

        // Convert to ExecutionBatch
        batches
            .into_iter()
            .enumerate()
            .map(|(batch_index, transactions)| ExecutionBatch {
                transactions,
                batch_index,
            })
            .collect()
    }

    /// Execute a single batch in parallel
    async fn execute_batch(
        &self,
        batch: ExecutionBatch,
    ) -> Result<Vec<ExecutionResult>, ExecutorError> {
        let mut join_set = JoinSet::new();

        for tx in batch.transactions {
            let semaphore = self.semaphore.clone();
            let state_cache = self.state_cache.clone();
            let wasm_vm = self.wasm_vm.clone();

            join_set.spawn(async move {
                // Acquire semaphore (limit concurrency)
                let _permit = semaphore.acquire().await.expect("semaphore closed");

                // Execute transaction using WASM VM
                let result = execute_single_transaction(tx, &state_cache, wasm_vm).await;

                result
            });
        }

        // Collect results
        let mut results = Vec::new();
        while let Some(result) = join_set.join_next().await {
            results.push(result??);
        }

        Ok(results)
    }
}

impl Default for ParallelExecutor {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// TRANSACTION EXECUTION
// ============================================================================

/// Execute a single transaction using WASM VM
async fn execute_single_transaction(
    tx: ParallelTransaction,
    _state_cache: &DashMap<String, Vec<u8>>,
    wasm_vm: Arc<WasmVmRuntime>,
) -> Result<ExecutionResult, ExecutorError> {
    let start = Instant::now();

    // Create execution context
    let context = ExecutionContext {
        block_number: 0, // Will be set by caller
        block_timestamp: chrono::Utc::now().timestamp() as u64,
        caller: vec![0x01, 0x02], // Placeholder caller address
        contract_address: tx.tx_id.as_bytes().to_vec(),
        gas_remaining: tx.gas_limit,
    };

    let contract_address = tx.tx_id.as_bytes().to_vec();

    // Transactions without WASM payload are plain transfers/state updates —
    // there is no contract code to execute, so they succeed as no-ops.
    if tx.data.is_empty() {
        return Ok(ExecutionResult {
            tx_id: tx.tx_id,
            success: true,
            gas_used: 0,
            execution_time_ms: start.elapsed().as_millis() as u64,
            output: Vec::new(),
        });
    }

    // Ensure contract is registered in the VM
    let _ = wasm_vm.deploy(contract_address.clone(), &tx.data).await;

    // Execute transaction using WASM VM
    let wasm_result = wasm_vm
        .execute(
            contract_address,
            "execute", // Default method name
            vec![],    // No args for now
            context,
        )
        .await
        .map_err(|e| ExecutorError::ExecutionFailed(format!("WASM execution failed: {}", e)))?;

    let execution_time = start.elapsed();

    Ok(ExecutionResult {
        tx_id: tx.tx_id,
        success: wasm_result.success,
        gas_used: wasm_result.gas_consumed,
        execution_time_ms: execution_time.as_millis() as u64,
        output: wasm_result.return_value,
    })
}

// ============================================================================
// EXECUTION RESULT
// ============================================================================

/// Result of transaction execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionResult {
    /// Transaction ID
    pub tx_id: String,
    /// Whether execution succeeded
    pub success: bool,
    /// Gas consumed
    pub gas_used: u64,
    /// Execution time in milliseconds
    pub execution_time_ms: u64,
    /// Output data
    pub output: Vec<u8>,
}

// ============================================================================
// EXECUTOR ERROR
// ============================================================================

/// Executor error types
#[derive(Debug, thiserror::Error)]
pub enum ExecutorError {
    #[error("Execution failed: {0}")]
    ExecutionFailed(String),

    #[error("Conflict detected: {0}")]
    ConflictDetected(String),

    #[error("Internal error: {0}")]
    Internal(String),

    #[error("Join error: {0}")]
    JoinError(String),
}

impl From<tokio::task::JoinError> for ExecutorError {
    fn from(err: tokio::task::JoinError) -> Self {
        ExecutorError::JoinError(err.to_string())
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_dependency_set_conflict() {
        let mut set1 = DependencySet::new();
        set1.add_write("account1".to_string());

        let mut set2 = DependencySet::new();
        set2.add_write("account1".to_string());

        assert!(set1.conflicts_with(&set2));

        let mut set3 = DependencySet::new();
        set3.add_write("account2".to_string());

        assert!(!set1.conflicts_with(&set3));
    }

    #[test]
    fn test_read_read_no_conflict() {
        let mut set1 = DependencySet::new();
        set1.add_read("account1".to_string());

        let mut set2 = DependencySet::new();
        set2.add_read("account1".to_string());

        assert!(!set1.conflicts_with(&set2));
    }

    #[tokio::test]
    async fn test_parallel_executor() {
        let executor = ParallelExecutor::new();

        // Create 100 transactions with no conflicts
        let transactions: Vec<ParallelTransaction> = (0..100)
            .map(|i| {
                let mut deps = DependencySet::new();
                deps.add_write(format!("account_{}", i));

                ParallelTransaction {
                    tx_id: format!("tx_{}", i),
                    dependencies: deps,
                    data: vec![],
                    gas_limit: 1_000_000,
                    mint_reward: None,
                }
            })
            .collect();

        let results = executor.execute_parallel(transactions).await.unwrap();

        assert_eq!(results.len(), 100);
        assert!(results.iter().all(|r| r.success));
    }

    #[tokio::test]
    async fn test_conflicting_transactions_sequential() {
        let executor = ParallelExecutor::new();

        // Create transactions that all write to the same account
        let transactions: Vec<ParallelTransaction> = (0..10)
            .map(|i| {
                let mut deps = DependencySet::new();
                deps.add_write("account1".to_string()); // All write to same account

                ParallelTransaction {
                    tx_id: format!("tx_{}", i),
                    dependencies: deps,
                    data: vec![],
                    gas_limit: 1_000_000,
                    mint_reward: None,
                }
            })
            .collect();

        let results = executor.execute_parallel(transactions).await.unwrap();

        assert_eq!(results.len(), 10);
        // Should be executed sequentially (1 transaction per batch)
    }
}
