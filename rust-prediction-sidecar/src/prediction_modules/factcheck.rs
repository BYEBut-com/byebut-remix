//! FactCheck Engine — verificación de claims contra evidencia web real.
//!
//! Pipeline (todo best-effort, nunca inventa veredictos):
//! 1. Extracción determinista de claims (oraciones con señales verificables:
//!    números, porcentajes, moneda, fechas, atribuciones). También acepta
//!    claims explícitos en el request.
//! 2. Por cada claim:
//!    a. Google Fact Check Tools API (si `BYEBUT_FACTCHECK_API_KEY` está
//!       seteada) — devuelve fact-checks ya publicados por otras
//!       organizaciones (schema ClaimReview).
//!    b. `WebResearchClient` — hasta 19 proveedores públicos (académico,
//!       noticias, dev, datos, comunidad) como corroboración.
//! 3. Veredicto conservador: `Contradicted` solo sale de ratings de Fact
//!    Check Tools o evidencia explícita; sin evidencia suficiente el
//!    veredicto es `InsufficientEvidence`, nunca un falso "true".

use serde::{Deserialize, Serialize};

use super::validation::DataSource;
use super::web_research::WebResearchClient;

const MAX_CLAIMS: usize = 5;
const MAX_EVIDENCE_PER_CLAIM: usize = 6;
const FCT_ENDPOINT: &str = "https://factchecktools.googleapis.com/v1alpha1/claims:search";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ClaimVerdict {
    Supported,
    PartiallySupported,
    Contradicted,
    InsufficientEvidence,
}

