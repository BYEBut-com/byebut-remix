//! Casino Games API — `/api/v1/game-dev/casino/*`
//!
//! Play-money/B2B solamente: este API ejecuta rondas de juegos de casino
//! con créditos virtuales o como motor licenciable. NUNCA procesa apuestas
//! con dinero real ni canje.
//!
//! Fairness: cada paquete tiene `server_seed` secreto + `commit` público
//! (blake3). Cada play consume nonce monótono + client_seed opcional →
//! resultado 100% reproducible vía `/verify`.
//!
//! Endpoints:
//!   GET  /games                     → catálogo (manifests + commits)
//!   GET  /games/{id}                → manifest completo (+?reveal=seed)
//!   POST /games/generate            → crea paquete desde prompt (LLM+template)
//!   POST /games/{id}/play           → ejecuta un round
//!   POST /games/{id}/verify         → reproduce un round por seeds

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use tracing::{info, warn};

use crate::api::casino_store::{self, StoredPackage};
use crate::modules::casino::games::{baccarat, crash, dice, mines, plinko, roulette, slots};
use crate::modules::casino::manifest::{GameManifest, MathSpec, Theme};
use crate::modules::casino::rng;
use crate::modules::llm::GameDevLlm;

// ─── Catálogo ──────────────────────────────────────────────────────────

/// Paquete de juego: manifest + config matemática + seeds de fairness.
pub struct CasinoPackage {
    pub manifest: GameManifest,
    /// Config de slots (solo type=slots).
    pub slots_config: Option<slots::SlotsConfig>,
    /// Config de crash (solo type=crash).
    pub crash_config: Option<crash::CrashConfig>,
    /// Server seed — secreto hasta reveal/verify.
    pub server_seed: Vec<u8>,
    /// Commit público blake3(server_seed).
    pub commit: String,
    /// Próximo nonce a consumir (monótono por paquete).
    pub next_nonce: u64,
}

#[derive(Default)]
pub struct CasinoCatalog {
    inner: Mutex<HashMap<String, CasinoPackage>>,
    /// Pozos progresivos por game_id (solo juegos con jackpot config).
    /// Persistidos en `casino-pots.json` junto al catálogo.
    pots: Mutex<HashMap<String, u64>>,
    pots_path: std::path::PathBuf,
}

impl CasinoCatalog {
    pub fn new() -> Self {
        let catalog = Self {
            pots_path: casino_store::pots_path(&Self::catalog_path()),
            ..Self::default()
        };
        catalog.load_pots();
        catalog.load_persisted();
        catalog.seed_builtins();
        // Migración: builtins persistidos antes del jackpot no tienen el
        // campo en su config — se les inyecta el default en memoria.
        catalog.ensure_builtin_jackpots();
        catalog
    }

    fn load_pots(&self) {
        let pots = casino_store::load_pots(&self.pots_path);
        if let Ok(mut m) = self.pots.lock() {
            *m = pots;
        }
    }

    /// Pozo actual persistido (0 si el juego nunca apostó).
    pub fn stored_pot(&self, id: &str) -> u64 {
        self.pots
            .lock()
            .ok()
            .and_then(|m| m.get(id).copied())
            .unwrap_or(0)
    }

    /// Pozo a declarar en un spin: el persistido, o la semilla si el
    /// juego tiene jackpot y aún no hay registro.
    fn pot_for_play(&self, id: &str, j: &slots::JackpotConfig) -> u64 {
        let stored = self.stored_pot(id);
        if stored > 0 {
            stored
        } else {
            j.seed_amount
        }
    }

    /// Snapshot completo de pozos (para /stats).
    pub fn pots_snapshot(&self) -> HashMap<String, u64> {
        self.pots.lock().map(|m| m.clone()).unwrap_or_default()
    }

    /// Pozo a mostrar en GET /games/{id}: persistido o semilla.
    pub fn display_pot(&self, id: &str) -> Option<u64> {
        let seed = self.with_package(id, |p| {
            p.slots_config
                .as_ref()
                .and_then(|c| c.jackpot.as_ref())
                .map(|j| j.seed_amount)
        })??;
        Some(if self.stored_pot(id) > 0 {
            self.stored_pot(id)
        } else {
            seed
        })
    }

    /// Actualiza el pozo tras un spin: aporte = contribution × bet;
    /// si el pozo se pagó, resetea a seed + aporte de esta apuesta.
    fn settle_pot(&self, id: &str, j: &slots::JackpotConfig, bet: u64, jackpot_win: u64) {
        let contrib = (bet as f64 * j.contribution) as u64;
        {
            let mut m = match self.pots.lock() {
                Ok(m) => m,
                Err(_) => return,
            };
            let cur = m.get(id).copied().unwrap_or(j.seed_amount);
            let after = if jackpot_win > 0 {
                j.seed_amount.saturating_add(contrib)
            } else {
                cur.saturating_add(contrib)
            };
            m.insert(id.to_string(), after);
        }
        if let Ok(m) = self.pots.lock() {
            if let Err(e) = casino_store::save_pots(&self.pots_path, &m) {
                warn!("[casino] pots persist failed: {e}");
            }
        }
    }

    /// Inyecta jackpot default en builtins persistidos que no lo tengan.
    fn ensure_builtin_jackpots(&self) {
        for id in ["byebut-slots-olympus", "byebut-slots-classic"] {
            self.with_package(id, |p| {
                if let Some(cfg) = p.slots_config.as_mut() {
                    if cfg.jackpot.is_none() {
                        cfg.jackpot = Some(slots::JackpotConfig {
                            contribution: 0.01,
                            trigger_scatters: 5,
                            seed_amount: if id.contains("olympus") { 1000 } else { 500 },
                        });
                    }
                }
            });
        }
    }

    fn seed_builtins(&self) {
        self.insert_builtin("byebut-slots-olympus", "Slots of Olympus");
        self.insert_builtin("byebut-slots-classic", "Classic Slots");
        self.insert_builtin("byebut-slots-megaways", "Megaways Lite");
        self.insert_builtin("byebut-slots-fruity", "Fruity Classic");
        self.insert_builtin("byebut-slots-ways", "Ways 243");
        self.insert_builtin("byebut-slots-cluster", "Cluster Royale");
        self.insert_builtin("byebut-slots-respins", "Money Respins");
        self.insert_builtin("byebut-slots-wheel", "Wheel Classic");
        self.insert_builtin("byebut-slots-pick", "Pick Bonus");
        self.insert_builtin("byebut-slots-hold", "Hold Classic");
        self.insert_builtin("byebut-roulette-eu", "European Roulette");
        self.insert_builtin("byebut-roulette-neon", "Neon Roulette");
        self.insert_builtin("byebut-roulette-crypto", "Crypto Roulette");
        self.insert_builtin("byebut-crash", "Byebut Crash");
        self.insert_builtin("byebut-dice", "Provably Dice");
        self.insert_builtin("byebut-baccarat", "Baccarat Pro");
        self.insert_builtin("byebut-mines", "Mines Classic");
        self.insert_builtin("byebut-plinko", "Plinko Neon");
    }

