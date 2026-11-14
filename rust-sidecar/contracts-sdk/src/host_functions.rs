//! Host Function Wrappers for ByeBut Chain L1
//!
//! This module provides safe Rust wrappers for the host functions
//! exposed by the WASM VM runtime.

extern crate alloc;

use alloc::vec::Vec;

// ============================================================================
// EXTERNAL HOST FUNCTIONS
// ============================================================================

// These functions are provided by the host environment (the WASM VM)
// They are linked at runtime and not implemented in the contract itself.
// We use different names to avoid conflicts with the wrapper functions.

extern "C" {
    /// Get the current block number (host function)
    fn host_block_number() -> u64;

    /// Get the current block timestamp (host function)
    fn host_block_timestamp() -> u64;

    /// Get the caller address (host function)
    fn host_caller_address(ptr: *mut u8) -> u32;

    /// Get a value from contract storage (host function)
    fn host_storage_get(key_ptr: *const u8, key_len: u32, value_ptr: *mut u8) -> u32;

    /// Set a value in contract storage (host function)
    fn host_storage_set(
        key_ptr: *const u8,
        key_len: u32,
        value_ptr: *const u8,
        value_len: u32,
    );
}

// ============================================================================
// SAFE WRAPPERS
// ============================================================================

/// Get the current block number
///
/// # Safety
///
/// This function is safe as it only reads data provided by the host.
#[inline]
pub fn block_number() -> u64 {
    unsafe { host_block_number() }
}

/// Get the current block timestamp
///
/// # Safety
///
/// This function is safe as it only reads data provided by the host.
#[inline]
pub fn block_timestamp() -> u64 {
    unsafe { host_block_timestamp() }
}

/// Get the caller address
///
/// # Returns
///
/// The caller address as a byte vector
///
/// # Safety
///
/// This function is safe as it only reads data provided by the host.
#[inline]
pub fn caller_address() -> Vec<u8> {
    // Allocate a buffer for the address (max 32 bytes for an address)
    let mut buffer = [0u8; 32];
    let len = unsafe { host_caller_address(buffer.as_mut_ptr()) } as usize;

    // Clamp to buffer size: a misbehaving host must not cause OOB panic
    let len = len.min(buffer.len());
    buffer[..len].to_vec()
}

/// Get a value from contract storage
///
/// # Arguments
///
/// * `key` - The storage key (as bytes)
///
/// # Returns
///
/// The value if found, None otherwise
///
/// # Safety
///
/// This function is safe as it validates all memory accesses.
#[inline]
pub fn storage_get(key: &[u8]) -> Option<Vec<u8>> {
    // Allocate a buffer for the value (max 1024 bytes for now)
    let mut value_buffer = [0u8; 1024];

    let value_len = unsafe {
        host_storage_get(
            key.as_ptr(),
            key.len() as u32,
            value_buffer.as_mut_ptr(),
        )
    };

    if value_len == 0 {
        return None;
    }

    let value_len = value_len as usize;
    // The host function has no way to know our buffer capacity; a value
    // larger than the buffer cannot be represented safely.
    if value_len > value_buffer.len() {
        return None;
    }
    Some(value_buffer[..value_len].to_vec())
}

/// Set a value in contract storage
///
/// # Arguments
///
/// * `key` - The storage key (as bytes)
/// * `value` - The value to store (as bytes)
///
/// # Safety
///
/// This function is safe as it validates all memory accesses.
#[inline]
pub fn storage_set(key: &[u8], value: &[u8]) {
    unsafe {
        host_storage_set(
            key.as_ptr(),
            key.len() as u32,
            value.as_ptr(),
            value.len() as u32,
        )
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_block_number() {
        // This test will fail in a non-WASM environment
        // It's here to document the expected behavior
        let _ = block_number();
    }

    #[test]
    fn test_block_timestamp() {
        // This test will fail in a non-WASM environment
        // It's here to document the expected behavior
        let _ = block_timestamp();
    }
}
