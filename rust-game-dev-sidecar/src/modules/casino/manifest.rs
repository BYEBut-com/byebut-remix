//! GameManifest — el paquete vendible de un juego de casino.
//!
//! Un manifest describe TODO lo necesario para integrar el juego en un
//! casino de terceros: matemática (RTP/volatilidad), assets, tema y el
//! esquema de fairness. Se genera vía `POST /api/v1/game-dev/casino/games/generate`
//! y se persiste en el catálogo del sidecar.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameManifest {
    pub game_id: String,
    pub name: String,
    pub version: String,
    /// "slots" | "roulette" | "crash" | "dice" | "baccarat"
    #[serde(rename = "type")]
    pub game_type: String,
    pub theme: Theme,
    pub math: MathSpec,
    pub assets: Vec<AssetRef>,
    /// true = resultados verificables via commit-reveal (rng.rs).
    pub provably_fair: bool,
    /// Licencia del paquete. "byebut-games-playmoney-v1" = uso libre en
    /// contextos play-money; comercial requiere acuerdo.
    pub license: String,
    /// Generado por ("llm:byebut-mistral" | "template").
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Theme {
    /// Paleta hex "#RRGGBB" (fondo, primario, acento, texto).
    pub palette: Vec<String>,
    /// Nombre del símbolo/spriteset cuando aplica (slots).
    #[serde(default)]
    pub symbol_set: Option<String>,
    /// asset_id del fondo generado (si hubo generación de assets).
    #[serde(default)]
    pub background_asset_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MathSpec {
    /// Retorno al jugador objetivo (0.0-1.0). El engine lo respeta por diseño
    /// de paytable; el manifest lo declara para el integrador.
    pub rtp_target: f64,
    /// "low" | "medium" | "high"
    pub volatility: String,
    /// Ganancia máxima como múltiplo de la apuesta base.
    pub max_win_x: u64,
    /// Apuesta mínima/máxima en la unidad del casino integrador.
    pub min_bet: u64,
    pub max_bet: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetRef {
    pub asset_id: String,
    /// "symbol_sheet" | "background" | "ui" | "logo"
    pub kind: String,
    /// Path relativo dentro del paquete (res://byebut_assets/... en Godot,
    /// Assets/Byebut/... en Unity, etc.)
    pub path: String,
    /// Ops de postproceso aplicadas al generarlo (proveniencia ASSET_FORGE).
    #[serde(default)]
    pub ops_applied: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn manifest_roundtrip() {
        let m = GameManifest {
            game_id: "byebut-slots-test".into(),
            name: "Test Slots".into(),
            version: "1.0.0".into(),
            game_type: "slots".into(),
            theme: Theme {
                palette: vec!["#000000".into(), "#FFD700".into()],
                symbol_set: Some("greek".into()),
                background_asset_id: None,
            },
            math: MathSpec {
                rtp_target: 0.96,
                volatility: "medium".into(),
                max_win_x: 1000,
                min_bet: 1,
                max_bet: 1000,
            },
            assets: vec![],
            provably_fair: true,
            license: "byebut-games-playmoney-v1".into(),
            source: "template".into(),
        };
        let v = serde_json::to_value(&m).unwrap();
        assert_eq!(v["type"], "slots");
        let back: GameManifest = serde_json::from_value(v).unwrap();
        assert_eq!(back.game_id, "byebut-slots-test");
        assert!(back.provably_fair);
    }
}
