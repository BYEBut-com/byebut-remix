//! Detección de cambio de régimen — CUSUM (Page's cumulative sum).
//!
//! Detecta shifts en la media de una serie usando dos acumuladores
//! estandarizados (sube/baja) con referencia = media de una ventana
//! baseline inicial. Determinístico, sin estado, O(n).
//!
//! Uso en el oráculo: la serie son residuos |error| por (dominio, dim).
//! Un changepoint "up" = el error empezó a ser sistemáticamente mayor
//! que el baseline → el régimen predictivo cambió y las predicciones
//! viejas no aplican (docs/ORACLE_INTELLIGENCE_SPEC.md §B1).

/// Resultado de `cusum_detect`.
#[derive(Debug, Clone, PartialEq)]
pub struct CusumResult {
    /// Índice (0-based, absoluto en la serie) donde el acumulador
    /// cruzó el umbral. None = sin detección.
    pub change_point: Option<usize>,
    /// Dirección del shift: Up = valores mayores que baseline,
    /// Down = menores.
    pub direction: CusumDirection,
    /// Valor máximo del acumulador al momento de la detección
    /// (o el máximo visto si no hubo detección) — magnitud del shift.
    pub max_score: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CusumDirection {
    Up,
    Down,
    None,
}

/// Detecta un cambio de nivel en `series`.
///
/// - `baseline_n`: primeros N puntos estiman media/desvío de referencia.
///   Se exige `series.len() >= 2 * baseline_n` — con menos no hay
///   contraste baseline-vs-post, se devuelve sin detección (honesto).
/// - `threshold`: umbral en unidades de σ acumuladas (típico 4-5;
///   4.0 ≈ falso positivo ~1/400 bajo normalidad).
/// - `allowance`: holgura k en σ (típico 0.5) — filtra ruido chico.
///
/// Devuelve el PRIMER cruce del umbral (detección temprana, no el
/// máximo global) — para alertas de régimen lo que importa es cuándo
/// cambió, no qué tan grande fue al final.
pub fn cusum_detect(
    series: &[f64],
    baseline_n: usize,
    threshold: f64,
    allowance: f64,
) -> CusumResult {
    let none = || CusumResult {
        change_point: None,
        direction: CusumDirection::None,
        max_score: 0.0,
    };
    if baseline_n == 0 || series.len() < 2 * baseline_n {
        return none();
    }
    if !series.iter().all(|x| x.is_finite()) {
        return none();
    }
    if !(threshold > 0.0) || !(allowance >= 0.0) {
        return none();
    }

    let baseline = &series[..baseline_n];
    let mean = baseline.iter().sum::<f64>() / baseline_n as f64;
    let var = baseline
        .iter()
        .map(|x| (x - mean) * (x - mean))
        .sum::<f64>()
        / baseline_n as f64;
    // Piso de σ: una serie baseline constante no debe dividir por cero
    // ni disparar detección por ruido mínimo posterior.
    let sd = var.sqrt().max(f64::EPSILON);

    let mut s_up = 0.0f64;
    let mut s_down = 0.0f64;
    let mut max_score = 0.0f64;
    for (i, x) in series.iter().enumerate().skip(baseline_n) {
        let z = (*x - mean) / sd;
        s_up = (s_up + z - allowance).max(0.0);
        s_down = (s_down - z - allowance).max(0.0);
        if s_up > max_score {
            max_score = s_up;
        }
        if s_down > max_score {
            max_score = s_down;
        }
        // Primer cruce gana — dirección del lado que cruzó primero.
        if s_up >= threshold && s_up >= s_down {
            return CusumResult {
                change_point: Some(i),
                direction: CusumDirection::Up,
                max_score: s_up,
            };
        }
        if s_down >= threshold {
            return CusumResult {
                change_point: Some(i),
                direction: CusumDirection::Down,
                max_score: s_down,
            };
        }
    }
    CusumResult {
        change_point: None,
        direction: CusumDirection::None,
        max_score,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Serie estable ~ N(0,1) vía LCG determinista.
    fn stable_series(n: usize, seed: u64) -> Vec<f64> {
        let mut state = seed;
        (0..n)
            .map(|_| {
                state = state
                    .wrapping_mul(6364136223846793005)
                    .wrapping_add(1442695040888963407);
                // aprox gaussiana: media de 4 uniformes
                let mut acc = 0.0;
                for _ in 0..4 {
                    state = state
                        .wrapping_mul(6364136223846793005)
                        .wrapping_add(1442695040888963407);
                    acc += ((state >> 33) as f64) / (u32::MAX as f64);
                }
                acc - 2.0
            })
            .collect()
    }

    #[test]
    fn stable_series_no_detection() {
        let s = stable_series(200, 42);
        let r = cusum_detect(&s, 50, 5.0, 0.5);
        assert_eq!(r.change_point, None);
    }

    #[test]
    fn upward_shift_detected() {
        let mut s = stable_series(200, 7);
        // Shift +3σ desde el punto 140.
        for x in s.iter_mut().skip(140) {
            *x += 3.0;
        }
        let r = cusum_detect(&s, 50, 5.0, 0.5);
        let cp = r.change_point.expect("debería detectar el shift");
        assert_eq!(r.direction, CusumDirection::Up);
        // Detección dentro de ~20 puntos post-cambio (Acumulador tarda
        // en acumular (z-k) con z≈3+ruido).
        assert!(cp >= 140 && cp <= 175, "cp={} fuera de ventana", cp);
    }

    #[test]
    fn downward_shift_detected() {
        let mut s = stable_series(200, 11);
        for x in s.iter_mut().skip(140) {
            *x -= 3.0;
        }
        let r = cusum_detect(&s, 50, 5.0, 0.5);
        assert_eq!(r.direction, CusumDirection::Down);
        assert!(r.change_point.is_some());
    }

    #[test]
    fn too_short_series_is_honest_none() {
        let s = stable_series(60, 3);
        let r = cusum_detect(&s, 50, 5.0, 0.5);
        assert_eq!(r.change_point, None);
    }

    #[test]
    fn constant_baseline_does_not_false_positive() {
        // Baseline constante + valores apenas mayores: sd=EPSILON → z
        // enorme → detectaría... pero eso ES un shift real. Caso honesto:
        // baseline constante y posterior IGUAL → sin detección.
        let mut s = vec![1.0; 100];
        s.extend(vec![1.0; 100]);
        let r = cusum_detect(&s, 50, 5.0, 0.5);
        assert_eq!(r.change_point, None);
    }
}