/// Review de terceros proveniente de Google Fact Check Tools (ClaimReview).
#[derive(Debug, Clone, Serialize)]
pub struct FactCheckReview {
    pub publisher: String,
    pub title: String,
    pub url: String,
    pub textual_rating: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct FactCheckEvidence {
    pub source: String,
    pub url: String,
    pub snippet: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ClaimCheck {
    pub claim: String,
    pub verdict: ClaimVerdict,
    pub confidence: f64,
    pub evidence: Vec<FactCheckEvidence>,
    pub fact_check_reviews: Vec<FactCheckReview>,
    pub notes: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct FactCheckReport {
    pub status: String,
    pub claims_found: usize,
    pub claims_checked: usize,
    pub fact_check_api: bool,
    pub claims: Vec<ClaimCheck>,
    pub checked_at: String,
}

/// Extrae claims verificables de un texto libre. Determinista: una oración
/// es claim si contiene dígitos/porcentajes/moneda/fechas o marcadores de
/// atribución factual ("según", "informó", "dijo", "afirmó", "%").
pub fn extract_claims(text: &str, max_claims: usize) -> Vec<String> {
    let max = if max_claims == 0 {
        MAX_CLAIMS
    } else {
        max_claims.min(20)
    };
    split_sentences(text)
        .into_iter()
        .filter(|s| s.len() >= 25)
        .filter(|s| is_checkable(s))
        .flat_map(expand_compound_claim)
        .take(max)
        .collect()
}

/// Oraciones con dos datos unidas por " y " ("inflación 5% y desempleo 8%")
/// son UN solo claim para el verificador — detect_stat_claim agarra el
/// primero y pierde el segundo. Se expanden en sub-claims solo cuando cada
/// parte conserva al menos un número (si no, se deja la oración entera).
fn expand_compound_claim(sentence: &str) -> Vec<String> {
    let lower = sentence.to_lowercase();
    if !lower.contains(" y ") || extract_numbers(&fold_accents(&lower)).len() < 2 {
        return vec![sentence.to_string()];
    }
    let parts: Vec<String> = lower
        .split(" y ")
        .map(str::trim)
        .filter(|p| !p.is_empty())
        .map(String::from)
        .collect();
    if parts.len() < 2 {
        return vec![sentence.to_string()];
    }
    // Cada parte tiene que tener su propio número; si alguna no, la
    // oración es ambigua ("inflación y desempleo del 5%") → no tocar.
    let all_numbered = parts
        .iter()
        .all(|p| !extract_numbers(&fold_accents(p)).is_empty());
    if !all_numbered {
        return vec![sentence.to_string()];
    }
    parts.into_iter().filter(|p| p.len() >= 15).collect()
}

/// Split de oraciones que NO corta decimales: un '.' solo es frontera si
/// el char anterior no es dígito ("12.3%" queda intacto).
fn split_sentences(text: &str) -> Vec<&str> {
    let chars: Vec<(usize, char)> = text.char_indices().collect();
    let mut out = Vec::new();
    let mut start = 0usize;
    for (i, (byte_idx, c)) in chars.iter().enumerate() {
        let is_boundary = match c {
            '!' | '?' | '\n' => true,
            '.' => {
                // Decimal solo si hay dígito a AMBOS lados ("12.3").
                // "en 2024. El" → dígito antes pero espacio después → frontera.
                let prev_digit = i > 0 && chars[i - 1].1.is_ascii_digit();
                let next_digit = i + 1 < chars.len() && chars[i + 1].1.is_ascii_digit();
                !(prev_digit && next_digit)
            }
            _ => false,
        };
        if is_boundary {
            out.push(&text[start..*byte_idx]);
            start = byte_idx + c.len_utf8();
        }
    }
    out.push(&text[start..]);
    out
}

fn is_checkable(sentence: &str) -> bool {
    let lower = sentence.to_lowercase();
    let has_number = sentence.chars().any(|c| c.is_ascii_digit());
    let has_attribution = [
        "según",
        "informó",
        "informo",
        "dijo",
        "afirmó",
        "afirmo",
        "segun",
        "according to",
        "reportó",
        "reporto",
        "estudio",
        "survey",
        "cifra",
        "porcentaje",
        "%",
    ]
    .iter()
    .any(|m| lower.contains(m));
    has_number || has_attribution
}

/// Titular de actualidad proveniente de RSS de medios del país.
#[derive(Debug, Clone)]
pub struct Headline {
    pub source: String,
    pub title: String,
    pub url: String,
}

/// Feeds RSS por país (ISO-3166 alpha-2, lowercase). Sin API keys — RSS
/// público. Si un feed falla se salta (best-effort). "global" o país
/// desconocido → feeds internacionales.
fn feeds_for(country: Option<&str>) -> &'static [(&'static str, &'static str)] {
    match country.unwrap_or("global") {
        "uy" => &[
            (
                "https://www.montevideo.com.uy/anxml.aspx?59",
                "Montevideo Portal UY",
            ),
            ("https://ladiaria.com.uy/feeds/articulos/", "La Diaria UY"),
            ("https://www.enperspectiva.net/feed/", "En Perspectiva UY"),
        ],
        "ar" => &[
            ("https://tn.com.ar/feed/", "TN AR"),
            ("https://chequeado.com/feed/", "Chequeado AR"),
            (
                "https://www.lanacion.com.ar/arc/outboundfeeds/rss/?outputType=xml",
                "La Nación AR",
            ),
            ("https://www.cronista.com/feed/", "Crónica AR"),
        ],
        "br" => &[
            ("https://g1.globo.com/rss/g1/", "G1 BR"),
            ("https://www.brasildefato.com.br/feed/", "Brasil de Fato BR"),
            ("https://www1.folha.uol.com.br/feed/", "Folha BR"),
        ],
        "us" => &[
            ("https://feeds.bbci.co.uk/news/world/rss.xml", "BBC World"),
            (
                "https://rss.nytimes.com/services/xml/rss/nyt/World.xml",
                "NYT World",
            ),
            ("https://www.theguardian.com/world/rss", "The Guardian"),
        ],
        "cn" => &[
            ("https://www.scmp.com/rss/91/feed", "SCMP"),
            (
                "http://www.xinhuanet.com/english/rss/worldrss.xml",
                "Xinhua",
            ),
        ],
        "ru" => &[
            ("https://tass.com/rss/v2.xml", "TASS"),
            ("https://meduza.io/rss/all", "Meduza"),
        ],
        "de" => &[
            ("https://rss.dw.com/rdf/rss-en-all", "Deutsche Welle"),
            ("https://www.tagesschau.de/xml/rss2/", "Tagesschau"),
        ],
        "ch" => &[
            ("https://www.nzz.ch/startseite.rss", "NZZ"),
            ("https://www.bluewin.ch/en/news/rss", "Bluewin"),
        ],
        // --- Latinoamérica (resto) ---
        // --- México (feeds verificados en vivo 2026-11) ---
        "mx" => &[
            ("https://www.excelsior.com.mx/rss", "Excélsior MX"),
            (
                "https://www.eluniversal.com.mx/arc/outboundfeeds/rss/?outputType=xml",
                "El Universal MX",
            ),
            ("https://expansion.mx/rss", "Expansión MX"),
            (
                "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml",
                "BBC Latin America",
            ),
        ],
        "gt" | "hn" | "sv" | "ni" | "cr" | "pa" | "cu" | "do" | "ht" | "jm" | "tt" | "bz" => &[
            (
                "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml",
                "BBC Latin America",
            ),
            (
                "https://www.theguardian.com/world/americas/rss",
                "The Guardian Americas",
            ),
        ],
        // --- Chile ---
        "cl" => &[
            ("https://www.ciperchile.cl/feed/", "Ciper CL"),
            (
                "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml",
                "BBC Latin America",
            ),
            (
                "https://www.theguardian.com/world/americas/rss",
                "The Guardian Americas",
            ),
        ],
        // --- Colombia ---
        "co" => &[
            ("https://www.lasillavacia.com/feed/", "La Silla Vacía CO"),
            ("https://www.elespectador.com/feed/", "El Espectador CO"),
            (
                "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml",
                "BBC Latin America",
            ),
            (
                "https://www.theguardian.com/world/americas/rss",
                "The Guardian Americas",
            ),
        ],
        // --- Perú ---
        "pe" => &[
            ("https://rpp.pe/rss", "RPP PE"),
            ("https://www.andina.pe/agencia/rss", "Andina PE"),
            (
                "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml",
                "BBC Latin America",
            ),
            (
                "https://www.theguardian.com/world/americas/rss",
                "The Guardian Americas",
            ),
        ],
        "py" | "bo" | "ec" | "ve" | "sr" | "gy" => &[
            (
                "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml",
                "BBC Latin America",
            ),
            (
                "https://www.theguardian.com/world/americas/rss",
                "The Guardian Americas",
            ),
        ],
        // --- Norteamérica ---
        "ca" => &[
            (
                "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml",
                "BBC US & Canada",
            ),
            (
                "https://www.theguardian.com/world/americas/rss",
                "The Guardian Americas",
            ),
        ],
        // --- Europa ---
        "gb" | "uk" | "fr" | "it" | "es" | "pt" | "nl" | "be" | "at" | "se" | "no" | "dk"
        | "fi" | "pl" | "cz" | "ie" | "gr" | "hu" | "ro" | "bg" | "hr" | "sk" | "si" | "lt"
        | "lv" | "ee" | "lu" | "mt" | "cy" | "is" | "li" | "ua" | "by" | "md" | "al" | "rs"
        | "ba" | "mk" | "me" => &[
            (
                "https://feeds.bbci.co.uk/news/world/europe/rss.xml",
                "BBC Europe",
            ),
            (
                "https://www.theguardian.com/world/europe/rss",
                "The Guardian Europe",
            ),
        ],
        // --- Asia ---
        "jp" | "kr" | "kp" | "in" | "id" | "my" | "sg" | "th" | "vn" | "ph" | "pk" | "bd"
        | "lk" | "kz" | "uz" | "am" | "az" | "mn" | "np" | "mv" | "kh" | "la" | "mm" => &[
            (
                "https://feeds.bbci.co.uk/news/world/asia/rss.xml",
                "BBC Asia",
            ),
            (
                "https://www.theguardian.com/world/asia/rss",
                "The Guardian Asia",
            ),
        ],
        // --- Oriente Medio ---
        "sa" | "ae" | "qa" | "kw" | "bh" | "om" | "jo" | "il" | "lb" | "iq" | "ir" | "af"
        | "tr" => &[(
            "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml",
            "BBC Middle East",
        )],
        // --- África ---
        "za" | "ng" | "ke" | "eg" | "et" | "ma" | "dz" | "tn" | "ao" | "mz" | "ci" | "sn"
        | "gh" | "tz" | "ug" | "rw" | "zw" | "zm" | "bw" | "na" => &[(
            "https://feeds.bbci.co.uk/news/world/africa/rss.xml",
            "BBC Africa",
        )],
        // --- Oceanía ---
        "au" | "nz" | "pg" | "fj" => &[
            (
                "https://feeds.bbci.co.uk/news/world/asia/rss.xml",
                "BBC Asia-Pacific",
            ),
            (
                "https://www.theguardian.com/world/australasia/rss",
                "The Guardian Australasia",
            ),
        ],
        _ => &[
            ("https://feeds.bbci.co.uk/news/world/rss.xml", "BBC World"),
            ("https://www.theguardian.com/world/rss", "The Guardian"),
            (
                "https://www.reuters.com/arc/outboundfeeds/rss/?outputType=xml",
                "Reuters",
            ),
        ],
    }
}

/// Descarga los titulares RSS del país indicado (o globales). Best-effort:
/// feeds caídos/404 se saltan. Devuelve hasta ~60 titulares.
pub async fn fetch_headlines(country: Option<&str>) -> Vec<Headline> {
    let http = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .user_agent("byebut-factcheck/0.1 (research)")
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    let mut out = Vec::new();
    for (url, source) in feeds_for(country) {
        let Ok(resp) = http.get(*url).send().await else {
            continue;
        };
        if !resp.status().is_success() {
            continue;
        }
        let Ok(xml) = resp.text().await else {
            continue;
        };
        for h in parse_rss_items(&xml, source).into_iter().take(20) {
            out.push(h);
            if out.len() >= 60 {
                return out;
            }
        }
    }
    out
}

/// Parser RSS mínimo: extrae <item> con <title> y <link>. Sin dependencia
/// XML — mismo patrón que `quick_xml_parse` de web_research. Maneja
/// CDATA y entities básicas.
fn parse_rss_items(xml: &str, source: &str) -> Vec<Headline> {
    let mut items = Vec::new();
    for block in xml.split("<item>").skip(1) {
        let block = block.split("</item>").next().unwrap_or(block);
        let title = extract_xml_tag(block, "title")
            .map(|t| clean_xml_text(&t))
            .unwrap_or_default();
        let link = extract_xml_tag(block, "link")
            .map(|t| clean_xml_text(&t))
            .unwrap_or_default();
        if title.len() > 10 {
            items.push(Headline {
                source: source.to_string(),
                title,
                url: link,
            });
        }
    }
    items
}

fn extract_xml_tag(block: &str, tag: &str) -> Option<String> {
    let open = format!("<{}>", tag);
    let close = format!("</{}>", tag);
    let start = block.find(&open)? + open.len();
    let end = block[start..].find(&close)? + start;
    let text = block[start..end].trim();
    if text.is_empty() {
        None
    } else {
        Some(text.to_string())
    }
}

fn clean_xml_text(s: &str) -> String {
    s.trim_start_matches("<![CDATA[")
        .trim_end_matches("]]>")
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .trim()
        .to_string()
}

// ---------------------------------------------------------------------------
// Estadísticas oficiales — World Bank Indicators API
// ---------------------------------------------------------------------------
//
// Ground truth determinista y soberano para claims numéricos de macro:
// inflación, desempleo, crecimiento del PBI. API pública sin key.
// Cobertura: todos los países ISO (UY, AR, BR, US, CN, RU, DE, CH).
// OJO: los datos tienen ~1 año de lag — el veredicto lo declara en notes.

struct StatSpec {
    code: &'static str,
    label: &'static str,
    unit: &'static str,
    keywords: &'static [&'static str],
}

const STAT_SPECS: &[StatSpec] = &[
    StatSpec {
        code: "FP.CPI.TOTL.ZG",
        label: "inflación IPC anual",
        unit: "%",
        keywords: &["inflacion", "inflation", "ipc", "precios al consumidor"],
    },
    StatSpec {
        code: "SL.UEM.TOTL.ZS",
        label: "tasa de desempleo",
        unit: "%",
        keywords: &["desempleo", "unemployment", "paro", "jobless", "cesantia"],
    },
    StatSpec {
        code: "NY.GDP.MKTP.KD.ZG",
        label: "crecimiento del PBI",
        unit: "% anual",
        keywords: &[
            "pbi",
            "gdp",
            "producto interno bruto",
            "crecimiento economico",
        ],
    },
    StatSpec {
        code: "SP.POP.GROW",
        label: "crecimiento poblacional",
        unit: "% anual",
        keywords: &["poblacion", "population", "habitantes", "demografia"],
    },
    StatSpec {
        code: "NY.GDP.PCAP.CD",
        label: "PBI per cápita",
        unit: "USD",
        keywords: &[
            "pbi per capita",
            "pib per capita",
            "renta per capita",
            "ingreso per capita",
            "gdp per capita",
        ],
    },
    StatSpec {
        code: "BN.CAB.XOKA.GD.ZS",
        label: "cuenta corriente",
        unit: "% del PBI",
        keywords: &[
            "cuenta corriente",
            "balance comercial",
            "deficit comercial",
            "superavit comercial",
            "current account",
        ],
    },
    StatSpec {
        code: "NE.TRD.GNFS.ZS",
        label: "comercio exterior",
        unit: "% del PBI",
        keywords: &[
            "comercio exterior",
            "exportaciones",
            "importaciones",
            "exports",
            "imports",
            "trade",
        ],
    },
    StatSpec {
        code: "SL.EMP.TOTL.SP.ZS",
        label: "empleo como % de la población",
        unit: "%",
        keywords: &["empleo", "employment", "tasa de empleo"],
    },
    StatSpec {
        code: "SP.DYN.LE00.IN",
        label: "esperanza de vida al nacer",
        unit: "años",
        keywords: &[
            "esperanza de vida",
            "life expectancy",
            "mortalidad",
            "longevidad",
        ],
    },
];

fn iso3(country: &str) -> Option<&'static str> {
    Some(match country {
        // Latinoamérica
        "uy" => "URY",
        "ar" => "ARG",
        "br" => "BRA",
        "cl" => "CHL",
        "mx" => "MEX",
        "co" => "COL",
        "pe" => "PER",
        "py" => "PRY",
        "bo" => "BOL",
        "ec" => "ECU",
        "ve" => "VEN",
        "cr" => "CRI",
        "pa" => "PAN",
        "do" => "DOM",
        "gt" => "GTM",
        "hn" => "HND",
        "sv" => "SLV",
        "ni" => "NIC",
        "cu" => "CUB",
        "ht" => "HTI",
        "jm" => "JAM",
        "tt" => "TTO",
        "bz" => "BLZ",
        "gy" => "GUY",
        "sr" => "SUR",
        "gf" => "GUF",
        // Norteamérica
        "us" => "USA",
        "ca" => "CAN",
        // Europa
        "gb" | "uk" => "GBR",
        "fr" => "FRA",
        "de" => "DEU",
        "it" => "ITA",
        "es" => "ESP",
        "pt" => "PRT",
        "nl" => "NLD",
        "be" => "BEL",
        "at" => "AUT",
        "se" => "SWE",
        "no" => "NOR",
        "dk" => "DNK",
        "fi" => "FIN",
        "pl" => "POL",
        "cz" => "CZE",
        "ie" => "IRL",
        "gr" => "GRC",
        "hu" => "HUN",
        "ro" => "ROU",
        "bg" => "BGR",
        "hr" => "HRV",
        "sk" => "SVK",
        "si" => "SVN",
        "lt" => "LTU",
        "lv" => "LVA",
        "ee" => "EST",
        "lu" => "LUX",
        "mt" => "MLT",
        "cy" => "CYP",
        "is" => "ISL",
        "li" => "LIE",
        "ch" => "CHE",
        "ua" => "UKR",
        "tr" => "TUR",
        "ru" => "RUS",
        "al" => "ALB",
        "rs" => "SRB",
        "ba" => "BIH",
        "mk" => "MKD",
        "me" => "MNE",
        "md" => "MDA",
        "by" => "BLR",
        "ge" => "GEO",
        // Asia
        "cn" => "CHN",
        "jp" => "JPN",
        "kr" => "KOR",
        "kp" => "PRK",
        "in" => "IND",
        "id" => "IDN",
        "my" => "MYS",
        "sg" => "SGP",
        "th" => "THA",
        "vn" => "VNM",
        "ph" => "PHL",
        "pk" => "PAK",
        "bd" => "BGD",
        "lk" => "LKA",
        "kz" => "KAZ",
        "uz" => "UZB",
        "am" => "ARM",
        "az" => "AZE",
        "sa" => "SAU",
        "ae" => "ARE",
        "qa" => "QAT",
        "kw" => "KWT",
        "bh" => "BHR",
        "om" => "OMN",
        "jo" => "JOR",
        "il" => "ISR",
        "lb" => "LBN",
        "iq" => "IRQ",
        "ir" => "IRN",
        "af" => "AFG",
        "mm" => "MMR",
        "kh" => "KHM",
        "la" => "LAO",
        "mn" => "MNG",
        "np" => "NPL",
        "mv" => "MDV",
        // África
        "za" => "ZAF",
        "ng" => "NGA",
        "ke" => "KEN",
        "eg" => "EGY",
        "et" => "ETH",
        "ma" => "MAR",
        "dz" => "DZA",
        "tn" => "TUN",
        "ao" => "AGO",
        "mz" => "MOZ",
        "ci" => "CIV",
        "sn" => "SEN",
        "gh" => "GHA",
        "tz" => "TZA",
        "ug" => "UGA",
        "rw" => "RWA",
        "zw" => "ZWE",
        "zm" => "ZMB",
        "bw" => "BWA",
        "na" => "NAM",
        // Oceanía
        "au" => "AUS",
        "nz" => "NZL",
        "pg" => "PNG",
        "fj" => "FJI",
        "global" | "world" => "WLD",
        _ => return None,
    })
}

