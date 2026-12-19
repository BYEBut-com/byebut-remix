use std::fmt;

/// Canal de distribución de una variante creativa.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, serde::Serialize, serde::Deserialize)]
pub enum Channel {
    #[serde(rename = "internal")]
    Internal,
    #[serde(rename = "x")]
    X,
    #[serde(rename = "linkedin")]
    LinkedIn,
    #[serde(rename = "instagram")]
    Instagram,
    #[serde(rename = "youtube")]
    Youtube,
    #[serde(rename = "email")]
    Email,
    #[serde(rename = "whatsapp")]
    WhatsApp,
    #[serde(rename = "meta")]
    Meta,
    #[serde(rename = "offline_qr")]
    OfflineQr,
}

impl Channel {
    pub fn as_str(&self) -> &'static str {
        match self {
            Channel::Internal => "internal",
            Channel::X => "x",
            Channel::LinkedIn => "linkedin",
            Channel::Instagram => "instagram",
            Channel::Youtube => "youtube",
            Channel::Email => "email",
            Channel::WhatsApp => "whatsapp",
            Channel::Meta => "meta",
            Channel::OfflineQr => "offline_qr",
        }
    }
}

/// Origen de la campaña: dogfooding propio, pauta paga, canje o físico.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CampaignOrigin {
    Dogfooding,
    Paid,
    PartnerBarter,
    Offline,
}

/// Sesgo cognitivo formalizado como regla de copy.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BiasType {
    FramingLoss,
    FramingGain,
    SocialProof,
    Anchoring,
    Zeigarnik,
    Scarcity,
    Authority,
    DefaultOnboarding,
}

/// Perfil psicológico/neuromarketing de una variante.
///
/// Los límites numéricos son el "techo ético y de frecuencia": el motor
/// rechaza variantes que violen carga cognitiva, fatiga o falta de opt-in.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct PsychProfile {
    pub code: String,
    pub bias_type: BiasType,
    /// Escala 1..=5. El validador tiene un máximo permitido configurable.
    pub cognitive_load: u8,
    /// Máximo de palabras entre hook + body (lectura rápida).
    pub max_words: usize,
    /// Horas mínimas entre impactos al mismo usuario.
    pub min_cooldown_hours: u32,
    /// Máximo de impactos por usuario en ventana de 7 días.
    pub max_weekly_hits: u8,
    /// false = perfil vetado éticamente; el validador siempre lo rechaza.
    pub is_ethical_ok: bool,
}

/// Variante creativa lista para validar/dispatch.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct AdVariant {
    pub id: String,
    pub channel: Channel,
    pub hook_text: String,
    pub body_text: String,
    pub cta_text: String,
    pub psych_profile: PsychProfile,
    /// Score previo del bandit (fallback cuando no hay stats de atribución).
    #[serde(default)]
    pub weight_score: f64,
}

/// Estado de exposición de un usuario anónimo (hash, sin PII).
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct UserExposureState {
    pub anon_user_hash: String,
    pub hits_last_7_days: u8,
    pub hours_since_last_hit: u32,
    /// Opt-in explícito para mensajería directa (WhatsApp/SMS).
    pub opted_in_direct_messaging: bool,
}

#[derive(Debug)]
pub enum EngineError {
    RuleViolation(String),
    AdapterValidation(String),
    DispatchFailed(String),
}

impl fmt::Display for EngineError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            EngineError::RuleViolation(msg) => write!(f, "Violación de regla: {msg}"),
            EngineError::AdapterValidation(msg) => {
                write!(f, "Error de validación de canal: {msg}")
            }
            EngineError::DispatchFailed(msg) => write!(f, "Error de despacho: {msg}"),
        }
    }
}

impl std::error::Error for EngineError {}
