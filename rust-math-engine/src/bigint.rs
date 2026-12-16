//! Primitivas de aritmética de precisión arbitraria (BigInt).
//!
//! Para operaciones con números enteros que exceden la precisión de f64
//! (ej: potencias gigantes como 3987^12). Usa num-bigint crate.

use crate::error::MathError;
use num_bigint::BigUint;
use serde::{Deserialize, Serialize};

/// Especificación de operación BigInt.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "op")]
pub enum BigIntOp {
    /// Potencia: base^exp
    Pow { base: u64, exp: u32 },
    /// Suma: a + b (donde a = base1^exp1, b = base2^exp2)
    AddPow { base1: u64, exp1: u32, base2: u64, exp2: u32 },
    /// Diferencia: a - b (donde a = base1^exp1, b = base2^exp2)
    SubPow { base1: u64, exp1: u32, base2: u64, exp2: u32 },
    /// Comparación: a vs b (donde a = base1^exp1, b = base2^exp2)
    CmpPow { base1: u64, exp1: u32, base2: u64, exp2: u32 },
    /// Módulo: a mod m (donde a = base^exp)
    ModPow { base: u64, exp: u32, modulus: u64 },
}

/// Resultado de operación BigInt.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BigIntResult {
    /// Valor decimal como string (porque BigInt no cabe en f64)
    pub value: String,
    /// Cantidad de dígitos
    pub digits: usize,
    /// Para operaciones de comparación: -1 (a < b), 0 (a == b), 1 (a > b)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub comparison: Option<i32>,
}

/// Límites de seguridad para prevenir DoS.
const MAX_EXPONENT: u32 = 100;
const MAX_BASE: u64 = 1_000_000;

fn validate_params(base: u64, exp: u32) -> Result<(), MathError> {
    if base > MAX_BASE {
        return Err(MathError::LimitExceeded {
            detail: format!("base {base} excede máximo {MAX_BASE}"),
        });
    }
    if exp > MAX_EXPONENT {
        return Err(MathError::LimitExceeded {
            detail: format!("exponente {exp} excede máximo {MAX_EXPONENT}"),
        });
    }
    Ok(())
}

/// Potencia BigInt: base^exp.
pub fn bigint_pow(base: u64, exp: u32) -> Result<BigIntResult, MathError> {
    validate_params(base, exp)?;
    let result = BigUint::from(base).pow(exp);
    let value_str = result.to_string();
    Ok(BigIntResult {
        value: value_str.clone(),
        digits: value_str.len(),
        comparison: None,
    })
}

/// Suma de potencias: base1^exp1 + base2^exp2.
pub fn bigint_add_pow(
    base1: u64,
    exp1: u32,
    base2: u64,
    exp2: u32,
) -> Result<BigIntResult, MathError> {
    validate_params(base1, exp1)?;
    validate_params(base2, exp2)?;
    let a = BigUint::from(base1).pow(exp1);
    let b = BigUint::from(base2).pow(exp2);
    let result = a + b;
    let value_str = result.to_string();
    Ok(BigIntResult {
        value: value_str.clone(),
        digits: value_str.len(),
        comparison: None,
    })
}

/// Diferencia de potencias: base1^exp1 - base2^exp2.
pub fn bigint_sub_pow(
    base1: u64,
    exp1: u32,
    base2: u64,
    exp2: u32,
) -> Result<BigIntResult, MathError> {
    validate_params(base1, exp1)?;
    validate_params(base2, exp2)?;
    let a = BigUint::from(base1).pow(exp1);
    let b = BigUint::from(base2).pow(exp2);
    if a < b {
        return Err(MathError::InvalidParams(
            "a < b: resultado negativo no soportado",
        ));
    }
    let result = a - b;
    let value_str = result.to_string();
    Ok(BigIntResult {
        value: value_str.clone(),
        digits: value_str.len(),
        comparison: None,
    })
}

