//! Regresión por mínimos cuadrados (polinomial) + correlación de Pearson.

use crate::error::{limits, MathError};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct LeastSquaresResult {
    /// Coeficientes [c0, c1, ..., cd] del polinomio y = c0 + c1*x + ... + cd*x^d.
    pub coeffs: Vec<f64>,
    pub r_squared: f64,
    pub rmse: f64,
    pub n: usize,
    pub degree: usize,
}

/// Resuelve Ax=b por eliminación gaussiana con pivoteo parcial.
pub(crate) fn solve_pub(mut a: Vec<Vec<f64>>, mut b: Vec<f64>) -> Result<Vec<f64>, MathError> {
    let n = b.len();
    for col in 0..n {
        let mut piv = col;
        for r in col + 1..n {
            if a[r][col].abs() > a[piv][col].abs() {
                piv = r;
            }
        }
        if a[piv][col].abs() < 1e-12 {
            return Err(MathError::SingularMatrix);
        }
        a.swap(col, piv);
        b.swap(col, piv);
        for r in col + 1..n {
            let f = a[r][col] / a[col][col];
            for c in col..n {
                a[r][c] -= f * a[col][c];
            }
            b[r] -= f * b[col];
        }
    }
    let mut x = vec![0.0; n];
    for i in (0..n).rev() {
        let mut s = b[i];
        for j in i + 1..n {
            s -= a[i][j] * x[j];
        }
        x[i] = s / a[i][i];
    }
    Ok(x)
}

/// Ajuste polinomial por mínimos cuadrados.
/// `xs`, `ys` mismo largo, n>=2, degree < n.
pub fn least_squares(xs: &[f64], ys: &[f64], degree: usize) -> Result<LeastSquaresResult, MathError> {
    let n = xs.len();
    if xs.len() != ys.len() || n < 2 {
        return Err(MathError::InvalidLength("xs/ys deben tener mismo largo >=2"));
    }
    if n > limits::MAX_VECTOR_LEN {
        return Err(MathError::LimitExceeded { detail: format!("n={n} > {}", limits::MAX_VECTOR_LEN) });
    }
    if degree + 1 > n || degree > 20 {
        return Err(MathError::InvalidParams("degree debe ser < n y <= 20"));
    }
    let p = degree + 1;
    // Matriz normal A^T A (p×p) y A^T y.
    let mut ata = vec![vec![0.0; p]; p];
    let mut aty = vec![0.0; p];
    for i in 0..n {
        let mut powers = vec![1.0; 2 * degree + 1];
        for k in 1..powers.len() {
            powers[k] = powers[k - 1] * xs[i];
        }
        for r in 0..p {
            aty[r] += powers[r] * ys[i];
            for c in 0..p {
                ata[r][c] += powers[r + c];
            }
        }
    }
    let coeffs = solve_pub(ata, aty)?;

    // R² y RMSE.
    let mean_y = ys.iter().sum::<f64>() / n as f64;
    let mut ss_res = 0.0;
    let mut ss_tot = 0.0;
    for i in 0..n {
        let mut pred = 0.0;
        let mut xp = 1.0;
        for c in &coeffs {
            pred += c * xp;
            xp *= xs[i];
        }
        ss_res += (ys[i] - pred).powi(2);
        ss_tot += (ys[i] - mean_y).powi(2);
    }
    let r2 = if ss_tot > 0.0 { 1.0 - ss_res / ss_tot } else { 1.0 };
    let rmse = (ss_res / n as f64).sqrt();

    Ok(LeastSquaresResult { coeffs, r_squared: r2, rmse, n, degree })
}

/// Correlación de Pearson entre dos series (mismo largo, var>0).
pub fn pearson(xs: &[f64], ys: &[f64]) -> Result<f64, MathError> {
    if xs.len() != ys.len() || xs.len() < 2 {
        return Err(MathError::InvalidLength("pearson: mismo largo >=2"));
    }
    let n = xs.len() as f64;
    let mx = xs.iter().sum::<f64>() / n;
    let my = ys.iter().sum::<f64>() / n;
    let (mut sxy, mut sxx, mut syy) = (0.0, 0.0, 0.0);
    for i in 0..xs.len() {
        let dx = xs[i] - mx;
        let dy = ys[i] - my;
        sxy += dx * dy;
        sxx += dx * dx;
        syy += dy * dy;
    }
    if sxx <= 0.0 || syy <= 0.0 {
        return Err(MathError::DomainError);
    }
    Ok(sxy / (sxx * syy).sqrt())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fits_exact_line() {
        // y = 2 + 3x
        let xs: Vec<f64> = (0..10).map(|i| i as f64).collect();
        let ys: Vec<f64> = xs.iter().map(|x| 2.0 + 3.0 * x).collect();
        let r = least_squares(&xs, &ys, 1).unwrap();
        assert!((r.coeffs[0] - 2.0).abs() < 1e-9);
        assert!((r.coeffs[1] - 3.0).abs() < 1e-9);
        assert!((r.r_squared - 1.0).abs() < 1e-9);
        assert!(r.rmse < 1e-9);
    }

    #[test]
    fn fits_quadratic() {
        let xs: Vec<f64> = (-5..=5).map(|i| i as f64 * 0.5).collect();
        let ys: Vec<f64> = xs.iter().map(|x| x * x - 2.0 * x + 1.0).collect();
        let r = least_squares(&xs, &ys, 2).unwrap();
        assert!((r.coeffs[0] - 1.0).abs() < 1e-8);
        assert!((r.coeffs[1] + 2.0).abs() < 1e-8);
        assert!((r.coeffs[2] - 1.0).abs() < 1e-8);
        assert!(r.r_squared > 0.999999);
    }

    #[test]
    fn pearson_perfect_and_zero() {
        let xs = vec![1.0, 2.0, 3.0, 4.0];
        let ys = vec![2.0, 4.0, 6.0, 8.0];
        assert!((pearson(&xs, &ys).unwrap() - 1.0).abs() < 1e-12);
        let zs = vec![1.0, 1.0, 1.0, 1.0];
        assert!(pearson(&xs, &zs).is_err());
    }

    #[test]
    fn rejects_mismatched() {
        assert!(least_squares(&[1.0, 2.0], &[1.0], 1).is_err());
        assert!(least_squares(&[1.0], &[1.0], 1).is_err());
    }
}
