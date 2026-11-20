//! Modules module - Internal modules for Game Dev SDK

pub mod asset_generator;
pub mod casino;
pub mod character_consistency;
pub mod code_translator;
pub mod game_designer;
pub mod game_learning_engine;
pub mod genre_playbook;
pub mod llm;
pub mod llm_cache;
pub mod palette_scorer;
pub mod referrals;

/// Asset-aware prompting: arma la sección "Available project assets" para
/// inyectar en prompts LLM. Devuelve string vacío si no hay contexto.
/// Cada item es un string completo armado por el cliente (ej.
/// "pixel art shield (asset_id: d20f4057, res://byebut_assets/d20f4057.png)").
pub fn asset_context_section(asset_context: &Option<Vec<String>>) -> String {
    let Some(items) = asset_context else {
        return String::new();
    };
    if items.is_empty() {
        return String::new();
    }
    let mut s = String::from(
        "\n\nAvailable project assets (already generated — you MAY reference these by name/path res://byebut_assets/<asset_id8>.<ext>):\n",
    );
    for item in items.iter().take(10) {
        s.push_str("- ");
        s.push_str(item);
        s.push('\n');
    }
    s
}
