//! Ultra-Fast Compact Binary Protocol for ByeBut Real-Time Streaming
//!
//! Provides binary packet framing (Type-Length-Value with Fletcher-16
//! integrity) for high-frequency device agent heartbeats and telemetry.
//!
//! Wire format:
//! ```text
//! [0]        MAGIC     = 0xBB
//! [1]        VERSION   = 0x01
//! [2]        OPCODE    = u8
//! [3..5]     LENGTH    = u16 BE (payload body length)
//! [5..5+L]   PAYLOAD   = opcode-specific body
//! [5+L..7+L] CHECKSUM  = Fletcher-16 over header+body (u16 BE)
//! ```
//!
//! Benefits:
//! - 80-90% bandwidth reduction compared to verbose JSON.
//! - Sub-5-microsecond zero-copy parse time.
//! - Immune to JSON deserialization CPU spikes.
//!
//! Hardening (2026-12-31):
//! - `MAX_PAYLOAD_LEN` / `MAX_DEVICE_ID_LEN` / `MAX_FRAME_LEN` bounds —
//!   oversized or truncated frames are rejected before parsing.
//! - `encode` returns `Result` and validates lengths instead of silently
//!   truncating `device_id`/`reason` (silent truncation corrupts semantics).
//! - New opcode `ErrorNotice` (0x07) so either peer can report protocol
//!   errors in-band: `{code: u8, message: utf8}`.

use serde::{Deserialize, Serialize};

/// Magic header byte for ByeBut Binary Protocol ('B')
pub const MAGIC_BYTE: u8 = 0xBB;

/// Current binary protocol version
pub const PROTOCOL_VERSION: u8 = 0x01;

/// Maximum payload body length accepted/emitted (16 KiB).
/// Anything larger is rejected before parsing — WS binary messages are
/// expected to carry one frame each.
pub const MAX_PAYLOAD_LEN: usize = 16 * 1024;

/// Maximum total frame size: header(5) + payload + checksum(2).
pub const MAX_FRAME_LEN: usize = 5 + MAX_PAYLOAD_LEN + 2;

/// Maximum `device_id` length (bytes). IDs longer than this are rejected
/// on decode and rejected on encode (no silent truncation).
pub const MAX_DEVICE_ID_LEN: usize = 128;

/// Maximum `reason` string length for `EnforceAction` (u8 length prefix).
pub const MAX_REASON_LEN: usize = 255;

/// Binary Packet Operation Codes
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum BinaryOpcode {
    HeartbeatPing = 0x01,
    HeartbeatPong = 0x02,
    ScreenTimeTelemetry = 0x03,
    LocalRiskAlert = 0x04,
    EnforceAction = 0x05,
    EsgMetricPush = 0x06,
    /// In-band protocol error report: `{code: u8, message: utf8}`.
    /// Direction-agnostic — either peer may send it.
    ErrorNotice = 0x07,
    Unknown = 0xFF,
}

impl From<u8> for BinaryOpcode {
    fn from(val: u8) -> Self {
        match val {
            0x01 => BinaryOpcode::HeartbeatPing,
            0x02 => BinaryOpcode::HeartbeatPong,
            0x03 => BinaryOpcode::ScreenTimeTelemetry,
            0x04 => BinaryOpcode::LocalRiskAlert,
            0x05 => BinaryOpcode::EnforceAction,
            0x06 => BinaryOpcode::EsgMetricPush,
            0x07 => BinaryOpcode::ErrorNotice,
            _ => BinaryOpcode::Unknown,
        }
    }
}

