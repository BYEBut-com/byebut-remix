use chrono::{DateTime, Utc};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::sync::OnceLock;
use thiserror::Error;

/// Errores posibles durante el proceso de recuperación soberana y compartición de secretos.
#[derive(Error, Debug, PartialEq, Eq)]
pub enum RecoveryError {
    #[error("El umbral (threshold) debe ser mayor a 0 y menor o igual al total de partes")]
    InvalidThreshold,

    #[error("No hay suficientes partes para reconstruir el secreto (requeridas: {required}, provistas: {provided})")]
    NotEnoughShares { required: usize, provided: usize },

    #[error("Las partes provistas contienen índices duplicados")]
    DuplicateShareIndex,

    #[error("El compromiso criptográfico de la parte no coincide con los datos (índice {0})")]
    ShareMismatch(u8),

    #[error("El tiempo de bloqueo (timelock) aún no se ha cumplido")]
    TimelockNotReached,

    #[error(
        "El secreto reconstruido no coincide con el hash original (corrupción o manipulación)"
    )]
    HashMismatch,

    #[error("Error matemático en la aritmética de campos finitos GF(2^8)")]
    FieldError,
}

/// Representa una parte individual del secreto compartido (Shamir's Secret Sharing en GF(2^8)).
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct Share {
    pub index: u8,
    pub data_hex: String,
    pub commitment: String,
}

/// Paquete completo de recuperación que incluye las partes, el umbral y metadatos de integridad.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct RecoveryPackage {
    pub shares: Vec<Share>,
    pub threshold: u8,
    pub total: u8,
    pub secret_hash: String,
    pub created_at: String,
}

/// Mecanismo de bloqueo temporal (Timelock) para diferir la liberación del secreto.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct TimelockRelease {
    pub unlock_at: DateTime<Utc>,
    pub released: bool,
}

impl TimelockRelease {
    /// Crea un nuevo timelock con un retraso determinado en segundos.
    pub fn new(delay_secs: u64) -> Self {
        let unlock_at = Utc::now() + chrono::Duration::seconds(delay_secs as i64);
        Self {
            unlock_at,
            released: false,
        }
    }

    /// Verifica si el tiempo de bloqueo ya expiró.
    pub fn can_release(&self) -> bool {
        Utc::now() >= self.unlock_at
    }

    /// Intenta liberar el bloqueo temporal. Falla si aún no es el momento.
    pub fn release(&mut self) -> Result<(), RecoveryError> {
        if !self.can_release() {
            return Err(RecoveryError::TimelockNotReached);
        }
        self.released = true;
        Ok(())
    }
}

// --- Aritmética de Campos Finitos GF(2^8) con polinomio 0x11D (x^8 + x^4 + x^3 + x^2 + 1) ---

const EXP_TABLE_SIZE: usize = 512;
const LOG_TABLE_SIZE: usize = 256;

struct GfTables {
    exp: [u8; EXP_TABLE_SIZE],
    log: [u8; LOG_TABLE_SIZE],
}

static TABLES: OnceLock<GfTables> = OnceLock::new();

// Inicialización estática de tablas log/exp para GF(2^8)
fn get_gf_tables() -> &'static GfTables {
    TABLES.get_or_init(|| {
        let mut exp = [0u8; EXP_TABLE_SIZE];
        let mut log = [0u8; LOG_TABLE_SIZE];
        let mut x: u16 = 1;

        for i in 0..255 {
            exp[i] = x as u8;
            exp[i + 255] = x as u8;
            log[x as usize] = i as u8;
            x <<= 1;
            if (x & 0x100) != 0 {
                x ^= 0x11D;
            }
        }
        exp[255] = 1;
        log[0] = 0; // Caso borde seguro
        GfTables { exp, log }
    })
}

fn gf_mul(a: u8, b: u8) -> u8 {
    if a == 0 || b == 0 {
        return 0;
    }
    let tables = get_gf_tables();
    let log_a = tables.log[a as usize] as usize;
    let log_b = tables.log[b as usize] as usize;
    tables.exp[log_a + log_b]
}

fn gf_div(a: u8, b: u8) -> Result<u8, RecoveryError> {
    if b == 0 {
        return Err(RecoveryError::FieldError);
    }
    if a == 0 {
        return Ok(0);
    }
    let tables = get_gf_tables();
    let log_a = tables.log[a as usize] as i32;
    let log_b = tables.log[b as usize] as i32;
    let mut diff = log_a - log_b;
    if diff < 0 {
        diff += 255;
    }
    Ok(tables.exp[diff as usize])
}

