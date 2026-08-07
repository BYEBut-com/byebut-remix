use std::process;

fn main() {
    eprintln!("agent-cli is experimental-only and disabled by default.");
    eprintln!("Enable the Cargo feature `experimental-cli` to build it.");
    process::exit(1);
}