    fn insert_builtin(&self, id: &str, name: &str) {
        // Skip si ya existe persistido — el seed guardado gana.
        if self.contains(id) {
            return;
        }
        let gtype = if id.contains("roulette") {
            "roulette"
        } else if id.contains("crash") {
            "crash"
        } else if id.contains("dice") {
            "dice"
        } else if id.contains("baccarat") {
            "baccarat"
        } else if id.contains("mines") {
            "mines"
        } else if id.contains("plinko") {
            "plinko"
        } else {
            "slots"
        };
        let seed = rng::generate_server_seed();
        let commit = rng::server_seed_commit(&seed);
        let (rtp, vol, max_win) = match gtype {
            "roulette" => (0.973, "low", 36),
            "crash" => (0.99, "high", 1000),
            "dice" => (0.99, "low", 50),
            "baccarat" => (0.989, "low", 12),
            "mines" => (0.97, "high", 5000),
            "plinko" => (0.965, "medium", 32),
            _ => (0.96, "medium", 1000),
        };
        let pkg = CasinoPackage {
            manifest: GameManifest {
                game_id: id.to_string(),
                name: name.to_string(),
                version: "1.0.0".to_string(),
                game_type: gtype.to_string(),
                theme: Theme {
                    palette: if id.contains("neon") {
                        vec![
                            "#05070F".into(),
                            "#22D3EE".into(),
                            "#A78BFA".into(),
                            "#F0ABFC".into(),
                        ]
                    } else if id.contains("crypto") {
                        vec![
                            "#07080C".into(),
                            "#F0B90B".into(),
                            "#00D4AA".into(),
                            "#8B9DFF".into(),
                        ]
                    } else if id.contains("dice") {
                        vec![
                            "#1A0505".into(),
                            "#FF4757".into(),
                            "#FFFFFF".into(),
                            "#FFD166".into(),
                        ]
                    } else if id.contains("baccarat") {
                        vec![
                            "#0B3D2E".into(),
                            "#D4AF37".into(),
                            "#722F37".into(),
                            "#F5F0E6".into(),
                        ]
                    } else {
                        vec![
                            "#0B1020".into(),
                            "#FFD700".into(),
                            "#7B2FBE".into(),
                            "#FFFFFF".into(),
                        ]
                    },
                    symbol_set: None,
                    background_asset_id: None,
                },
                math: MathSpec {
                    rtp_target: rtp,
                    volatility: vol.into(),
                    max_win_x: max_win,
                    min_bet: 1,
                    max_bet: 10_000,
                },
                assets: vec![],
                provably_fair: true,
                license: "byebut-games-playmoney-v1".into(),
                source: "builtin".into(),
            },
            slots_config: if gtype == "slots" {
                Some(if id.contains("olympus") {
                    slots::SlotsConfig::default_olympus()
                } else if id.contains("megaways") {
                    slots::SlotsConfig::default_megaways()
                } else if id.contains("ways") {
                    slots::SlotsConfig::default_ways()
                } else if id.contains("cluster") {
                    slots::SlotsConfig::default_cluster()
                } else if id.contains("respins") {
                    slots::SlotsConfig::default_respins()
                } else if id.contains("wheel") {
                    slots::SlotsConfig::default_wheel()
                } else if id.contains("pick") {
                    slots::SlotsConfig::default_pick()
                } else if id.contains("hold") {
                    slots::SlotsConfig::default_hold()
                } else if id.contains("fruity") {
                    slots::SlotsConfig::default_fruity()
                } else {
                    slots::SlotsConfig::default_classic()
                })
            } else {
                None
            },
            crash_config: if gtype == "crash" {
                Some(crash::CrashConfig::default())
            } else {
                None
            },
            server_seed: seed.to_vec(),
            commit,
            next_nonce: 0,
        };
        // insert() persiste el paquete — el seed del builtin queda congelado
        // en disco y su commit es estable entre reinicios (fairness B2B).
        // En boots siguientes contains() lo salta antes de llegar acá.
        self.insert(pkg);
    }

    pub fn list(&self) -> Vec<GameManifest> {
        self.inner
            .lock()
            .map(|m| m.values().map(|p| p.manifest.clone()).collect())
            .unwrap_or_default()
    }

    fn catalog_path() -> std::path::PathBuf {
        std::env::var("BYEBUT_CASINO_CATALOG_PATH")
            .map(std::path::PathBuf::from)
            .unwrap_or_else(|_| std::path::PathBuf::from("reports/casino-catalog.jsonl"))
    }

    /// Carga packages persistidos de disco (si el archivo existe). Corre
    /// ANTES de seed_builtins: los seeds persistidos ganan — builtins
    /// existentes se saltan, no se regeneran.
    fn load_persisted(&self) {
        let path = Self::catalog_path();
        let stored = casino_store::load_packages(&path);
        if stored.is_empty() {
            return;
        }
        let mut loaded = 0usize;
        let mut skipped = 0usize;
        for s in stored {
            match s.into_package() {
                Ok(pkg) => {
                    let id = pkg.manifest.game_id.clone();
                    if let Ok(mut map) = self.inner.lock() {
                        map.insert(id, pkg);
                        loaded += 1;
                    }
                }
                Err(e) => {
                    skipped += 1;
                    warn!("[casino] skipping corrupt persisted package: {e}");
                }
            }
        }
        info!(
            "[casino] catalog loaded from {}: {loaded} packages ({skipped} skipped)",
            path.display()
        );
    }

    pub fn commit_of(&self, id: &str) -> Option<String> {
        self.inner.lock().ok()?.get(id).map(|p| p.commit.clone())
    }

    /// Ejecuta `f` con acceso de escritura al paquete (nonce atómico).
    pub fn with_package<R>(&self, id: &str, f: impl FnOnce(&mut CasinoPackage) -> R) -> Option<R> {
        let mut map = self.inner.lock().ok()?;
        map.get_mut(id).map(f)
    }

    pub fn insert(&self, pkg: CasinoPackage) {
        let stored = StoredPackage::from_package(&pkg);
        if let Err(e) = casino_store::append_package(&Self::catalog_path(), &stored) {
            warn!(
                "[casino] catalog persist failed for {}: {e}",
                pkg.manifest.game_id
            );
        }
        if let Ok(mut map) = self.inner.lock() {
            map.insert(pkg.manifest.game_id.clone(), pkg);
        }
    }

    pub fn contains(&self, id: &str) -> bool {
        self.inner
            .lock()
            .map(|m| m.contains_key(id))
            .unwrap_or(false)
    }
}

// ─── Requests / Responses ──────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct GenerateRequest {
    /// Prompt en lenguaje natural: "un slot de temática egipcia",
    /// "ruleta con estética neon", etc.
    pub prompt: String,
    /// "slots" | "roulette" | "crash". Si falta, se infiere del prompt.
    #[serde(default)]
    pub game_type: Option<String>,
    /// Si true, intenta generar assets vía el pipeline existente
    /// (genre="casino"). Default false en v1.
    #[serde(default)]
    pub with_assets: bool,
}

#[derive(Debug, Deserialize)]
pub struct PlayRequest {
    /// Apuesta total (unidades del integrador).
    pub bet: u64,
    /// Semilla del cliente (opcional; default "default").
    #[serde(default)]
    pub client_seed: Option<String>,
    /// Nonce explícito para reproducibilidad; si falta usa el contador
    /// interno del paquete (siempre monótono).
    #[serde(default)]
    pub nonce: Option<u64>,
    /// Apuestas de ruleta (solo type=roulette).
    #[serde(default)]
    pub bets: Option<Vec<roulette::PlacedBet>>,
    /// Cashout en centi-mult para crash (ej. 200 = 2.00x). None = dejar correr.
    #[serde(default)]
    pub cashout: Option<u64>,
    /// Pick de dice under/over (solo type=dice):
    /// `{kind:"under"|"over", target:2..=98}`.
    #[serde(default)]
    pub pick: Option<dice::DicePick>,
    /// Apuestas de baccarat (solo type=baccarat):
    /// `[{kind:"player"|"banker"|"tie"|"player_pair"|"banker_pair", amount}]`.
    #[serde(default)]
    pub baccarat_bets: Option<Vec<baccarat::BaccaratBet>>,
    /// Acción de mines (solo type=mines): `{mines, revealed, action, tile}`.
    /// Multi-step: reenviar el MISMO `nonce` del primer play de la ronda.
    #[serde(default)]
    pub mines: Option<mines::MinesPick>,
    /// Pick de plinko (solo type=plinko): `{risk:"low"|"medium"|"high"}`.
    #[serde(default)]
    pub plinko: Option<plinko::PlinkoPick>,
    /// Pick de slots (solo type=slots con `pick_bonus`): reveal de la
    /// mesa de premios. Reenviar el MISMO `nonce` del spin que disparó
    /// el bonus + los índices elegidos.
    #[serde(default)]
    pub slots_pick: Option<SlotsPickReq>,
    /// Hold columns (solo type=slots con `hold_cols`): rodillos a
    /// retener desde el spin anterior — `{reel, symbols[top→bottom]}`.
    /// Se sanitizan server-side; inválidos se ignoran.
    #[serde(default)]
    pub held_cols: Option<Vec<slots::HeldColumn>>,
}

