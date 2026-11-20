//! Kinship — Red de referidos multi-marca (modelo + persistencia).
//!
//! Cualquier identidad/marca de ByeBut (ByeBut Games, Plan Familia,
//! Empire Game, FactCheck API, Studio, ...) puede emitir links que
//! refieren a CUALQUIER otra identidad. Cada identidad es un nodo de la
//! red; los links cruzados forman el grafo de crecimiento.
//!
//! Persistencia JSONL (mismo patrón que `api/casino_store.rs`):
//!   {dir}/links.jsonl       — un ReferralLink por línea (append-only)
//!   {dir}/clicks.jsonl      — un ReferralClick por línea
//!   {dir}/conversions.jsonl — una ReferralConversion por línea
//!
//! Dir: env `BYEBUT_REFERRALS_DIR` (default `reports/referrals/`,
//! relativo al CWD del sidecar). Los contadores de clicks/conversions se
//! reconstruyen en memoria al boot escaneando los JSONL.
//!
//! Privacidad: NO guardamos IPs ni user-agents en claro. `visitor_hash`
//! es blake3(ip|ua|salt) truncado — sirve para dedupe/anti-fraude
//! básico sin PII.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::OpenOptions;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

// ─── Modelo de datos ──────────────────────────────────────────────────

/// Link de referido emitido por una identidad hacia otra.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReferralLink {
    /// Código público corto y único (ej. `byebut-games-A3F9K2XQ`).
    pub code: String,
    /// Dueño del link: id opaco del usuario/sistema emisor.
    /// `"system"` cuando lo crea una identidad sin usuario final.
    #[serde(default = "default_owner")]
    pub owner_id: String,
    /// Identidad emisora (nodo origen de la red). Slug lowercase.
    pub brand: String,
    /// Identidad destino a la que refiere (nodo destino).
    pub target_identity: String,
    /// URL de aterrizaje (debe ser http/https absoluta).
    pub target_url: String,
    /// RFC3339 UTC.
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
}

fn default_owner() -> String {
    "system".to_string()
}

/// Click registrado sobre un link. Sin PII: solo hashes.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReferralClick {
    pub code: String,
    /// RFC3339 UTC.
    pub ts: String,
    /// blake3(ip|ua|salt) — dedupe/anti-fraude, no reversible a PII.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visitor_hash: Option<String>,
    /// Dominio del referer HTTP (no la URL completa — menos PII).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub referer_host: Option<String>,
}

/// Conversión reportada por la identidad destino (server-to-server).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReferralConversion {
    pub code: String,
    /// Id idempotente de la conversión (lo genera el emisor del evento).
    /// Permite dedupe: una conversion_id no debería contar dos veces.
    pub conversion_id: String,
    /// RFC3339 UTC.
    pub ts: String,
    /// Valor en centavos de la unidad menor (moneda en `currency`).
    #[serde(default)]
    pub value_cents: Option<u64>,
    /// ISO-4217 ("USD", "UYU", ...). `None` = conversión sin valor.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub currency: Option<String>,
    /// Id opaco del convertido (hash/uuid — nunca email/teléfono).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subject_hash: Option<String>,
}

// ─── Código único ─────────────────────────────────────────────────────

/// Charset base32 sin ambiguos (sin 0/O/1/I/L).
const CODE_CHARS: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LEN: usize = 8;

/// Slug de marca: lowercase, [a-z0-9-], máx 16 chars.
pub fn brand_slug(brand: &str) -> String {
    let slug: String = brand
        .chars()
        .map(|c| c.to_ascii_lowercase())
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c
            } else {
                '-'
            }
        })
        .collect();
    let collapsed = slug.split('-').filter(|s| !s.is_empty()).collect::<Vec<_>>().join("-");
    collapsed.chars().take(16).collect()
}

/// Genera un código candidato `{slug}-{8 chars}`. La unicidad final la
/// garantiza el store (`create_link` reintenta si colisiona).
pub fn generate_code(brand: &str) -> String {
    use rand::Rng;
    let mut rng = rand::thread_rng();
    let suffix: String = (0..CODE_LEN)
        .map(|_| {
            let i = rng.gen_range(0..CODE_CHARS.len());
            CODE_CHARS[i] as char
        })
        .collect();
    format!("{}-{}", brand_slug(brand), suffix)
}

// ─── Validación ───────────────────────────────────────────────────────

