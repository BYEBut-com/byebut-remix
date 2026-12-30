//! Niche Probe — scraping on-demand + conclusión predictiva verificable.
//!
//! Capacidad transversal: dado un nicho (connector curado), una URL
//! arbitraria o ambos, fetchea datos en tiempo real, extrae una serie
//! numérica [(ts, value)] con extractores deterministas y devuelve un
//! forecast calculado con `rust-math-engine` (least squares + intervalo
//! conformal/empírico). Nada se inventa: si la extracción no produce
//! suficientes puntos, el resultado es `insufficient_evidence` honesto.
//!
//! Uso:
//!   - `api::niche_oracle` expone POST /api/v1/niche/assess.
//!   - Con `learn:true` el pendiente se persiste y el scheduler
//!     re-scrapea la misma fuente para resolver el outcome real.

use chrono::{DateTime, NaiveDate, NaiveDateTime, TimeZone, Utc};
use serde::Serialize;

use crate::prediction_modules::domain_type::DomainType;

// ============================================================================
// TIPOS
// ============================================================================

/// Punto de una serie temporal scrapeada.
#[derive(Debug, Clone, Serialize)]
pub struct MetricPoint {
    pub ts: DateTime<Utc>,
    pub value: f64,
    /// Unidad declarada por el connector ("views/day", "UYU", "%", ...).
    pub unit: String,
    pub source_url: String,
}

/// Resultado de extracción: puntos + confianza + método usado.
#[derive(Debug, Clone, Serialize)]
pub struct Extraction {
    pub points: Vec<MetricPoint>,
    /// "json" | "html_table" | "text"
    pub method: &'static str,
    /// 0-1: qué tan confiable es la extracción (cobertura de fechas,
    /// cantidad de puntos, estructura reconocida).
    pub confidence: f64,
    /// Bytes del cuerpo fetcheado (diagnóstico).
    pub bytes: usize,
    pub warnings: Vec<String>,
}

/// Forecast verificable: todos los números salen de primitivas del
/// math-engine — el consumidor puede re-calcularlos.
#[derive(Debug, Clone, Serialize)]
pub struct NicheForecast {
    /// "ok" | "insufficient_evidence"
    pub status: &'static str,
    pub n_points: usize,
    pub method: &'static str,
    /// Valor predicho a `horizon_days` desde el último punto.
    pub forecast_value: f64,
    /// Último valor observado (referencia).
    pub last_value: f64,
    pub last_ts: Option<DateTime<Utc>>,
    pub horizon_days: f64,
    /// Intervalo ± semiancho alrededor de forecast_value (p80 empírico
    /// o conformal si hay suficientes residuos).
    pub interval: Option<[f64; 2]>,
    pub interval_method: &'static str,
    /// "up" | "down" | "flat" — vs last_value con deadband 2%.
    pub direction: &'static str,
    /// Variación relativa pronosticada (forecast vs last), 0 si last≈0.
    pub pct_change: f64,
    pub r_squared: f64,
    pub rmse: f64,
    /// true si el forecast fue clampeado al rango observado ±2 ranges
    /// (protección contra explosión polinomial en series cortas).
    pub clamped: bool,
    pub unit: String,
    /// Confianza compuesta 0-100: r² + confianza de extracción.
    pub confidence_pct: f64,
    /// "high" | "medium" | "low" — honestidad de evidencia.
    pub evidence_level: &'static str,
    pub reason: Option<String>,
}

// ============================================================================
// PARSEO DE FECHAS / NÚMEROS (determinista, sin regex pesada)
// ============================================================================

/// Parsea un timestamp desde string. Soporta: RFC3339, ISO naive,
/// YYYY-MM-DD, DD/MM/YYYY, YYYY/MM/DD, epoch seconds/ms, y compacto
/// YYYYMMDD[HH[MM]] (formato Wikimedia pageviews "2025120100").
pub fn parse_ts(raw: &str) -> Option<DateTime<Utc>> {
    let s = raw.trim();
    if s.is_empty() {
        return None;
    }

    // Epoch numérico.
    if let Ok(v) = s.parse::<f64>() {
        if v.is_finite() && v > 1_000_000_000.0 {
            let secs = if v > 100_000_000_000.0 { v / 1000.0 } else { v };
            return DateTime::from_timestamp(secs as i64, 0);
        }
    }

    // Compacto: solo dígitos, 8/10/12 chars → YYYYMMDD[HH[MM]].
    if s.len() >= 8 && s.len() <= 14 && s.chars().all(|c| c.is_ascii_digit()) {
        let y: i32 = s[0..4].parse().ok()?;
        let m: u32 = s[4..6].parse().ok()?;
        let d: u32 = s[6..8].parse().ok()?;
        let date = NaiveDate::from_ymd_opt(y, m, d)?;
        let mut secs = 0u32;
        if s.len() >= 10 {
            secs += s[8..10].parse::<u32>().ok()? * 3600;
        }
        if s.len() >= 12 {
            secs += s[10..12].parse::<u32>().ok()? * 60;
        }
        let naive = date.and_hms_opt(0, 0, 0)?.and_utc().timestamp() + secs as i64;
        return DateTime::from_timestamp(naive, 0);
    }

    // RFC3339 / ISO con timezone.
    if let Ok(dt) = DateTime::parse_from_rfc3339(s) {
        return Some(dt.with_timezone(&Utc));
    }
    for fmt in ["%Y-%m-%dT%H:%M:%S%.f", "%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M"] {
        if let Ok(ndt) = NaiveDateTime::parse_from_str(s, fmt) {
            return Some(Utc.from_utc_datetime(&ndt));
        }
    }
    for fmt in ["%Y-%m-%d", "%Y/%m/%d", "%d/%m/%Y", "%d-%m-%Y"] {
        if let Ok(d) = NaiveDate::parse_from_str(s, fmt) {
            return d.and_hms_opt(0, 0, 0).map(|ndt| Utc.from_utc_datetime(&ndt));
        }
    }
    None
}