struct StatAssessment {
    verdict: ClaimVerdict,
    confidence: f64,
    evidence: Vec<FactCheckEvidence>,
    notes: Vec<String>,
}

/// Detecta si el claim habla de un indicador oficial y extrae el valor
/// numérico y el año mencionados (si hay).
fn detect_stat_claim(claim: &str) -> Option<(&'static StatSpec, Option<f64>, Option<u32>)> {
    let folded = fold_accents(&claim.to_lowercase());
    let spec = STAT_SPECS
        .iter()
        .find(|s| s.keywords.iter().any(|k| folded.contains(k)))?;

    let value = extract_first_number(&folded);
    let year = extract_year(&folded);
    Some((spec, value, year))
}

fn extract_first_number(s: &str) -> Option<f64> {
    let mut num = String::new();
    let mut seen_dot = false;
    let mut started = false;
    for c in s.chars() {
        if c.is_ascii_digit() {
            num.push(c);
            started = true;
        } else if c == '.' && started && !seen_dot {
            num.push(c);
            seen_dot = true;
        } else if started {
            break;
        }
    }
    num.parse::<f64>().ok().filter(|v| v.is_finite())
}

/// Todos los números de un texto. Acepta '.' y ',' como separador decimal;
/// ignora secuencias que parsean a valores no finitos.
fn extract_numbers(s: &str) -> Vec<f64> {
    let mut out = Vec::new();
    let bytes = s.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i].is_ascii_digit() {
            let start = i;
            let mut seen_sep = false;
            while i < bytes.len()
                && (bytes[i].is_ascii_digit() || bytes[i] == b'.' || bytes[i] == b',')
            {
                if bytes[i] == b'.' || bytes[i] == b',' {
                    if seen_sep {
                        break;
                    }
                    seen_sep = true;
                }
                i += 1;
            }
            let tok = s[start..i].replace(',', ".");
            if let Ok(v) = tok.parse::<f64>() {
                if v.is_finite() && v.abs() < 1e12 {
                    out.push(v);
                }
            }
        } else {
            i += 1;
        }
    }
    out
}

/// Números seguidos de '%' (o "por ciento"/"percent") en los próximos
/// caracteres — para corroboración de claims porcentuales.
fn pct_numbers(s: &str) -> Vec<f64> {
    let lower = s.to_lowercase();
    let b = lower.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < b.len() {
        if b[i].is_ascii_digit() {
            let start = i;
            let mut seen_sep = false;
            while i < b.len() && (b[i].is_ascii_digit() || b[i] == b'.' || b[i] == b',') {
                if b[i] == b'.' || b[i] == b',' {
                    if seen_sep {
                        break;
                    }
                    seen_sep = true;
                }
                i += 1;
            }
            // lookahead: '%' o "por ciento"/"percent" en los próximos ~14 chars
            // (char-safe: los acentos son multi-byte y el slice por bytes panicéa)
            let tail: String = lower[i..].chars().take(14).collect();
            let is_pct = tail.trim_start().starts_with('%')
                || tail.contains("por ciento")
                || tail.contains("percent");
            if is_pct {
                if let Ok(v) = lower[start..i].replace(',', ".").parse::<f64>() {
                    if v.is_finite() {
                        out.push(v);
                    }
                }
            }
        } else {
            i += 1;
        }
    }
    out
}

/// Valor numérico principal del claim: primer número que no sea un año
/// (2000-2030). "fue 25% en 2026" → 25; "En 2026 ... 4.9%" → 4.9.
fn claim_numeric_value(claim: &str) -> Option<f64> {
    extract_numbers(&fold_accents(&claim.to_lowercase()))
        .into_iter()
        .find(|v| !(2000.0..=2030.0).contains(v) && *v != 0.0)
}

fn extract_year(s: &str) -> Option<u32> {
    // años 2000-2030: primer grupo de 4 dígitos en rango
    let bytes = s.as_bytes();
    for i in 0..bytes.len().saturating_sub(3) {
        if bytes[i..i + 4].iter().all(|b| b.is_ascii_digit()) {
            if let Ok(y) = s[i..i + 4].parse::<u32>() {
                if (2000..=2030).contains(&y) {
                    return Some(y);
                }
            }
        }
    }
    None
}

// ---------------------------------------------------------------------------
// Estadísticas nacionales frescas (mensuales/trimestrales, sin API key).
// Se consultan ANTES que World Bank para eliminar el lag de ~1 año.
// Cobertura verificada en vivo 2026-11: UY (INE vía datosUruguay),
// AR (BCRA v4), BR (BCB SGS), US (FRED/BLS), DE (Eurostat).
// Resto cae a World Bank.
// ---------------------------------------------------------------------------

struct NationalSeries {
    points: Vec<(String, f64)>, // (período "YYYY-MM", valor) ascendente
    source: &'static str,
    url: String,
    label: &'static str,
    unit: &'static str,
}

fn stat_http() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .user_agent("byebut-factcheck/0.1 (+https://byebut.local)")
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
}

/// Banco Central do Brasil — SGS API pública sin key.
/// 13522 = IPCA acumulado en 12 meses (%); 433 = IPCA mensual (%).
async fn bcb_sgs(series_id: &str, since: &str) -> Vec<(String, f64)> {
    let url = format!(
        "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{}/dados?formato=json&dataInicial={}",
        series_id, since
    );
    let Ok(resp) = stat_http().get(&url).send().await else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return Vec::new();
    }
    let Ok(rows) = resp.json::<Vec<serde_json::Value>>().await else {
        return Vec::new();
    };
    rows.iter()
        .filter_map(|r| {
            // data: "dd/mm/yyyy" → "yyyy-mm"
            let d = r.get("data")?.as_str()?;
            let v: Vec<&str> = d.split('/').collect();
            if v.len() != 3 {
                return None;
            }
            let period = format!("{}-{}", v[2], v[1]);
            let value = r.get("valor")?.as_str()?.parse::<f64>().ok()?;
            Some((period, value))
        })
        .collect()
}

/// FRED (Federal Reserve) — fredgraph.csv público sin key.
/// Devuelve (fecha "yyyy-mm", valor); salta observaciones ".".
async fn fred_csv(series_id: &str, since: &str) -> Vec<(String, f64)> {
    let url = format!(
        "https://fred.stlouisfed.org/graph/fredgraph.csv?id={}&cosd={}",
        series_id, since
    );
    let Ok(resp) = stat_http().get(&url).send().await else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return Vec::new();
    }
    let Ok(text) = resp.text().await else {
        return Vec::new();
    };
    text.lines()
        .skip(1)
        .filter_map(|line| {
            let mut it = line.split(',');
            let date = it.next()?;
            let val = it.next()?.trim();
            if val == "." || val.is_empty() {
                return None;
            }
            let value = val.parse::<f64>().ok()?;
            let period = date.get(..7)?.to_string(); // "yyyy-mm-dd" → "yyyy-mm"
            Some((period, value))
        })
        .collect()
}

