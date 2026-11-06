//! Parental Control Lite - Shared Rust Modules
//!
//! Este crate contiene los módulos compartidos entre Android e iOS:
//! - Crypto Envelope: Zero-knowledge encryption
//! - Swarm Mesh: P2P mesh networking
//!
//! Compilado como staticlib para iOS y cdylib para Android (JNI)

pub mod crypto_envelope;
pub mod swarm_mesh;

use std::ffi::{CStr, CString};
use std::os::raw::c_char;

// ============================================================================
// FFI HELPERS
// ============================================================================

/// Convert C string to Rust String
unsafe fn c_string_to_rust(c_str: *const c_char) -> String {
    if c_str.is_null() {
        return String::new();
    }
    CStr::from_ptr(c_str)
        .to_string_lossy()
        .into_owned()
}

/// Convert Rust String to C string (must be freed by caller)
fn rust_string_to_c(s: &str) -> *mut c_char {
    CString::new(s).unwrap().into_raw()
}

/// Free C string allocated by Rust
#[no_mangle]
pub unsafe extern "C" fn free_string(s: *mut c_char) {
    if !s.is_null() {
        let _ = CString::from_raw(s);
    }
}

// ============================================================================
// EXPORTS
// ============================================================================

pub use crypto_envelope::{BlindCryptoRelayEngine, ZeroKnowledgeEnvelope};
pub use swarm_mesh::{SwarmMeshManager, SwarmNodeRole};