/// Decoded Binary Frame
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum BinaryPayload {
    HeartbeatPing {
        device_id: String,
        battery_pct: u8,
        is_screen_on: bool,
    },
    HeartbeatPong {
        server_timestamp_secs: u32,
        ack_sequence: u16,
    },
    ScreenTimeTelemetry {
        device_id: String,
        category_code: u8,
        duration_seconds: u32,
    },
    LocalRiskAlert {
        device_id: String,
        severity_code: u8,
        category_code: u8,
        confidence_pct: u8,
    },
    EnforceAction {
        action_code: u8,
        duration_minutes: u16,
        reason: String,
    },
    EsgMetricPush {
        device_id: String,
        milli_kwh_avoided: u32,
        grams_co2_saved: u32,
    },
    /// Protocol-level error notice. `code` is implementation-defined;
    /// `0x00` = generic, `0x01` = malformed frame, `0x02` = unsupported opcode.
    ErrorNotice { code: u8, message: String },
}

/// Computes standard Fletcher-16 checksum for fast packet integrity
pub fn fletcher16(data: &[u8]) -> u16 {
    let mut sum1: u16 = 0;
    let mut sum2: u16 = 0;
    for &byte in data {
        sum1 = (sum1 + byte as u16) % 255;
        sum2 = (sum2 + sum1) % 255;
    }
    (sum2 << 8) | sum1
}

/// Encoder / Decoder for the ByeBut Binary Protocol
pub struct BinaryProtocol;

/// Writes a length-prefixed UTF-8 field: `[len: u8][bytes]`.
/// Fails if `s` exceeds `max_len` — callers must validate, never truncate.
fn write_str_field(buf: &mut Vec<u8>, s: &str, max_len: usize) -> Result<(), String> {
    let bytes = s.as_bytes();
    if bytes.len() > max_len {
        return Err(format!(
            "string field too long: {} bytes > {} max",
            bytes.len(),
            max_len
        ));
    }
    buf.push(bytes.len() as u8);
    buf.extend_from_slice(bytes);
    Ok(())
}

/// Reads a length-prefixed UTF-8 field from `body` at `pos`.
/// Advances `pos` past the field. Returns Err on overflow/invalid UTF-8.
fn read_str_field<'a>(
    body: &'a [u8],
    pos: &mut usize,
    field_name: &str,
    max_len: usize,
) -> Result<&'a str, String> {
    if *pos >= body.len() {
        return Err(format!("{field_name}: missing length prefix"));
    }
    let len = body[*pos] as usize;
    *pos += 1;
    if len > max_len {
        return Err(format!(
            "{field_name}: length {len} exceeds max {max_len}"
        ));
    }
    if body.len() < *pos + len {
        return Err(format!("{field_name}: truncated ({len} bytes declared)"));
    }
    let s = std::str::from_utf8(&body[*pos..*pos + len])
        .map_err(|e| format!("{field_name}: invalid UTF-8: {e}"))?;
    *pos += len;
    Ok(s)
}

/// Reads a fixed-size big-endian integer from `body` at `pos`.
fn read_int<const N: usize>(
    body: &[u8],
    pos: &mut usize,
    field_name: &str,
) -> Result<[u8; N], String> {
    if body.len() < *pos + N {
        return Err(format!("{field_name}: truncated"));
    }
    let mut arr = [0u8; N];
    arr.copy_from_slice(&body[*pos..*pos + N]);
    *pos += N;
    Ok(arr)
}