/// Parsea un número desde texto: tolera moneda, %, espacios de miles,
/// coma decimal (formato es-UY) y punto decimal. Devuelve None si el
/// string no es predominantemente numérico.
pub fn parse_number(raw: &str) -> Option<f64> {
    let mut s = raw.trim();
    if s.is_empty() {
        return None;
    }
    // Strip símbolos de moneda y unidades comunes al inicio/fin.
    let cleaned: String = s
        .chars()
        .map(|c| match c {
            '$' | '€' | '£' | '₲' | '%' | ' ' | '\u{00a0}' | 'U' | 'S' | 'D' => ' ',
            _ => c,
        })
        .collect();
    s = cleaned.trim();
    if s.is_empty() {
        return None;
    }

    // Determinar separadores: último de ',' o '.' es el decimal si el
    // otro también aparece; si solo hay coma seguida de 1-2 dígitos al
    // final → decimal coma (es-UY); si no → separador de miles.
    let last_comma = s.rfind(',');
    let last_dot = s.rfind('.');
    let normalized = match (last_comma, last_dot) {
        (Some(c), Some(d)) => {
            if c > d {
                // coma después del punto → coma es decimal, punto es miles
                s.replace('.', "").replacen(',', ".", 1)
            } else {
                // punto después de coma → punto es decimal, coma es miles
                s.replace(',', "")
            }
        }
        (Some(c), None) => {
            let tail = &s[c + 1..];
            let tail_digits: String = tail.chars().filter(|ch| ch.is_ascii_digit()).collect();
            if tail_digits.len() <= 2 && tail.len() == tail_digits.len() {
                s.replacen(',', ".", 1)
            } else {
                s.replace(',', "")
            }
        }
        (None, Some(d)) => {
            // Punto solo: si hay exactamente 3 dígitos después y la parte
            // entera es ≥1 → separador de miles es-UY/Europa ("1.500"→1500).
            // "0.500" queda decimal (fracción <1).
            let tail = &s[d + 1..];
            let head = &s[..d];
            let tail_digits: String = tail.chars().filter(|ch| ch.is_ascii_digit()).collect();
            let head_is_int = head.parse::<f64>().map(|v| v >= 1.0).unwrap_or(false);
            if tail_digits.len() == 3 && tail.len() == tail_digits.len() && head_is_int {
                s.replacen('.', "", 1)
            } else {
                s.to_string()
            }
        }
        (None, None) => s.to_string(),
    };

    let v: f64 = normalized.trim().parse().ok()?;
    if v.is_finite() {
        Some(v)
    } else {
        None
    }
}

