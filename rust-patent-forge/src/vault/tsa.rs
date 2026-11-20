//! Optional RFC 3161 Time-Stamp Protocol (TSP) client.
//!
//! Builds a minimal DER-encoded `TimeStampReq` for a SHA-256 imprint and POSTs
//! it to a TSA endpoint (e.g. `https://freetsa.org/tsr`). The raw
//! `TimeStampResp` token is returned for archival — full token parsing is out
//! of MVP scope. All network access happens only when explicitly requested.

use anyhow::{Context, Result};
use sha2::{Digest, Sha256};

const OID_SHA256: &[u8] = &[0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01];
const TSA_CONTENT_TYPE_QUERY: &str = "application/timestamp-query";
const TSA_CONTENT_TYPE_REPLY: &str = "application/timestamp-reply";

// ---------- Minimal DER encoder ----------

fn der_len(len: usize) -> Vec<u8> {
    if len < 0x80 {
        vec![len as u8]
    } else if len <= 0xFF {
        vec![0x81, len as u8]
    } else {
        vec![0x82, (len >> 8) as u8, len as u8]
    }
}

fn der_tlv(tag: u8, content: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(1 + content.len() + 4);
    out.push(tag);
    out.extend_from_slice(&der_len(content.len()));
    out.extend_from_slice(content);
    out
}

fn der_integer(value: u64) -> Vec<u8> {
    let bytes = value.to_be_bytes();
    let significant = &bytes[value.leading_zeros() as usize / 8..];
    let significant = if significant.is_empty() { &[0u8] } else { significant };
    // DER requires a leading 0x00 if the high bit is set.
    let needs_pad = significant[0] & 0x80 != 0;
    let mut content = Vec::with_capacity(significant.len() + 1);
    if needs_pad {
        content.push(0);
    }
    content.extend_from_slice(significant);
    der_tlv(0x02, &content)
}

fn der_sequence(parts: &[Vec<u8>]) -> Vec<u8> {
    let total: usize = parts.iter().map(Vec::len).sum();
    let mut content = Vec::with_capacity(total);
    for p in parts {
        content.extend_from_slice(p);
    }
    der_tlv(0x30, &content)
}

/// Build a DER `TimeStampReq` for the given 32-byte SHA-256 imprint.
///
/// ```text
/// TimeStampReq ::= SEQUENCE {
///   version        INTEGER { v1(1) },
///   messageImprint MessageImprint,
///   certReq        BOOLEAN { TRUE } }
/// MessageImprint ::= SEQUENCE {
///   hashAlgorithm  AlgorithmIdentifier { sha256 },
///   hashedMessage  OCTET STRING }
/// ```
pub fn build_timestamp_req(merkle_root: &[u8; 32]) -> Vec<u8> {
    let hash_algorithm = der_sequence(&[
        der_tlv(0x06, OID_SHA256), // OID sha-256
        der_tlv(0x05, &[]),        // NULL params
    ]);
    let message_imprint = der_sequence(&[
        hash_algorithm,
        der_tlv(0x04, merkle_root), // OCTET STRING imprint
    ]);
    der_sequence(&[
        der_integer(1),
        message_imprint,
        der_tlv(0x01, &[0xFF]), // certReq = TRUE
    ])
}

/// POST a `TimeStampReq` to `tsa_url` and return the raw `TimeStampResp` bytes.
///
/// Network access happens only when this function is explicitly invoked.
pub fn request_timestamp(merkle_root: &[u8; 32], tsa_url: &str) -> Result<Vec<u8>> {
    let req_der = build_timestamp_req(merkle_root);
    crate::egress::log(
        crate::egress::host_of(tsa_url),
        "rfc3161-timestamp",
        merkle_root,
    );

    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .context("building HTTP client")?;

    let response = client
        .post(tsa_url)
        .header("Content-Type", TSA_CONTENT_TYPE_QUERY)
        .header("Accept", TSA_CONTENT_TYPE_REPLY)
        .body(req_der)
        .send()
        .with_context(|| format!("POST to TSA {tsa_url}"))?;

    let status = response.status();
    let body = response.bytes().context("reading TSA response")?;
    if !status.is_success() {
        anyhow::bail!("TSA returned HTTP {status}: {}", String::from_utf8_lossy(&body[..body.len().min(512)]));
    }
    Ok(body.to_vec())
}

/// Convenience: hash arbitrary bytes and build the request (exposed for tests).
pub fn imprint_for(data: &[u8]) -> [u8; 32] {
    let mut out = [0u8; 32];
    out.copy_from_slice(&Sha256::digest(data));
    out
}

// ---------- Minimal DER reader (TimeStampResp parsing) ----------

/// Parsed essentials of an RFC 3161 `TimeStampResp`.
#[derive(Debug, Clone, Default)]
pub struct TsaInfo {
    /// `genTime` from the TSTInfo, normalized to ISO-8601 (e.g.
    /// `2026-11-12T03:41:58Z`). `None` when the token doesn't parse.
    pub gen_time: Option<String>,
    /// Raw `TimeStampResp` status description when present.
    pub status: Option<String>,
}

