//! One-shot repair del evolution ledger: reencadena
//! `.agents/data/evolution_traces.jsonl` tras un fork/restore.
//! Uso: `cargo run --bin evolution_repair` (o el binario compilado).

fn main() {
    match rust_autonomous_sidecar::subagents::evolution::rechain_traces() {
        Ok((legacy, chained)) => {
            println!("rechain ok: {legacy} líneas legacy, {chained} reencadenadas");
        }
        Err(e) => {
            eprintln!("rechain failed: {e}");
            std::process::exit(1);
        }
    }
}