/// Quita tags HTML y decodifica entidades mínimas.
fn strip_html(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut in_tag = false;
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '<' => in_tag = true,
            '>' => in_tag = false,
            '&' => {
                if !in_tag {
                    let mut ent = String::new();
                    for ch in chars.by_ref() {
                        if ch == ';' || ent.len() > 8 {
                            break;
                        }
                        ent.push(ch);
                    }
                    out.push_str(match ent.as_str() {
                        "nbsp" | "#160;" => " ",
                        "amp" | "#38;" => "&",
                        "lt" | "#60;" => "<",
                        "gt" | "#62;" => ">",
                        "quot" | "#34;" => "\"",
                        "#39;" | "apos" => "'",
                        _ => "",
                    });
                }
            }
            _ if !in_tag => out.push(c),
            _ => {}
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

// ============================================================================
// EXTRACTORES
// ============================================================================

const MAX_POINTS: usize = 2000;
const MAX_DEPTH: usize = 8;

/// Keys candidatas a fecha (lowercase contains).
const DATE_KEYS: &[&str] = &[
    "date", "time", "timestamp", "fecha", "dia", "day", "period", "datetime",
    "created", "published", "updated", "d", "t",
];
/// Keys candidatas a valor numérico.
const VALUE_KEYS: &[&str] = &[
    "value", "price", "amount", "close", "total", "count", "score", "rate",
    "views", "open", "high", "low", "volume", "monto", "valor", "precio",
    "venta", "compra", "usd", "uyu", "ars", "eur", "points", "relevance",
];

fn key_matches(key: &str, needles: &[&str]) -> bool {
    let k = key.to_lowercase();
    needles.iter().any(|n| k.contains(n))
}

/// Intenta convertir un objeto JSON en MetricPoint: busca una key de
/// fecha parseable y una key numérica.
fn point_from_object(obj: &serde_json::Map<String, serde_json::Value>, url: &str, unit: &str) -> Option<MetricPoint> {
    // Un data point es un objeto hoja: si tiene valores anidados
    // (objeto/array) es un contenedor (ej. raíz frankfurter con
    // "rates": {...} + "amount": 1) y no debe emitir punto propio —
    // si no, "start_date"+"amount" genera un punto espurio que puede
    // empatar en ts con el último dato real y ganarle el dedup.
    if obj.values().any(|v| v.is_object() || v.is_array()) {
        return None;
    }
    let mut ts = None;
    let mut value = None;
    let mut value_key_rank = usize::MAX;

    for (k, v) in obj {
        let kl = k.to_lowercase();
        if ts.is_none() && key_matches(&kl, DATE_KEYS) {
            if let Some(s) = v.as_str() {
                ts = parse_ts(s);
            }
        }
        if let Some(n) = v.as_f64() {
            if key_matches(&kl, VALUE_KEYS) {
                // Preferir keys "fuertes" (exactas) sobre contains.
                let exact = VALUE_KEYS.contains(&kl.as_str());
                let rank = if exact { 0 } else { 1 };
                if rank < value_key_rank {
                    value_key_rank = rank;
                    value = Some(n);
                }
            }
        }
    }
    // Fallback: cualquier número si no hubo key de valor reconocida.
    if value.is_none() {
        for (k, v) in obj {
            if key_matches(&k.to_lowercase(), DATE_KEYS) {
                continue;
            }
            if let Some(n) = v.as_f64() {
                if n.is_finite() {
                    value = Some(n);
                    break;
                }
            }
        }
    }
    Some(MetricPoint {
        ts: ts?,
        value: value?,
        unit: unit.to_string(),
        source_url: url.to_string(),
    })
}

/// Walker recursivo sobre JSON: arrays de objetos, arrays [ts, num],
/// mapas fecha→número y objetos fecha→{campo:número} (estilo frankfurter).
fn walk_json(
    v: &serde_json::Value,
    url: &str,
    unit: &str,
    out: &mut Vec<MetricPoint>,
    depth: usize,
) {
    if out.len() >= MAX_POINTS || depth > MAX_DEPTH {
        return;
    }
    match v {
        serde_json::Value::Array(items) => {
            // Patrón [ts, num] o [num, ts].
            for item in items.iter().take(MAX_POINTS) {
                if let Some(pair) = item.as_array() {
                    if pair.len() >= 2 {
                        let (a, b) = (&pair[0], &pair[1]);
                        let ts_a = a.as_str().and_then(parse_ts).or_else(|| {
                            a.as_f64().and_then(|f| DateTime::from_timestamp(f as i64, 0))
                        });
                        let ts_b = b.as_str().and_then(parse_ts).or_else(|| {
                            b.as_f64().and_then(|f| DateTime::from_timestamp(f as i64, 0))
                        });
                        let num_a = a.as_f64();
                        let num_b = b.as_f64();
                        if let (Some(ts), Some(val)) = (ts_a, num_b) {
                            if val.is_finite() {
                                out.push(MetricPoint { ts, value: val, unit: unit.into(), source_url: url.into() });
                                continue;
                            }
                        }
                        if let (Some(ts), Some(val)) = (ts_b, num_a) {
                            if val.is_finite() {
                                out.push(MetricPoint { ts, value: val, unit: unit.into(), source_url: url.into() });
                                continue;
                            }
                        }
                    }
                }
                // Los objetos se procesan vía walk_json → branch Object
                // (point_from_object + mapa fecha→valor) — llamarlo acá
                // duplicaría cada punto.
                walk_json(item, url, unit, out, depth + 1);
            }
        }
        serde_json::Value::Object(map) => {
            // ¿Es un data point?
            if let Some(p) = point_from_object(map, url, unit) {
                out.push(p.clone());
            }
            // ¿Es un mapa fecha→valor? (frankfurter: {"rates":{"2025-01-01":{"UYU":42.1}}})
            for (k, val) in map {
                if let Some(ts) = parse_ts(k) {
                    match val {
                        serde_json::Value::Number(n) => {
                            if let Some(v) = n.as_f64() {
                                if v.is_finite() {
                                    out.push(MetricPoint { ts, value: v, unit: unit.into(), source_url: url.into() });
                                }
                            }
                        }
                        serde_json::Value::Object(inner) => {
                            for (ck, cv) in inner {
                                if let Some(v) = cv.as_f64() {
                                    if v.is_finite() {
                                        // La "moneda"/campo va a la unit.
                                        out.push(MetricPoint {
                                            ts,
                                            value: v,
                                            unit: if unit.is_empty() { ck.clone() } else { unit.into() },
                                            source_url: url.into(),
                                        });
                                    }
                                }
                            }
                        }
                        _ => {}
                    }
                } else {
                    walk_json(val, url, unit, out, depth + 1);
                }
            }
        }
        _ => {}
    }
}

/// Extrae serie desde JSON. Devuelve None si no es JSON.
pub fn extract_json_series(text: &str, url: &str, unit: &str) -> Option<Extraction> {
    let trimmed = text.trim_start();
    if !(trimmed.starts_with('{') || trimmed.starts_with('[')) {
        return None;
    }
    let v: serde_json::Value = serde_json::from_str(text).ok()?;
    let mut points = Vec::new();
    walk_json(&v, url, unit, &mut points, 0);
    if points.is_empty() {
        return Some(Extraction {
            points,
            method: "json",
            confidence: 0.0,
            bytes: text.len(),
            warnings: vec!["json sin pares fecha+valor reconocibles".into()],
        });
    }
    // Confianza: cobertura de la estructura + volumen.
    let conf = (0.85_f64 * (points.len() as f64 / 10.0).min(1.0)).min(0.95);
    Some(Extraction {
        points,
        method: "json",
        confidence: conf,
        bytes: text.len(),
        warnings: Vec::new(),
    })
}

/// Extrae serie desde tablas HTML: por cada <table> busca filas con una
/// celda-fecha y una celda-número; gana la tabla con más puntos.
pub fn extract_html_series(text: &str, url: &str, unit: &str) -> Option<Extraction> {
    if !text.contains("<table") {
        return None;
    }
    let mut best: Vec<MetricPoint> = Vec::new();
    let mut tables = 0usize;

    let mut rest = text;
    while let Some(start) = rest.find("<table") {
        let after_open = &rest[start..];
        let Some(end_rel) = after_open.find("</table>") else { break };
        let table_html = &after_open[..end_rel + 8];
        rest = &after_open[end_rel + 8..];
        tables += 1;

        let mut pts = Vec::new();
        // Filas.
        for row in table_html.split("<tr").skip(1) {
            let row_end = row.find("</tr>").unwrap_or(row.len());
            let row_html = &row[..row_end];
            // Celdas.
            let mut cells: Vec<String> = Vec::new();
            let mut cell_rest = row_html;
            loop {
                let Some(td) = cell_rest.find("<td").or_else(|| cell_rest.find("<th")) else { break };
                let is_th = cell_rest[td..].starts_with("<th");
                let open_len = if is_th { 3 } else { 3 };
                let after = &cell_rest[td + open_len..];
                let close = if is_th { "</th>" } else { "</td>" };
                let Some(close_rel) = after.find(close) else { break };
                let raw_cell = &after[..close_rel];
                // Intentar atributo datetime/title antes de strip.
                let attr_ts = extract_attr_datetime(raw_cell).and_then(|s| parse_ts(&s));
                let cell_text = strip_html(raw_cell);
                cells.push(if cell_text.is_empty() {
                    attr_ts.map(|t| t.to_rfc3339()).unwrap_or_default()
                } else {
                    cell_text
                });
                cell_rest = &after[close_rel + close.len()..];
            }
            // Buscar celda-fecha y celda-número.
            let mut date_idx = None;
            let mut ts_val = None;
            for (i, c) in cells.iter().enumerate() {
                if let Some(t) = parse_ts(c) {
                    date_idx = Some(i);
                    ts_val = Some(t);
                    break;
                }
            }
            let Some(ts) = ts_val else { continue };
            let di = date_idx.unwrap();
            // Preferir número después de la fecha; fallback cualquier número.
            let mut value = None;
            for c in cells.iter().skip(di + 1) {
                if let Some(n) = parse_number(c) {
                    value = Some(n);
                    break;
                }
            }
            if value.is_none() {
                for (i, c) in cells.iter().enumerate() {
                    if i == di { continue; }
                    if let Some(n) = parse_number(c) {
                        value = Some(n);
                        break;
                    }
                }
            }
            if let Some(v) = value {
                pts.push(MetricPoint {
                    ts,
                    value: v,
                    unit: unit.to_string(),
                    source_url: url.to_string(),
                });
            }
        }
        if pts.len() > best.len() {
            best = pts;
        }
    }

    if best.is_empty() {
        return Some(Extraction {
            points: best,
            method: "html_table",
            confidence: 0.0,
            bytes: text.len(),
            warnings: vec![format!("{} tabla(s) sin filas fecha+número", tables)],
        });
    }
    let conf = (0.6_f64 * (best.len() as f64 / 10.0).min(1.0)).min(0.9);
    Some(Extraction {
        points: best,
        method: "html_table",
        confidence: conf,
        bytes: text.len(),
        warnings: Vec::new(),
    })
}

/// Extrae atributo datetime= o title= con formato fecha de una celda.
fn extract_attr_datetime(cell_html: &str) -> Option<String> {
    for attr in ["datetime=\"", "title=\""] {
        if let Some(pos) = cell_html.find(attr) {
            let after = &cell_html[pos + attr.len()..];
            if let Some(end) = after.find('"') {
                let val = &after[..end];
                if parse_ts(val).is_some() {
                    return Some(val.to_string());
                }
            }
        }
    }
    None
}

/// Extrae serie desde texto plano: líneas con una fecha y un número.
/// Confianza baja — último recurso.
pub fn extract_text_series(text: &str, url: &str, unit: &str) -> Option<Extraction> {
    let mut points = Vec::new();
    let mut warnings = Vec::new();

    // Regex compilados lazy via OnceLock.
    use std::sync::OnceLock;
    static DATE_RE: OnceLock<regex::Regex> = OnceLock::new();
    static NUM_RE: OnceLock<regex::Regex> = OnceLock::new();
    let date_re = DATE_RE.get_or_init(|| {
        regex::Regex::new(r"\d{4}[-/]\d{2}[-/]\d{2}|\d{2}[-/]\d{2}[-/]\d{4}|\d{8}").unwrap()
    });
    let num_re = NUM_RE.get_or_init(|| {
        regex::Regex::new(r"-?\d[\d.,]*\d|-?\d").unwrap()
    });

    for line in text.lines().take(5000) {
        let Some(dm) = date_re.find(line) else { continue };
        let Some(ts) = parse_ts(dm.as_str()) else { continue };
        // Primer número DESPUÉS de la fecha; fallback: antes.
        let after = &line[dm.end()..];
        let mut value = num_re.find(after).and_then(|m| parse_number(m.as_str()));
        if value.is_none() {
            let before = &line[..dm.start()];
            value = num_re.find(before).and_then(|m| parse_number(m.as_str()));
        }
        // Evitar matchear el propio número de la fecha como valor:
        // si el único número encontrado está dentro del span de fecha,
        // `after` ya lo evita; `before` puede tener números de línea.
        if let Some(v) = value {
            if v.is_finite() {
                points.push(MetricPoint {
                    ts,
                    value: v,
                    unit: unit.to_string(),
                    source_url: url.to_string(),
                });
            }
        }
        if points.len() >= MAX_POINTS {
            break;
        }
    }

    if points.is_empty() {
        warnings.push("texto sin pares fecha+número".into());
    }
    let conf = if points.is_empty() {
        0.0
    } else {
        (0.35_f64 * (points.len() as f64 / 10.0).min(1.0)).min(0.6)
    };
    Some(Extraction {
        points,
        method: "text",
        confidence: conf,
        bytes: text.len(),
        warnings,
    })
}

/// Pipeline de extracción: prueba JSON → HTML table → texto, devuelve
/// la extracción con más puntos (empate → mayor confidence).
pub fn extract_series(text: &str, url: &str, unit: &str) -> Extraction {
    let mut best: Option<Extraction> = None;
    let mut consider = |e: Option<Extraction>| {
        if let Some(ex) = e {
            let better = match &best {
                None => true,
                Some(b) => {
                    ex.points.len() > b.points.len()
                        || (ex.points.len() == b.points.len() && ex.confidence > b.confidence)
                }
            };
            if better {
                best = Some(ex);
            }
        }
    };
    consider(extract_json_series(text, url, unit));
    consider(extract_html_series(text, url, unit));
    consider(extract_text_series(text, url, unit));
    best.unwrap_or_else(|| Extraction {
        points: Vec::new(),
        method: "none",
        confidence: 0.0,
        bytes: text.len(),
        warnings: vec!["ningún extractor produjo puntos".into()],
    })
}

// ============================================================================
// FORECAST (verificable por cálculo)
// ============================================================================

/// Mínimo de puntos para forecast honesto.
const MIN_POINTS: usize = 5;

fn polyval(coeffs: &[f64], x: f64) -> f64 {
    let mut y = 0.0;
    let mut xp = 1.0;
    for c in coeffs {
        y += c * xp;
        xp *= x;
    }
    y
}

/// Cuantil empírico simple (sorted asc, q en 0..1).
fn quantile(sorted: &[f64], q: f64) -> f64 {
    if sorted.is_empty() {
        return 0.0;
    }
    let idx = ((sorted.len() - 1) as f64 * q).round() as usize;
    sorted[idx.min(sorted.len() - 1)]
}

/// Forecast de una serie scrapeada. Determinista: mismo input → mismo
/// output. Grado 1 si n<12, grado 2 si n>=12 (clamp anti-explosión).
pub fn forecast_series(
    points: &[MetricPoint],
    horizon_days: f64,
    extraction_confidence: f64,
    unit: &str,
) -> NicheForecast {
    let base = |status: &'static str,
                reason: Option<String>,
                n: usize|
     -> NicheForecast {
        NicheForecast {
            status,
            n_points: n,
            method: "least_squares",
            forecast_value: 0.0,
            last_value: 0.0,
            last_ts: None,
            horizon_days,
            interval: None,
            interval_method: "none",
            direction: "flat",
            pct_change: 0.0,
            r_squared: 0.0,
            rmse: 0.0,
            clamped: false,
            unit: unit.to_string(),
            confidence_pct: 0.0,
            evidence_level: "low",
            reason,
        }
    };

    // Ordenar y deduplicar por ts (gana el último).
    let mut pts: Vec<&MetricPoint> = points.iter().collect();
    pts.sort_by_key(|p| p.ts);
    pts.dedup_by(|a, b| {
        if a.ts == b.ts {
            // dedup_by remueve `a` si retorna true — queremos quedarnos con b (más nuevo en orden).
            true
        } else {
            false
        }
    });
    // dedup_by con sorted asc: para ts iguales queda el ÚLTIMO del vec original
    // en cada grupo — aceptable (mismo instante, último fetch gana).

    if pts.len() < MIN_POINTS {
        return base(
            "insufficient_evidence",
            Some(format!(
                "solo {} puntos únicos (mínimo {}) — la fuente no da serie suficiente",
                pts.len(),
                MIN_POINTS
            )),
            pts.len(),
        );
    }

    let t0 = pts[0].ts;
    let xs: Vec<f64> = pts
        .iter()
        .map(|p| (p.ts - t0).num_seconds() as f64 / 86400.0)
        .collect();
    let ys: Vec<f64> = pts.iter().map(|p| p.value).collect();

    // Grado: lineal siempre; cuadrático solo con ≥12 puntos y solo si
    // mejora el r² por margen claro (>0.05) — en series con estacionalidad
    // (pageviews, clima) el cuadrático sobreajusta y extrapola valores
    // imposibles (negativos en counts).
    let lin = rust_math_engine::stats::least_squares(&xs, &ys, 1);
    let quad = if pts.len() >= 12 {
        rust_math_engine::stats::least_squares(&xs, &ys, 2).ok()
    } else {
        None
    };
    let use_quad = quad
        .as_ref()
        .map(|q| {
            lin.as_ref()
                .map(|l| q.r_squared > l.r_squared + 0.05)
                .unwrap_or(true)
        })
        .unwrap_or(false);
    let (fit, degree) = if use_quad {
        (quad.unwrap(), 2)
    } else {
        match lin {
            Ok(f) => (f, 1),
            Err(e) => {
                return base(
                    "insufficient_evidence",
                    Some(format!("least_squares falló: {:?}", e)),
                    pts.len(),
                )
            }
        }
    };

    // Forecast en x = último x + horizon_days.
    let x_last = *xs.last().unwrap();
    let x_forecast = x_last + horizon_days.max(0.0);
    let mut forecast = polyval(&fit.coeffs, x_forecast);

    // Clamp anti-explosión: rango observado ±2 ranges alrededor de [min,max].
    let min_y = ys.iter().cloned().fold(f64::INFINITY, f64::min);
    let max_y = ys.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
    let range = (max_y - min_y).abs();
    let mut clamped = false;
    // Series no-negativas (counts: pageviews, casos, descargas) no pueden
    // pronosticar valores <0 — clamp físico, no estadístico.
    if min_y >= 0.0 && forecast < 0.0 {
        forecast = 0.0;
        clamped = true;
    }
    if range > 0.0 {
        let lo = min_y - 2.0 * range;
        let hi = max_y + 2.0 * range;
        if forecast < lo {
            forecast = lo;
            clamped = true;
        } else if forecast > hi {
            forecast = hi;
            clamped = true;
        }
    }

    // Residuos absolutos → intervalo.
    let residuals: Vec<f64> = xs
        .iter()
        .zip(ys.iter())
        .map(|(x, y)| (y - polyval(&fit.coeffs, *x)).abs())
        .collect();
    let mut sorted_res = residuals.clone();
    sorted_res.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));

    let interval_method;
    let halfwidth = match rust_math_engine::conformal::conformal_halfwidth(&residuals, 0.2) {
        Ok(Some(q)) => {
            interval_method = "conformal_p80";
            q
        }
        _ => {
            interval_method = "empirical_p80";
            quantile(&sorted_res, 0.8)
        }
    };

    let last_value = *ys.last().unwrap();
    let last_ts = pts.last().map(|p| p.ts);
    let denom = last_value.abs().max(ys.iter().cloned().fold(0.0f64, f64::max).abs() * 0.01);
    let pct_change = if denom > 0.0 {
        (forecast - last_value) / denom
    } else {
        0.0
    };
    let direction = if pct_change > 0.02 {
        "up"
    } else if pct_change < -0.02 {
        "down"
    } else {
        "flat"
    };

    let r2_pos = fit.r_squared.max(0.0).min(1.0);
    let conf = (0.6 * r2_pos + 0.4 * extraction_confidence.clamp(0.0, 1.0)) * 100.0;
    let evidence_level = if pts.len() >= 20 && fit.r_squared > 0.5 && conf > 70.0 {
        "high"
    } else if pts.len() >= MIN_POINTS && fit.r_squared > 0.15 && conf > 40.0 {
        "medium"
    } else {
        "low"
    };

    NicheForecast {
        status: "ok",
        n_points: pts.len(),
        method: if degree == 2 { "least_squares_quadratic" } else { "least_squares_linear" },
        forecast_value: forecast,
        last_value,
        last_ts,
        horizon_days,
        interval: Some({
            let lo = forecast - halfwidth;
            let hi = forecast + halfwidth;
            // Intervalo de counts no baja de 0 (misma regla física).
            if min_y >= 0.0 { [lo.max(0.0), hi] } else { [lo, hi] }
        }),
        interval_method,
        direction,
        pct_change,
        r_squared: fit.r_squared,
        rmse: fit.rmse,
        clamped,
        unit: unit.to_string(),
        confidence_pct: conf,
        evidence_level,
        reason: None,
    }
}