/// Comparación de potencias: base1^exp1 vs base2^exp2.
pub fn bigint_cmp_pow(
    base1: u64,
    exp1: u32,
    base2: u64,
    exp2: u32,
) -> Result<BigIntResult, MathError> {
    validate_params(base1, exp1)?;
    validate_params(base2, exp2)?;
    let a = BigUint::from(base1).pow(exp1);
    let b = BigUint::from(base2).pow(exp2);
    let cmp = if a < b {
        -1
    } else if a > b {
        1
    } else {
        0
    };
    Ok(BigIntResult {
        value: String::new(),
        digits: 0,
        comparison: Some(cmp),
    })
}

/// Módulo de potencia: (base^exp) mod modulus.
pub fn bigint_mod_pow(base: u64, exp: u32, modulus: u64) -> Result<BigIntResult, MathError> {
    if modulus == 0 {
        return Err(MathError::DomainError);
    }
    validate_params(base, exp)?;
    let a = BigUint::from(base).pow(exp);
    let result = a % modulus;
    let value_str = result.to_string();
    Ok(BigIntResult {
        value: value_str.clone(),
        digits: value_str.len(),
        comparison: None,
    })
}

/// Operación BigInt genérica basada en BigIntOp.
pub fn bigint_operation(op: BigIntOp) -> Result<BigIntResult, MathError> {
    match op {
        BigIntOp::Pow { base, exp } => bigint_pow(base, exp),
        BigIntOp::AddPow { base1, exp1, base2, exp2 } => {
            bigint_add_pow(base1, exp1, base2, exp2)
        }
        BigIntOp::SubPow { base1, exp1, base2, exp2 } => {
            bigint_sub_pow(base1, exp1, base2, exp2)
        }
        BigIntOp::CmpPow { base1, exp1, base2, exp2 } => {
            bigint_cmp_pow(base1, exp1, base2, exp2)
        }
        BigIntOp::ModPow { base, exp, modulus } => bigint_mod_pow(base, exp, modulus),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_bigint_pow_simple() {
        let r = bigint_pow(2, 10).unwrap();
        assert_eq!(r.value, "1024");
        assert_eq!(r.digits, 4);
    }

    #[test]
    fn test_bigint_pow_large() {
        let r = bigint_pow(3987, 12).unwrap();
        assert_eq!(r.digits, 44); // 3987^12 tiene 44 dígitos
    }

    #[test]
    fn test_bigint_add_pow() {
        let r = bigint_add_pow(2, 10, 3, 5).unwrap();
        // 2^10 + 3^5 = 1024 + 243 = 1267
        assert_eq!(r.value, "1267");
    }

    #[test]
    fn test_bigint_sub_pow() {
        let r = bigint_sub_pow(2, 10, 3, 5).unwrap();
        // 2^10 - 3^5 = 1024 - 243 = 781
        assert_eq!(r.value, "781");
    }

    #[test]
    fn test_bigint_cmp_pow_equal() {
        let r = bigint_cmp_pow(2, 10, 2, 10).unwrap();
        assert_eq!(r.comparison, Some(0));
    }

    #[test]
    fn test_bigint_cmp_pow_less() {
        let r = bigint_cmp_pow(2, 10, 3, 5).unwrap();
        // 1024 > 243
        assert_eq!(r.comparison, Some(1));
    }

    #[test]
    fn test_bigint_mod_pow() {
        let r = bigint_mod_pow(10, 3, 7).unwrap();
        // 10^3 = 1000, 1000 mod 7 = 6
        assert_eq!(r.value, "6");
    }

    #[test]
    fn test_fermat_near_miss_simpsons() {
        // 3987^12 + 4365^12 vs 4472^12
        let lhs = bigint_add_pow(3987, 12, 4365, 12).unwrap();
        let rhs = bigint_pow(4472, 12).unwrap();

        // Ambos tienen 44 dígitos
        assert_eq!(lhs.digits, 44);
        assert_eq!(rhs.digits, 44);

        // Los primeros 10 dígitos deberían coincidir
        assert!(lhs.value.starts_with("6397665634"));
        assert!(rhs.value.starts_with("6397665634"));

        // No son iguales
        assert_ne!(lhs.value, rhs.value);
    }

    #[test]
    fn test_max_exponent_enforced() {
        let r = bigint_pow(2, 101);
        assert!(r.is_err());
    }

    #[test]
    fn test_max_base_enforced() {
        let r = bigint_pow(1_000_001, 2);
        assert!(r.is_err());
    }
}