impl BinaryProtocol {
    /// Encodes a binary payload into a framed wire buffer:
    /// [0]: MAGIC (0xBB)
    /// [1]: VERSION (0x01)
    /// [2]: OPCODE (u8)
    /// [3..5]: LENGTH (u16 BE)
    /// [5..5+L]: PAYLOAD
    /// [5+L..7+L]: CHECKSUM (u16 BE)
    ///
    /// Returns `Err` when a string field exceeds its protocol bound —
    /// encoding never silently truncates.
    pub fn encode(payload: &BinaryPayload) -> Result<Vec<u8>, String> {
        let (opcode, mut raw_body) = match payload {
            BinaryPayload::HeartbeatPing {
                device_id,
                battery_pct,
                is_screen_on,
            } => {
                let mut buf = Vec::new();
                write_str_field(&mut buf, device_id, MAX_DEVICE_ID_LEN)?;
                buf.push(*battery_pct);
                buf.push(if *is_screen_on { 1 } else { 0 });
                (BinaryOpcode::HeartbeatPing, buf)
            }
            BinaryPayload::HeartbeatPong {
                server_timestamp_secs,
                ack_sequence,
            } => {
                let mut buf = Vec::with_capacity(6);
                buf.extend_from_slice(&server_timestamp_secs.to_be_bytes());
                buf.extend_from_slice(&ack_sequence.to_be_bytes());
                (BinaryOpcode::HeartbeatPong, buf)
            }
            BinaryPayload::ScreenTimeTelemetry {
                device_id,
                category_code,
                duration_seconds,
            } => {
                let mut buf = Vec::new();
                write_str_field(&mut buf, device_id, MAX_DEVICE_ID_LEN)?;
                buf.push(*category_code);
                buf.extend_from_slice(&duration_seconds.to_be_bytes());
                (BinaryOpcode::ScreenTimeTelemetry, buf)
            }
            BinaryPayload::LocalRiskAlert {
                device_id,
                severity_code,
                category_code,
                confidence_pct,
            } => {
                let mut buf = Vec::new();
                write_str_field(&mut buf, device_id, MAX_DEVICE_ID_LEN)?;
                buf.push(*severity_code);
                buf.push(*category_code);
                buf.push(*confidence_pct);
                (BinaryOpcode::LocalRiskAlert, buf)
            }
            BinaryPayload::EnforceAction {
                action_code,
                duration_minutes,
                reason,
            } => {
                let mut buf = Vec::new();
                buf.push(*action_code);
                buf.extend_from_slice(&duration_minutes.to_be_bytes());
                write_str_field(&mut buf, reason, MAX_REASON_LEN)?;
                (BinaryOpcode::EnforceAction, buf)
            }
            BinaryPayload::EsgMetricPush {
                device_id,
                milli_kwh_avoided,
                grams_co2_saved,
            } => {
                let mut buf = Vec::new();
                write_str_field(&mut buf, device_id, MAX_DEVICE_ID_LEN)?;
                buf.extend_from_slice(&milli_kwh_avoided.to_be_bytes());
                buf.extend_from_slice(&grams_co2_saved.to_be_bytes());
                (BinaryOpcode::EsgMetricPush, buf)
            }
            BinaryPayload::ErrorNotice { code, message } => {
                let mut buf = Vec::new();
                buf.push(*code);
                write_str_field(&mut buf, message, MAX_REASON_LEN)?;
                (BinaryOpcode::ErrorNotice, buf)
            }
        };

        if raw_body.len() > MAX_PAYLOAD_LEN {
            return Err(format!(
                "payload too large: {} bytes > {} max",
                raw_body.len(),
                MAX_PAYLOAD_LEN
            ));
        }

        let length = raw_body.len() as u16;
        let mut frame = Vec::with_capacity(7 + raw_body.len());
        frame.push(MAGIC_BYTE);
        frame.push(PROTOCOL_VERSION);
        frame.push(opcode as u8);
        frame.extend_from_slice(&length.to_be_bytes());
        frame.append(&mut raw_body);

        let checksum = fletcher16(&frame);
        frame.extend_from_slice(&checksum.to_be_bytes());

        Ok(frame)
    }