// ============================================================================
// CONNECTORS (nichos curados)
// ============================================================================

/// Connector curado: sabe qué fuente fetchear para un nicho y cómo
/// parametrizarla. `build_url` devuelve las URLs candidatas (fallbacks).
pub struct NicheConnector {
    pub id: &'static str,
    pub name: &'static str,
    /// Dominio de aprendizaje por defecto para los outcomes.
    pub domain: DomainType,
    /// Métrica/dim por defecto (se sanea con metric_dim al persistir).
    pub metric: &'static str,
    pub unit: &'static str,
    /// Param esperado (ej: "article" para wiki, "BASE-SYMBOL" para fx).
    pub param_name: Option<&'static str>,
    pub param_hint: &'static str,
    /// Keywords para matchear `niche` libre → connector.
    pub niche_keywords: &'static [&'static str],
    /// Construye URLs. param = valor del usuario (article, "USD-UYU"...).
    pub build_url: fn(param: Option<&str>) -> Vec<String>,
}

fn today_ymd() -> (String, String) {
    let now = Utc::now();
    let end = now.format("%Y%m%d").to_string();
        let start = (now - chrono::Duration::days(90)).format("%Y%m%d").to_string();
    (start, end)
}

fn wiki_pageviews_url(param: Option<&str>) -> Vec<String> {
    // https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/{project}/all-access/all-agents/{article}/daily/{start}/{end}
    let article = param.unwrap_or("Uruguay").replace(' ', "_");
    let (start, end) = today_ymd();
    vec![format!(
        "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/es.wikipedia/all-access/all-agents/{}/daily/{}/{}",
        urlencoding::encode(&article), start, end
    )]
}