/// Eurostat bulk API — HICP (inflación armonizada) sin key.
/// prc_hicp_manr = tasa de variación anual, frecuencia mensual.
/// Devuelve (período "yyyy-mm", valor) ascendente.
async fn eurostat_hicp(geo: &str) -> Vec<(String, f64)> {
    let url = format!(
        "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_manr?freq=M&geo={}&coicop=CP00&unit=RCH_A&format=JSON",
        geo
    );
    let Ok(resp) = stat_http().get(&url).send().await else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return Vec::new();
    }
    let Ok(json) = resp.json::<serde_json::Value>().await else {
        return Vec::new();
    };
    // time.category.index = {"2025-09": 0, "2025-10": 1, ...}; value = {"0": v, ...}
    let Some(index) = json
        .pointer("/dimension/time/category/index")
        .and_then(|v| v.as_object())
    else {
        return Vec::new();
    };
    let Some(values) = json.get("value").and_then(|v| v.as_object()) else {
        return Vec::new();
    };
    // index: label → posición; values: posición → valor
    let mut pos_to_label: Vec<(&str, usize)> = index
        .iter()
        .filter_map(|(label, pos)| pos.as_u64().map(|p| (label.as_str(), p as usize)))
        .collect();
    pos_to_label.sort_by_key(|(_, pos)| *pos);
    pos_to_label
        .iter()
        .filter_map(|(label, pos)| {
            let value = values.get(pos.to_string().as_str())?.as_f64()?;
            Some((label.to_string(), value))
        })
        .collect()
}

/// datosUruguay.com — API pública gratuita (CC-BY-4.0) que normaliza
/// fuentes oficiales uruguayas: INE (IPC, mercado laboral) y BCU (PIB).
/// Sin key; rate limit 300 req/hora. Respuesta: {"data":[{date,series,value}]}.
async fn datosuruguay_series(endpoint: &str, series_name: &str) -> Vec<(String, f64)> {
    let url = format!("https://datosuruguay.com/api/v1/{}?limit=500", endpoint);
    let Ok(resp) = stat_http().get(&url).send().await else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return Vec::new();
    }
    let Ok(json) = resp.json::<serde_json::Value>().await else {
        return Vec::new();
    };
    let Some(rows) = json.get("data").and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    let mut points: Vec<(String, f64)> = rows
        .iter()
        .filter(|r| r.get("series").and_then(|s| s.as_str()) == Some(series_name))
        .filter_map(|r| {
            let date = r.get("date")?.as_str()?;
            let period = date.get(..7)?.to_string();
            let value = r.get("value")?.as_f64()?;
            Some((period, value))
        })
        .collect();
    points.sort_by(|a, b| a.0.cmp(&b.0));
    points
}

/// BCRA — API de Estadísticas v4, lectura pública sin token.
/// idVariable 28 = inflación interanual (%) mensual; 27 = inflación mensual.
/// Respuesta: {"results":[{"detalle":[{"fecha":"2026-10-31","valor":33.1}]}]}
async fn bcra_series(id_variable: u32) -> Vec<(String, f64)> {
    let url = format!(
        "https://api.bcra.gob.ar/estadisticas/v4.0/Monetarias/{}?limit=500",
        id_variable
    );
    let Ok(resp) = stat_http().get(&url).send().await else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return Vec::new();
    }
    let Ok(json) = resp.json::<serde_json::Value>().await else {
        return Vec::new();
    };
    let Some(rows) = json
        .pointer("/results/0/detalle")
        .and_then(|v| v.as_array())
    else {
        return Vec::new();
    };
    let mut points: Vec<(String, f64)> = rows
        .iter()
        .filter_map(|r| {
            let fecha = r.get("fecha")?.as_str()?;
            let period = fecha.get(..7)?.to_string();
            let value = r.get("valor")?.as_f64()?;
            Some((period, value))
        })
        .collect();
    points.sort_by(|a, b| a.0.cmp(&b.0));
    points
}

/// Banxico SIE API — México. Requiere token gratuito (header `Bmx-Token`),
/// se obtiene en https://www.banxico.org.mx/SieAPIRest/service/v1/token
/// (registro en el portal Banxico). Leer de env `BYEBUT_MX_BANXICO_TOKEN`;
/// si no está seteada devuelve vacío → cae a World Bank.
/// Serie por defecto `SP01` = INPC (índice nacional de precios al
/// consumidor, base 2ª quincena jul-2018=100); override con
/// `BYEBUT_MX_BANXICO_SERIES`. El INPC es un índice → el caller lo
/// convierte a variación interanual (mismo patrón que CPI-U de FRED).
/// Endpoint verificado en vivo 2026-11: responde JSON de error
/// {"error":{"mensaje":"Token inválido"...}} sin token (HTTP 400);
/// formato de éxito documentado: {"bmx":{"series":[{"idSerie":"SP01",
///   "titulo":"...","datos":[{"fecha":"01/11/2025","dato":"133.4"}]}]}}.
async fn banxico_sie_series(series_id: &str) -> Vec<(String, f64)> {
    let Ok(token) = std::env::var("BYEBUT_MX_BANXICO_TOKEN") else {
        return Vec::new();
    };
    if token.trim().is_empty() {
        return Vec::new();
    }
    let url = format!(
        "https://www.banxico.org.mx/SieAPIRest/service/v1/series/{}/datos/2024-01-01/2027-12-31",
        series_id
    );
    let Ok(resp) = stat_http()
        .get(&url)
        .header("Bmx-Token", token.trim())
        .send()
        .await
    else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return Vec::new();
    }
    let Ok(json) = resp.json::<serde_json::Value>().await else {
        return Vec::new();
    };
    let Some(rows) = json
        .pointer("/bmx/series/0/datos")
        .and_then(|v| v.as_array())
    else {
        return Vec::new();
    };
    let mut points: Vec<(String, f64)> = rows
        .iter()
        .filter_map(|r| {
            // fecha: "dd/mm/yyyy" → "yyyy-mm"
            let fecha = r.get("fecha")?.as_str()?;
            let v: Vec<&str> = fecha.split('/').collect();
            if v.len() != 3 {
                return None;
            }
            let period = format!("{}-{}", v[2], v[1]);
            let value = r.get("dato")?.as_str()?.parse::<f64>().ok()?;
            Some((period, value))
        })
        .collect();
    points.sort_by(|a, b| a.0.cmp(&b.0));
    points
}

/// Banco Central de Chile — API Siete REST. Requiere user+passwd gratuitos
/// (registro en https://si3.bcentral.cl → "API de datos"). Leer de env
/// `BYEBUT_CL_APIUSER` y `BYEBUT_CL_APIPASS`; sin ellas devuelve vacío.
/// Serie default `G073.IPC.V12.2023.M` = IPC variación anual (12 meses,
/// base 2023) — documentada por la ayuda oficial del API y verificada por
/// el paquete econchile; override con `BYEBUT_CL_SERIES`.
/// Endpoint verificado en vivo 2026-11 (sin credenciales devuelve error):
/// https://si3.bcentral.cl/SieteRestWS/SieteRestWS.ashx?token=...&function=GetSeries&timeseries=...
/// Formato de respuesta documentado: {"Codigo":0,"Descripcion":"Success",
///   "Series":{"descripEsp":"...","seriesId":"...",
///     "Obs":[{"indexDateCode":..,"period":"2025-01","periodName":"..",
///             "year":2025,"statusCode":"OK","value":"3.4"}]}}
async fn bcentral_chile_series(series_id: &str) -> Vec<(String, f64)> {
    let Ok(user) = std::env::var("BYEBUT_CL_APIUSER") else {
        return Vec::new();
    };
    let Ok(pass) = std::env::var("BYEBUT_CL_APIPASS") else {
        return Vec::new();
    };
    if user.trim().is_empty() || pass.trim().is_empty() {
        return Vec::new();
    }
    let url = format!(
        "https://si3.bcentral.cl/SieteRestWS/SieteRestWS.ashx?user={}&passwd={}&function=GetSeries&timeseries={}&firstdate=2024-01-01&lastdate=2027-12-31&format=json",
        urlencoding_minimal(user.trim()),
        urlencoding_minimal(pass.trim()),
        series_id
    );
    let Ok(resp) = stat_http().get(&url).send().await else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return Vec::new();
    }
    let Ok(json) = resp.json::<serde_json::Value>().await else {
        return Vec::new();
    };
    // Aceptar tanto la forma nueva (token → Series.Obs) como la legada
    // (user/passwd → Series.Obs). El código de éxito es Codigo==0.
    if json.get("Codigo").and_then(|c| c.as_i64()) != Some(0) {
        return Vec::new();
    }
    let Some(obs) = json.pointer("/Series/Obs").and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    let mut points: Vec<(String, f64)> = obs
        .iter()
        .filter_map(|r| {
            let period = r.get("period")?.as_str()?.get(..7)?.to_string();
            // value puede venir como string o número
            let value = match r.get("value")? {
                serde_json::Value::String(s) => s.parse::<f64>().ok()?,
                serde_json::Value::Number(n) => n.as_f64()?,
                _ => return None,
            };
            Some((period, value))
        })
        .collect();
    points.sort_by(|a, b| a.0.cmp(&b.0));
    points
}