/// Valida los campos de creación de un link. Devuelve Err con mensaje
/// legible (los handlers lo mapean a 400).
pub fn validate_new_link(
    brand: &str,
    target_identity: &str,
    target_url: &str,
) -> Result<(), String> {
    if brand.trim().is_empty() {
        return Err("brand (identidad emisora) es requerido".to_string());
    }
    if target_identity.trim().is_empty() {
        return Err("target_identity (identidad destino) es requerido".to_string());
    }
    let bs = brand_slug(brand);
    if bs.is_empty() {
        return Err(format!("brand '{brand}' no produce un slug válido"));
    }
    let ts = brand_slug(target_identity);
    if ts.is_empty() {
        return Err(format!(
            "target_identity '{target_identity}' no produce un slug válido"
        ));
    }
    let url = target_url.trim();
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("target_url debe ser absoluta http(s)://".to_string());
    }
    if url.len() > 2048 {
        return Err("target_url demasiado larga".to_string());
    }
    Ok(())
}

// ─── Persistencia JSONL ───────────────────────────────────────────────

fn links_path(dir: &Path) -> PathBuf {
    dir.join("links.jsonl")
}
fn clicks_path(dir: &Path) -> PathBuf {
    dir.join("clicks.jsonl")
}
fn conversions_path(dir: &Path) -> PathBuf {
    dir.join("conversions.jsonl")
}

fn ensure_dir(dir: &Path) -> std::io::Result<()> {
    if !dir.as_os_str().is_empty() {
        std::fs::create_dir_all(dir)?;
    }
    Ok(())
}

/// Lee todas las líneas JSONL válidas de un archivo. Inexistente → vacío.
/// Líneas corruptas se skipean con warn (nunca abortan la carga).
fn load_jsonl<T: serde::de::DeserializeOwned>(path: &Path, label: &str) -> Vec<T> {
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
            match serde_json::from_str::<T>(trimmed) {
                Ok(v) => Some(v),
                Err(e) => {
                    tracing::warn!("[referrals] línea corrupta en {label}: {e}");
                    None
                }
            }
        })
        .collect()
}

/// Append de un registro como una línea JSON. Crea directorios padre.
fn append_jsonl<T: Serialize>(path: &Path, record: &T) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }
    let mut line = serde_json::to_string(record)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    line.push('\n');
    let mut file = OpenOptions::new().create(true).append(true).open(path)?;
    file.write_all(line.as_bytes())
}

// ─── Store ────────────────────────────────────────────────────────────

#[derive(Default)]
struct StoreInner {
    links: HashMap<String, ReferralLink>,
    click_counts: HashMap<String, u64>,
    conversion_counts: HashMap<String, u64>,
    /// conversion_ids ya vistas — dedupe de conversiones repetidas.
    seen_conversions: std::collections::HashSet<String>,
}

/// Store en memoria + apéndice JSONL. Una instancia compartida por todos
/// los workers Actix (se crea fuera del factory en main.rs).
pub struct ReferralStore {
    inner: Mutex<StoreInner>,
    dir: PathBuf,
}

impl ReferralStore {
    /// Abre (o crea) el store en `dir` y reconstruye el estado desde los
    /// JSONL existentes.
    pub fn open(dir: PathBuf) -> Self {
        let store = Self {
            inner: Mutex::new(StoreInner::default()),
            dir,
        };
        store.rebuild();
        store
    }