/// Reveal del pick bonus de slots: índices de la mesa (0-based).
#[derive(Debug, Deserialize)]
pub struct SlotsPickReq {
    pub indices: Vec<usize>,
}

#[derive(Debug, Deserialize)]
pub struct VerifyRequest {
    pub nonce: u64,
    #[serde(default)]
    pub client_seed: Option<String>,
    pub bet: u64,
    #[serde(default)]
    pub bets: Option<Vec<roulette::PlacedBet>>,
    #[serde(default)]
    pub cashout: Option<u64>,
    /// Pick de dice (solo type=dice) — debe ser el mismo del play original.
    #[serde(default)]
    pub pick: Option<dice::DicePick>,
    /// Apuestas de baccarat (solo type=baccarat) — mismas del play original.
    #[serde(default)]
    pub baccarat_bets: Option<Vec<baccarat::BaccaratBet>>,
    /// Acción de mines (solo type=mines) — misma del play original.
    #[serde(default)]
    pub mines: Option<mines::MinesPick>,
    /// Pick de plinko (solo type=plinko) — mismo del play original.
    #[serde(default)]
    pub plinko: Option<plinko::PlinkoPick>,
    /// Pozo declarado en el spin original (slots con jackpot). Es dato
    /// público — el resultado ya lo expone en `pot_before`.
    #[serde(default)]
    pub pot_before: Option<u64>,
    /// Hold columns del spin original (slots con `hold_cols`) — mismo
    /// input declarado en el /play, necesario para reproducir el grid.
    #[serde(default)]
    pub held_cols: Option<Vec<slots::HeldColumn>>,
}

#[derive(Debug, Serialize)]
pub struct GameSummary {
    pub game_id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub game_type: String,
    pub rtp_target: f64,
    pub volatility: String,
    pub provably_fair: bool,
    pub commit: String,
    pub source: String,
    /// Pozo progresivo visible (solo juegos con jackpot config).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pot: Option<u64>,
}

// ─── Handlers ──────────────────────────────────────────────────────────

pub async fn list_games(catalog: web::Data<std::sync::Arc<CasinoCatalog>>) -> impl Responder {
    let games: Vec<GameSummary> = catalog
        .list()
        .into_iter()
        .map(|m| {
            let pot = catalog.display_pot(&m.game_id);
            GameSummary {
                commit: catalog.commit_of(&m.game_id).unwrap_or_default(),
                game_id: m.game_id,
                name: m.name,
                game_type: m.game_type,
                rtp_target: m.math.rtp_target,
                volatility: m.math.volatility,
                provably_fair: m.provably_fair,
                source: m.source,
                pot,
            }
        })
        .collect();
    HttpResponse::Ok().json(serde_json::json!({
        "games": games,
        "note": "Play-money/B2B engine. No real-money wagering.",
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

pub async fn get_game(
    catalog: web::Data<std::sync::Arc<CasinoCatalog>>,
    path: web::Path<String>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let id = path.into_inner();
    let reveal = query
        .get("reveal")
        .map(|v| v == "true" || v == "1")
        .unwrap_or(false);
    // ?config=1 incluye la matemática completa (paytable/symbols del slots,
    // crash config) — necesaria para el export de paquetes B2B. Nunca
    // incluye server_seed salvo ?reveal=1.
    let with_config = query
        .get("config")
        .map(|v| v == "true" || v == "1")
        .unwrap_or(false);
    let found = catalog.with_package(&id, |p| {
        let m = p.manifest.clone();
        let cfg = if with_config {
            serde_json::json!({
                "slots_config": p.slots_config,
                "crash_config": p.crash_config,
            })
        } else {
            serde_json::json!(null)
        };
        (
            m,
            p.commit.clone(),
            if reveal {
                Some(p.server_seed.clone())
            } else {
                None
            },
            p.next_nonce,
            cfg,
        )
    });
    match found {
        Some((manifest, commit, seed, next_nonce, cfg)) => {
            let mut body = serde_json::json!({
                "manifest": manifest,
                "server_seed_commit": commit,
                "next_nonce": next_nonce,
            });
            if with_config {
                body["config"] = cfg;
            }
            // Pozo progresivo actual (solo juegos con jackpot config).
            if let Some(pot) = catalog.display_pot(&id) {
                body["pot"] = serde_json::json!(pot);
            }
            if let Some(seed) = seed {
                body["server_seed_hex"] = serde_json::json!(hex_encode(&seed));
            }
            HttpResponse::Ok().json(body)
        }
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": format!("game '{id}' not found"),
        })),
    }
}

pub async fn generate_game(
    catalog: web::Data<std::sync::Arc<CasinoCatalog>>,
    body: web::Json<GenerateRequest>,
) -> impl Responder {
    let req = body.into_inner();
    if req.with_assets {
        warn!("[casino] with_assets=true recibido pero asset generation no está cableado en v1 — se generan por /assets/generate con genre=\"casino\"");
    }

    let gtype = req
        .game_type
        .clone()
        .unwrap_or_else(|| infer_game_type(&req.prompt))
        .to_lowercase();
    if !matches!(
        gtype.as_str(),
        "slots" | "roulette" | "crash" | "dice" | "baccarat" | "mines" | "plinko"
    ) {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": format!("game_type must be slots|roulette|crash|dice|baccarat|mines|plinko, got '{gtype}'"),
        }));
    }

    // Diseño vía LLM (best-effort): nombre + paleta. Fallback template.
    let design = llm_design(&req.prompt, &gtype).await;

    let slug_base = slugify(&design.name);
    let game_id = format!("byebut-{}-{}", gtype, slug_base);
    let unique_id = if catalog.contains(&game_id) {
        format!("{}-{}", game_id, chrono::Utc::now().format("%H%M%S"))
    } else {
        game_id
    };

    let seed = rng::generate_server_seed();
    let commit = rng::server_seed_commit(&seed);

    let (rtp, vol, max_win, min_bet, max_bet) = match gtype.as_str() {
        "roulette" => (0.973, "low", 36, 1, 10_000),
        "crash" => (0.99, "high", 1000, 1, 10_000),
        "dice" => (0.99, "low", 50, 1, 10_000),
        "baccarat" => (0.989, "low", 12, 1, 10_000),
        "mines" => (0.97, "high", 5000, 1, 10_000),
        "plinko" => (0.965, "medium", 32, 1, 10_000),
        _ => (0.96, "medium", 1000, 5, 1000),
    };

    let design_source = design.source.clone();
    let manifest = GameManifest {
        game_id: unique_id.clone(),
        name: design.name.clone(),
        version: "1.0.0".into(),
        game_type: gtype.clone(),
        theme: Theme {
            palette: design.palette,
            symbol_set: design.symbol_set,
            background_asset_id: None,
        },
        math: MathSpec {
            rtp_target: rtp,
            volatility: vol.into(),
            max_win_x: max_win,
            min_bet,
            max_bet,
        },
        assets: vec![],
        provably_fair: true,
        license: "byebut-games-playmoney-v1".into(),
        source: design_source.clone(),
    };

    let pkg = CasinoPackage {
        manifest: manifest.clone(),
        slots_config: if gtype == "slots" {
            Some(if design.name.to_lowercase().contains("classic") {
                slots::SlotsConfig::default_classic()
            } else {
                slots::SlotsConfig::default_olympus()
            })
        } else {
            None
        },
        crash_config: if gtype == "crash" {
            Some(crash::CrashConfig::default())
        } else {
            None
        },
        server_seed: seed.to_vec(),
        commit: commit.clone(),
        next_nonce: 0,
    };
    catalog.insert(pkg);
    info!("[casino] generated game '{unique_id}' ({gtype})");

    HttpResponse::Ok().json(serde_json::json!({
        "manifest": manifest,
        "server_seed_commit": commit,
        "design_source": design_source,
        "note": "Play-money/B2B. Assets: POST /api/v1/assets/generate con genre=\"casino\" y referenciar en manifest.assets.",
    }))
}

