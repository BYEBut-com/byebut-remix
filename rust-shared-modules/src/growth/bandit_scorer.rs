//! Bandit scorer — Thompson Sampling determinista sobre stats de atribución.
//!
//! El caller (Express) agrega `growth_attribution_events` y pasa
//! `VariantStats { impressions, conversions }`. El muestreo Beta se hace
//! con un RNG determinista (SplitMix64 + Marsaglia-Tsang) sembrado por
//! `seed ^ hash(variant_id)`: mismo input → misma decisión, testeable.
//!
//! Prior Beta(1,1): variantes sin datos exploran; las que convierten
//! acumulan alpha y el sampler las favorece sin dejar de explorar.

use crate::growth::campaign_spec::AdVariant;
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};

/// Stats de atribución de una variante (ventana de atribución ya aplicada
/// por el caller — el motor no sabe de ventanas de tiempo).
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct VariantStats {
    pub variant_id: String,
    #[serde(default)]
    pub impressions: u64,
    #[serde(default)]
    pub conversions: u64,
    /// Score previo (0..1) usado solo como prior débil cuando no hay stats.
    #[serde(default = "default_weight")]
    pub weight_score: f64,
}

fn default_weight() -> f64 {
    0.5
}

/// SplitMix64 — RNG determinista std-only.
struct SplitMix64(u64);

impl SplitMix64 {
    fn new(seed: u64) -> Self {
        Self(seed)
    }
    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E3779B97F4A7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58476D1CE4E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D049BB133111EB);
        z ^ (z >> 31)
    }
    /// Uniforme en [0,1).
    fn next_f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / (1u64 << 53) as f64
    }
}

/// Gamma(shape, 1) por Marsaglia-Tsang. Requiere shape >= 1
/// (nuestros posteriors son 1+successes / 1+failures → siempre >= 1).
fn sample_gamma(shape: f64, rng: &mut SplitMix64) -> f64 {
    debug_assert!(shape >= 1.0);
    let d = shape - 1.0 / 3.0;
    let c = 1.0 / (9.0 * d).sqrt();
    loop {
        // normal estándar por Box-Muller
        let u1 = rng.next_f64().max(1e-12);
        let u2 = rng.next_f64();
        let z = (-2.0 * u1.ln()).sqrt() * (2.0 * std::f64::consts::PI * u2).cos();
        let v = (1.0 + c * z).powi(3);
        if v <= 0.0 {
            continue;
        }
        let u = rng.next_f64();
        if u < 1.0 - 0.0331 * z.powi(4) || u.ln() < 0.5 * z * z + d * (1.0 - v + v.ln()) {
            return d * v;
        }
    }
}

/// Sample de Beta(alpha, beta) = gamma(a)/(gamma(a)+gamma(b)).
fn sample_beta(alpha: f64, beta: f64, rng: &mut SplitMix64) -> f64 {
    let x = sample_gamma(alpha, rng);
    let y = sample_gamma(beta, rng);
    x / (x + y)
}

fn variant_seed(seed: u64, variant_id: &str) -> u64 {
    let mut h = DefaultHasher::new();
    seed.hash(&mut h);
    variant_id.hash(&mut h);
    h.finish()
}

pub struct BanditScorer;

impl BanditScorer {
    /// Thompson Sampling: sortea un theta ~ Beta(1+conv, 1+imp-conv)
    /// por variante y devuelve la de mayor theta.
    ///
    /// `seed` lo provee el caller (p.ej. hash del request o del día) —
    /// la selección es reproducible para auditoría.
    pub fn select<'a>(
        &self,
        seed: u64,
        candidates: &'a [VariantStats],
    ) -> Option<&'a VariantStats> {
        if candidates.is_empty() {
            return None;
        }

        let mut best: Option<(&VariantStats, f64)> = None;
        for cand in candidates {
            let conversions = cand.conversions.min(cand.impressions);
            let failures = cand.impressions - conversions;

            // Prior débil del weight_score: alpha/beta base en vez de 1,1
            // cuando el operador calibró la variante a mano.
            let base = cand.weight_score.clamp(0.01, 0.99);
            let alpha = 1.0 + conversions as f64 + base * 2.0;
            let beta = 1.0 + failures as f64 + (1.0 - base) * 2.0;

            let mut rng = SplitMix64::new(variant_seed(seed, &cand.variant_id));
            let theta = sample_beta(alpha, beta, &mut rng);

            if best.map(|(_, t)| theta > t).unwrap_or(true) {
                best = Some((cand, theta));
            }
        }
        best.map(|(c, _)| c)
    }
}

