//! Validador determinista de reglas psicológicas/neuromarketing.
//!
//! Puro: no hace I/O ni consulta DB. El caller (Express) provee el
//! `UserExposureState` ya agregado desde `growth_attribution_events`.

use crate::growth::campaign_spec::{AdVariant, Channel, EngineError, UserExposureState};

pub struct PsychRuleValidator {
    /// Techo de carga cognitiva permitido (default 4 de 5).
    pub max_allowed_cognitive_load: u8,
}

impl Default for PsychRuleValidator {
    fn default() -> Self {
        Self {
            max_allowed_cognitive_load: 4,
        }
    }
}

impl PsychRuleValidator {
    /// Devuelve TODAS las violaciones (vacío = variante aprobada).
    /// `validate` devuelve solo la primera como `EngineError`.
    pub fn violations(&self, variant: &AdVariant, exposure: &UserExposureState) -> Vec<String> {
        let profile = &variant.psych_profile;
        let mut v: Vec<String> = Vec::new();

        if !profile.is_ethical_ok {
            v.push(format!(
                "Perfil '{}' marcado como no ético.",
                profile.code
            ));
        }

        if profile.cognitive_load == 0 || profile.cognitive_load > self.max_allowed_cognitive_load
        {
            v.push(format!(
                "Carga cognitiva {} fuera del límite permitido (1..={}).",
                profile.cognitive_load, self.max_allowed_cognitive_load
            ));
        }

        let total_words = count_words(&variant.hook_text) + count_words(&variant.body_text);
        if total_words > profile.max_words {
            v.push(format!(
                "Exceso de texto: {total_words} palabras (máximo {}).",
                profile.max_words
            ));
        }

        if exposure.hits_last_7_days >= profile.max_weekly_hits {
            v.push(format!(
                "Tope semanal alcanzado ({}/{}) para hash '{}'.",
                exposure.hits_last_7_days, profile.max_weekly_hits, exposure.anon_user_hash
            ));
        }

        if exposure.hours_since_last_hit < profile.min_cooldown_hours {
            v.push(format!(
                "Cooldown activo: {}h transcurridas (mínimo {}h).",
                exposure.hours_since_last_hit, profile.min_cooldown_hours
            ));
        }

        if variant.channel == Channel::WhatsApp && !exposure.opted_in_direct_messaging {
            v.push("WhatsApp requiere opt-in explícito del usuario.".to_string());
        }

        v
    }

    pub fn validate(
        &self,
        variant: &AdVariant,
        exposure: &UserExposureState,
    ) -> Result<(), EngineError> {
        match self.violations(variant, exposure).into_iter().next() {
            Some(msg) => Err(EngineError::RuleViolation(msg)),
            None => Ok(()),
        }
    }
}

fn count_words(text: &str) -> usize {
    text.split_whitespace().count()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::growth::campaign_spec::{BiasType, PsychProfile};

    fn variant(words: usize) -> AdVariant {
        AdVariant {
            id: "v1".into(),
            channel: Channel::Email,
            hook_text: "hook".into(),
            body_text: vec!["palabra"; words].join(" "),
            cta_text: "cta".into(),
            weight_score: 0.5,
            psych_profile: PsychProfile {
                code: "test".into(),
                bias_type: BiasType::SocialProof,
                cognitive_load: 2,
                max_words: 50,
                min_cooldown_hours: 24,
                max_weekly_hits: 3,
                is_ethical_ok: true,
            },
        }
    }

    fn exposure() -> UserExposureState {
        UserExposureState {
            anon_user_hash: "abc".into(),
            hits_last_7_days: 0,
            hours_since_last_hit: 999,
            opted_in_direct_messaging: false,
        }
    }

    #[test]
    fn aprueba_variante_dentro_de_limites() {
        let v = PsychRuleValidator::default();
        assert!(v.validate(&variant(10), &exposure()).is_ok());
    }

    #[test]
    fn rechaza_exceso_de_palabras() {
        let v = PsychRuleValidator::default();
        let mut var = variant(100);
        var.psych_profile.max_words = 50;
        assert!(v.validate(&var, &exposure()).is_err());
    }

    #[test]
    fn rechaza_carga_cognitiva_alta() {
        let v = PsychRuleValidator::default();
        let mut var = variant(5);
        var.psych_profile.cognitive_load = 5;
        let errs = v.violations(&var, &exposure());
        assert!(errs.iter().any(|e| e.contains("cognitiva")));
    }

    #[test]
    fn rechaza_tope_semanal_y_cooldown() {
        let v = PsychRuleValidator::default();
        let mut exp = exposure();
        exp.hits_last_7_days = 3;
        exp.hours_since_last_hit = 1;
        let errs = v.violations(&variant(5), &exp);
        assert_eq!(errs.len(), 2);
    }

    #[test]
    fn whatsapp_exige_opt_in() {
        let v = PsychRuleValidator::default();
        let mut var = variant(5);
        var.channel = Channel::WhatsApp;
        assert!(v.validate(&var, &exposure()).is_err());
        let mut exp = exposure();
        exp.opted_in_direct_messaging = true;
        assert!(v.validate(&var, &exp).is_ok());
    }

    #[test]
    fn perfil_no_etico_siempre_rechazado() {
        let v = PsychRuleValidator::default();
        let mut var = variant(5);
        var.psych_profile.is_ethical_ok = false;
        assert!(v.validate(&var, &exposure()).is_err());
    }
}
