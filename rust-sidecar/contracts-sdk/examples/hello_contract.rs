//! Hello World Smart Contract for ByeBut Chain L1
//!
//! This is a simple example contract that demonstrates:
//! - Reading blockchain state (block number, timestamp)
//! - Using contract storage
//! - Emitting events

#![no_std]

extern crate alloc;

use alloc::string::String;
use alloc::vec::Vec;
use byebut_contracts_sdk::*;

/// Main contract entry point
///
/// This function is called when the contract is executed.
#[no_mangle]
pub extern "C" fn hello() -> u32 {
    // Get blockchain state
    let block_num = block_number();
    let timestamp = block_timestamp();

    // Store some data
    storage_set(b"last_block", &block_num.to_be_bytes());
    storage_set(b"last_timestamp", &timestamp.to_be_bytes());

    // Read back the data
    if let Some(stored_block) = storage_get(b"last_block") {
        let _stored_block_num = u64::from_be_bytes([
            stored_block[0], stored_block[1], stored_block[2], stored_block[3],
            stored_block[4], stored_block[5], stored_block[6], stored_block[7],
        ]);
    }

    // Emit an event
    let topics = vec![b"Hello".to_vec()];
    let data = b"Contract executed successfully".to_vec();
    emit_event(&topics, &data);

    // Return success (1)
    1
}

/// Get the stored value
#[no_mangle]
pub extern "C" fn get_value() -> u32 {
    if let Some(value) = storage_get(b"last_block") {
        if value.len() >= 8 {
            let block_num = u64::from_be_bytes([
                value[0], value[1], value[2], value[3],
                value[4], value[5], value[6], value[7],
            ]);
            block_num as u32
        } else {
            0
        }
    } else {
        0
    }
}

/// Set a custom value
#[no_mangle]
pub extern "C" fn set_value(value: u32) -> u32 {
    storage_set(b"custom_value", &value.to_be_bytes());
    1
}

/// Get the custom value
#[no_mangle]
pub extern "C" fn get_custom_value() -> u32 {
    if let Some(value) = storage_get(b"custom_value") {
        if value.len() >= 4 {
            u32::from_be_bytes([value[0], value[1], value[2], value[3]])
        } else {
            0
        }
    } else {
        0
    }
}