/// Escape mínimo para query params (user/pass del BCentral pueden tener
/// @ . + etc.). Solo porcent-encodea lo estrictamente necesario.
fn urlencoding_minimal(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for &b in s.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

/// Serie oficial nacional fresca para el spec detectado, si existe cobertura.
/// Devuelve None cuando el país/indicador no tiene fuente nacional cableada
/// (cae al fallback World Bank).
async fn national_series(country: Option<&str>, spec: &StatSpec) -> Option<NationalSeries> {
    let cc = country?;
    let is_inflation = spec.code == "FP.CPI.TOTL.ZG";
    let is_unemployment = spec.code == "SL.UEM.TOTL.ZS";
    let is_employment = spec.code == "SL.EMP.TOTL.SP.ZS";

    // Uruguay — INE vía datosUruguay (IPC anual 12m, mercado laboral mensual)
    if cc == "uy" && is_inflation {
        let points = datosuruguay_series("inflation", "annual_12m_total_country").await;
        if points.is_empty() {
            return None;
        }
        return Some(NationalSeries {
            points,
            source: "INE Uruguay (vía datosUruguay)",
            url: "https://datosuruguay.com/api/v1/inflation".into(),
            label: "inflación IPC acumulada 12 meses",
            unit: "% interanual",
        });
    }
    if cc == "uy" && is_unemployment {
        let points = datosuruguay_series("labor-statistics", "unemployment_rate").await;
        if points.is_empty() {
            return None;
        }
        return Some(NationalSeries {
            points,
            source: "INE Uruguay (vía datosUruguay)",
            url: "https://datosuruguay.com/api/v1/labor-statistics".into(),
            label: "tasa de desempleo",
            unit: "%",
        });
    }
    if cc == "uy" && is_employment {
        let points = datosuruguay_series("labor-statistics", "employment_rate").await;
        if points.is_empty() {
            return None;
        }
        return Some(NationalSeries {
            points,
            source: "INE Uruguay (vía datosUruguay)",
            url: "https://datosuruguay.com/api/v1/labor-statistics".into(),
            label: "tasa de empleo",
            unit: "%",
        });
    }

    // Argentina — BCRA Estadísticas v4 (inflación interanual mensual)
    if cc == "ar" && is_inflation {
        let points = bcra_series(28).await;
        if points.is_empty() {
            return None;
        }
        return Some(NationalSeries {
            points,
            source: "BCRA Estadísticas v4",
            url: "https://www.bcra.gob.ar/bcrayvos/estadisticas-inflacion.html".into(),
            label: "inflación interanual (BCRA)",
            unit: "% interanual",
        });
    }

    if cc == "br" && is_inflation {
        let points = bcb_sgs("13522", "01/01/2024").await; // IPCA 12 meses
        if points.is_empty() {
            return None;
        }
        return Some(NationalSeries {
            points,
            source: "BCB SGS (Banco Central do Brasil)",
            url: "https://www.bcb.gov.br/estabilidadefinanceira/historicocoinflacao".into(),
            label: "inflación IPCA acumulada 12 meses",
            unit: "% interanual",
        });
    }

    if cc == "us" && is_inflation {
        // CPI-U es índice → convertir a variación interanual (12 meses)
        let raw = fred_csv("CPIAUCSL", "2024-01-01").await;
        let mut points: Vec<(String, f64)> = Vec::new();
        for i in 12..raw.len() {
            let (p0, v0) = &raw[i - 12];
            let (p1, v1) = &raw[i];
            if *v0 > 0.0 {
                points.push((p1.clone(), (v1 / v0 - 1.0) * 100.0));
            }
            let _ = p0;
        }
        if points.is_empty() {
            return None;
        }
        return Some(NationalSeries {
            points,
            source: "FRED / BLS (Vía Federal Reserve)",
            url: "https://fred.stlouisfed.org/series/CPIAUCSL".into(),
            label: "inflación IPC interanual (CPI-U)",
            unit: "% interanual",
        });
    }

    if cc == "us" && is_unemployment {
        let points = fred_csv("UNRATE", "2024-01-01").await;
        if points.is_empty() {
            return None;
        }
        return Some(NationalSeries {
            points,
            source: "FRED / BLS (Vía Federal Reserve)",
            url: "https://fred.stlouisfed.org/series/UNRATE".into(),
            label: "tasa de desempleo (U-3)",
            unit: "%",
        });
    }

    // México — Banxico SIE API (token gratuito, env BYEBUT_MX_BANXICO_TOKEN).
    // SP01 = INPC índice → se convierte a variación interanual como CPI-U.
    // Sin token configurado → None → cae a World Bank.
    if cc == "mx" && is_inflation {
        let series_id =
            std::env::var("BYEBUT_MX_BANXICO_SERIES").unwrap_or_else(|_| "SP01".to_string());
        let raw = banxico_sie_series(series_id.trim()).await;
        let mut points: Vec<(String, f64)> = Vec::new();
        for i in 12..raw.len() {
            let (_, v0) = &raw[i - 12];
            let (p1, v1) = &raw[i];
            if *v0 > 0.0 {
                points.push((p1.clone(), (v1 / v0 - 1.0) * 100.0));
            }
        }
        if points.is_empty() {
            return None;
        }
        return Some(NationalSeries {
            points,
            source: "Banxico SIE (Banco de México)",
            url: "https://www.banxico.org.mx/SieInternet/consultarDirectorioInternetAction.do?accion=consultarCuadro&idCuadro=CF110&locale=es".to_string(),
            label: "inflación INPC interanual (Banxico)",
            unit: "% interanual",
        });
    }

    // Chile — Banco Central de Chile API Siete (user+pass gratuitos,
    // env BYEBUT_CL_APIUSER/BYEBUT_CL_APIPASS). G073.IPC.V12.2023.M ya
    // devuelve la variación anual directamente. Sin credenciales → World Bank.
    if cc == "cl" && is_inflation {
        let series_id =
            std::env::var("BYEBUT_CL_SERIES").unwrap_or_else(|_| "G073.IPC.V12.2023.M".to_string());
        let points = bcentral_chile_series(series_id.trim()).await;
        if points.is_empty() {
            return None;
        }
        return Some(NationalSeries {
            points,
            source: "Banco Central de Chile (API Siete)",
            url:
                "https://si3.bcentral.cl/estadisticas/Principal1/Web_Services/documentacion_en.html"
                    .into(),
            label: "inflación IPC variación anual (BCCh)",
            unit: "% interanual",
        });
    }

    // Colombia (DANE) y Perú (BCRP/INEI): sin fuente fresca por API
    // pública verificada al 2026-11 — datos.gov.co solo tiene IPC de Cali
    // 1954-2016; apps.dane.gov.co/dane.gov.co/banrep.gov.co/bcrp.gob.pe
    // están geo-bloqueados o detrás de anti-bot (Incapsula/hCaptcha).
    // Ambos quedan en fallback World Bank.

    // Unión Europea + EEE + UK/TR — Eurostat HICP mensual sin key.
    // Geo codes Eurostat = ISO2, salvo Greece (EL) y UK.
    if is_inflation {
        if let Some(geo) = eurostat_geo(cc) {
            let points = eurostat_hicp(geo).await;
            if !points.is_empty() {
                return Some(NationalSeries {
                    points,
                    source: "Eurostat (HICP)",
                    url: "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_manr".into(),
                    label: "inflación HICP interanual",
                    unit: "% interanual",
                });
            }
        }
    }

    None
}

/// Código geo de Eurostat para países con HICP publicado (UE-27 + EEE
/// Islandia/Liechtenstein/Noruega + UK y Turquía). None → sin cobertura.
fn eurostat_geo(country: &str) -> Option<&'static str> {
    Some(match country {
        "at" => "AT",
        "be" => "BE",
        "bg" => "BG",
        "hr" => "HR",
        "cy" => "CY",
        "cz" => "CZ",
        "dk" => "DK",
        "ee" => "EE",
        "fi" => "FI",
        "fr" => "FR",
        "de" => "DE",
        "gr" => "EL",
        "hu" => "HU",
        "ie" => "IE",
        "it" => "IT",
        "lv" => "LV",
        "lt" => "LT",
        "lu" => "LU",
        "mt" => "MT",
        "nl" => "NL",
        "pl" => "PL",
        "pt" => "PT",
        "ro" => "RO",
        "sk" => "SK",
        "si" => "SI",
        "es" => "ES",
        "se" => "SE",
        "is" => "IS",
        "li" => "LI",
        "no" => "NO",
        "gb" | "uk" => "UK",
        "tr" => "TR",
        _ => return None,
    })
}

fn period_year(period: &str) -> Option<u32> {
    // "2025-12" o "2025-12-01" → 2025; "12/2025" ya normalizado a "2025-12"
    period.get(..4)?.parse().ok()
}

/// Evalúa un claim numérico contra una serie nacional fresca (mensual).
/// Misma lógica de tolerancia que World Bank pero con datos del mes en curso.
async fn national_stat_assess(
    country: Option<&str>,
    spec: &StatSpec,
    claim_value: f64,
    claim_year: Option<u32>,
) -> Option<StatAssessment> {
    let ns = national_series(country, spec).await?;
    if ns.points.is_empty() {
        return None;
    }

    // Punto más reciente del año del claim; si no hay, el último disponible.
    let (period, official) = match claim_year {
        Some(y) => ns
            .points
            .iter()
            .rev()
            .find(|(p, _)| period_year(p) == Some(y))
            .or_else(|| ns.points.last())
            .cloned()?,
        None => ns.points.last()?.clone(),
    };
    let point_year = period_year(&period)?;

    let diff = (claim_value - official).abs();
    let tolerance = (official.abs() * 0.15).max(1.0);
    let same_period_year = claim_year.map(|y| y == point_year).unwrap_or(true);

    let (verdict, confidence) = if diff <= tolerance {
        if same_period_year {
            (ClaimVerdict::Supported, 0.8)
        } else {
            (ClaimVerdict::PartiallySupported, 0.6)
        }
    } else if same_period_year {
        (ClaimVerdict::Contradicted, 0.65)
    } else {
        // Año sin observación comparable → que decida World Bank (anual).
        return None;
    };

    Some(StatAssessment {
        verdict,
        confidence,
        evidence: vec![FactCheckEvidence {
            source: ns.source.to_string(),
            url: ns.url.clone(),
            snippet: format!("{} — {}: {:.1}{}", ns.label, period, official, ns.unit),
        }],
        notes: vec![format!(
            "{} oficial {} = {:.1}{} (claim: {:.1}{}, dif {:.1}) — dato nacional fresco",
            ns.label, period, official, ns.unit, claim_value, spec.unit, diff
        )],
    })
}

/// Consulta World Bank para el indicador en el país. Devuelve las últimas
/// observaciones (año, valor) ordenadas de más reciente a más antigua.
async fn worldbank_series(iso3_code: &str, indicator: &str) -> Vec<(u32, f64)> {
    let url = format!(
        "https://api.worldbank.org/v2/country/{}/indicator/{}?format=json&per_page=8",
        iso3_code, indicator
    );
    let http = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .user_agent("byebut-factcheck/0.1")
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let Ok(resp) = http.get(&url).send().await else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return Vec::new();
    }
    let Ok(json) = resp.json::<serde_json::Value>().await else {
        return Vec::new();
    };
    // Respuesta WB: [ {meta}, [ {countryiso3code, date, value, indicator:{id,value}}, ... ] ]
    let Some(rows) = json.get(1).and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    rows.iter()
        .filter_map(|r| {
            let year: u32 = r.get("date")?.as_str()?.parse().ok()?;
            let value = r.get("value")?.as_f64()?;
            Some((year, value))
        })
        .collect()
}