pub async fn play_game(
    catalog: web::Data<std::sync::Arc<CasinoCatalog>>,
    path: web::Path<String>,
    body: web::Json<PlayRequest>,
) -> impl Responder {
    let id = path.into_inner();
    let req = body.into_inner();

    // Resolver client_seed y nonce. Nonce explícito no consume el
    // contador interno (verify lo reproduce); el automático sí.
    let outcome = catalog.with_package(&id, |p| {
        let client_seed = req
            .client_seed
            .clone()
            .unwrap_or_else(|| "default".to_string());
        let nonce = match req.nonce {
            Some(n) => n,
            None => {
                let n = p.next_nonce;
                p.next_nonce += 1;
                n
            }
        };
        let gtype = p.manifest.game_type.clone();
        let mut rng = rng::game_rng(&p.server_seed, &client_seed, nonce);

        // Cada brazo devuelve (response_json, bet, payout, nonce) para
        // alimentar stats — el tuple se desempaqueta fuera del lock.
        let out = match gtype.as_str() {
            "slots" => {
                let cfg = p.slots_config.as_ref()?;
                // Reveal de pick bonus: mismo nonce → reproduce el spin
                // y resuelve la mesa. No es una apuesta nueva → stats
                // con bet=0 y payout=win del bonus.
                if let Some(pk) = &req.slots_pick {
                    // Reveal de pick bonus: mismo nonce → reproduce el
                    // spin y resuelve la mesa. No es apuesta nueva →
                    // stats con bet=0 y payout=win del bonus.
                    let res = slots::resolve_pick_bonus(cfg, &mut rng, req.bet, &pk.indices)?;
                    let win = res.win;
                    Some((
                        serde_json::json!({
                            "game_type": "slots_pick",
                            "nonce": nonce,
                            "client_seed": client_seed,
                            "result": res,
                        }),
                        0,
                        win,
                        nonce,
                    ))
                } else {
                    // Pozo: si el paquete tiene jackpot, declarar el monto
                    // actual (persistido o semilla) y liquidar después del spin.
                    let (pot_before, jcfg) = match &cfg.jackpot {
                        Some(j) => (catalog.pot_for_play(&id, j), Some(j.clone())),
                        None => (0, None),
                    };
                    let s = match &req.held_cols {
                        Some(cols) if !cols.is_empty() => {
                            slots::spin_with_holds(cfg, &mut rng, req.bet, pot_before, cols)
                        }
                        _ => slots::spin_with_pot(cfg, &mut rng, req.bet, pot_before),
                    };
                    if let Some(j) = &jcfg {
                        catalog.settle_pot(&id, j, s.bet, s.jackpot_win);
                    }
                    let (sb, sw) = (s.bet, s.total_win);
                    Some((
                        serde_json::json!({
                            "game_type": "slots",
                            "nonce": nonce,
                            "client_seed": client_seed,
                            "result": s,
                        }),
                        sb,
                        sw,
                        nonce,
                    ))
                }
            }
            "roulette" => {
                let bets = req.bets.clone().unwrap_or_default();
                let s = roulette::spin(&mut rng, &bets);
                let (sb, sw) = (s.total_bet, s.total_return);
                Some((
                    serde_json::json!({
                        "game_type": "roulette",
                        "nonce": nonce,
                        "client_seed": client_seed,
                        "result": s,
                    }),
                    sb,
                    sw,
                    nonce,
                ))
            }
            "crash" => {
                let cfg = p.crash_config.as_ref()?;
                let r = crash::play(cfg, &mut rng, req.bet, req.cashout);
                let payout = match &r.outcome {
                    crash::CrashOutcome::CashedOut { win, .. } => *win,
                    crash::CrashOutcome::Busted { .. } => 0,
                };
                let rb = r.bet;
                Some((
                    serde_json::json!({
                        "game_type": "crash",
                        "nonce": nonce,
                        "client_seed": client_seed,
                        "result": r,
                    }),
                    rb,
                    payout,
                    nonce,
                ))
            }
            "dice" => {
                let pick = req.pick.as_ref()?;
                let d = dice::play(&mut rng, req.bet, pick);
                let (db, dw) = (d.bet, d.win);
                Some((
                    serde_json::json!({
                        "game_type": "dice",
                        "nonce": nonce,
                        "client_seed": client_seed,
                        "result": d,
                    }),
                    db,
                    dw,
                    nonce,
                ))
            }
            "baccarat" => {
                let bets = req.baccarat_bets.clone()?;
                // Validación min/max del manifest math: cada apuesta
                // dentro de [min_bet, max_bet] y lista no vacía.
                // Inválido → None → 400 (determinista, no consume nonce
                // porque el `?` sale antes del append de nonce).
                let math = &p.manifest.math;
                let ok = !bets.is_empty()
                    && bets
                        .iter()
                        .all(|b| b.amount >= math.min_bet && b.amount <= math.max_bet);
                if !ok {
                    None
                } else {
                    let r = baccarat::play(&mut rng, &bets);
                    let (tb, tr) = (r.total_bet, r.total_return);
                    Some((
                        serde_json::json!({
                            "game_type": "baccarat",
                            "nonce": nonce,
                            "client_seed": client_seed,
                            "result": r,
                        }),
                        tb,
                        tr,
                        nonce,
                    ))
                }
            }
            "mines" => {
                let pick = req.mines.as_ref()?;
                let m = mines::play(&mut rng, req.bet, pick);
                // En bust la apuesta ya se perdió; payout real solo en cashout.
                let (mb, mw) = (m.bet, m.win);
                Some((
                    serde_json::json!({
                        "game_type": "mines",
                        "nonce": nonce,
                        "client_seed": client_seed,
                        "result": m,
                    }),
                    mb,
                    mw,
                    nonce,
                ))
            }
            "plinko" => {
                let pick = req.plinko.as_ref()?;
                let s = plinko::play(&mut rng, req.bet, pick);
                let (sb, sw) = (s.bet, s.win);
                Some((
                    serde_json::json!({
                        "game_type": "plinko",
                        "nonce": nonce,
                        "client_seed": client_seed,
                        "result": s,
                    }),
                    sb,
                    sw,
                    nonce,
                ))
            }
            _ => None,
        };

        // Persistir avance de nonce: sin esto, un restart devolvía
        // next_nonce=0 y los mismos seeds repetían resultados ya jugados
        // (agujero de auditoría fairness). Append = última línea gana
        // al cargar (load_persisted inserta en orden).
        if req.nonce.is_none() && out.is_some() {
            let stored = StoredPackage::from_package(p);
            if let Err(e) = casino_store::append_package(&CasinoCatalog::catalog_path(), &stored) {
                warn!("[casino] nonce persist failed for {id}: {e}");
            }
        }
        out
    });

    match outcome {
        Some(Some((json, stat_bet, stat_payout, stat_nonce))) => {
            // Stats JSONL fire-and-forget: append-only, un fallo de IO
            // jamás tira abajo un play ya ejecutado.
            let rec = casino_store::PlayStatRecord {
                game_id: id.clone(),
                bet: stat_bet,
                payout: stat_payout,
                nonce: stat_nonce,
                ts: chrono::Utc::now().to_rfc3339(),
            };
            if let Err(e) = casino_store::append_stat(&casino_store::stats_path(), &rec) {
                warn!("[casino] stats append failed for {id}: {e}");
            }
            HttpResponse::Ok().json(json)
        }
        Some(None) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "missing game config or required play parameters (bets/pick/cashout)",
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": format!("game '{id}' not found"),
        })),
    }
}