/// Evalúa un polinomio en GF(2^8) dado sus coeficientes para un x determinado.
fn eval_polynomial(coeffs: &[u8], x: u8) -> u8 {
    let mut acc = 0u8;
    let mut x_pow = 1u8;
    for &coeff in coeffs {
        let term = gf_mul(coeff, x_pow);
        acc ^= term;
        x_pow = gf_mul(x_pow, x);
    }
    acc
}

/// Divide un secreto utilizando el esquema de Shamir sobre GF(2^8).
pub fn split_secret(
    secret: &[u8],
    threshold: u8,
    total: u8,
) -> Result<RecoveryPackage, RecoveryError> {
    if threshold == 0 || threshold > total || total == 0 {
        return Err(RecoveryError::InvalidThreshold);
    }

    let mut hasher = Sha256::new();
    hasher.update(secret);
    let secret_hash = format!("{:x}", hasher.finalize());

    let mut shares_data: Vec<Vec<u8>> = vec![Vec::with_capacity(secret.len()); total as usize];

    // Por cada byte del secreto, generamos un polinomio aleatorio de grado threshold - 1 usando OsRng
    let mut rng = rand::rng();
    for &byte in secret {
        let mut coeffs = vec![0u8; threshold as usize];
        coeffs[0] = byte;
        if threshold > 1 {
            rng.fill_bytes(&mut coeffs[1..]);
        }

        for i in 1..=total {
            let x = i;
            let y = eval_polynomial(&coeffs, x);
            let share_idx = (i - 1) as usize;
            shares_data[share_idx].push(y);
        }
    }

    let mut shares = Vec::with_capacity(total as usize);
    for i in 1..=total {
        let data = &shares_data[(i - 1) as usize];
        let data_hex = hex_encode(data);

        let mut commit_hasher = Sha256::new();
        commit_hasher.update(&[i]);
        commit_hasher.update(data);
        let commitment = format!("{:x}", commit_hasher.finalize());

        shares.push(Share {
            index: i,
            data_hex,
            commitment,
        });
    }

    Ok(RecoveryPackage {
        shares,
        threshold,
        total,
        secret_hash,
        created_at: Utc::now().to_rfc3339(),
    })
}

/// Reconstruye el secreto original a partir de un paquete de recuperación y un conjunto de partes usando interpolación de Lagrange en x=0.
pub fn reconstruct(pkg: &RecoveryPackage, shares: &[Share]) -> Result<Vec<u8>, RecoveryError> {
    if shares.len() < pkg.threshold as usize {
        return Err(RecoveryError::NotEnoughShares {
            required: pkg.threshold as usize,
            provided: shares.len(),
        });
    }

    let threshold = pkg.threshold as usize;

    // Verificar índices únicos y compromisos criptográficos
    let mut seen_indices = HashSet::new();
    for share in shares {
        if !seen_indices.insert(share.index) {
            return Err(RecoveryError::DuplicateShareIndex);
        }

        // Verificar compromiso
        let data_bytes =
            hex_decode(&share.data_hex).map_err(|_| RecoveryError::ShareMismatch(share.index))?;
        let mut commit_hasher = Sha256::new();
        commit_hasher.update(&[share.index]);
        commit_hasher.update(&data_bytes);
        let expected_commitment = format!("{:x}", commit_hasher.finalize());

        if expected_commitment != share.commitment {
            return Err(RecoveryError::ShareMismatch(share.index));
        }
    }

    let secret_len = hex_decode(&shares[0].data_hex)
        .map_err(|_| RecoveryError::FieldError)?
        .len();
    let mut secret = vec![0u8; secret_len];

    // Reconstrucción byte a byte mediante interpolación de Lagrange en x = 0
    for byte_idx in 0..secret_len {
        let mut reconstructed_byte = 0u8;

        for i in 0..threshold {
            let x_i = shares[i].index;
            let y_i =
                hex_decode(&shares[i].data_hex).map_err(|_| RecoveryError::FieldError)?[byte_idx];

            let mut numerator = 1u8;
            let mut denominator = 1u8;

            for j in 0..threshold {
                if i == j {
                    continue;
                }
                let x_j = shares[j].index;
                // En GF(2^8), la resta es equivalente a la suma (XOR)
                numerator = gf_mul(numerator, x_j);
                denominator = gf_mul(denominator, x_i ^ x_j);
            }

            let lagrange_coeff = gf_div(numerator, denominator)?;
            let term = gf_mul(y_i, lagrange_coeff);
            reconstructed_byte ^= term;
        }

        secret[byte_idx] = reconstructed_byte;
    }

    // Verificar el hash del secreto reconstruido contra el paquete
    let mut hasher = Sha256::new();
    hasher.update(&secret);
    let reconstructed_hash = format!("{:x}", hasher.finalize());

    if reconstructed_hash != pkg.secret_hash {
        return Err(RecoveryError::HashMismatch);
    }

    Ok(secret)
}

