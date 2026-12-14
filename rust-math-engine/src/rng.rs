//! Generador normal estándar determinístico (Box-Muller) — evita dependencia
//! de rand_distr y mantiene rand 0.8 del workspace.

use rand::Rng;
use rand::rngs::StdRng;

/// Una muestra N(0,1) via Box-Muller. Consume 2 uniforms por muestra
/// (cache implícito no — determinismo simple: cada llamada = 2 draws).
pub(crate) fn standard_normal(rng: &mut StdRng) -> f64 {
    let u1 = rng.gen::<f64>().max(1e-300); // evitar ln(0)
    let u2 = rng.gen::<f64>();
    (-2.0 * u1.ln()).sqrt() * (2.0 * std::f64::consts::PI * u2).cos()
}