/// Detecta el país mencionado en el claim (es/en). Si el claim no nombra
/// país, el caller usa el `country` del request como scope.
fn detect_claim_country(claim: &str) -> Option<&'static str> {
    let folded = fold_accents(&claim.to_lowercase());
    // NOTA: `folded` ya normalizó tildes — las claves van sin acentos.
    const MAP: &[(&str, &str)] = &[
        // LatAm
        ("argentina", "ar"),
        ("brasil", "br"),
        ("brazil", "br"),
        ("uruguay", "uy"),
        ("chile", "cl"),
        ("mexico", "mx"),
        ("colombia", "co"),
        ("peru", "pe"),
        ("paraguay", "py"),
        ("bolivia", "bo"),
        ("ecuador", "ec"),
        ("venezuela", "ve"),
        ("costa rica", "cr"),
        ("panama", "pa"),
        ("republica dominicana", "do"),
        ("dominicana", "do"),
        ("guatemala", "gt"),
        ("honduras", "hn"),
        ("el salvador", "sv"),
        ("nicaragua", "ni"),
        ("cuba", "cu"),
        ("haiti", "ht"),
        ("jamaica", "jm"),
        ("trinidad", "tt"),
        ("belize", "bz"),
        ("guyana", "gy"),
        ("suriname", "sr"),
        // Norteamérica
        ("estados unidos", "us"),
        ("united states", "us"),
        ("eeuu", "us"),
        ("usa", "us"),
        ("u.s.", "us"),
        ("canada", "ca"),
        // Europa
        ("reino unido", "gb"),
        ("united kingdom", "gb"),
        ("uk", "gb"),
        ("inglaterra", "gb"),
        ("britain", "gb"),
        ("britanico", "gb"),
        ("francia", "fr"),
        ("france", "fr"),
        ("alemania", "de"),
        ("germany", "de"),
        ("italia", "it"),
        ("italy", "it"),
        ("espana", "es"),
        ("spain", "es"),
        ("portugal", "pt"),
        ("paises bajos", "nl"),
        ("holanda", "nl"),
        ("netherlands", "nl"),
        ("belgica", "be"),
        ("belgium", "be"),
        ("austria", "at"),
        ("suecia", "se"),
        ("sweden", "se"),
        ("noruega", "no"),
        ("norway", "no"),
        ("dinamarca", "dk"),
        ("denmark", "dk"),
        ("finlandia", "fi"),
        ("finland", "fi"),
        ("polonia", "pl"),
        ("poland", "pl"),
        ("republica checa", "cz"),
        ("chequia", "cz"),
        ("czech", "cz"),
        ("irlanda", "ie"),
        ("ireland", "ie"),
        ("grecia", "gr"),
        ("greece", "gr"),
        ("hungria", "hu"),
        ("hungary", "hu"),
        ("rumania", "ro"),
        ("romania", "ro"),
        ("bulgaria", "bg"),
        ("croacia", "hr"),
        ("croatia", "hr"),
        ("eslovaquia", "sk"),
        ("slovakia", "sk"),
        ("eslovenia", "si"),
        ("slovenia", "si"),
        ("lituania", "lt"),
        ("lithuania", "lt"),
        ("letonia", "lv"),
        ("latvia", "lv"),
        ("estonia", "ee"),
        ("luxemburgo", "lu"),
        ("luxembourg", "lu"),
        ("malta", "mt"),
        ("chipre", "cy"),
        ("cyprus", "cy"),
        ("islandia", "is"),
        ("iceland", "is"),
        ("suiza", "ch"),
        ("switzerland", "ch"),
        ("suisse", "ch"),
        ("ucrania", "ua"),
        ("ukraine", "ua"),
        ("turquia", "tr"),
        ("turkey", "tr"),
        ("turkiye", "tr"),
        ("rusia", "ru"),
        ("russia", "ru"),
        ("albania", "al"),
        ("serbia", "rs"),
        ("bosnia", "ba"),
        ("macedonia", "mk"),
        ("montenegro", "me"),
        ("moldavia", "md"),
        ("georgia", "ge"),
        // Asia
        ("china", "cn"),
        ("japon", "jp"),
        ("japan", "jp"),
        ("corea del sur", "kr"),
        ("south korea", "kr"),
        ("corea", "kr"),
        ("corea del norte", "kp"),
        ("north korea", "kp"),
        ("india", "in"),
        ("hindustan", "in"),
        ("indonesia", "id"),
        ("malasia", "my"),
        ("malaysia", "my"),
        ("singapur", "sg"),
        ("singapore", "sg"),
        ("tailandia", "th"),
        ("thailand", "th"),
        ("vietnam", "vn"),
        ("filipinas", "ph"),
        ("philippines", "ph"),
        ("pakistan", "pk"),
        ("bangladesh", "bd"),
        ("sri lanka", "lk"),
        ("kazajistan", "kz"),
        ("kazakhstan", "kz"),
        ("uzbekistan", "uz"),
        ("armenia", "am"),
        ("azerbaiyan", "az"),
        ("arabia saudita", "sa"),
        ("saudi arabia", "sa"),
        ("saudi", "sa"),
        ("emiratos arabes", "ae"),
        ("uae", "ae"),
        ("emirates", "ae"),
        ("qatar", "qa"),
        ("kuwait", "kw"),
        ("barein", "bh"),
        ("bahrain", "bh"),
        ("omam", "om"),
        ("oman", "om"),
        ("jordania", "jo"),
        ("jordan", "jo"),
        ("israel", "il"),
        ("libano", "lb"),
        ("lebanon", "lb"),
        ("irak", "iq"),
        ("iraq", "iq"),
        ("iran", "ir"),
        ("afganistan", "af"),
        ("afghanistan", "af"),
        ("myanmar", "mm"),
        ("camboya", "kh"),
        ("cambodia", "kh"),
        ("laos", "la"),
        ("mongolia", "mn"),
        ("nepal", "np"),
        ("maldivas", "mv"),
        ("maldives", "mv"),
        // África
        ("sudafrica", "za"),
        ("south africa", "za"),
        ("nigeria", "ng"),
        ("kenia", "ke"),
        ("kenya", "ke"),
        ("egipto", "eg"),
        ("egypt", "eg"),
        ("etiopia", "et"),
        ("ethiopia", "et"),
        ("marruecos", "ma"),
        ("morocco", "ma"),
        ("argelia", "dz"),
        ("algeria", "dz"),
        ("tunisia", "tn"),
        ("angola", "ao"),
        ("mozambique", "mz"),
        ("costa de marfil", "ci"),
        ("ivory coast", "ci"),
        ("senegal", "sn"),
        ("ghana", "gh"),
        ("tanzania", "tz"),
        ("uganda", "ug"),
        ("ruanda", "rw"),
        ("rwanda", "rw"),
        ("zimbabue", "zw"),
        ("zimbabwe", "zw"),
        ("zambia", "zm"),
        ("botswana", "bw"),
        ("namibia", "na"),
        // Oceanía
        ("australia", "au"),
        ("nueva zelanda", "nz"),
        ("new zealand", "nz"),
        ("papua nueva guinea", "pg"),
        ("fiyi", "fj"),
        ("fiji", "fj"),
    ];
    MAP.iter()
        .find(|(name, _)| folded.contains(name))
        .map(|(_, code)| *code)
}

/// Evalúa un claim numérico contra la serie oficial. Devuelve Some solo
/// cuando hay evidencia oficial relevante — si no hay métrica detectada,
/// número en el claim o datos, devuelve None y sigue el pipeline web.
async fn stat_assess(country: Option<&str>, claim: &str) -> Option<StatAssessment> {
    let (spec, claim_value, claim_year) = detect_stat_claim(claim)?;
    let claim_value = claim_value?;

    // Primero fuente nacional fresca (mensual, sin lag); si no hay cobertura
    // o el año no es comparable, cae a World Bank (anual, ~1 año de lag).
    if let Some(na) = national_stat_assess(country, spec, claim_value, claim_year).await {
        return Some(na);
    }

    let iso = iso3(country.unwrap_or("global"))?;
    let series = worldbank_series(iso, spec.code).await;
    if series.is_empty() {
        return None;
    }

    // Observación oficial más cercana al año del claim (o la más reciente).
    let (year, official) = match claim_year {
        Some(y) => series
            .iter()
            .min_by_key(|(sy, _)| (*sy as i64 - y as i64).abs())
            .copied()
            .unwrap_or(*series.first()?),
        None => *series.first()?,
    };

    let diff = (claim_value - official).abs();
    let tolerance = (official.abs() * 0.15).max(1.0);
    let same_year = claim_year.map(|y| y == year).unwrap_or(true);
    let year_note = if year < 2025 {
        format!(
            " (dato oficial más reciente: {}, lag habitual ~1 año)",
            year
        )
    } else {
        String::new()
    };

    let (verdict, confidence) = if diff <= tolerance {
        if same_year {
            (ClaimVerdict::Supported, 0.75)
        } else {
            // Coincide con el último dato oficial pero de otro año —
            // no se puede confirmar el año exacto del claim.
            (ClaimVerdict::PartiallySupported, 0.6)
        }
    } else if same_year {
        // Mismo año y número claramente distinto → el dato es incorrecto.
        (ClaimVerdict::Contradicted, 0.6)
    } else {
        // Año distinto y valor distinto: el claim puede referirse a otro
        // período — no decisivo, sigue el pipeline web.
        return None;
    };

    Some(StatAssessment {
        verdict,
        confidence,
        evidence: vec![FactCheckEvidence {
            source: "World Bank Indicators".to_string(),
            url: format!(
                "https://data.worldbank.org/indicator/{}?locations={}",
                spec.code, iso
            ),
            snippet: format!("{} {}: {:.1}{}", spec.label, year, official, spec.unit),
        }],
        notes: vec![format!(
            "{} de {} = {:.1}{}{} (claim: {:.1}{}, dif {:.1})",
            spec.label, year, official, spec.unit, year_note, claim_value, spec.unit, diff
        )],
    })
}

