//! Persistencia JSONL del catálogo de juegos de casino.
//!
//! Un paquete = una línea JSON con `StoredPackage` (manifest + configs +
//! server_seed en hex + next_nonce). `commit` NO se persiste: se
//! recomputa con `rng::server_seed_commit` — una sola fuente de verdad.
//!
//! Path: env `BYEBUT_CASINO_CATALOG_PATH` (default
//! `reports/casino-catalog.jsonl`, relativo al CWD del sidecar).

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::OpenOptions;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};

use crate::api::casino::CasinoPackage;
use crate::modules::casino::games::{crash::CrashConfig, slots::SlotsConfig};
use crate::modules::casino::manifest::GameManifest;

/// Registro persistido de un paquete de juego.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredPackage {
    pub manifest: GameManifest,
    #[serde(default)]
    pub slots_config: Option<SlotsConfig>,
    #[serde(default)]
    pub crash_config: Option<CrashConfig>,
    /// server_seed en hex (64 chars).
    pub server_seed_hex: String,
    #[serde(default)]
    pub next_nonce: u64,
}

impl StoredPackage {
    pub fn from_package(p: &CasinoPackage) -> Self {
        Self {
            manifest: p.manifest.clone(),
            slots_config: p.slots_config.clone(),
            crash_config: p.crash_config.clone(),
            server_seed_hex: hex_encode(&p.server_seed),
            next_nonce: p.next_nonce,
        }
    }

    pub fn into_package(self) -> Result<CasinoPackage, String> {
        let seed = hex_decode(&self.server_seed_hex)?;
        Ok(CasinoPackage {
            commit: crate::modules::casino::rng::server_seed_commit(&seed),
            manifest: self.manifest,
            slots_config: self.slots_config,
            crash_config: self.crash_config,
            server_seed: seed,
            next_nonce: self.next_nonce,
        })
    }
}

fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn hex_decode(s: &str) -> Result<Vec<u8>, String> {
    if !s.len().is_multiple_of(2) || !s.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("server_seed_hex inválido".to_string());
    }
    (0..s.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&s[i..i + 2], 16).map_err(|e| e.to_string()))
        .collect()
}

/// Lee todas las líneas JSONL válidas. Archivo inexistente → vec vacío.
/// Líneas corruptas se skipean con warn (nunca abortan la carga).
pub fn load_packages(path: &Path) -> Vec<StoredPackage> {
    let Ok(file) = std::fs::File::open(path) else {
        return Vec::new();
    };
    BufReader::new(file)
        .lines()
        .filter_map(|line| {
            let line = line.ok()?;
            let trimmed = line.trim();
            if trimmed.is_empty() {
                return None;
            }
            match serde_json::from_str::<StoredPackage>(trimmed) {
                Ok(p) => Some(p),
                Err(e) => {
                    tracing::warn!(
                        "[casino_store] línea corrupta en {}: {e}",
                        path.display()
                    );
                    None
                }
            }
        })
        .collect()
}

/// Append de un paquete como una línea JSON. Crea directorios padre si
/// hacen falta. Una escritura por paquete — no reescribe el archivo.
pub fn append_package(path: &Path, pkg: &StoredPackage) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }
    let mut line = serde_json::to_string(pkg)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    line.push('\n');
    let mut file = OpenOptions::new().create(true).append(true).open(path)?;
    file.write_all(line.as_bytes())
}

// ─── Pozos progresivos (jackpots) ─────────────────────────────────────
//
// Estado mutable por juego: {game_id: pot_amount}. Archivo JSON único
// (no JSONL — el pozo se reescribe entero, es chico). Path derivado del
// catálogo: `casino-catalog.jsonl` → `casino-pots.json`.

/// Path del archivo de pozos junto al catálogo.
pub fn pots_path(catalog_path: &Path) -> PathBuf {
    catalog_path.with_file_name("casino-pots.json")
}