fn fx_series_url(param: Option<&str>) -> Vec<String> {
    // param "USD-BRL" o "EUR-USD"; default USD-BRL (LatAm — frankfurter
    // no cubre UYU, verificado 2026-12-30: responde 404 para symbols=UYU).
    let pair = param.unwrap_or("USD-BRL");
    let mut parts = pair.splitn(2, '-');
    let base = parts.next().unwrap_or("USD").to_uppercase();
    let symbols = parts.next().unwrap_or("UYU").to_uppercase();
    let end = Utc::now().format("%Y-%m-%d").to_string();
    let start = (Utc::now() - chrono::Duration::days(90)).format("%Y-%m-%d").to_string();
    vec![format!(
        "https://api.frankfurter.dev/v1/{}..{}?base={}&symbols={}",
        start, end, base, symbols
    )]
}

/// Catálogo de connectors iniciales — nichos con fuente JSON estable y
/// sin API key. Cada uno es una vía para "conocimiento de un dominio":
/// el usuario pide el nicho y el probe devuelve forecast + evidencia.
pub fn connector_catalog() -> Vec<NicheConnector> {
    vec![
        NicheConnector {
            id: "wiki_pageviews_es",
            name: "Pageviews diarios Wikipedia ES (article param)",
            domain: DomainType::ArtsCulture,
            metric: "pageviews_daily",
            unit: "views/day",
            param_name: Some("article"),
            param_hint: "título del artículo Wikipedia, ej 'Uruguay' o 'Mercado_Libre'",
            niche_keywords: &["wikipedia", "pageviews", "vistas", "articulo", "wiki"],
            build_url: wiki_pageviews_url,
        },
        NicheConnector {
            id: "fx_frankfurter_series",
            name: "Tipo de cambio series (frankfurter, param BASE-SYMBOL)",
            domain: DomainType::Finance,
            metric: "fx_rate",
            unit: "currency",
            param_name: Some("pair"),
            param_hint: "par BASE-SYMBOL ej 'USD-BRL', 'EUR-USD' (default USD-BRL; frankfurter no cubre UYU)",
            niche_keywords: &["fx", "dolar", "cotizacion", "tipo de cambio", "frankfurter", "moneda"],
            build_url: fx_series_url,
        },
    ]
}