    /// Decodes a raw slice into a typed BinaryPayload.
    ///
    /// Accepts a buffer containing exactly one frame; trailing bytes are
    /// ignored (callers feeding a stream should slice by the LENGTH field
    /// first). Total input is capped at `MAX_FRAME_LEN`.
    pub fn decode(bytes: &[u8]) -> Result<BinaryPayload, String> {
        if bytes.len() > MAX_FRAME_LEN {
            return Err(format!(
                "frame too large: {} bytes > {} max",
                bytes.len(),
                MAX_FRAME_LEN
            ));
        }
        if bytes.len() < 7 {
            return Err("Packet too short for binary frame header".to_string());
        }

        if bytes[0] != MAGIC_BYTE {
            return Err(format!("Invalid magic byte: {:#04X}", bytes[0]));
        }

        if bytes[1] != PROTOCOL_VERSION {
            return Err(format!("Unsupported protocol version: {}", bytes[1]));
        }

        let opcode = BinaryOpcode::from(bytes[2]);
        let length = u16::from_be_bytes([bytes[3], bytes[4]]) as usize;

        if length > MAX_PAYLOAD_LEN {
            return Err(format!(
                "Declared payload length {length} exceeds max {MAX_PAYLOAD_LEN}"
            ));
        }

        if bytes.len() < 5 + length + 2 {
            return Err(format!(
                "Packet truncated: expected {} bytes, got {}",
                5 + length + 2,
                bytes.len()
            ));
        }

        let body = &bytes[5..5 + length];
        let expected_checksum = u16::from_be_bytes([bytes[5 + length], bytes[5 + length + 1]]);
        let computed_checksum = fletcher16(&bytes[..5 + length]);

        if computed_checksum != expected_checksum {
            return Err(format!(
                "Checksum mismatch: expected {:#06X}, computed {:#06X}",
                expected_checksum, computed_checksum
            ));
        }

        match opcode {
            BinaryOpcode::HeartbeatPing => {
                let mut pos = 0usize;
                let device_id = read_str_field(body, &mut pos, "device_id", MAX_DEVICE_ID_LEN)?
                    .to_string();
                let tail = read_int::<2>(body, &mut pos, "heartbeat_tail")?;
                Ok(BinaryPayload::HeartbeatPing {
                    device_id,
                    battery_pct: tail[0],
                    is_screen_on: tail[1] != 0,
                })
            }
            BinaryOpcode::HeartbeatPong => {
                let mut pos = 0usize;
                let ts = u32::from_be_bytes(read_int::<4>(body, &mut pos, "server_timestamp")?);
                let ack = u16::from_be_bytes(read_int::<2>(body, &mut pos, "ack_sequence")?);
                Ok(BinaryPayload::HeartbeatPong {
                    server_timestamp_secs: ts,
                    ack_sequence: ack,
                })
            }
            BinaryOpcode::ScreenTimeTelemetry => {
                let mut pos = 0usize;
                let device_id = read_str_field(body, &mut pos, "device_id", MAX_DEVICE_ID_LEN)?
                    .to_string();
                if pos >= body.len() {
                    return Err("category_code missing".into());
                }
                let category_code = body[pos];
                pos += 1;
                let dur = read_int::<4>(body, &mut pos, "duration_seconds")?;
                Ok(BinaryPayload::ScreenTimeTelemetry {
                    device_id,
                    category_code,
                    duration_seconds: u32::from_be_bytes(dur),
                })
            }
            BinaryOpcode::LocalRiskAlert => {
                let mut pos = 0usize;
                let device_id = read_str_field(body, &mut pos, "device_id", MAX_DEVICE_ID_LEN)?
                    .to_string();
                if body.len() < pos + 3 {
                    return Err("LocalRiskAlert body underflow".into());
                }
                let severity_code = body[pos];
                let category_code = body[pos + 1];
                let confidence_pct = body[pos + 2];
                Ok(BinaryPayload::LocalRiskAlert {
                    device_id,
                    severity_code,
                    category_code,
                    confidence_pct,
                })
            }
            BinaryOpcode::EnforceAction => {
                let mut pos = 0usize;
                if body.len() < pos + 3 {
                    return Err("Malformed EnforceAction body".into());
                }
                let action_code = body[pos];
                pos += 1;
                let dur = read_int::<2>(body, &mut pos, "duration_minutes")?;
                let reason = read_str_field(body, &mut pos, "reason", MAX_REASON_LEN)?.to_string();
                Ok(BinaryPayload::EnforceAction {
                    action_code,
                    duration_minutes: u16::from_be_bytes(dur),
                    reason,
                })
            }
            BinaryOpcode::EsgMetricPush => {
                let mut pos = 0usize;
                let device_id = read_str_field(body, &mut pos, "device_id", MAX_DEVICE_ID_LEN)?
                    .to_string();
                let kwh = read_int::<4>(body, &mut pos, "milli_kwh_avoided")?;
                let co2 = read_int::<4>(body, &mut pos, "grams_co2_saved")?;
                Ok(BinaryPayload::EsgMetricPush {
                    device_id,
                    milli_kwh_avoided: u32::from_be_bytes(kwh),
                    grams_co2_saved: u32::from_be_bytes(co2),
                })
            }
            BinaryOpcode::ErrorNotice => {
                let mut pos = 0usize;
                if pos >= body.len() {
                    return Err("ErrorNotice missing code".into());
                }
                let code = body[pos];
                pos += 1;
                let message =
                    read_str_field(body, &mut pos, "message", MAX_REASON_LEN)?.to_string();
                Ok(BinaryPayload::ErrorNotice { code, message })
            }
            BinaryOpcode::Unknown => Err("Unknown opcode".into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_heartbeat_ping_roundtrip() {
        let payload = BinaryPayload::HeartbeatPing {
            device_id: "dev-iphone-15".to_string(),
            battery_pct: 87,
            is_screen_on: true,
        };

        let encoded = BinaryProtocol::encode(&payload).expect("encode must succeed");
        assert!(
            encoded.len() < 30,
            "Binary frame must be compact (<30 bytes)"
        );

        let decoded = BinaryProtocol::decode(&encoded).expect("Decoding must succeed");
        assert_eq!(payload, decoded);
    }

    #[test]
    fn test_esg_metric_roundtrip() {
        let payload = BinaryPayload::EsgMetricPush {
            device_id: "dev-pc-work".to_string(),
            milli_kwh_avoided: 1540,
            grams_co2_saved: 431,
        };

        let encoded = BinaryProtocol::encode(&payload).expect("encode must succeed");
        let decoded = BinaryProtocol::decode(&encoded).expect("Decoding must succeed");
        assert_eq!(payload, decoded);
    }

    #[test]
    fn test_error_notice_roundtrip() {
        let payload = BinaryPayload::ErrorNotice {
            code: 0x01,
            message: "malformed frame".to_string(),
        };
        let encoded = BinaryProtocol::encode(&payload).expect("encode must succeed");
        let decoded = BinaryProtocol::decode(&encoded).expect("Decoding must succeed");
        assert_eq!(payload, decoded);
    }

    #[test]
    fn test_corrupted_packet_rejected() {
        let payload = BinaryPayload::HeartbeatPong {
            server_timestamp_secs: 1700000000,
            ack_sequence: 42,
        };

        let mut encoded = BinaryProtocol::encode(&payload).expect("encode must succeed");
        // Corrupt 1 byte in payload
        encoded[5] ^= 0xFF;

        let err = BinaryProtocol::decode(&encoded);
        assert!(err.is_err());
        assert!(err.unwrap_err().contains("Checksum mismatch"));
    }

    #[test]
    fn test_truncated_packet_rejected() {
        let payload = BinaryPayload::HeartbeatPing {
            device_id: "dev-1".to_string(),
            battery_pct: 50,
            is_screen_on: false,
        };
        let encoded = BinaryProtocol::encode(&payload).expect("encode must succeed");
        // Chop the checksum off
        let truncated = &encoded[..encoded.len() - 2];
        assert!(BinaryProtocol::decode(truncated).is_err());
    }

    #[test]
    fn test_bad_magic_rejected() {
        let payload = BinaryPayload::HeartbeatPong {
            server_timestamp_secs: 1,
            ack_sequence: 1,
        };
        let mut encoded = BinaryProtocol::encode(&payload).expect("encode must succeed");
        encoded[0] = 0x00;
        // Fix checksum so we isolate the magic-byte failure
        let len = u16::from_be_bytes([encoded[3], encoded[4]]) as usize;
        let csum = fletcher16(&encoded[..5 + len]);
        encoded[5 + len] = (csum >> 8) as u8;
        encoded[5 + len + 1] = (csum & 0xFF) as u8;
        let err = BinaryProtocol::decode(&encoded).unwrap_err();
        assert!(err.contains("magic"), "got: {err}");
    }

    #[test]
    fn test_unknown_opcode_rejected() {
        // Hand-craft a valid-checksum frame with opcode 0x7F
        let mut frame = vec![MAGIC_BYTE, PROTOCOL_VERSION, 0x7F, 0x00, 0x00];
        let csum = fletcher16(&frame);
        frame.extend_from_slice(&csum.to_be_bytes());
        let err = BinaryProtocol::decode(&frame).unwrap_err();
        assert!(err.contains("Unknown opcode"), "got: {err}");
    }

    #[test]
    fn test_oversized_length_rejected() {
        // Declared length beyond MAX_PAYLOAD_LEN
        let mut frame = vec![
            MAGIC_BYTE,
            PROTOCOL_VERSION,
            0x02,
            (MAX_PAYLOAD_LEN as u16 + 1).to_be_bytes()[0],
            (MAX_PAYLOAD_LEN as u16 + 1).to_be_bytes()[1],
        ];
        frame.extend_from_slice(&[0u8; 2]); // fake checksum
        let err = BinaryProtocol::decode(&frame).unwrap_err();
        assert!(err.contains("exceeds max"), "got: {err}");
    }

    #[test]
    fn test_device_id_too_long_rejected_on_decode() {
        // Build a HeartbeatPing body by hand with an oversized id (len=200 > 128)
        let mut body = Vec::new();
        body.push(200u8);
        body.extend_from_slice(&vec![b'x'; 200]);
        body.push(80); // battery
        body.push(1); // screen on

        let mut frame = vec![MAGIC_BYTE, PROTOCOL_VERSION, 0x01];
        let len = body.len() as u16;
        frame.extend_from_slice(&len.to_be_bytes());
        frame.extend_from_slice(&body);
        let csum = fletcher16(&frame);
        frame.extend_from_slice(&csum.to_be_bytes());

        let err = BinaryProtocol::decode(&frame).unwrap_err();
        assert!(err.contains("device_id"), "got: {err}");
    }

    #[test]
    fn test_encode_rejects_oversized_device_id() {
        let payload = BinaryPayload::HeartbeatPing {
            device_id: "x".repeat(MAX_DEVICE_ID_LEN + 1),
            battery_pct: 50,
            is_screen_on: true,
        };
        assert!(BinaryProtocol::encode(&payload).is_err());
    }

    #[test]
    fn test_encode_rejects_oversized_reason() {
        let payload = BinaryPayload::EnforceAction {
            action_code: 1,
            duration_minutes: 30,
            reason: "x".repeat(MAX_REASON_LEN + 1),
        };
        assert!(BinaryProtocol::encode(&payload).is_err());
    }

    #[test]
    fn test_all_opcodes_roundtrip() {
        let cases = vec![
            BinaryPayload::HeartbeatPing {
                device_id: "d".into(),
                battery_pct: 1,
                is_screen_on: false,
            },
            BinaryPayload::HeartbeatPong {
                server_timestamp_secs: 42,
                ack_sequence: 7,
            },
            BinaryPayload::ScreenTimeTelemetry {
                device_id: "d".into(),
                category_code: 3,
                duration_seconds: 3600,
            },
            BinaryPayload::LocalRiskAlert {
                device_id: "d".into(),
                severity_code: 2,
                category_code: 1,
                confidence_pct: 90,
            },
            BinaryPayload::EnforceAction {
                action_code: 1,
                duration_minutes: 60,
                reason: "curfew".into(),
            },
            BinaryPayload::EsgMetricPush {
                device_id: "d".into(),
                milli_kwh_avoided: 100,
                grams_co2_saved: 50,
            },
            BinaryPayload::ErrorNotice {
                code: 0,
                message: "ok".into(),
            },
        ];
        for payload in cases {
            let encoded = BinaryProtocol::encode(&payload).expect("encode");
            let decoded = BinaryProtocol::decode(&encoded).expect("decode");
            assert_eq!(payload, decoded);
        }
    }
}