pub async fn verify_round(
    catalog: web::Data<std::sync::Arc<CasinoCatalog>>,
    path: web::Path<String>,
    body: web::Json<VerifyRequest>,
) -> impl Responder {
    let id = path.into_inner();
    let req = body.into_inner();
    let client_seed = req
        .client_seed
        .clone()
        .unwrap_or_else(|| "default".to_string());

    // Reproduce el round con los seeds — no muta nonce (es read-only).
    let outcome = catalog.with_package(&id, |p| {
        let mut rng = rng::game_rng(&p.server_seed, &client_seed, req.nonce);
        let gtype = p.manifest.game_type.clone();
        match gtype.as_str() {
            "slots" => p.slots_config.as_ref().map(|cfg| {
                let res = match &req.held_cols {
                    Some(cols) if !cols.is_empty() => slots::spin_with_holds(
                        cfg,
                        &mut rng,
                        req.bet,
                        req.pot_before.unwrap_or(0),
                        cols,
                    ),
                    _ => slots::spin_with_pot(cfg, &mut rng, req.bet, req.pot_before.unwrap_or(0)),
                };
                serde_json::to_value(res).unwrap_or_default()
            }),
            "roulette" => Some(
                serde_json::to_value(roulette::spin(
                    &mut rng,
                    &req.bets.clone().unwrap_or_default(),
                ))
                .unwrap_or_default(),
            ),
            "crash" => p.crash_config.as_ref().map(|cfg| {
                serde_json::to_value(crash::play(cfg, &mut rng, req.bet, req.cashout))
                    .unwrap_or_default()
            }),
            "dice" => req.pick.as_ref().map(|pick| {
                serde_json::to_value(dice::play(&mut rng, req.bet, pick)).unwrap_or_default()
            }),
            "baccarat" => req.baccarat_bets.as_ref().map(|bets| {
                serde_json::to_value(baccarat::play(&mut rng, bets)).unwrap_or_default()
            }),
            "mines" => req.mines.as_ref().map(|pick| {
                serde_json::to_value(mines::play(&mut rng, req.bet, pick)).unwrap_or_default()
            }),
            "plinko" => req.plinko.as_ref().map(|pick| {
                serde_json::to_value(plinko::play(&mut rng, req.bet, pick)).unwrap_or_default()
            }),
            _ => None,
        }
    });

    match outcome {
        Some(Some(result)) => HttpResponse::Ok().json(serde_json::json!({
            "game_id": id,
            "nonce": req.nonce,
            "client_seed": client_seed,
            "recomputed": result,
            "note": "Comparar `recomputed` con el outcome del /play original. Para audit completo: GET /games/{id}?reveal=true expone server_seed.",
        })),
        Some(None) | None => HttpResponse::NotFound().json(serde_json::json!({
            "error": format!("game '{id}' not found or missing config"),
        })),
    }
}

#[derive(Debug, Deserialize)]
pub struct CertQuery {
    /// Spins de la simulación (default 50.000, clamp 1.000..=200.000).
    #[serde(default)]
    pub spins: Option<u64>,
    /// Apuesta por spin (default min_bet del juego).
    #[serde(default)]
    pub bet: Option<u64>,
}

/// GET /games/{id}/cert — Math Cert (v4.2): simulación de N spins sobre
/// una seed PÚBLICA derivada de (game_id, config, spins, bet) →
/// {rtp, volatility, hit_freq, cert_hash}. No consume nonces ni toca el
/// server_seed: certifica la matemática del juego, no una ronda. Cualquier
/// auditor con el engine puede reproducir el reporte bit a bit.
/// v1: solo game_type=slots.
pub async fn game_cert(
    catalog: web::Data<std::sync::Arc<CasinoCatalog>>,
    path: web::Path<String>,
    query: web::Query<CertQuery>,
) -> impl Responder {
    let id = path.into_inner();
    let q = query.into_inner();
    let spins = q.spins.unwrap_or(50_000).clamp(1_000, 200_000);
    let found = catalog.with_package(&id, |p| {
        if p.manifest.game_type != "slots" {
            return Err(format!(
                "math cert v1 solo soporta slots, got '{}'",
                p.manifest.game_type
            ));
        }
        let cfg = p.slots_config.clone().ok_or("missing slots_config")?;
        let bet = q.bet.unwrap_or(cfg.min_bet);
        Ok(slots::math_cert(&cfg, &id, spins, bet))
    });
    match found {
        Some(Ok(report)) => HttpResponse::Ok().json(serde_json::json!({
            "certified": true,
            "report": report,
            "reproducibility": "math_cert(config, game_id, spins, bet) — cert_seed = blake3('byebut-math-cert-v1'|game_id|config|spins|bet). No requiere server_seed ni nonces.",
            "note": "Play-money/B2B engine. No real-money wagering.",
        })),
        Some(Err(e)) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e,
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": format!("game '{id}' not found"),
        })),
    }
}

/// GET /stats — analytics play-money: plays/wins/volume por game_id
/// (agregado on-read del JSONL `casino-stats.jsonl`) + pozos actuales.
/// POST /self-play — Monte Carlo del motor de casino.
///
/// Juega `rounds` rondas por juego con las mismas funciones puras del
/// /play (RNG provably-fair determinista) y reporta RTP empírico,
/// win-rate, torneo de estrategias de cashout en crash y uniformidad
/// del layout de mines. `house_edge_holds=false` indica que algún juego
/// devuelve más de lo apostado de forma sistemática → bug de payouts.
#[derive(Debug, serde::Deserialize)]
pub struct SelfPlayRequest {
    /// Rondas por juego (default 2000, clamp 100-100000).
    #[serde(default)]
    pub rounds: Option<u64>,
    /// Etiqueta opcional (reservada — el reporte es determinista).
    #[serde(default)]
    pub label: Option<String>,
}

pub async fn self_play(body: web::Json<SelfPlayRequest>) -> impl Responder {
    let rounds = body.rounds.unwrap_or(2000);
    let report =
        crate::modules::casino::self_play::run(rounds, body.label.as_deref().unwrap_or("api"));
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "note": "Play-money/B2B engine. RTP empírico sobre las funciones reales del motor — determinista por server_seed fijo.",
        "report": report,
    }))
}

/// POST /self-play/learn — política aprendida UCB1 por juego.
///
/// Bandidos UCB1 sobre los brazos de estrategia de cada juego
/// (cashout en crash, target en dice, riesgo en plinko, minas+fichas en
/// mines, tipo de apuesta en roulette/baccarat). Warm-start desde la
/// política persistida — cada corrida acumula evidencia.
///
/// `pulls` = pulls por juego (default 200, clamp 10-5000);
/// `rounds_per_pull` = rondas promediadas por pull (default 20).
#[derive(Debug, serde::Deserialize)]
pub struct SelfPlayLearnRequest {
    #[serde(default)]
    pub pulls: Option<u64>,
    #[serde(default)]
    pub rounds_per_pull: Option<u64>,
}

pub async fn self_play_learn(body: web::Json<SelfPlayLearnRequest>) -> impl Responder {
    let pulls = body.pulls.unwrap_or(200);
    let rounds = body.rounds_per_pull.unwrap_or(20);
    let report = crate::modules::casino::self_play_policy::learn(pulls, rounds);
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "note": "Bandidos UCB1 sobre estrategias. Neto medio por ronda <0 = la casa gana (esperado). Persistido en reports/casino-self-play-policy.json.",
        "report": report,
    }))
}

/// GET /self-play/policy — política UCB1 persistida.
pub async fn self_play_policy() -> impl Responder {
    let policy = crate::modules::casino::self_play_policy::current_policy();
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "policy": policy,
    }))
}

