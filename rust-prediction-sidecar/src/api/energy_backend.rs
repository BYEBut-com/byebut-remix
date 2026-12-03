//! Backend de física energética — primer `PredictorBackend` multi-dim real.
//!
//! Solo vota para `DomainType::EnergySystems` y SOLO en dimensiones propias
//! (`lcoe_usd_mwh`, `capacity_factor`, `payback_years`,
//! `payback_years_discounted`, `energy_price_usd_mwh`,
//! `annual_generation_mwh`) calculadas por fórmulas de ingeniería financiera
//! estándar. El triple canónico (impact/cost/time_hours) queda en 0 — un
//! proyecto energético no tiene "impacto/costo/tiempo" de software y
//! falsearlo contaminaría el aprendizaje de esos dims.
//!
//! Features de entrada (todas en `ctx.features`, unidades explícitas):
//!   - `capex_usd_per_kw`        — inversión por kW instalado (requerido p/ LCOE)
//!   - `capacity_factor`         — fracción 0-1 o porcentaje >1 (se normaliza)
//!   - `opex_usd_per_kw_year`    — opcional, default 0
//!   - `discount_rate`           — opcional, default 0.08 (WACC típico)
//!   - `project_years`           — opcional, default 25
//!   - `energy_price_usd_mwh`    — opcional; habilita `payback_years`
//!   - `capacity_mw`             — opcional; habilita `annual_generation_mwh`
//!
//! Las dims se emiten solo cuando sus inputs están presentes — un backend
//! que no puede calcular un outcome NO lo inventa (misma honestidad que
//! los backends estadísticos con <MIN_SAMPLES).

use std::collections::BTreeMap;

use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::ensemble_forecaster::{PredictionContext, PredictorBackend};
use crate::prediction_modules::learning_engine::EnsembleMember;

/// Horas por año — base de los cálculos de generación.
const HOURS_PER_YEAR: f64 = 8760.0;

pub struct EnergyBackend;

fn feat(ctx: &PredictionContext, name: &str) -> Option<f64> {
    ctx.features.get(name).copied().filter(|v| v.is_finite())
}

/// Capital Recovery Factor: anualiza una inversión en `years` al `rate`.
/// rate=0 → amortización lineal (1/years).
fn capital_recovery_factor(rate: f64, years: f64) -> f64 {
    if years <= 0.0 {
        return 0.0;
    }
    if rate <= 0.0 {
        return 1.0 / years;
    }
    let g = (1.0 + rate).powf(years);
    rate * g / (g - 1.0)
}

