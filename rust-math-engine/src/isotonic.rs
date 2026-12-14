//! Regresión isotónica (PAVA — Pool Adjacent Violators Algorithm).
//!
//! Calibración de probabilidades: dado pares (p_predicha, y_observado∈{0,1}),
//! aprende un mapeo monótono no decreciente `p → p_calibrada` que minimiza
//! el Brier score empírico sobre los datos. Es el hook de calibración de la
//! fase 3 del spec (alternativa a Platt cuando la relación es no-lineal).
//!
//! Determinístico: ordena por p y aplica PAVA con medias ponderadas por
//! conteo. Sin datos → `predict` devuelve la entrada (identidad honesta).

use crate::error::MathError;

/// Calibrador isotónico ajustado sobre pares (score, outcome).
///
/// `points` queda ordenado por `p` ascendente con `y_mean` monótono
/// no decreciente (propiedad del PAVA).
#[derive(Debug, Clone)]
pub struct IsotonicCalibrator {
    /// (p_ordenado, y_media_calibrada) — un punto por bloque PAVA.
    points: Vec<(f64, f64)>,
    /// Brier score de los datos de ajuste (diagnóstico, no objetivo).
    pub fit_brier: f64,
    /// Pares usados en el ajuste.
    pub fit_samples: usize,
}