pub async fn casino_stats(catalog: web::Data<std::sync::Arc<CasinoCatalog>>) -> impl Responder {
    let stats = casino_store::load_stats(&casino_store::stats_path());
    let pots = catalog.pots_snapshot();
    // Merge: juegos con pozo pero sin plays todavía aparecen con stats en 0.
    let mut games: HashMap<String, serde_json::Value> = stats
        .into_iter()
        .map(|(id, s)| (id, serde_json::to_value(s).unwrap_or_default()))
        .collect();
    for id in pots.keys() {
        games.entry(id.clone()).or_insert_with(|| {
            serde_json::to_value(casino_store::GameStats::default()).unwrap_or_default()
        });
    }
    HttpResponse::Ok().json(serde_json::json!({
        "games": games,
        "pots": pots,
        "note": "Play-money analytics. wins = plays con payout > 0; volume = suma de bets; returned = suma de payouts.",
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

// ─── Export B2B ───────────────────────────────────────────────────────

/// GET /export/{game} — paquete B2B descargable del juego.
///
/// Devuelve inline el mismo set de archivos que genera
/// `scripts/export_casino_package.mjs` (`package.json`, `manifest.json`,
/// `math.json`, `INTEGRATION.md`) en un solo JSON, para que un operador
/// pueda guardarlos sin correr el script. NUNCA incluye `server_seed`
/// salvo `?reveal=true` (auditoría interna — el archivo math.json lo
/// marca AUDIT_ONLY y no debe distribuirse a clientes).
///
/// Respuesta: `Content-Disposition: attachment` + JSON
/// `{format, package_dir, files:{ruta:contenido}, usage, note}`.
pub async fn export_game(
    catalog: web::Data<std::sync::Arc<CasinoCatalog>>,
    path: web::Path<String>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let id = path.into_inner();
    let reveal = query
        .get("reveal")
        .map(|v| v == "true" || v == "1")
        .unwrap_or(false);
    let found = catalog.with_package(&id, |p| {
        (
            p.manifest.clone(),
            p.slots_config.clone(),
            p.crash_config.clone(),
            p.commit.clone(),
            p.next_nonce,
            if reveal {
                Some(p.server_seed.clone())
            } else {
                None
            },
        )
    });
    match found {
        Some((manifest, slots_config, crash_config, commit, next_nonce, seed)) => {
            let body = build_export_package(
                &manifest,
                slots_config.as_ref(),
                crash_config.as_ref(),
                &commit,
                next_nonce,
                seed.as_deref(),
            );
            HttpResponse::Ok()
                .insert_header((
                    actix_web::http::header::CONTENT_DISPOSITION,
                    format!(
                        "attachment; filename=\"{}-export.json\"",
                        export_filename(&manifest.game_id)
                    ),
                ))
                .json(body)
        }
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": format!("game '{id}' not found"),
        })),
    }
}

// ─── Helpers ───────────────────────────────────────────────────────────

fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn infer_game_type(prompt: &str) -> String {
    let p = prompt.to_lowercase();
    if p.contains("ruleta") || p.contains("roulette") || p.contains("wheel") {
        "roulette".into()
    } else if p.contains("crash") || p.contains("avalanche") || p.contains("rocket") {
        "crash".into()
    } else if p.contains("dice") || p.contains("dado") || p.contains("under/over") {
        "dice".into()
    } else if p.contains("baccarat") || p.contains("banca") || p.contains("punto y banca") {
        "baccarat".into()
    } else if p.contains("mines") || p.contains("minas") || p.contains("buscaminas") {
        "mines".into()
    } else if p.contains("plinko") || p.contains("pachinko") || p.contains("pegs") {
        "plinko".into()
    } else {
        "slots".into()
    }
}

fn slugify(s: &str) -> String {
    let mut out = String::new();
    let mut last_dash = true;
    for c in s.chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c.to_ascii_lowercase());
            last_dash = false;
        } else if !last_dash {
            out.push('-');
            last_dash = true;
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "game".into()
    } else {
        trimmed.chars().take(40).collect()
    }
}

struct LlmDesign {
    name: String,
    palette: Vec<String>,
    symbol_set: Option<String>,
    source: String,
}

/// Diseño best-effort vía Ollama (byebut-mistral). Fallback determinista
/// si el LLM no responde o devuelve JSON inválido — nunca bloquea.
async fn llm_design(prompt: &str, gtype: &str) -> LlmDesign {
    let llm = GameDevLlm::with_model(GameDevLlm::fast_model());
    let system = "Sos un game designer de casino play-money. Respondé SOLO con JSON válido, sin markdown ni explicaciones: {\"name\": string, \"palette\": [4 strings hex #RRGGBB], \"symbol_set\": string}. Nombre corto (2-4 palabras), temática del prompt.";
    let user = format!("Juego {gtype}: {prompt}");

    match llm.generate(system, &user, 300).await {
        Ok(text) => {
            let cleaned = text
                .trim()
                .trim_start_matches("```json")
                .trim_start_matches("```")
                .trim_end_matches("```")
                .trim();
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(cleaned) {
                let name = v["name"].as_str().unwrap_or("Byebut Game").to_string();
                let palette: Vec<String> = v["palette"]
                    .as_array()
                    .map(|a| {
                        a.iter()
                            .filter_map(|c| c.as_str().map(String::from))
                            .take(4)
                            .collect()
                    })
                    .unwrap_or_default();
                let symbol_set = v["symbol_set"].as_str().map(String::from);
                return LlmDesign {
                    name,
                    palette: if palette.len() >= 2 {
                        palette
                    } else {
                        default_palette(gtype)
                    },
                    symbol_set,
                    source: format!("ollama:{}", llm.model_name()),
                };
            }
            warn!("[casino] LLM devolvió JSON inválido — fallback template");
            template_design(prompt, gtype)
        }
        Err(e) => {
            warn!("[casino] LLM no disponible ({e}) — fallback template");
            template_design(prompt, gtype)
        }
    }
}

fn template_design(prompt: &str, gtype: &str) -> LlmDesign {
    // Nombre template: primeras palabras significativas del prompt.
    let name = {
        let words: Vec<&str> = prompt
            .split_whitespace()
            .filter(|w| w.len() > 3)
            .take(3)
            .collect();
        if words.is_empty() {
            format!("Byebut {gtype}")
        } else {
            format!(
                "{} {}",
                words
                    .iter()
                    .map(|w| capitalize(w))
                    .collect::<Vec<_>>()
                    .join(" "),
                capitalize(gtype)
            )
        }
    };
    LlmDesign {
        name,
        palette: default_palette(gtype),
        symbol_set: None,
        source: "template".into(),
    }
}

fn default_palette(gtype: &str) -> Vec<String> {
    match gtype {
        "roulette" => vec![
            "#0B1020".into(),
            "#E63946".into(),
            "#1D3557".into(),
            "#F1FAEE".into(),
        ],
        "crash" => vec![
            "#10002B".into(),
            "#00F5D4".into(),
            "#F15BB5".into(),
            "#FFFFFF".into(),
        ],
        "dice" => vec![
            "#1A0505".into(),
            "#FF4757".into(),
            "#FFFFFF".into(),
            "#FFD166".into(),
        ],
        "baccarat" => vec![
            "#0B3D2E".into(),
            "#D4AF37".into(),
            "#722F37".into(),
            "#F5F0E6".into(),
        ],
        "mines" => vec![
            "#0A0F1E".into(),
            "#3B82F6".into(),
            "#EF4444".into(),
            "#22C55E".into(),
        ],
        "plinko" => vec![
            "#1A0B2E".into(),
            "#8B5CF6".into(),
            "#EC4899".into(),
            "#FDE68A".into(),
        ],
        _ => vec![
            "#0B1020".into(),
            "#FFD700".into(),
            "#7B2FBE".into(),
            "#FFFFFF".into(),
        ],
    }
}

fn capitalize(s: &str) -> String {
    let mut c = s.chars();
    match c.next() {
        Some(f) => f.to_uppercase().collect::<String>() + c.as_str(),
        None => String::new(),
    }
}

// ─── Export B2B (helpers) ─────────────────────────────────────────────
//
// Contrato de archivos = `scripts/export_casino_package.mjs`:
//   package.json    → ficha comercial + fairness_scheme + responsible_gaming
//   manifest.json   → GameManifest verbatim (tema, math, assets, license)
//   math.json       → {fairness:{...}, config:{slots_config,crash_config}}
//   INTEGRATION.md  → guía de integración para el operador