/// Lee el mapa game_id → pozo. Archivo inexistente/corrupto → vacío.
pub fn load_pots(path: &Path) -> HashMap<String, u64> {
    let Ok(raw) = std::fs::read_to_string(path) else {
        return HashMap::new();
    };
    serde_json::from_str(&raw).unwrap_or_else(|e| {
        tracing::warn!("[casino_store] pots corrupto en {}: {e}", path.display());
        HashMap::new()
    })
}

/// Escribe el mapa completo (atómico-ish: write directo, archivo chico).
pub fn save_pots(path: &Path, pots: &HashMap<String, u64>) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }
    let json = serde_json::to_string(pots)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    std::fs::write(path, json)
}

// ─── Stats de juego (analytics play-money) ────────────────────────────
//
// Una línea JSONL por play: `{game_id, bet, payout, nonce, ts}`.
// `GET /games/stats` agrega on-read → plays/wins/volume por game_id.
// Append-only, fire-and-forget — nunca bloquea el play.

/// Registro de una jugada para analytics.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlayStatRecord {
    pub game_id: String,
    /// Apuesta total de la jugada (unidades del integrador).
    pub bet: u64,
    /// Total retornado (0 en derrota). `payout > 0` cuenta como win.
    pub payout: u64,
    /// Nonce del round (trazabilidad con /verify).
    #[serde(default)]
    pub nonce: u64,
    /// RFC3339 del momento del play.
    #[serde(default)]
    pub ts: String,
}

/// Agregado por game_id que expone el endpoint /stats.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GameStats {
    pub plays: u64,
    pub wins: u64,
    /// Suma de apuestas (volumen apostado).
    pub volume: u64,
    /// Suma de payouts (volumen devuelto).
    pub returned: u64,
}

impl GameStats {
    fn record(&mut self, bet: u64, payout: u64) {
        self.plays += 1;
        self.volume = self.volume.saturating_add(bet);
        self.returned = self.returned.saturating_add(payout);
        if payout > 0 {
            self.wins += 1;
        }
    }
}

/// Path del archivo de stats (default `reports/casino-stats.jsonl`,
/// env `BYEBUT_CASINO_STATS_PATH` para override en tests/multi-tenant).
pub fn stats_path() -> PathBuf {
    std::env::var("BYEBUT_CASINO_STATS_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("reports/casino-stats.jsonl"))
}

/// Append de un registro de play. Errores → warn del caller decide;
/// acá devolvemos io::Result para testabilidad.
pub fn append_stat(path: &Path, rec: &PlayStatRecord) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }
    let mut line = serde_json::to_string(rec)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    line.push('\n');
    let mut file = OpenOptions::new().create(true).append(true).open(path)?;
    file.write_all(line.as_bytes())
}

