//! ByeBut Chain L1 Smart Contract SDK
//!
//! This SDK provides a high-level API for developing smart contracts
//! that run on the ByeBut Chain L1 blockchain using WebAssembly.
//!
//! ## Features
//!
//! - Host function wrappers for blockchain state access
//! - Gas tracking helpers
//! - Storage helpers
//! - Event emission helpers
//! - Panic handling
//!
//! ## Example
//!
//! ```ignore
//! use byebut_contracts_sdk::*;
//!
//! #[contract]
//! fn my_contract() {
//!     let block_number = block_number();
//!     let timestamp = block_timestamp();
//!     storage_set(b"key", b"value");
//! }
//! ```

mod host_functions;

pub use host_functions::*;

// ============================================================================
// GAS TRACKING HELPERS
// ============================================================================

/// Get the remaining gas for the current execution
///
/// This is a placeholder - in production, this would call a host function
/// to query the actual gas remaining from the VM.
#[inline]
pub fn gas_remaining() -> u64 {
    // TODO: Call host function to get actual gas remaining
    // For now, return a placeholder value
    1_000_000
}

/// Consume a specified amount of gas
///
/// This is a placeholder - in production, this would call a host function
/// to consume gas from the VM's fuel meter.
#[inline]
pub fn consume_gas(amount: u64) {
    // TODO: Call host function to consume gas
    // For now, this is a no-op
    let _ = amount;
}

// ============================================================================
// STORAGE HELPERS
// ============================================================================

/// Get a value from contract storage
///
/// # Arguments
///
/// * `key` - The storage key (as bytes)
///
/// # Returns
///
/// * `Option<Vec<u8>>` - The value if found, None otherwise
#[inline]
pub fn storage_get(key: &[u8]) -> Option<Vec<u8>> {
    host_functions::storage_get(key)
}

/// Set a value in contract storage
///
/// # Arguments
///
/// * `key` - The storage key (as bytes)
/// * `value` - The value to store (as bytes)
#[inline]
pub fn storage_set(key: &[u8], value: &[u8]) {
    host_functions::storage_set(key, value)
}

/// Delete a value from contract storage
///
/// # Arguments
///
/// * `key` - The storage key (as bytes)
#[inline]
pub fn storage_delete(key: &[u8]) {
    host_functions::storage_set(key, &[])
}

// ============================================================================
// EVENT EMISSION HELPERS
// ============================================================================

/// Emit an event to the blockchain
///
/// Events are logs that can be indexed and queried off-chain.
///
/// # Arguments
///
/// * `topics` - Array of topics (indexed data)
/// * `data` - Event data (non-indexed)
///
/// # Note
///
/// This is a placeholder - event emission will be implemented
/// in a future update with proper host function integration.
#[inline]
pub fn emit_event(topics: &[Vec<u8>], data: &[u8]) {
    // TODO: Implement event emission via host function
    let _ = topics;
    let _ = data;
}

// ============================================================================
// MACROS
// ============================================================================

/// Macro to mark a function as a contract entry point
///
/// This is a placeholder - in production, this would generate
/// the necessary boilerplate for WASM export.
#[macro_export]
macro_rules! contract {
    ($($item:item)*) => {
        $($item)*
    };
}