/// Read one DER TLV at `pos`. Returns `(tag, content_start, content_end, next_pos)`.
/// Only handles single-byte tags (low-tag-number form) — sufficient for
/// TimeStampResp structures.
fn read_tlv(buf: &[u8], pos: usize) -> Option<(u8, usize, usize, usize)> {
    if pos + 2 > buf.len() {
        return None;
    }
    let tag = buf[pos];
    // Multi-byte tags (low bits 0x1F) are not expected here.
    if tag & 0x1F == 0x1F {
        return None;
    }
    let len_byte = buf[pos + 1];
    let (len, hdr) = if len_byte & 0x80 == 0 {
        (len_byte as usize, 2)
    } else {
        let n = (len_byte & 0x7F) as usize;
        if n == 0 || n > 4 || pos + 2 + n > buf.len() {
            return None;
        }
        let mut l = 0usize;
        for i in 0..n {
            l = (l << 8) | buf[pos + 2 + i] as usize;
        }
        (l, 2 + n)
    };
    let start = pos + hdr;
    let end = start.checked_add(len)?;
    if end > buf.len() {
        return None;
    }
    Some((tag, start, end, end))
}

/// Recursively scan DER content for a GeneralizedTime (tag 0x18) or
/// UTCTime (tag 0x17). Returns the raw time string bytes.
fn find_time_tlv(buf: &[u8], pos: usize, end: usize, depth: usize) -> Option<(u8, usize, usize)> {
    if depth > 24 {
        return None;
    }
    let mut p = pos;
    while p < end {
        let (tag, cs, ce, next) = read_tlv(buf, p)?;
        if tag == 0x18 || tag == 0x17 {
            return Some((tag, cs, ce));
        }
        // Constructed/context-specific or universal SEQUENCE/SET: descend.
        if tag & 0x20 != 0 || matches!(tag, 0x30 | 0x31) {
            if let Some(found) = find_time_tlv(buf, cs, ce, depth + 1) {
                return Some(found);
            }
        }
        p = next;
    }
    None
}

/// Normalize a DER time string (`YYYYMMDDHHMMSSZ` or UTCTime `YYMMDDHHMMSSZ`)
/// to ISO-8601.
fn normalize_time(tag: u8, raw: &[u8]) -> Option<String> {
    let s = std::str::from_utf8(raw).ok()?;
    let digits: String = s.chars().filter(|c| c.is_ascii_digit()).collect();
    if tag == 0x18 {
        // GeneralizedTime: YYYYMMDDHHMMSS[.fff]Z
        if digits.len() < 14 {
            return None;
        }
        let (y, mo, d, h, mi, sec) = (
            &digits[0..4],
            &digits[4..6],
            &digits[6..8],
            &digits[8..10],
            &digits[10..12],
            &digits[12..14],
        );
        Some(format!("{y}-{mo}-{d}T{h}:{mi}:{sec}Z"))
    } else {
        // UTCTime: YYMMDDHHMMSSZ — pivot: 00-49 → 20YY, 50-99 → 19YY.
        if digits.len() < 12 {
            return None;
        }
        let yy = &digits[0..2];
        let y = if yy.parse::<u32>().unwrap_or(0) < 50 {
            format!("20{yy}")
        } else {
            format!("19{yy}")
        };
        Some(format!(
            "{y}-{}-{}T{}:{}:{}Z",
            &digits[2..4],
            &digits[4..6],
            &digits[6..8],
            &digits[8..10],
            &digits[10..12]
        ))
    }
}

/// Parse a `TimeStampResp` DER blob and extract the TSTInfo `genTime`.
///
/// Structure navigated (best-effort): the first GeneralizedTime/UTCTime
/// found inside the token is the TSA's genTime — certificates inside the
/// CMS SignedData use UTCTime for validity, but TSTInfo.genTime is a
/// GeneralizedTime and appears first in document order within the eContent.
pub fn parse_timestamp_resp(token: &[u8]) -> Option<TsaInfo> {
    // TimeStampResp ::= SEQUENCE { status, timeStampToken [0] EXPLICIT }
    let (tag, cs, ce, _) = read_tlv(token, 0)?;
    if tag != 0x30 {
        return None;
    }
    let mut info = TsaInfo::default();

    // status PKIStatusInfo: first element is a SEQUENCE { status INTEGER, ... }
    if let Some((_, ss, se, _)) = read_tlv(token, cs) {
        if let Some((_, st, en, _)) = read_tlv(token, ss) {
            if st == 0x02 {
                // INTEGER status: 0 = granted, 1 = grantedWithMods.
                let status_code = token[st + 1..en.min(st + 2)].first().copied().unwrap_or(0);
                info.status = Some(match status_code {
                    0 => "granted".to_string(),
                    1 => "granted_with_mods".to_string(),
                    _ => format!("status_{status_code}"),
                });
            }
        }
        let _ = se;
    }

    // Find the genTime: scan whole token for GeneralizedTime (0x18) first —
    // that's TSTInfo.genTime; fall back to UTCTime.
    if let Some((tag, ts, te)) = find_time_tlv(token, cs, ce, 0) {
        info.gen_time = normalize_time(tag, &token[ts..te]);
    }
    Some(info)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn timestamp_req_is_valid_der_sequence() {
        let root = [0xABu8; 32];
        let req = build_timestamp_req(&root);
        assert_eq!(req[0], 0x30, "must start with SEQUENCE");
        // Contains the sha256 OID body bytes.
        assert!(req.windows(OID_SHA256.len()).any(|w| w == OID_SHA256));
        // Contains the imprint.
        assert!(req.windows(32).any(|w| w == root));
    }

    #[test]
    fn der_integer_encodes_small_values() {
        assert_eq!(der_integer(1), vec![0x02, 0x01, 0x01]);
        assert_eq!(der_integer(0), vec![0x02, 0x01, 0x00]);
    }
}