    /// Dir por defecto: env `BYEBUT_REFERRALS_DIR` o `reports/referrals/`.
    pub fn default_dir() -> PathBuf {
        std::env::var("BYEBUT_REFERRALS_DIR")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("reports/referrals"))
    }

    fn rebuild(&self) {
        let mut inner = match self.inner.lock() {
            Ok(i) => i,
            Err(_) => return,
        };
        for link in load_jsonl::<ReferralLink>(&links_path(&self.dir), "links.jsonl") {
            inner.links.insert(link.code.clone(), link);
        }
        for click in load_jsonl::<ReferralClick>(&clicks_path(&self.dir), "clicks.jsonl") {
            *inner.click_counts.entry(click.code).or_insert(0) += 1;
        }
        for conv in load_jsonl::<ReferralConversion>(&conversions_path(&self.dir), "conversions.jsonl") {
            inner.seen_conversions.insert(conv.conversion_id.clone());
            *inner.conversion_counts.entry(conv.code).or_insert(0) += 1;
        }
        tracing::info!(
            "[referrals] store cargado: {} links, {} clicks, {} conversions (dir={})",
            inner.links.len(),
            inner.click_counts.values().sum::<u64>(),
            inner.conversion_counts.values().sum::<u64>(),
            self.dir.display()
        );
    }

    /// Crea un link. Reintenta con códigos nuevos si hay colisión.
    /// Devuelve el link persistido.
    pub fn create_link(
        &self,
        brand: &str,
        target_identity: &str,
        target_url: &str,
        owner_id: Option<String>,
        label: Option<String>,
    ) -> Result<ReferralLink, String> {
        validate_new_link(brand, target_identity, target_url)?;
        let mut inner = self.inner.lock().map_err(|_| "store lock poisoned")?;
        for _ in 0..16 {
            let code = generate_code(brand);
            if inner.links.contains_key(&code) {
                continue;
            }
            let link = ReferralLink {
                code: code.clone(),
                owner_id: owner_id.clone().unwrap_or_else(default_owner),
                brand: brand_slug(brand),
                target_identity: brand_slug(target_identity),
                target_url: target_url.trim().to_string(),
                created_at: chrono::Utc::now().to_rfc3339(),
                label,
            };
            append_jsonl(&links_path(&self.dir), &link)
                .map_err(|e| format!("persist links.jsonl: {e}"))?;
            inner.links.insert(code, link.clone());
            return Ok(link);
        }
        Err("no se pudo generar un código único tras 16 intentos".to_string())
    }

    /// Lookup por código.
    pub fn get_link(&self, code: &str) -> Option<ReferralLink> {
        self.inner
            .lock()
            .ok()
            .and_then(|i| i.links.get(code).cloned())
    }

    /// Info pública de un link (sin owner_id — no es PII pero no hace
    /// falta exponerlo en el redirect público).
    pub fn public_info(&self, code: &str) -> Option<serde_json::Value> {
        let link = self.get_link(code)?;
        let (clicks, conversions) = self.counts(code);
        Some(serde_json::json!({
            "code": link.code,
            "brand": link.brand,
            "target_identity": link.target_identity,
            "created_at": link.created_at,
            "clicks": clicks,
            "conversions": conversions,
        }))
    }

    /// Registra un click y devuelve el target_url para redirect.
    /// `None` si el código no existe.
    pub fn record_click(
        &self,
        code: &str,
        visitor_hash: Option<String>,
        referer_host: Option<String>,
    ) -> Option<String> {
        let link = self.get_link(code)?;
        let click = ReferralClick {
            code: code.to_string(),
            ts: chrono::Utc::now().to_rfc3339(),
            visitor_hash,
            referer_host,
        };
        if let Err(e) = append_jsonl(&clicks_path(&self.dir), &click) {
            tracing::warn!("[referrals] no se pudo persistir click: {e}");
        }
        if let Ok(mut inner) = self.inner.lock() {
            *inner.click_counts.entry(code.to_string()).or_insert(0) += 1;
        }
        Some(link.target_url)
    }

    /// Registra una conversión. Idempotente por `conversion_id`:
    /// duplicados devuelven `Ok(false)` sin re-contar ni re-emitir.
    /// Devuelve `Err` si el código no existe.
    pub fn record_conversion(
        &self,
        code: &str,
        conversion_id: &str,
        value_cents: Option<u64>,
        currency: Option<String>,
        subject_hash: Option<String>,
    ) -> Result<bool, String> {
        if self.get_link(code).is_none() {
            return Err(format!("link '{code}' no existe"));
        }
        let conv = ReferralConversion {
            code: code.to_string(),
            conversion_id: conversion_id.to_string(),
            ts: chrono::Utc::now().to_rfc3339(),
            value_cents,
            currency,
            subject_hash,
        };
        let mut inner = self.inner.lock().map_err(|_| "store lock poisoned")?;
        if !inner.seen_conversions.insert(conv.conversion_id.clone()) {
            return Ok(false); // duplicado — no re-contar
        }
        append_jsonl(&conversions_path(&self.dir), &conv)
            .map_err(|e| format!("persist conversions.jsonl: {e}"))?;
        *inner.conversion_counts.entry(code.to_string()).or_insert(0) += 1;
        Ok(true)
    }

    /// (clicks, conversions) acumulados de un código.
    pub fn counts(&self, code: &str) -> (u64, u64) {
        match self.inner.lock() {
            Ok(i) => (
                i.click_counts.get(code).copied().unwrap_or(0),
                i.conversion_counts.get(code).copied().unwrap_or(0),
            ),
            Err(_) => (0, 0),
        }
    }
}