// ---------------------------------------------------------------------------
// Capa LLM local — veredicto semántico sobre la evidencia recolectada
// ---------------------------------------------------------------------------

const FACTCHECK_SYSTEM: &str = "Sos un verificador de hechos senior. Evaluás UN claim contra la evidencia provista (titulares, fuentes, estadísticas oficiales). Reglas:\n- Nunca declares supported/contradicted sin que la evidencia lo respalde directamente.\n- Si la evidencia solo menciona el tema sin confirmar el dato, el veredicto es insufficient_evidence.\n- Respondé EXACTAMENTE en una línea: VERDICT: <supported|partially_supported|contradicted|insufficient_evidence> | CONFIDENCE: <0.0-1.0> | REASON: <máx 25 palabras>";

/// Segunda pasada opcional con Ollama local: el LLM lee claim + evidencia
/// y emite veredicto semántico. Best-effort: si Ollama no responde, se
/// conserva el veredicto determinista.
async fn llm_verdict(check: &mut ClaimCheck) {
    if check.fact_check_reviews.is_empty() && check.evidence.is_empty() {
        return; // sin evidencia no hay nada que el LLM pueda verificar
    }
    let config = crate::prediction_modules::interpretation::OllamaConfig {
        max_tokens: 120,
        timeout_secs: 180,
        ..Default::default()
    };

    let mut prompt = format!("CLAIM: {}\n\nEVIDENCIA:\n", check.claim);
    for e in check.evidence.iter().take(8) {
        prompt.push_str(&format!("- [{}] {}\n", e.source, e.snippet));
    }
    for n in check.notes.iter() {
        prompt.push_str(&format!("- nota: {}\n", n));
    }

    let Ok(out) = crate::prediction_modules::interpretation::ollama_generate(
        &config,
        FACTCHECK_SYSTEM,
        &prompt,
    )
    .await
    else {
        check
            .notes
            .push("LLM no disponible — veredicto determinista".to_string());
        return;
    };

    if let Some(parsed) = parse_llm_verdict(&out) {
        check.verdict = parsed.0;
        check.confidence = parsed.1;
        check.notes.push(format!("veredicto LLM: {}", parsed.2));
    }
}

fn parse_llm_verdict(out: &str) -> Option<(ClaimVerdict, f64, String)> {
    let verdict = [
        "contradicted",
        "partially_supported",
        "insufficient_evidence",
        "supported",
    ]
    .iter()
    .find(|v| out.to_lowercase().contains(&format!("verdict: {}", v)))
    .copied()?;
    let verdict = match verdict {
        "contradicted" => ClaimVerdict::Contradicted,
        "partially_supported" => ClaimVerdict::PartiallySupported,
        "supported" => ClaimVerdict::Supported,
        _ => ClaimVerdict::InsufficientEvidence,
    };
    // Parseo case-insensitive: el LLM puede responder VERDICT/Confidence
    // en mayúsculas. lowercase() preserva longitud en ASCII; los reason
    // se extraen del string original por índice.
    let lower = out.to_lowercase();
    let confidence = lower
        .find("confidence:")
        .and_then(|i| {
            out[i + "confidence:".len()..]
                .split('|')
                .next()
                .and_then(|s| s.trim().parse::<f64>().ok())
        })
        .unwrap_or(0.5)
        .clamp(0.0, 0.9);
    let reason = lower
        .find("reason:")
        .map(|i| {
            out[i + "reason:".len()..]
                .trim()
                .chars()
                .take(200)
                .collect()
        })
        .unwrap_or_default();
    Some((verdict, confidence, reason))
}

/// Verifica una lista de claims. Cada claim se contrasta contra Fact Check
/// Tools (si hay API key), estadísticas oficiales (World Bank), las 7
/// fuentes de WebResearchClient y los titulares RSS del país.
/// `llm_mode` activa la segunda pasada semántica con Ollama local.
pub async fn verify_claims(
    claims: &[String],
    country: Option<&str>,
    llm_mode: bool,
) -> Vec<ClaimCheck> {
    let fct_key = std::env::var("BYEBUT_FACTCHECK_API_KEY")
        .ok()
        .filter(|k| !k.is_empty());
    let research = WebResearchClient::new();
    let headlines = fetch_headlines(country).await;
    let mut results = Vec::with_capacity(claims.len());

    for claim in claims {
        let reviews = match fct_key.as_deref() {
            Some(key) => fact_check_tools_search(key, claim).await,
            None => Vec::new(),
        };
        let sources = research.research(claim).await;
        let mut check = score_claim(claim, reviews, &sources, &headlines);

        // Estadísticas oficiales: veredicto determinista si el claim es
        // numérico y habla de un indicador oficial. El país se resuelve
        // por claim ("Argentina...", "Brazil...") con fallback al del request.
        if check.fact_check_reviews.is_empty() {
            let claim_country = detect_claim_country(claim).or(country);
            if let Some(sa) = stat_assess(claim_country, claim).await {
                check.verdict = sa.verdict;
                check.confidence = sa.confidence;
                check.evidence.splice(0..0, sa.evidence);
                check.notes.extend(sa.notes);
            }
        }

        if llm_mode {
            llm_verdict(&mut check).await;
        }
        results.push(check);
    }
    results
}

fn score_claim(
    claim: &str,
    reviews: Vec<FactCheckReview>,
    sources: &[DataSource],
    headlines: &[Headline],
) -> ClaimCheck {
    let mut notes = Vec::new();
    let mut evidence: Vec<FactCheckEvidence> = sources
        .iter()
        .take(MAX_EVIDENCE_PER_CLAIM)
        .map(|s| FactCheckEvidence {
            source: s.name.clone(),
            url: s.url.clone(),
            snippet: s.data_points.first().cloned().unwrap_or_default(),
        })
        .collect();

    // 1) Prioridad: reviews de Fact Check Tools (ClaimReview de terceros).
    if !reviews.is_empty() {
        let (verdict, confidence) = aggregate_ratings(&reviews);
        notes.push(format!(
            "{} fact-check review(s) de terceros encontrados",
            reviews.len()
        ));
        return ClaimCheck {
            claim: claim.to_string(),
            verdict,
            confidence,
            evidence,
            fact_check_reviews: reviews,
            notes,
        };
    }

    // 2) Corroboración por solapamiento de keywords con las fuentes web.
    // Keywords y haystacks se normalizan sin diacríticos: "inflacion"
    // tiene que matchear "inflación" en titulares y snippets.
    let keywords = claim_keywords(claim);
    let keys: Vec<String> = keywords.iter().map(|k| fold_accents(k)).collect();
    let mut matched_sources = 0usize;
    let mut total_overlap = 0.0f64;
    for s in sources {
        let haystack = fold_accents(&s.data_points.join(" ").to_lowercase());
        if haystack.is_empty() {
            continue;
        }
        let hits = keys
            .iter()
            .filter(|k| haystack.contains(k.as_str()))
            .count();
        if hits > 0 {
            matched_sources += 1;
            total_overlap += hits as f64 / keys.len().max(1) as f64;
        }
    }

    // Titulares RSS del país: corroboración de actualidad (tiempo real).
    let matched_headlines: Vec<&Headline> = if keys.is_empty() {
        Vec::new()
    } else {
        headlines
            .iter()
            .filter(|h| {
                let t = fold_accents(&h.title.to_lowercase());
                keys.iter().filter(|k| t.contains(k.as_str())).count() >= 2
            })
            .take(4)
            .collect()
    };
    for h in &matched_headlines {
        if evidence.len() >= MAX_EVIDENCE_PER_CLAIM {
            break;
        }
        evidence.push(FactCheckEvidence {
            source: format!("RSS: {}", h.source),
            url: h.url.clone(),
            snippet: h.title.clone(),
        });
    }

    // Gate numérico: si el claim trae un dato, la corroboración web por
    // keywords no alcanza — el número tiene que aparecer (dentro de
    // tolerancia) EN LA MISMA fuente/titular que menciona el tema.
    // Pool global era muy laxo: un "30%" de inflación en cualquier snippet
    // "corroboraba" un desempleo falso del 25%.
    let numeric_gate = match claim_numeric_value(claim) {
        Some(v) => {
            // Si el claim es porcentaje, el número corroborante tiene que
            // ser porcentaje también — un "desempleo 25 a 29 años" no
            // puede respaldar "desempleo 25%".
            let claim_pct = {
                let f = fold_accents(&claim.to_lowercase());
                f.contains('%') || f.contains("por ciento") || f.contains("percent")
            };
            let near = |text: &str| {
                let nums = if claim_pct {
                    pct_numbers(text)
                } else {
                    extract_numbers(&fold_accents(&text.to_lowercase()))
                };
                nums.iter()
                    .any(|n| (n - v).abs() <= 0.75f64.max(0.15 * v.abs()))
            };
            // Número + keyword tienen que coexistir en el MISMO data_point:
            // una fuente que lista "desempleo 7%, inflación 30%" no puede
            // "corroborar" un claim de desempleo 25% con el 30% ajeno.
            let src_hit = sources.iter().any(|s| {
                s.data_points.iter().any(|dp| {
                    let dpf = fold_accents(&dp.to_lowercase());
                    keys.iter().any(|k| dpf.contains(k.as_str())) && near(dp)
                })
            });
            let head_hit = matched_headlines.iter().any(|h| {
                let t = fold_accents(&h.title.to_lowercase());
                keys.iter().filter(|k| t.contains(k.as_str())).count() >= 2 && near(&h.title)
            });
            src_hit || head_hit
        }
        None => true,
    };

    let (verdict, confidence) = if keywords.is_empty() {
        (ClaimVerdict::InsufficientEvidence, 0.0)
    } else if !numeric_gate {
        notes.push(
            "Claim numérico: las fuentes mencionan el tema pero no confirman el dato".to_string(),
        );
        (ClaimVerdict::InsufficientEvidence, 0.3)
    } else if matched_sources >= 2 && total_overlap / matched_sources as f64 >= 0.34 {
        notes.push(format!(
            "{} fuentes corroboran parcialmente el claim",
            matched_sources
        ));
        (
            ClaimVerdict::PartiallySupported,
            0.4 + 0.1 * matched_sources.min(4) as f64,
        )
    } else if matched_headlines.len() >= 2 {
        notes.push(format!(
            "{} titulares de actualidad mencionan el tema",
            matched_headlines.len()
        ));
        (
            ClaimVerdict::PartiallySupported,
            0.35 + 0.05 * matched_headlines.len().min(4) as f64,
        )
    } else if matched_headlines.len() == 1 && matched_sources >= 1 {
        notes.push("1 titular de actualidad + fuentes web mencionan el tema".to_string());
        (ClaimVerdict::PartiallySupported, 0.4)
    } else if matched_sources == 1 || matched_headlines.len() == 1 {
        notes.push("Solo 1 fuente menciona el tema — corroboración insuficiente".to_string());
        (ClaimVerdict::InsufficientEvidence, 0.25)
    } else {
        notes.push("Sin evidencia web relevante encontrada".to_string());
        (ClaimVerdict::InsufficientEvidence, 0.0)
    };

    ClaimCheck {
        claim: claim.to_string(),
        verdict,
        confidence: confidence.min(0.85),
        evidence,
        fact_check_reviews: Vec::new(),
        notes,
    }
}

