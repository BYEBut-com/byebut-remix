//! Build script for ByeBut Contracts SDK
//!
//! This build script configures the compilation of WASM contracts
//! for the ByeBut Chain L1 blockchain.

fn main() {
    // Tell cargo to invalidate the built crate whenever the WASM target changes
    println!("cargo:rerun-if-changed=build.rs");

    // Set compiler flags for WASM target
    if std::env::var("CARGO_CFG_TARGET_ARCH").as_deref() == Ok("wasm32") {
        // Optimize for size
        println!("cargo:rustc-link-arg=-C");
        println!("cargo:rustc-link-arg=opt-level=z");
        println!("cargo:rustc-link-arg=-C");
        println!("cargo:rustc-link-arg=lto=fat");
        println!("cargo:rustc-link-arg=-C");
        println!("cargo:rustc-link-arg=codegen-units=1");
    }
}
