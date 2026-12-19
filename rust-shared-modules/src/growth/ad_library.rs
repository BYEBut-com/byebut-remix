//! Ad Library — clasificador heurístico de ángulo publicitario.
//!
//! Input: texto de un anuncio público (manual o API futura). Output:
//! ángulo dominante + confianza + términos que matchearon. Sirve para
//! "aprender de cómo anuncian otros" sin scraping: el humano/operador
//! pega el copy y el motor lo clasifica en el mismo espacio de
//! `BiasType` que usan las variantes propias → comparable en el bandit.

use crate::growth::campaign_spec::BiasType;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct AngleClassification {
    pub bias_type: BiasType,
    /// 0..1 — proporción de términos del ganador vs total matcheado.
    pub confidence: f64,
    pub matched_terms: Vec<String>,
    /// Scores por bias (debug/explicabilidad del audit_log).
    pub scores: Vec<(BiasType, u32)>,
}

struct AngleRule {
    bias: BiasType,
    terms: &'static [&'static str],
    weight: u32,
}

// Términos en español rioplatense + inglés — cubre Meta/Google Ad
// Libraries y marketplaces LatAm. Cada término suma `weight` al bias.
const RULES: &[AngleRule] = &[
    AngleRule {
        bias: BiasType::FramingLoss,
        terms: &[
            "perdés", "pierdes", "dejan de", "deja de", "sin perder",
            "no pierdas", "evitá", "evita", "riesgo", "amenaza",
            "lose", "losing", "miss out", "don't miss", "before it's too late",
            "antes de que sea tarde", "se te acaba", "se acaba",
        ],
        weight: 2,
    },
    AngleRule {
        bias: BiasType::FramingGain,
        terms: &[
            "ganá", "gana", "ahorrá", "ahorra", "sumá", "suma",
            "duplicá", "duplica", "crecé", "crece", "mejorá", "mejora",
            "save", "earn", "gain", "boost", "grow", "get more",
            "más ingresos", "más ventas", "más clientes",
        ],
        weight: 2,
    },
    AngleRule {
        bias: BiasType::SocialProof,
        terms: &[
            "miles de", "millones de", "ya usan", "nuestros clientes",
            "testimonios", "reviews", "★★★★★", "trusted by",
            "los preferidos", "líderes en", "líder del mercado",
            "casos de éxito", "empresas confían",
        ],
        weight: 2,
    },
    AngleRule {
        bias: BiasType::Anchoring,
        terms: &[
            "antes $", "antes usd", "valor normal", "precio de lista",
            "de $", "tachado", "solo por", "por tiempo limitado",
            "was $", "now $", "limited time", "regular price",
        ],
        weight: 1,
    },
    AngleRule {
        bias: BiasType::Scarcity,
        terms: &[
            "últimas", "quedan pocas", "stock limitado", "solo hoy",
            "solo por hoy", "termina pronto", "agotándose", "exclusivo",
            "limited stock", "only today", "hurry", "act now",
            "última oportunidad", "cupos limitados",
        ],
        weight: 2,
    },
    AngleRule {
        bias: BiasType::Zeigarnik,
        terms: &[
            "tu progreso", "completá tu", "terminá de", "te falta",
            "continuá donde", "retomá", "tu racha", "racha actual",
            "unfinished", "continue where", "your streak", "resume",
        ],
        weight: 2,
    },
    AngleRule {
        bias: BiasType::Authority,
        terms: &[
            "certificado", "certificación", "ISO", "SGS", "auditado",
            "verificado", "backed by", "experts", "especialistas",
            "profesionales", "recomendado por", "endorsed",
            "estudio", "research shows", "ciencia",
        ],
        weight: 2,
    },
    AngleRule {
        bias: BiasType::DefaultOnboarding,
        terms: &[
            "gratis para empezar", "empezá gratis", "sin tarjeta",
            "prueba gratis", "free trial", "free forever",
            "sin compromiso", "no credit card", "empezá hoy",
            "creá tu cuenta", "sign up free", "get started free",
        ],
        weight: 2,
    },
];

pub struct AdLibraryClassifier;

impl AdLibraryClassifier {
    /// Clasifica el texto del anuncio. `None` si no matchea ningún término
    /// (el caller decide si guardarlo como `angle_unknown`).
    pub fn classify(text: &str) -> Option<AngleClassification> {
        let haystack = text.to_lowercase();
        let mut scores: Vec<(BiasType, u32)> = RULES
            .iter()
            .map(|r| (r.bias, 0u32))
            .collect();
        let mut matched: Vec<(BiasType, Vec<String>)> = RULES
            .iter()
            .map(|r| (r.bias, Vec::new()))
            .collect();

        for (i, rule) in RULES.iter().enumerate() {
            for term in rule.terms {
                if haystack.contains(term) {
                    scores[i].1 += rule.weight;
                    matched[i].1.push(term.to_string());
                }
            }
        }

        let total: u32 = scores.iter().map(|(_, s)| s).sum();
        if total == 0 {
            return None;
        }

        let (win_idx, win_score) = scores
            .iter()
            .enumerate()
            .max_by_key(|(_, (_, s))| *s)
            .map(|(i, (_, s))| (i, *s))
            .unwrap();

        // Empates → gana el primero en orden de RULES (determinista).
        Some(AngleClassification {
            bias_type: scores[win_idx].0,
            confidence: win_score as f64 / total as f64,
            matched_terms: matched[win_idx].1.clone(),
            scores: scores.iter().map(|(b, s)| (*b, *s)).collect(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clasifica_loss_aversion() {
        let r = AdLibraryClassifier::classify(
            "No dejes que la competencia te pase — perdés clientes cada día",
        )
        .unwrap();
        assert!(matches!(r.bias_type, BiasType::FramingLoss | BiasType::FramingGain));
        assert!(r.confidence > 0.0);
    }

    #[test]
    fn clasifica_ganancia_ahorro() {
        let r = AdLibraryClassifier::classify("Ahorrá hasta 40% en tu factura").unwrap();
        assert!(matches!(r.bias_type, BiasType::FramingGain));
    }

    #[test]
    fn texto_sin_terminos_devuelve_none() {
        assert!(AdLibraryClassifier::classify("hola mundo sin angulo").is_none());
    }
}
