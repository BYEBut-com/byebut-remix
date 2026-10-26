use std::process::ExitCode;

#[tokio::main]
async fn main() -> ExitCode {
    match rust_shared_modules::bicc::cargo::run_build_async(std::env::args_os().skip(1)).await {
        Ok(code) => ExitCode::from(code.clamp(0, 255) as u8),
        Err(error) => {
            eprintln!("cargo-bicc: {error:#}");
            ExitCode::FAILURE
        }
    }
}