impl IsotonicCalibrator {
    /// Ajusta sobre `pairs` = (p en [0,1], observed 0|1).
    /// Requiere ≥2 pares válidos; si no, error tipado (el caller decide
    /// fallback — nunca un calibrador vacío silencioso).
    pub fn fit(pairs: &[(f64, bool)]) -> Result<Self, MathError> {
        let mut data: Vec<(f64, f64)> = pairs
            .iter()
            .filter(|(p, _)| p.is_finite() && (0.0..=1.0).contains(p))
            .map(|(p, y)| (*p, if *y { 1.0 } else { 0.0 }))
            .collect();
        if data.len() < 2 {
            return Err(MathError::InvalidParams(
                "isotonic fit requiere >=2 pares validos",
            ));
        }
        data.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));

        // PAVA: bloques (suma_y, n, p_min, p_max). Cada violación de
        // monotonía fusiona bloques adyacentes con media ponderada.
        struct Block {
            sum_y: f64,
            n: usize,
            p_lo: f64,
            p_hi: f64,
        }
        let mut blocks: Vec<Block> = data
            .iter()
            .map(|(p, y)| Block {
                sum_y: *y,
                n: 1,
                p_lo: *p,
                p_hi: *p,
            })
            .collect();

        let mut i = 0usize;
        while i + 1 < blocks.len() {
            let m_prev = blocks[i].sum_y / blocks[i].n as f64;
            let m_next = blocks[i + 1].sum_y / blocks[i + 1].n as f64;
            if m_prev <= m_next + 1e-12 {
                i += 1;
                continue;
            }
            // Fusionar i e i+1 (la media combinada puede violar con i-1:
            // retroceder un paso para re-chequear).
            let b = blocks.remove(i + 1);
            let a = &mut blocks[i];
            a.sum_y += b.sum_y;
            a.n += b.n;
            a.p_hi = b.p_hi;
            i = i.saturating_sub(1);
        }

        let points: Vec<(f64, f64)> = blocks
            .iter()
            .map(|b| ((b.p_lo + b.p_hi) / 2.0, b.sum_y / b.n as f64))
            .collect();

        // Brier in-sample del mapeo ajustado (diagnóstico honesto).
        let mut brier = 0.0;
        for (p, y) in &data {
            let pc = Self::interp(&points, *p);
            brier += (pc - y) * (pc - y);
        }
        brier /= data.len() as f64;

        Ok(Self {
            points,
            fit_brier: brier,
            fit_samples: data.len(),
        })
    }

    /// Interpolación lineal sobre los puntos PAVA; fuera de rango →
    /// extrapolación plana (clamp al extremo, nunca fuera de [0,1]).
    fn interp(points: &[(f64, f64)], p: f64) -> f64 {
        if points.is_empty() {
            return p.clamp(0.0, 1.0);
        }
        if p <= points[0].0 {
            return points[0].1;
        }
        if p >= points[points.len() - 1].0 {
            return points[points.len() - 1].1;
        }
        for w in points.windows(2) {
            let (p0, y0) = w[0];
            let (p1, y1) = w[1];
            if p >= p0 && p <= p1 {
                if (p1 - p0).abs() < f64::EPSILON {
                    return y0;
                }
                let t = (p - p0) / (p1 - p0);
                return (y0 + t * (y1 - y0)).clamp(0.0, 1.0);
            }
        }
        points[points.len() - 1].1
    }

    /// Probabilidad calibrada para un score `p`. Identidad si el
    /// calibrador está vacío (defensivo — `fit` nunca produce vacío).
    pub fn predict(&self, p: f64) -> f64 {
        if !p.is_finite() {
            return f64::NAN;
        }
        Self::interp(&self.points, p.clamp(0.0, 1.0))
    }

    /// Brier score del calibrador sobre un set de evaluación (p, y).
    /// `None` si no hay pares válidos.
    pub fn brier(&self, pairs: &[(f64, bool)]) -> Option<f64> {
        let mut n = 0usize;
        let mut s = 0.0;
        for (p, y) in pairs {
            if !p.is_finite() || !(0.0..=1.0).contains(p) {
                continue;
            }
            let pc = self.predict(*p);
            let yv = if *y { 1.0 } else { 0.0 };
            s += (pc - yv) * (pc - yv);
            n += 1;
        }
        (n > 0).then(|| s / n as f64)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn perfectly_calibrated_is_identity() {
        // p == frecuencia observada en cada nivel → isotónica ≈ identidad.
        let pairs: Vec<(f64, bool)> = vec![
            (0.1, false), (0.1, false), (0.1, false), (0.1, false),
            (0.5, true), (0.5, false), (0.5, true), (0.5, false),
            (0.9, true), (0.9, true), (0.9, true), (0.9, false),
        ];
        let cal = IsotonicCalibrator::fit(&pairs).unwrap();
        assert!((cal.predict(0.1) - 0.1).abs() < 0.15);
        assert!((cal.predict(0.5) - 0.5).abs() < 0.15);
        assert!((cal.predict(0.9) - 0.75).abs() < 0.2);
    }

    #[test]
    fn overconfident_predictions_get_pulled_down() {
        // El modelo dice 0.9 pero solo acierta el 50% → calibrado < 0.9.
        let pairs: Vec<(f64, bool)> = (0..20)
            .map(|i| (0.9, i % 2 == 0))
            .collect();
        let cal = IsotonicCalibrator::fit(&pairs).unwrap();
        assert!(cal.predict(0.9) < 0.65, "predict={}", cal.predict(0.9));
    }

    #[test]
    fn monotonicity_is_preserved() {
        let pairs: Vec<(f64, bool)> = (0..100)
            .map(|i| {
                let p = (i as f64) / 100.0;
                (p, (i * 7) % 3 == 0)
            })
            .collect();
        let cal = IsotonicCalibrator::fit(&pairs).unwrap();
        let mut prev = -1.0;
        for i in 0..=20 {
            let p = i as f64 / 20.0;
            let v = cal.predict(p);
            assert!(v >= prev - 1e-9, "no monótono en p={p}");
            prev = v;
        }
    }

    #[test]
    fn rejects_too_few_pairs() {
        assert!(IsotonicCalibrator::fit(&[(0.5, true)]).is_err());
        assert!(IsotonicCalibrator::fit(&[]).is_err());
    }

    #[test]
    fn out_of_range_clamps() {
        let pairs: Vec<(f64, bool)> = vec![(0.2, false), (0.4, true), (0.8, true), (0.9, true)];
        let cal = IsotonicCalibrator::fit(&pairs).unwrap();
        let lo = cal.predict(0.0);
        let hi = cal.predict(1.0);
        assert!((0.0..=1.0).contains(&lo));
        assert!((0.0..=1.0).contains(&hi));
        assert!(hi >= lo);
    }
}
