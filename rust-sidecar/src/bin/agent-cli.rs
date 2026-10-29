use byebut_sidecar::agent_interface::AgentCLI;

#[tokio::main]
async fn main() {
    if let Err(error) = AgentCLI::new().run_interactive().await {
        eprintln!("Agent CLI failed: {error}");
        std::process::exit(1);
    }
}