/// Lee el JSONL y agrega por game_id. Líneas corruptas se skipean con
/// warn — el stats endpoint nunca debe tirar abajo por un byte malo.
pub fn load_stats(path: &Path) -> HashMap<String, GameStats> {
    let Ok(file) = std::fs::File::open(path) else {
        return HashMap::new();
    };
    let mut out: HashMap<String, GameStats> = HashMap::new();
    for line in BufReader::new(file).lines() {
        let Ok(line) = line else { continue };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        match serde_json::from_str::<PlayStatRecord>(trimmed) {
            Ok(rec) => {
                out.entry(rec.game_id.clone())
                    .or_default()
                    .record(rec.bet, rec.payout);
            }
            Err(e) => {
                tracing::warn!(
                    "[casino_store] stat line corrupta en {}: {e}",
                    path.display()
                );
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::casino::manifest::{MathSpec, Theme};

    fn sample_manifest(id: &str) -> GameManifest {
        GameManifest {
            game_id: id.to_string(),
            name: "Test Game".to_string(),
            version: "1.0.0".to_string(),
            game_type: "slots".to_string(),
            theme: Theme {
                palette: vec!["#000000".into(), "#FFFFFF".into()],
                symbol_set: None,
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
            source: "test".into(),
        }
    }

    fn sample_stored(id: &str) -> StoredPackage {
        StoredPackage {
            manifest: sample_manifest(id),
            slots_config: Some(SlotsConfig::default_classic()),
            crash_config: None,
            server_seed_hex: hex_encode(&[7u8; 32]),
            next_nonce: 3,
        }
    }

    #[test]
    fn stored_package_roundtrip_json() {
        let s = sample_stored("byebut-test");
        let json = serde_json::to_string(&s).unwrap();
        let back: StoredPackage = serde_json::from_str(&json).unwrap();
        assert_eq!(back.manifest.game_id, "byebut-test");
        assert_eq!(back.next_nonce, 3);
        assert!(back.slots_config.is_some());
        assert_eq!(back.server_seed_hex.len(), 64);
    }

    #[test]
    fn append_and_load_roundtrip() {
        let dir = std::env::temp_dir().join(format!(
            "casino_store_test_{}",
            std::process::id()
        ));
        let path = dir.join("catalog.jsonl");
        let _ = std::fs::remove_dir_all(&dir);

        append_package(&path, &sample_stored("game-a")).unwrap();
        append_package(&path, &sample_stored("game-b")).unwrap();
        // Línea corrupta en el medio no debe romper la carga.
        {
            use std::io::Write;
            let mut f = OpenOptions::new().append(true).open(&path).unwrap();
            writeln!(f, "{{not json").unwrap();
        }
        append_package(&path, &sample_stored("game-c")).unwrap();

        let loaded = load_packages(&path);
        assert_eq!(loaded.len(), 3);
        assert_eq!(loaded[0].manifest.game_id, "game-a");
        assert_eq!(loaded[2].manifest.game_id, "game-c");

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn load_missing_file_returns_empty() {
        let path = std::env::temp_dir().join("casino_store_nope_zzz.jsonl");
        assert!(load_packages(&path).is_empty());
    }

    #[test]
    fn stats_roundtrip_and_aggregate() {
        let dir = std::env::temp_dir().join(format!(
            "casino_stats_test_{}",
            std::process::id()
        ));
        let path = dir.join("stats.jsonl");
        let _ = std::fs::remove_dir_all(&dir);

        append_stat(
            &path,
            &PlayStatRecord {
                game_id: "byebut-dice".into(),
                bet: 100,
                payout: 0,
                nonce: 0,
                ts: "t0".into(),
            },
        )
        .unwrap();
        append_stat(
            &path,
            &PlayStatRecord {
                game_id: "byebut-dice".into(),
                bet: 50,
                payout: 99,
                nonce: 1,
                ts: "t1".into(),
            },
        )
        .unwrap();
        append_stat(
            &path,
            &PlayStatRecord {
                game_id: "byebut-roulette-eu".into(),
                bet: 10,
                payout: 20,
                nonce: 0,
                ts: "t2".into(),
            },
        )
        .unwrap();
        // Línea corrupta no rompe la agregación.
        {
            use std::io::Write;
            let mut f = OpenOptions::new().append(true).open(&path).unwrap();
            writeln!(f, "{{bad").unwrap();
        }

        let stats = load_stats(&path);
        let dice = stats.get("byebut-dice").expect("dice stats");
        assert_eq!(dice.plays, 2);
        assert_eq!(dice.wins, 1);
        assert_eq!(dice.volume, 150);
        assert_eq!(dice.returned, 99);
        let roulette = stats.get("byebut-roulette-eu").expect("roulette stats");
        assert_eq!(roulette.plays, 1);
        assert_eq!(roulette.wins, 1);

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn load_stats_missing_file_returns_empty() {
        let path = std::env::temp_dir().join("casino_stats_nope_zzz.jsonl");
        assert!(load_stats(&path).is_empty());
    }

    #[test]
    fn hex_roundtrip() {
        let bytes = [0u8, 255, 16, 128];
        let enc = hex_encode(&bytes);
        assert_eq!(enc, "00ff1080");
        assert_eq!(hex_decode(&enc).unwrap(), bytes.to_vec());
        assert!(hex_decode("zz").is_err());
        assert!(hex_decode("abc").is_err());
    }
}