// ─── Tests ────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "referrals_test_{}_{}",
            tag,
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn brand_slug_normalizes() {
        assert_eq!(brand_slug("ByeBut Games"), "byebut-games");
        assert_eq!(brand_slug("Plan Familia!"), "plan-familia");
        assert_eq!(brand_slug("Empire_Game"), "empire-game");
        assert_eq!(brand_slug("  "), "");
        assert_eq!(brand_slug("BYEBUT"), "byebut");
    }

    #[test]
    fn generate_code_has_brand_prefix_and_suffix() {
        let code = generate_code("ByeBut Games");
        assert!(code.starts_with("byebut-games-"));
        let suffix = &code["byebut-games-".len()..];
        assert_eq!(suffix.len(), CODE_LEN);
        assert!(suffix.chars().all(|c| CODE_CHARS.contains(&(c as u8))));
    }

    #[test]
    fn generated_codes_are_unique() {
        let codes: std::collections::HashSet<String> =
            (0..200).map(|_| generate_code("test")).collect();
        assert_eq!(codes.len(), 200);
    }

    #[test]
    fn validate_rejects_bad_input() {
        assert!(validate_new_link("", "target", "https://x.com").is_err());
        assert!(validate_new_link("brand", "", "https://x.com").is_err());
        assert!(validate_new_link("brand", "target", "ftp://x.com").is_err());
        assert!(validate_new_link("brand", "target", "notaurl").is_err());
        assert!(validate_new_link("brand", "target", "https://x.com").is_ok());
        assert!(validate_new_link("brand", "target", "http://localhost:3000").is_ok());
    }

    #[test]
    fn create_get_roundtrip() {
        let dir = temp_dir("roundtrip");
        let store = ReferralStore::open(dir.clone());
        let link = store
            .create_link(
                "ByeBut Games",
                "Plan Familia",
                "https://byebut.com/plan",
                Some("user-1".into()),
                Some("cross-sell".into()),
            )
            .unwrap();
        assert!(link.code.starts_with("byebut-games-"));
        assert_eq!(link.brand, "byebut-games");
        assert_eq!(link.target_identity, "plan-familia");

        let got = store.get_link(&link.code).unwrap();
        assert_eq!(got.target_url, "https://byebut.com/plan");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn codes_unique_across_many_links() {
        let dir = temp_dir("unique");
        let store = ReferralStore::open(dir.clone());
        let mut codes = Vec::new();
        for i in 0..50 {
            let link = store
                .create_link(
                    "brand",
                    "target",
                    &format!("https://x.com/{i}"),
                    None,
                    None,
                )
                .unwrap();
            codes.push(link.code);
        }
        // Rebuild desde disco: 50 links persistidos y cargables.
        let store2 = ReferralStore::open(dir.clone());
        let mut unique = std::collections::HashSet::new();
        for code in &codes {
            unique.insert(code.clone());
            assert!(store2.get_link(code).is_some(), "link {code} no recargó");
        }
        assert_eq!(unique.len(), 50);
        assert!(store2.public_info("brand-XXXX").is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn click_and_conversion_roundtrip_with_rebuild() {
        let dir = temp_dir("events");
        let store = ReferralStore::open(dir.clone());
        let link = store
            .create_link("a", "b", "https://b.example", None, None)
            .unwrap();

        let target = store
            .record_click(&link.code, Some("hash1".into()), Some("byebut.com".into()))
            .unwrap();
        assert_eq!(target, "https://b.example");
        assert!(store.record_click("no-existe", None, None).is_none());

        assert!(store
            .record_conversion(&link.code, "conv-1", Some(1000), Some("USD".into()), None)
            .unwrap());
        // Dedupe: mismo conversion_id no cuenta dos veces.
        assert!(!store
            .record_conversion(&link.code, "conv-1", Some(1000), Some("USD".into()), None)
            .unwrap());
        assert!(store.record_conversion("no-existe", "conv-x", None, None, None).is_err());

        // Rebuild desde JSONL: contadores y dedupe sobreviven al restart.
        let store2 = ReferralStore::open(dir.clone());
        let (clicks, convs) = store2.counts(&link.code);
        assert_eq!(clicks, 1);
        assert_eq!(convs, 1);
        assert!(!store2
            .record_conversion(&link.code, "conv-1", None, None, None)
            .unwrap());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn public_info_hides_owner() {
        let dir = temp_dir("public");
        let store = ReferralStore::open(dir.clone());
        let link = store
            .create_link("brand", "target", "https://t.example", Some("secret-owner".into()), None)
            .unwrap();
        let info = store.public_info(&link.code).unwrap();
        assert!(info.get("owner_id").is_none());
        assert_eq!(info["brand"], "brand");
        assert!(store.public_info("inexistente").is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