// Utilidades internas de codificación hexadecimal ligera sin dependencias externas pesadas
fn hex_encode(bytes: &[u8]) -> String {
    const HEX_CHARS: &[u8] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        s.push(HEX_CHARS[(b >> 4) as usize] as char);
        s.push(HEX_CHARS[(b & 0x0f) as usize] as char);
    }
    s
}

fn hex_decode(s: &str) -> Result<Vec<u8>, ()> {
    if s.len() % 2 != 0 {
        return Err(());
    }
    let bytes = s.as_bytes();
    let mut res = Vec::with_capacity(bytes.len() / 2);
    for chunk in bytes.chunks(2) {
        let high = val_from_hex(chunk[0])?;
        let low = val_from_hex(chunk[1])?;
        res.push((high << 4) | low);
    }
    Ok(res)
}

fn val_from_hex(c: u8) -> Result<u8, ()> {
    match c {
        b'0'..=b'9' => Ok(c - b'0'),
        b'a'..=b'f' => Ok(c - b'a' + 10),
        b'A'..=b'F' => Ok(c - b'A' + 10),
        _ => Err(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_gf_math_edge_cases() {
        assert_eq!(gf_mul(0, 42), 0);
        assert_eq!(gf_mul(42, 0), 0);
        assert_eq!(gf_mul(1, 15), 15);
        assert!(gf_div(10, 0).is_err());
        assert_eq!(gf_div(0, 5).unwrap(), 0);
        assert_eq!(gf_div(12, 12).unwrap(), 1);
    }

    #[test]
    fn test_shamir_roundtrip_ok() {
        let secret = b"secreto-soberano-byebut-2025";
        let threshold = 3;
        let total = 5;

        let package = split_secret(secret, threshold, total).unwrap();
        assert_eq!(package.shares.len(), 5);
        assert_eq!(package.threshold, 3);

        // Tomar exactamente el umbral de partes (por ejemplo, índices 1, 3 y 5)
        let selected_shares: Vec<Share> = package
            .shares
            .clone()
            .into_iter()
            .filter(|s| s.index == 1 || s.index == 3 || s.index == 5)
            .collect();

        let reconstructed_secret = reconstruct(&package, &selected_shares).unwrap();
        assert_eq!(reconstructed_secret, secret);
    }

    #[test]
    fn test_shamir_tamper_fails() {
        let secret = b"clave-critica-de-respaldo";
        let package = split_secret(secret, 2, 3).unwrap();

        let mut tampered_shares = package.shares[0..2].to_vec();
        // Modificamos un byte del hex data para romper el compromiso criptográfico
        let mut bytes = hex_decode(&tampered_shares[0].data_hex).unwrap();
        bytes[0] ^= 0xFF;
        tampered_shares[0].data_hex = hex_encode(&bytes);

        let res = reconstruct(&package, &tampered_shares);
        assert!(res.is_err());
    }

    #[test]
    fn test_timelock_behavior() {
        let mut timelock = TimelockRelease::new(0); // Listo inmediatamente
        assert!(timelock.can_release());
        assert!(timelock.release().is_ok());
        assert!(timelock.released);

        let future_timelock = TimelockRelease::new(3600);
        assert!(!future_timelock.can_release());
        let mut mut_future = future_timelock;
        assert_eq!(mut_future.release(), Err(RecoveryError::TimelockNotReached));
    }

    #[test]
    fn test_reconstruct_not_enough_shares() {
        let secret = b"secreto-umbral";
        let package = split_secret(secret, 2, 3).unwrap();

        // Proveer solo 1 share cuando el umbral es 2
        let selected_shares = vec![package.shares[0].clone()];
        let res = reconstruct(&package, &selected_shares);
        assert_eq!(
            res,
            Err(RecoveryError::NotEnoughShares {
                required: 2,
                provided: 1
            })
        );
    }

    #[test]
    fn test_reconstruct_hash_mismatch() {
        let secret = b"secreto-integridad";
        let mut package = split_secret(secret, 2, 3).unwrap();

        // Corromper el hash en el paquete
        package.secret_hash =
            "0000000000000000000000000000000000000000000000000000000000000000".to_string();

        let selected_shares: Vec<Share> = package.shares[0..2].to_vec();
        let res = reconstruct(&package, &selected_shares);
        assert_eq!(res, Err(RecoveryError::HashMismatch));
    }
}