/// Reglas honestas por tipo de juego — alto nivel, sin inventar payouts
/// (esos viven en el código del engine y en math.json).
fn rules_for(game_type: &str) -> &'static str {
    match game_type {
        "slots" => {
            "Giro de rodillos determinista. Cada play = un spin sobre la config \
                    (paylines/paytable/mechanics en math.json → config.slots_config) con bet \
                    dentro de [min_bet, max_bet]. El resultado es 100% reproducible vía \
                    POST .../verify con el mismo nonce + client_seed."
        }
        "roulette" => {
            "Ruleta europea de 37 casillas (0-36, un cero). Apuestas inside/outside \
                       declaradas en bets[] (kind + amount); payouts estándar de ruleta europea \
                       con cero que gana todas las apuestas. Un play = un giro + liquidación \
                       de todas las apuestas del ticket."
        }
        "crash" => {
            "Crash curve determinista: la curva crece hasta un punto de colisión \
                    sorteado por el RNG del nonce. El jugador elige cashout (centi-mult) o deja \
                    correr; si el crash ocurre antes del cashout, la apuesta se pierde."
        }
        "dice" => {
            "Under/over sobre un número derivado del RNG. El jugador declara \
                   pick {kind: under|over, target: 2..=98} (% de probabilidad); el payout \
                   es inversamente proporcional a la probabilidad elegida. Resultado \
                   reproducible por nonce."
        }
        "baccarat" => {
            "Baccarat punto y banca con reparto fijo de cartas derivado del RNG. \
                       Apuestas independientes por resultado (player/banker/tie/pairs) vía \
                       baccarat_bets[]; cada una dentro de [min_bet, max_bet]."
        }
        "mines" => {
            "Buscaminas por rounds multi-step: primer play declara {mines} y revela \
                    casillas; re-enviar el MISMO nonce para las acciones siguientes \
                    (reveal/cashout). Payout por casilla según riesgo, ver engine."
        }
        "plinko" => {
            "Plinko de 16 filas: la bola cae rebotando por pips hasta una ranura de \
                     payout. Riesgo low/medium/high define la tabla de multiplicadores \
                     (plinko::play con pick.risk)."
        }
        _ => {
            "Juego determinista play-money: cada play consume un nonce monótono y es \
              reproducible vía /verify."
        }
    }
}

/// Esquema de fairness declarado — espejo de rng.rs (commit-reveal blake3
/// + ChaCha20Rng sobre blake3(server_seed|client_seed|nonce_le)).
fn fairness_scheme_json(game_id: &str, commit: &str) -> serde_json::Value {
    serde_json::json!({
        "scheme": "commit-reveal",
        "commit_algorithm": "blake3(server_seed)",
        "server_seed_commit": commit,
        "seed_derivation": "blake3(server_seed | client_seed | nonce_little_endian) → ChaCha20Rng seed",
        "nonce": "u64 monótono por paquete (next_nonce en package.json); el integrador puede pasar nonce explícito para reproducibilidad",
        "verify_endpoint": format!("POST /api/v1/game-dev/casino/games/{game_id}/verify"),
        "reveal_endpoint": format!("GET /api/v1/game-dev/casino/games/{game_id}?reveal=true"),
        "reveal_note": "server_seed_hex solo se expone con ?reveal=true (auditoría). El commit es preimage-resistant: no permite derivar resultados antes del reveal.",
    })
}

fn responsible_gaming_json() -> serde_json::Value {
    serde_json::json!({
        "play_money_only": true,
        "real_money_wagering": false,
        "cashable_winnings": false,
        "kya_note": "Las fichas/apuestas son unidades virtuales del integrador; este paquete NO procesa dinero real ni ofrece wallets canjeables.",
        "operator_obligations": [
            "licencia de juego en la jurisdicción del operador",
            "KYC/AML, geolocalización, límites de pérdida y edad mínima (18+) si el operador ofrece apuestas con valor",
        ],
    })
}

fn export_filename(game_id: &str) -> String {
    game_id
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect::<String>()
        .trim_matches('-')
        .to_string()
}

/// INTEGRATION.md del paquete — port del generador en
/// `scripts/export_casino_package.mjs` + sección de reglas por tipo.
fn integration_md(manifest: &GameManifest, commit: &str, next_nonce: u64) -> String {
    let m = manifest;
    format!(
        "# {name} — Paquete de juego ByeBut Games\n\n\
         > **Marca**: ByeBut Games — isotipo `BrandMark` (ficha de casino dorada con\n\
         > filo esmeralda y \"B\" grabado; SVG en\n\
         > `landing-next/src/components/ide/casino/BrandMark.tsx`, replicable como\n\
         > imagen estática para materiales del operador).\n\
         > Sitio de producto: https://byebut.com/games\n\n\
         **game_id**: `{id}` · **type**: `{gtype}` · **version**: `{ver}`\n\
         **Licencia**: `{lic}` — play-money/B2B. Uso comercial sujeto a acuerdo.\n\
         **RTP objetivo**: {rtp}% · **Volatilidad**: {vol}\n\
         **Apuestas**: {min_bet}–{max_bet} · **Máx. win**: {max_win}x\n\
         **Nonce base del paquete**: {nonce} (contador ya consumido por rondas previas)\n\n\
         ## Reglas del juego\n\n{rules}\n\n\
         ## Tema ByeBut Games\n\n\
         Paleta oficial de la marca para skins, UI y materiales:\n\n\
         | Token | Color | Uso |\n|---|---|---|\n\
         | Oro primario | `#F5C542` | Acentos, fichas, highlights, CTAs |\n\
         | Oro suave | `rgba(245,197,66,0.35)` | Brillos, halos, bordes |\n\
         | Esmeralda | `#10B981` | Feltro, estados OK, secundario |\n\
         | Esmeralda oscuro | `#065F46` | Degradados de fondo, bordes |\n\
         | Zinc | `#09090B` / `#18181B` | Fondos, marcos de máquina |\n\n\
         Temas de skin disponibles: `olympus` (default, oro/esmeralda),\n\
         `vegas` (rojo/crema), `neon` (cyan/violeta), `fruit` (tropical) y\n\
         `crypto` (acento Bitcoin `#F0B90B`). La matemática del juego NO cambia\n\
         entre skins: solo marco, fichas y badges.\n\n\
         ## Contenido del paquete\n\n\
         | Archivo | Contenido |\n|---|---|\n\
         | `manifest.json` | Metadatos completos: tema (paleta, symbol_set), math spec, assets, flags de fairness |\n\
         | `math.json` | Matemática ejecutable: paytable/symbols (slots) o crash config + spec de fairness |\n\
         | `package.json` | Ficha comercial: commit público, nonce inicial, reglas, fairness_scheme, responsible_gaming |\n\
         | `INTEGRATION.md` | Esta guía |\n\n\
         ## Fairness verificable (provably fair)\n\n\
         El motor usa commit-reveal:\n\n\
         1. `server_seed_commit = blake3(server_seed)` — publicado en `package.json`\n\
            ({commit}) y en `GET /api/v1/game-dev/casino/games/{id}` → `server_seed_commit`.\n\
         2. Cada round se deriva de `blake3(server_seed | client_seed | nonce_le)`\n\
            (ChaCha20Rng). Mismo triple → mismo resultado, siempre.\n\
         3. Verificación: `POST /api/v1/game-dev/casino/games/{id}/verify`\n\
            con `{{nonce, bet, client_seed, bets?, cashout?, pick?, ...}}` reproduce el round\n\
            sin mutar estado. Con `?reveal=true` en el GET se expone\n\
            `server_seed_hex` para auditoría (rotar después).\n\n\
         ## Integración (operador licenciado)\n\n\
         - **Demo/API**: consumir `/api/v1/game-dev/casino/*` del sidecar\n\
           (proxy Express en `/api/v1/game-dev/casino/*`).\n\
         - **Export**: `GET /api/v1/game-dev/casino/export/{id}` devuelve este\n\
           mismo paquete inline (JSON con `files`).\n\
         - **Motor propio**: la matemática es determinista y portable — replicar\n\
           `blake3(seed|client|nonce)` → ChaCha20Rng → algoritmo del juego\n\
           (ver `math.json` para paytable/config exacta).\n\
         - **Assets**: `manifest.json → assets[]` referencia asset_ids generados\n\
           por `/api/v1/assets/generate` con `genre:\"casino\"` (chroma magenta +\n\
           trim, ver docs/GAME_GENRE_PLAYBOOKS.md).\n\n\
         ## Disclaimer\n\n\
         **Licencia play-money/B2B**: este paquete NO incluye operación de apuestas\n\
         con dinero real ni licencia de juego. Las fichas son de juego sin valor\n\
         monetario; cualquier implementación con dinero real es responsabilidad\n\
         exclusiva del operador licenciado, quien asume sus obligaciones\n\
         regulatorias (KYC/AML, geolocalización, límites, edad mínima) en su\n\
         jurisdicción. Ver docs/CASINO_GAMES.md §Limitaciones.\n",
        name = m.name,
        id = m.game_id,
        gtype = m.game_type,
        ver = m.version,
        lic = m.license,
        rtp = m.math.rtp_target * 100.0,
        vol = m.math.volatility,
        min_bet = m.math.min_bet,
        max_bet = m.math.max_bet,
        max_win = m.math.max_win_x,
        nonce = next_nonce,
        rules = rules_for(&m.game_type),
        commit = commit,
    )
}