/// Atajo para el flujo validate→select del lado Rust:
/// filtra variantes que pasan psych_rules y les hace bandit.
pub fn select_among_valid<'a>(
    scorer: &BanditScorer,
    validator: &crate::growth::psych_rules::PsychRuleValidator,
    seed: u64,
    variants: &'a [AdVariant],
    stats: &[VariantStats],
    exposure: &crate::growth::campaign_spec::UserExposureState,
) -> Result<&'a AdVariant, String> {
    let mut candidates: Vec<&AdVariant> = Vec::new();
    for v in variants {
        if validator.validate(v, exposure).is_ok() {
            candidates.push(v);
        }
    }
    if candidates.is_empty() {
        return Err("ninguna variante pasó las reglas psicológicas".to_string());
    }

    // Mapear stats por variant_id (stats puede traer ids que ya no existen).
    let stat_map: std::collections::HashMap<&str, &VariantStats> =
        stats.iter().map(|s| (s.variant_id.as_str(), s)).collect();
    let owned: Vec<VariantStats> = candidates
        .iter()
        .map(|v| {
            stat_map
                .get(v.id.as_str())
                .map(|s| (*s).clone())
                .unwrap_or_else(|| VariantStats {
                    variant_id: v.id.clone(),
                    impressions: 0,
                    conversions: 0,
                    weight_score: v.weight_score,
                })
        })
        .collect();

    let picked = scorer
        .select(seed, &owned)
        .ok_or_else(|| "bandit sin candidatos".to_string())?;

    candidates
        .iter()
        .find(|v| v.id == picked.variant_id)
        .copied()
        .ok_or_else(|| "variante ganadora no encontrada".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stats(id: &str, imp: u64, conv: u64) -> VariantStats {
        VariantStats {
            variant_id: id.into(),
            impressions: imp,
            conversions: conv,
            weight_score: 0.5,
        }
    }

    #[test]
    fn determinista_mismo_seed_misma_eleccion() {
        let scorer = BanditScorer;
        let cands = vec![stats("a", 100, 5), stats("b", 100, 20)];
        let s1 = scorer.select(42, &cands).unwrap().variant_id.clone();
        let s2 = scorer.select(42, &cands).unwrap().variant_id.clone();
        assert_eq!(s1, s2);
    }

    #[test]
    fn favorece_la_que_mas_convierte_con_datos_suficientes() {
        let scorer = BanditScorer;
        let cands = vec![stats("mala", 1000, 10), stats("buena", 1000, 200)];
        let mut wins = std::collections::HashMap::new();
        for seed in 0..200u64 {
            let pick = scorer.select(seed, &cands).unwrap().variant_id.clone();
            *wins.entry(pick).or_insert(0usize) += 1;
        }
        assert!(wins.get("buena").copied().unwrap_or(0) > wins.get("mala").copied().unwrap_or(0));
    }

    #[test]
    fn sin_datos_todas_son_posibles() {
        let scorer = BanditScorer;
        let cands = vec![stats("a", 0, 0), stats("b", 0, 0), stats("c", 0, 0)];
        let picks: std::collections::HashSet<String> = (0..50u64)
            .map(|s| scorer.select(s, &cands).unwrap().variant_id.clone())
            .collect();
        assert!(picks.len() > 1, "con prior uniforme debe explorar");
    }

    #[test]
    fn conversions_nunca_superan_impressions() {
        let scorer = BanditScorer;
        let cands = vec![stats("rara", 10, 50)];
        assert!(scorer.select(1, &cands).is_some());
    }
}