/// Busca connector por id exacto.
pub fn find_connector(id: &str) -> Option<&'static NicheConnector> {
    // connector_catalog devuelve Vec con fn pointers — 'static porque
    // los datos son literales; el Vec se reconstruye por llamada.
    // Para devolver &'static usamos un OnceLock del catálogo.
    static CAT: std::sync::OnceLock<Vec<NicheConnector>> = std::sync::OnceLock::new();
    CAT.get_or_init(connector_catalog).iter().find(|c| c.id == id)
}

/// Matchea `niche` libre contra keywords de los connectors.
pub fn match_connector_by_niche(niche: &str) -> Option<&'static NicheConnector> {
    static CAT: std::sync::OnceLock<Vec<NicheConnector>> = std::sync::OnceLock::new();
    let cat = CAT.get_or_init(connector_catalog);
    let n = niche.to_lowercase();
    cat.iter().find(|c| c.niche_keywords.iter().any(|k| n.contains(k)))
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_ts_variants() {
        assert!(parse_ts("2025-12-01").is_some());
        assert!(parse_ts("2025-12-01T10:30:00Z").is_some());
        assert!(parse_ts("01/12/2025").is_some());
        assert!(parse_ts("1764556800").is_some()); // epoch s
        assert!(parse_ts("2025120100").is_some()); // compacto wiki
        assert!(parse_ts("no-es-fecha").is_none());
        assert!(parse_ts("").is_none());
    }

    #[test]
    fn parse_number_variants() {
        assert_eq!(parse_number("42.5"), Some(42.5));
        assert_eq!(parse_number("1.234,56"), Some(1234.56));
        assert_eq!(parse_number("1,234.56"), Some(1234.56));
        assert_eq!(parse_number("$ 1.500"), Some(1500.0));
        assert_eq!(parse_number("45%"), Some(45.0));
        assert_eq!(parse_number("abc"), None);
    }

    #[test]
    fn extract_json_flat_array() {
        let json = r#"[{"date":"2025-01-01","value":10},{"date":"2025-01-02","value":12},{"date":"2025-01-03","value":15}]"#;
        let ex = extract_json_series(json, "http://x", "u").unwrap();
        assert_eq!(ex.points.len(), 3);
        assert_eq!(ex.method, "json");
        assert!(ex.confidence > 0.0);
    }

    #[test]
    fn extract_json_date_map() {
        // Estilo frankfurter: {"rates":{"2025-01-01":{"UYU":42.1},"2025-01-02":{"UYU":42.3}}}
        let json = r#"{"rates":{"2025-01-01":{"UYU":42.1},"2025-01-02":{"UYU":42.3}}}"#;
        let ex = extract_json_series(json, "http://x", "").unwrap();
        assert_eq!(ex.points.len(), 2);
        assert_eq!(ex.points[0].value, 42.1);
        assert_eq!(ex.points[0].unit, "UYU");
    }

    #[test]
    fn extract_json_frankfurter_shape() {
        // Raíz contenedora con start_date/end_date/amount NO debe emitir
        // punto espurio que empate en ts con el último dato real.
        let json = r#"{"amount":1.0,"base":"EUR","start_date":"2026-10-01","end_date":"2026-12-30","rates":{"2026-10-01":{"USD":1.1298},"2026-12-29":{"USD":1.0610},"2026-12-30":{"USD":1.0597}}}"#;
        let ex = extract_json_series(json, "http://x", "currency").unwrap();
        assert_eq!(ex.points.len(), 3);
        let last = ex.points.iter().max_by_key(|p| p.ts).unwrap();
        assert_eq!(last.value, 1.0597);
    }

    #[test]
    fn extract_json_compact_ts() {
        // Estilo wikimedia: items[].timestamp="2025120100", views=N
        let json = r#"{"items":[{"project":"es.wikipedia","article":"X","timestamp":"2025120100","access":"all-access","agent":"all-agents","views":1234},{"timestamp":"2025120200","views":1300}]}"#;
        let ex = extract_json_series(json, "http://x", "views/day").unwrap();
        assert!(ex.points.len() >= 2);
        assert_eq!(ex.points[0].value, 1234.0);
    }

    #[test]
    fn extract_html_table() {
        let html = r#"<html><body><table><tr><th>Fecha</th><th>Precio</th></tr>
<tr><td>2025-01-01</td><td>100</td></tr>
<tr><td>2025-01-02</td><td>110</td></tr>
<tr><td>2025-01-03</td><td>120</td></tr></table></body></html>"#;
        let ex = extract_html_series(html, "http://x", "UYU").unwrap();
        assert_eq!(ex.points.len(), 3);
        assert_eq!(ex.method, "html_table");
        assert_eq!(ex.points[2].value, 120.0);
    }

    #[test]
    fn forecast_linear_trend() {
        // Serie lineal perfecta: value = 10 + 2*día durante 10 días.
        let t0 = Utc.with_ymd_and_hms(2025, 1, 1, 0, 0, 0).unwrap();
        let pts: Vec<MetricPoint> = (0..10)
            .map(|i| MetricPoint {
                ts: t0 + chrono::Duration::days(i),
                value: 10.0 + 2.0 * i as f64,
                unit: "u".into(),
                source_url: "t".into(),
            })
            .collect();
        let f = forecast_series(&pts, 5.0, 0.9, "u");
        assert_eq!(f.status, "ok");
        assert_eq!(f.n_points, 10);
        // Serie value=10+2·día; último punto día 9 (=28), forecast a día 14 → 38.
        assert!((f.forecast_value - 38.0).abs() < 0.5, "forecast {}", f.forecast_value);
        assert_eq!(f.direction, "up");
        assert!(f.r_squared > 0.99);
        assert!(f.interval.is_some());
    }

    #[test]
    fn forecast_insufficient_points() {
        let t0 = Utc.with_ymd_and_hms(2025, 1, 1, 0, 0, 0).unwrap();
        let pts: Vec<MetricPoint> = (0..3)
            .map(|i| MetricPoint {
                ts: t0 + chrono::Duration::days(i),
                value: i as f64,
                unit: "u".into(),
                source_url: "t".into(),
            })
            .collect();
        let f = forecast_series(&pts, 5.0, 0.9, "u");
        assert_eq!(f.status, "insufficient_evidence");
        assert!(f.reason.is_some());
    }

    #[test]
    fn forecast_flat_series() {
        let t0 = Utc.with_ymd_and_hms(2025, 1, 1, 0, 0, 0).unwrap();
        let pts: Vec<MetricPoint> = (0..8)
            .map(|i| MetricPoint {
                ts: t0 + chrono::Duration::days(i),
                value: 50.0,
                unit: "u".into(),
                source_url: "t".into(),
            })
            .collect();
        let f = forecast_series(&pts, 7.0, 0.9, "u");
        assert_eq!(f.status, "ok");
        assert_eq!(f.direction, "flat");
        assert!((f.forecast_value - 50.0).abs() < 0.01);
    }
}