/// Construye el paquete de export completo (función pura — testeable sin
/// catálogo ni disco). Devuelve el JSON que sirve `GET /export/{game}`.
fn build_export_package(
    manifest: &GameManifest,
    slots_config: Option<&slots::SlotsConfig>,
    crash_config: Option<&crash::CrashConfig>,
    commit: &str,
    next_nonce: u64,
    server_seed: Option<&[u8]>,
) -> serde_json::Value {
    // package.json — ficha comercial (espejo de export_casino_package.mjs
    // + rules/fairness_scheme/responsible_gaming para self-containment).
    let package_json = serde_json::json!({
        "game_id": manifest.game_id,
        "name": manifest.name,
        "type": manifest.game_type,
        "version": manifest.version,
        "license": manifest.license,
        "provably_fair": manifest.provably_fair,
        "server_seed_commit": commit,
        "next_nonce": next_nonce,
        "exported_at": chrono::Utc::now().to_rfc3339(),
        "exporter": "byebut-games",
        "endpoint": format!("GET /api/v1/game-dev/casino/export/{}", manifest.game_id),
        "rules": rules_for(&manifest.game_type),
        "fairness_scheme": fairness_scheme_json(&manifest.game_id, commit),
        "responsible_gaming": responsible_gaming_json(),
        "integration_docs_url": "INTEGRATION.md (incluso en este paquete); referencia de API en docs/CASINO_GAMES.md",
    });

    // manifest.json — GameManifest verbatim, igual que el script.
    let manifest_json = serde_json::to_string_pretty(manifest).unwrap_or_else(|_| "{}".to_string());

    // math.json — fairness + config ejecutable (mismo shape que el script:
    // config = {slots_config, crash_config}).
    let mut fairness = serde_json::json!({
        "algorithm": "blake3 commit-reveal + ChaCha20Rng",
        "server_seed_commit": commit,
        "derivation": "blake3(server_seed | client_seed | nonce)",
    });
    if let Some(seed) = server_seed {
        fairness["server_seed_hex"] = serde_json::json!(hex_encode(seed));
        fairness["AUDIT_ONLY"] =
            serde_json::json!("seed expuesta — no distribuir, rotar tras auditoría");
    }
    let math_json = serde_json::json!({
        "fairness": fairness,
        "config": {
            "slots_config": slots_config,
            "crash_config": crash_config,
        },
    });

    let integration = integration_md(manifest, commit, next_nonce);

    let mut files = std::collections::BTreeMap::new();
    files.insert(
        "package.json".to_string(),
        serde_json::to_string_pretty(&package_json).unwrap_or_default() + "\n",
    );
    files.insert("manifest.json".to_string(), manifest_json + "\n");
    files.insert(
        "math.json".to_string(),
        serde_json::to_string_pretty(&math_json).unwrap_or_default() + "\n",
    );
    files.insert("INTEGRATION.md".to_string(), integration);

    serde_json::json!({
        "format": "byebut-casino-export-v1",
        "exported_at": chrono::Utc::now().to_rfc3339(),
        "package_dir": format!("{}/", manifest.game_id),
        "files": files,
        "usage": "Guardar cada entrada de `files` con su nombre dentro de `package_dir`. Equivale a correr scripts/export_casino_package.mjs --game <game_id>.",
        "note": "Play-money/B2B engine. No real-money wagering. server_seed NUNCA se incluye salvo ?reveal=true (auditoría interna).",
    })
}

#[cfg(test)]
mod export_tests {
    use super::*;

    fn test_manifest(gtype: &str) -> GameManifest {
        GameManifest {
            game_id: "byebut-test-game".into(),
            name: "Test Game".into(),
            version: "1.0.0".into(),
            game_type: gtype.into(),
            theme: Theme {
                palette: vec!["#000000".into(), "#FFFFFF".into()],
                symbol_set: None,
                background_asset_id: None,
            },
            math: MathSpec {
                rtp_target: 0.97,
                volatility: "low".into(),
                max_win_x: 100,
                min_bet: 1,
                max_bet: 1000,
            },
            assets: vec![],
            provably_fair: true,
            license: "byebut-games-playmoney-v1".into(),
            source: "template".into(),
        }
    }

    #[test]
    fn export_package_has_four_files() {
        let m = test_manifest("slots");
        let body = build_export_package(&m, None, None, "abc123", 7, None);
        assert_eq!(body["format"], "byebut-casino-export-v1");
        assert_eq!(body["package_dir"], "byebut-test-game/");
        let files = body["files"].as_object().unwrap();
        for f in [
            "package.json",
            "manifest.json",
            "math.json",
            "INTEGRATION.md",
        ] {
            assert!(files.contains_key(f), "missing {f}");
        }
        // Cada archivo JSON debe parsear; INTEGRATION.md es markdown.
        let pkg: serde_json::Value =
            serde_json::from_str(files["package.json"].as_str().unwrap()).unwrap();
        assert_eq!(pkg["game_id"], "byebut-test-game");
        assert_eq!(pkg["fairness_scheme"]["scheme"], "commit-reveal");
        assert_eq!(
            pkg["responsible_gaming"]["play_money_only"],
            serde_json::json!(true)
        );
        assert_eq!(
            pkg["responsible_gaming"]["real_money_wagering"],
            serde_json::json!(false)
        );
        assert!(pkg["rules"].as_str().unwrap().contains("rodillos"));
        let manifest_back: GameManifest =
            serde_json::from_str(files["manifest.json"].as_str().unwrap()).unwrap();
        assert_eq!(manifest_back.game_id, "byebut-test-game");
        let math: serde_json::Value =
            serde_json::from_str(files["math.json"].as_str().unwrap()).unwrap();
        assert_eq!(math["fairness"]["server_seed_commit"], "abc123");
        assert!(math["fairness"].get("server_seed_hex").is_none());
        let md = files["INTEGRATION.md"].as_str().unwrap();
        assert!(md.contains("abc123"));
        assert!(md.contains("byebut-test-game"));
    }

    #[test]
    fn export_reveal_marks_seed_audit_only() {
        let m = test_manifest("crash");
        let seed = [0xABu8; 32];
        let body = build_export_package(&m, None, None, "deadbeef", 0, Some(&seed));
        let files = body["files"].as_object().unwrap();
        let math: serde_json::Value =
            serde_json::from_str(files["math.json"].as_str().unwrap()).unwrap();
        assert_eq!(
            math["fairness"]["server_seed_hex"].as_str().unwrap().len(),
            64
        );
        assert!(math["fairness"]["AUDIT_ONLY"].is_string());
    }

    #[test]
    fn export_filename_sanitizes() {
        assert_eq!(
            export_filename("byebut-slots-olympus"),
            "byebut-slots-olympus"
        );
        assert_eq!(export_filename("a/b c:d"), "a-b-c-d");
    }
}