impl PredictorBackend for EnergyBackend {
    fn method_id(&self) -> &'static str {
        "energy_physics_v1"
    }

    fn predict(&self, ctx: &PredictionContext) -> Option<EnsembleMember> {
        if ctx.domain != Some(DomainType::EnergySystems) {
            return None;
        }

        let mut outcomes: BTreeMap<String, f64> = BTreeMap::new();

        // Factor de capacidad normalizado a fracción 0-1 (>1 = porcentaje).
        let cf = feat(ctx, "capacity_factor").map(|v| {
            let f = if v > 1.0 { v / 100.0 } else { v };
            f.clamp(0.0, 1.0)
        });
        if let Some(cf) = cf {
            if cf > 0.0 {
                outcomes.insert("capacity_factor".to_string(), cf);
            }
        }

        let capex = feat(ctx, "capex_usd_per_kw").filter(|v| *v > 0.0);
        let opex = feat(ctx, "opex_usd_per_kw_year").unwrap_or(0.0);
        let rate = feat(ctx, "discount_rate").unwrap_or(0.08);
        let years = feat(ctx, "project_years").unwrap_or(25.0);

        // LCOE $/MWh — requiere capex + capacity_factor.
        // (capex × CRF + opex) / (CF × 8760 kWh/kW-año) × 1000.
        if let (Some(capex), Some(cf)) = (capex, cf) {
            if cf > 0.0 {
                let crf = capital_recovery_factor(rate, years);
                let gen_kwh_per_kw_year = cf * HOURS_PER_YEAR;
                let annual_cost_per_kw = capex * crf + opex;
                outcomes.insert(
                    "lcoe_usd_mwh".to_string(),
                    (annual_cost_per_kw / gen_kwh_per_kw_year) * 1000.0,
                );

                // Payback simple — requiere precio de venta de energía.
                // neto anual por kW = generación_MWh × precio − costo anual.
                if let Some(price) = feat(ctx, "energy_price_usd_mwh") {
                    let gen_mwh_per_kw_year = cf * HOURS_PER_YEAR / 1000.0;
                    let net_annual = gen_mwh_per_kw_year * price - annual_cost_per_kw;
                    if net_annual > 0.0 {
                        outcomes.insert(
                            "payback_years".to_string(),
                            capex / net_annual,
                        );
                        // Payback descontado — misma fórmula que AbisaliS:
                        // n = -ln(1 - r·capex/net_annual) / ln(1+r).
                        // Solo converge si r·capex < net_annual (ratio>0);
                        // si no, el proyecto no recupera ni sin descontar
                        // en horizonte razonable → no se emite la dim.
                        if rate > 0.0 {
                            let ratio = 1.0 - rate * capex / net_annual;
                            if ratio > 0.0 {
                                outcomes.insert(
                                    "payback_years_discounted".to_string(),
                                    -ratio.ln() / (1.0 + rate).ln(),
                                );
                            }
                        }
                    }
                }
            }
        }

        // Generación anual — requiere capacidad instalada + CF.
        if let (Some(cap_mw), Some(cf)) = (feat(ctx, "capacity_mw"), cf) {
            if cap_mw > 0.0 && cf > 0.0 {
                outcomes.insert(
                    "annual_generation_mwh".to_string(),
                    cap_mw * cf * HOURS_PER_YEAR / 1000.0,
                );
            }
        }

        // Precio de energía — baseline de PERSISTENCIA (naive forecast:
        // el precio del próximo período = el actual). No es un modelo de
        // predicción: existe para que el oráculo `energy_eia_price` tenga
        // un `predicted` contra el cual medir el `actual` y el aprendizaje
        // por dim `energy_price_usd_mwh` arranque a tener datos. Los
        // backends estadísticas (global_stats/ml_v1) aprenden después.
        if let Some(price) = feat(ctx, "energy_price_usd_mwh") {
            if price > 0.0 {
                outcomes.insert("energy_price_usd_mwh".to_string(), price);
            }
        }

        if outcomes.is_empty() {
            return None; // sin features suficientes — no inventa
        }

        Some(EnsembleMember {
            method_id: "energy_physics_v1".to_string(),
            // Triple en 0 = no vota impact/cost/time (convención legacy:
            // pred>0 = voto). Solo dims propias en `outcomes`.
            predicted_impact: 0.0,
            predicted_cost: 0.0,
            predicted_time_hours: 0.0,
            confidence: 0.55, // fórmula física, sin parámetros aprendidos
            outcomes,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::prediction_modules::ensemble_forecaster::PredictionContext;
    use std::collections::HashMap;

    fn ctx(features: &[(&str, f64)]) -> PredictionContext {
        PredictionContext {
            domain: Some(DomainType::EnergySystems),
            features: features
                .iter()
                .map(|(k, v)| (k.to_string(), *v))
                .collect::<HashMap<_, _>>(),
            timestamp: None,
        }
    }

    #[test]
    fn full_project_emits_all_dims() {
        let b = EnergyBackend;
        let m = b
            .predict(&ctx(&[
                ("capex_usd_per_kw", 1200.0),
                ("capacity_factor", 0.25),
                ("opex_usd_per_kw_year", 15.0),
                ("discount_rate", 0.08),
                ("project_years", 25.0),
                ("energy_price_usd_mwh", 60.0),
                ("capacity_mw", 50.0),
            ]))
            .expect("debería predecir");
        assert!(m.outcomes.contains_key("lcoe_usd_mwh"));
        assert!(m.outcomes.contains_key("capacity_factor"));
        assert!(m.outcomes.contains_key("payback_years"));
        assert!(m.outcomes.contains_key("annual_generation_mwh"));
        // LCOE solar típico ~$40-80/MWh — sanity check de orden.
        let lcoe = m.outcomes["lcoe_usd_mwh"];
        assert!((20.0..200.0).contains(&lcoe), "lcoe={lcoe}");
        // Triple intacto en 0 → no vota dims canónicas.
        assert_eq!(m.predicted_impact, 0.0);
        assert!(m.voted_predictions().iter().all(|(d, _)| *d != "impact"));
    }

    #[test]
    fn missing_features_degrade_honestly() {
        let b = EnergyBackend;
        // Solo CF → solo emite capacity_factor.
        let m = b.predict(&ctx(&[("capacity_factor", 22.0)])).unwrap();
        assert_eq!(m.outcomes.len(), 1);
        assert_eq!(m.outcomes["capacity_factor"], 0.22);
        // Sin features → None.
        assert!(b.predict(&ctx(&[])).is_none());
    }

    #[test]
    fn ignores_other_domains() {
        let b = EnergyBackend;
        let mut c = ctx(&[("capex_usd_per_kw", 1200.0), ("capacity_factor", 0.25)]);
        c.domain = Some(DomainType::Technology);
        assert!(b.predict(&c).is_none());
    }

    #[test]
    fn discounted_payback_only_when_converges() {
        let b = EnergyBackend;
        // Precio alto → payback corto → el descontado converge y es
        // SIEMPRE mayor que el simple (el descuento demora el recupero).
        let m = b
            .predict(&ctx(&[
                ("capex_usd_per_kw", 1200.0),
                ("capacity_factor", 0.25),
                ("discount_rate", 0.08),
                ("project_years", 25.0),
                ("energy_price_usd_mwh", 200.0),
            ]))
            .expect("debería predecir");
        let simple = m.outcomes["payback_years"];
        let disc = m.outcomes["payback_years_discounted"];
        assert!(disc > simple, "discounted={disc} debe ser > simple={simple}");
        assert!(disc > 0.0 && disc < 100.0, "discounted={disc} fuera de rango");

        // Precio bajo → net_annual apenas positivo → ratio <= 0 → la dim
        // NO se emite (honesto: no converge).
        let m2 = b
            .predict(&ctx(&[
                ("capex_usd_per_kw", 1200.0),
                ("capacity_factor", 0.25),
                ("discount_rate", 0.08),
                ("project_years", 25.0),
                ("energy_price_usd_mwh", 60.0),
            ]))
            .expect("debería predecir");
        assert!(m2.outcomes.contains_key("payback_years"));
        assert!(!m2.outcomes.contains_key("payback_years_discounted"));
    }

    #[test]
    fn price_persistence_baseline_emits_energy_price_dim() {
        let b = EnergyBackend;
        let m = b
            .predict(&ctx(&[
                ("capacity_factor", 0.25),
                ("energy_price_usd_mwh", 87.5),
            ]))
            .expect("debería predecir");
        // Persistencia: predicted == input actual.
        assert_eq!(m.outcomes["energy_price_usd_mwh"], 87.5);
        assert_eq!(m.outcomes["capacity_factor"], 0.25);
    }
}