/// Normaliza diacríticos para matching: "inflación"→"inflacion",
/// "niño"→"nino". Mantiene ñ→n (colisión aceptable para corroboración).
fn fold_accents(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            'á' | 'à' | 'ä' | 'â' | 'ã' => 'a',
            'é' | 'è' | 'ë' | 'ê' => 'e',
            'í' | 'ì' | 'ï' | 'î' => 'i',
            'ó' | 'ò' | 'ö' | 'ô' | 'õ' => 'o',
            'ú' | 'ù' | 'ü' | 'û' => 'u',
            'ç' => 'c',
            'ñ' => 'n',
            _ => c,
        })
        .collect()
}

fn claim_keywords(claim: &str) -> Vec<String> {
    // Reusa la normalización del web_research vía la misma heurística:
    // palabras >2 chars sin stopwords es+en, máx 8.
    super::web_research::keyword_query_pub(claim)
        .split_whitespace()
        .map(str::to_lowercase)
        .filter(|w| w.len() > 2)
        .collect()
}

enum Bucket {
    Supports,
    Partial,
    Contradicts,
}

/// Agrega los textualRating de ClaimReview a un veredicto único.
/// Conservador: si hay desacuerdo entre reviews, baja a PartiallySupported.
fn aggregate_ratings(reviews: &[FactCheckReview]) -> (ClaimVerdict, f64) {
    let mut supported = 0usize;
    let mut contradicted = 0usize;
    let mut partial = 0usize;
    let mut max_conf = 0.0f64;

    for r in reviews {
        let rating = r.textual_rating.to_lowercase();
        // Ratings llegan en el idioma del publisher (es/en). Clasificamos
        // en tres baldes: contradice / parcial / soporta.
        let bucket = if rating.contains("pants on fire")
            || rating.contains("false")
            || rating.contains("falso")
            || rating.contains("incorrecto")
        {
            Bucket::Contradicts
        } else if rating.contains("misleading")
            || rating.contains("mixture")
            || rating.contains("cherry")
            || rating.contains("exagerat")
            || rating.contains("engañoso")
            || rating.contains("engañoso")
            || rating.contains("mixto")
        {
            Bucket::Partial
        } else if rating.contains("mostly true")
            || rating.contains("correct")
            || rating.contains("verdadero")
            || rating.contains("cierto")
            || rating.contains("true")
        {
            Bucket::Supports
        } else {
            continue;
        };
        let conf = match bucket {
            Bucket::Contradicts if rating.contains("pants on fire") => 0.9,
            Bucket::Contradicts => 0.8,
            Bucket::Partial => 0.55,
            Bucket::Supports => 0.75,
        };
        max_conf = max_conf.max(conf);
        match bucket {
            Bucket::Contradicts => contradicted += 1,
            Bucket::Partial => partial += 1,
            Bucket::Supports => supported += 1,
        }
    }

    let total = supported + contradicted + partial;
    if total == 0 {
        return (ClaimVerdict::InsufficientEvidence, 0.0);
    }
    if contradicted > 0 && supported == 0 && partial == 0 {
        (ClaimVerdict::Contradicted, max_conf)
    } else if contradicted > 0 || partial > 0 {
        if supported == 0 {
            (ClaimVerdict::Contradicted, max_conf * 0.8)
        } else {
            (ClaimVerdict::PartiallySupported, 0.5)
        }
    } else {
        (ClaimVerdict::Supported, max_conf)
    }
}

#[derive(Debug, Deserialize)]
struct FctResponse {
    #[serde(default)]
    claims: Vec<FctClaim>,
}

#[derive(Debug, Deserialize)]
struct FctClaim {
    #[serde(default)]
    claim_review: Vec<FctReview>,
}

#[derive(Debug, Deserialize)]
struct FctReview {
    #[serde(default)]
    textual_rating: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    url: String,
    #[serde(default)]
    publisher: FctPublisher,
}

#[derive(Debug, Default, Deserialize)]
struct FctPublisher {
    #[serde(default)]
    name: String,
}

/// Consulta Google Fact Check Tools API. Devuelve Vec vacío ante cualquier
/// fallo (sin key, sin matches, timeout, error HTTP) — nunca bloquea el
/// pipeline de corroboración web.
async fn fact_check_tools_search(api_key: &str, claim: &str) -> Vec<FactCheckReview> {
    let http = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    let url = format!(
        "{}?query={}&key={}&languageCode=es",
        FCT_ENDPOINT,
        super::web_research::urlencoding_pub(&claim_keywords(claim).join(" ")),
        api_key
    );

    let resp = match http.get(&url).send().await {
        Ok(r) if r.status().is_success() => r,
        _ => return Vec::new(),
    };
    let body: FctResponse = match resp.json().await {
        Ok(b) => b,
        Err(_) => return Vec::new(),
    };

    body.claims
        .iter()
        .flat_map(|c| c.claim_review.iter())
        .take(4)
        .map(|r| FactCheckReview {
            publisher: if r.publisher.name.is_empty() {
                "unknown".to_string()
            } else {
                r.publisher.name.clone()
            },
            title: r.title.clone(),
            url: r.url.clone(),
            textual_rating: r.textual_rating.clone(),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extract_claims_finds_numeric_claims() {
        let text = "La inflación fue del 8% en 2024. El presidente dio un discurso emotivo. \
                    Según el INDEC, el desempleo llegó a 12.3% en marzo.";
        let claims = extract_claims(text, 0);
        assert_eq!(claims.len(), 2);
        assert!(claims[0].contains("8%"));
        assert!(claims[1].contains("12.3%"));
    }

    #[test]
    fn split_keeps_decimals_but_breaks_after_year() {
        let claims = extract_claims(
            "La inflacion fue 8.3% en 2024. El desempleo llego a 12.1% en marzo.",
            0,
        );
        assert_eq!(claims.len(), 2);
        assert!(claims[0].contains("8.3%"));
        assert!(claims[0].ends_with("2024"));
        assert!(claims[1].contains("12.1%"));
    }

    #[test]
    fn extract_claims_ignores_opinions() {
        let text = "Me parece que el equipo jugó muy bien hoy. Qué lindo día hace.";
        assert!(extract_claims(text, 0).is_empty());
    }

    #[test]
    fn rating_aggregation_marks_contradicted() {
        let reviews = vec![FactCheckReview {
            publisher: "Chequeado".into(),
            title: "t".into(),
            url: "u".into(),
            textual_rating: "Falso".into(),
        }];
        let (v, _) = aggregate_ratings(&reviews);
        assert_eq!(v, ClaimVerdict::Contradicted);
    }

    #[test]
    fn detect_stat_claim_finds_inflation() {
        let (spec, val, year) = detect_stat_claim("La inflación interanual fue 9.8% en 2025")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(spec.code, "FP.CPI.TOTL.ZG");
        assert_eq!(val, Some(9.8));
        assert_eq!(year, Some(2025));
    }

    #[test]
    fn detect_stat_claim_ignores_non_stat() {
        assert!(detect_stat_claim("Jorge Drexler ganó tres premios").is_none());
    }

    #[test]
    fn parse_llm_verdict_reads_format() {
        let (v, c, _) = parse_llm_verdict(
            "VERDICT: contradicted | CONFIDENCE: 0.8 | REASON: el dato no coincide",
        )
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(v, ClaimVerdict::Contradicted);
        assert!((c - 0.8).abs() < 1e-9);
    }

    #[test]
    fn rating_aggregation_disagreement_is_partial() {
        let reviews = vec![
            FactCheckReview {
                publisher: "A".into(),
                title: "t".into(),
                url: "u".into(),
                textual_rating: "Verdadero".into(),
            },
            FactCheckReview {
                publisher: "B".into(),
                title: "t".into(),
                url: "u".into(),
                textual_rating: "Engañoso".into(),
            },
        ];
        let (v, _) = aggregate_ratings(&reviews);
        assert_eq!(v, ClaimVerdict::PartiallySupported);
    }
}
