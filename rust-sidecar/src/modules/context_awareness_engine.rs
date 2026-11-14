//! Context Awareness Engine
//!
//! Tracks project state during chat-build sessions and predicts
//! contextual next steps + AI chips to surface in the IDE.
//!
//! Part of the ByeBut Unicorn Plan - Phase 2 (2026-10-20)

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

// ─── Domain Chip Types ────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum ChipType {
    Auth,
    Database,
    Realtime,
    Charts,
    Payments,
    Ai,
    BrandLogo,
    HeroImage,
    Audio,
    Multilingual,
    Notifications,
    ThreeDimensional,
}

impl ChipType {
    pub fn icon(&self) -> &'static str {
        match self {
            ChipType::Auth => "🔐",
            ChipType::Database => "💾",
            ChipType::Realtime => "🗺️",
            ChipType::Charts => "📊",
            ChipType::Payments => "💳",
            ChipType::Ai => "🧠",
            ChipType::BrandLogo => "🎨",
            ChipType::HeroImage => "🖼️",
            ChipType::Audio => "🎵",
            ChipType::Multilingual => "🌍",
            ChipType::Notifications => "🔔",
            ChipType::ThreeDimensional => "🕹️",
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            ChipType::Auth => "Authentication",
            ChipType::Database => "Database",
            ChipType::Realtime => "Realtime",
            ChipType::Charts => "Charts & Analytics",
            ChipType::Payments => "Payments",
            ChipType::Ai => "AI Features",
            ChipType::BrandLogo => "Brand Logo (BISE)",
            ChipType::HeroImage => "Hero Image (BSRE)",
            ChipType::Audio => "Audio Generation",
            ChipType::Multilingual => "Multilingual (i18n)",
            ChipType::Notifications => "Notifications",
            ChipType::ThreeDimensional => "3D / Games",
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            ChipType::Auth => "auth",
            ChipType::Database => "database",
            ChipType::Realtime => "realtime",
            ChipType::Charts => "charts",
            ChipType::Payments => "payments",
            ChipType::Ai => "ai",
            ChipType::BrandLogo => "brand_logo",
            ChipType::HeroImage => "hero_image",
            ChipType::Audio => "audio",
            ChipType::Multilingual => "multilingual",
            ChipType::Notifications => "notifications",
            ChipType::ThreeDimensional => "3d",
        }
    }
}

// ─── Project State ────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProjectState {
    pub app_name: String,
    pub app_type: String, // "fitness", "ecommerce", "dashboard", "saas", etc.
    pub template: String, // "nextjs", "react", "landing"
    pub generated_files: Vec<String>,
    pub detected_features: Vec<String>, // ["auth", "database", "realtime", "charts"]
    pub enabled_chips: Vec<String>,
    pub created_at: Option<DateTime<Utc>>,
    pub last_updated: Option<DateTime<Utc>>,
    pub total_iterations: u32,
}

impl ProjectState {
    pub fn new(app_name: &str, app_type: &str, template: &str) -> Self {
        ProjectState {
            app_name: app_name.to_string(),
            app_type: app_type.to_string(),
            template: template.to_string(),
            generated_files: Vec::new(),
            detected_features: Vec::new(),
            enabled_chips: Vec::new(),
            created_at: Some(Utc::now()),
            last_updated: Some(Utc::now()),
            total_iterations: 0,
        }
    }

    pub fn has_feature(&self, feature: &str) -> bool {
        self.detected_features
            .iter()
            .any(|f| f.eq_ignore_ascii_case(feature))
    }

    pub fn add_feature(&mut self, feature: &str) {
        if !self.has_feature(feature) {
            self.detected_features.push(feature.to_string());
            self.last_updated = Some(Utc::now());
        }
    }

    pub fn add_files(&mut self, files: Vec<String>) {
        self.generated_files.extend(files);
        self.last_updated = Some(Utc::now());
        self.total_iterations += 1;
    }
}

// ─── User Patterns ────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UserPatterns {
    pub accepted_suggestions: Vec<String>,
    pub rejected_suggestions: Vec<String>,
    pub preferred_chips: HashMap<String, u32>, // chip_type → acceptance_count
    pub total_builds: u32,
    pub avg_features_per_build: f32,
}

impl UserPatterns {
    pub fn record_accepted(&mut self, suggestion_id: &str, chip_type: &str) {
        self.accepted_suggestions.push(suggestion_id.to_string());
        *self
            .preferred_chips
            .entry(chip_type.to_string())
            .or_insert(0) += 1;
    }

    pub fn record_rejected(&mut self, suggestion_id: &str) {
        self.rejected_suggestions.push(suggestion_id.to_string());
    }

    pub fn chip_preference_score(&self, chip_type: &str) -> f32 {
        let accepted = self.preferred_chips.get(chip_type).copied().unwrap_or(0) as f32;
        let rejected = self
            .rejected_suggestions
            .iter()
            .filter(|s| s.contains(chip_type))
            .count() as f32;
        if accepted + rejected == 0.0 {
            0.5 // neutral
        } else {
            accepted / (accepted + rejected)
        }
    }
}

// ─── Next Step Suggestion ─────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NextStep {
    pub id: String,
    pub title: String,
    pub why: String,
    pub alternatives: Vec<String>,
    pub chip_type: String,
    pub priority: u8,          // 1–10, higher = more urgent
    pub action_prompt: String, // Pre-filled prompt the user can send
}

// ─── AI Chip Suggestion ───────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AIChipSuggestion {
    pub id: String,
    pub label: String,
    pub icon: String,
    pub action: String,
    pub chip_type: String,
    pub enabled: bool,       // already active in project
    pub contextual: bool,    // surfaced due to current context
    pub priority_score: f32, // 0.0–1.0
}

// ─── Context Awareness Engine ─────────────────────────────────────────────────

pub struct ContextAwarenessEngine {
    /// Per-session project states. Key = session_id
    projects: Arc<RwLock<HashMap<String, ProjectState>>>,
    /// Global user patterns (persisted in memory for now)
    user_patterns: Arc<RwLock<UserPatterns>>,
}

impl Default for ContextAwarenessEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl ContextAwarenessEngine {
    pub fn new() -> Self {
        ContextAwarenessEngine {
            projects: Arc::new(RwLock::new(HashMap::new())),
            user_patterns: Arc::new(RwLock::new(UserPatterns::default())),
        }
    }

    /// Upsert project state for a session
    pub async fn update_project(&self, session_id: &str, state: ProjectState) {
        let mut projects = self.projects.write().await;
        projects.insert(session_id.to_string(), state);
    }

    /// Get project state for a session
    pub async fn get_project(&self, session_id: &str) -> Option<ProjectState> {
        let projects = self.projects.read().await;
        projects.get(session_id).cloned()
    }

    /// Record user accepting a suggestion
    pub async fn record_accepted(&self, suggestion_id: &str, chip_type: &str) {
        let mut patterns = self.user_patterns.write().await;
        patterns.record_accepted(suggestion_id, chip_type);
    }

    /// Record user rejecting a suggestion
    pub async fn record_rejected(&self, suggestion_id: &str) {
        let mut patterns = self.user_patterns.write().await;
        patterns.record_rejected(suggestion_id);
    }

    /// Infer project type and features from a natural language message
    pub fn infer_from_message(message: &str) -> ProjectState {
        let msg = message.to_lowercase();

        let app_type = if msg.contains("fitness") || msg.contains("workout") || msg.contains("gym")
        {
            "fitness"
        } else if msg.contains("ecommerce")
            || msg.contains("shop")
            || msg.contains("store")
            || msg.contains("tienda")
        {
            "ecommerce"
        } else if msg.contains("dashboard") || msg.contains("admin") || msg.contains("analytics") {
            "dashboard"
        } else if msg.contains("chat") || msg.contains("messaging") || msg.contains("mensajes") {
            "messaging"
        } else if msg.contains("saas")
            || msg.contains("subscription")
            || msg.contains("suscripcion")
        {
            "saas"
        } else if msg.contains("blog") || msg.contains("cms") || msg.contains("content") {
            "content"
        } else if msg.contains("landing") || msg.contains("portfolio") {
            "landing"
        } else {
            "general"
        };

        let template = if msg.contains("react") {
            "react"
        } else if msg.contains("landing") || msg.contains("portfolio") {
            "landing"
        } else {
            "nextjs"
        };

        // Detect features mentioned
        let mut features = Vec::new();
        if msg.contains("login")
            || msg.contains("auth")
            || msg.contains("registro")
            || msg.contains("sign up")
        {
            features.push("auth".to_string());
        }
        if msg.contains("database")
            || msg.contains("base de datos")
            || msg.contains("supabase")
            || msg.contains("firebase")
        {
            features.push("database".to_string());
        }
        if msg.contains("chart")
            || msg.contains("graph")
            || msg.contains("analytics")
            || msg.contains("estadísticas")
        {
            features.push("charts".to_string());
        }
        if msg.contains("realtime")
            || msg.contains("websocket")
            || msg.contains("live")
            || msg.contains("tiempo real")
        {
            features.push("realtime".to_string());
        }
        if msg.contains("payment") || msg.contains("pago") || msg.contains("stripe") {
            features.push("payments".to_string());
        }

        // Derive app name from message heuristics
        let app_name = derive_app_name(&msg, app_type);

        ProjectState {
            app_name,
            app_type: app_type.to_string(),
            template: template.to_string(),
            generated_files: Vec::new(),
            detected_features: features,
            enabled_chips: Vec::new(),
            created_at: Some(Utc::now()),
            last_updated: Some(Utc::now()),
            total_iterations: 0,
        }
    }

    /// Predict the most relevant next steps given the current project state
    pub async fn predict_next_steps(&self, project: &ProjectState) -> Vec<NextStep> {
        let patterns = self.user_patterns.read().await;
        let mut steps: Vec<NextStep> = Vec::new();

        // Always suggest brand identity (BISE) unless already enabled
        if !project.enabled_chips.contains(&"brand_logo".to_string()) {
            steps.push(NextStep {
                id: "next-bise-logo".to_string(),
                title: "🎨 Generar logo con BISE".to_string(),
                why: "Tu app necesita identidad visual. BISE genera un logo determinístico basado en el nombre del proyecto, sin APIs externas.".to_string(),
                alternatives: vec!["Subir logo propio".to_string(), "Usar emoji como favicon".to_string()],
                chip_type: ChipType::BrandLogo.as_str().to_string(),
                priority: 9,
                action_prompt: format!("Genera el logo de {} usando BISE con colores vibrantes", project.app_name),
            });
        }

        // Always suggest hero image (BSRE)
        if !project.enabled_chips.contains(&"hero_image".to_string()) {
            steps.push(NextStep {
                id: "next-bsre-hero".to_string(),
                title: "🖼️ Generar hero image con BSRE".to_string(),
                why: "Una hero image potente aumenta la conversión en +40%. BSRE la genera localmente en Rust, sin costo.".to_string(),
                alternatives: vec!["Unsplash API".to_string(), "IA image API (costo)".to_string()],
                chip_type: ChipType::HeroImage.as_str().to_string(),
                priority: 8,
                action_prompt: format!("Genera una hero image para {} usando BSRE", project.app_name),
            });
        }

        // Auth suggestion
        if !project.has_feature("auth") {
            let score = patterns.chip_preference_score("auth");
            if score >= 0.3 {
                steps.push(NextStep {
                    id: "next-auth".to_string(),
                    title: "🔐 Agregar Authentication".to_string(),
                    why: format!(
                        "Una app de {} necesita perfiles de usuario para personalizar la experiencia.",
                        project.app_type
                    ),
                    alternatives: vec![
                        "Supabase Auth (recomendado)".to_string(),
                        "Firebase Auth".to_string(),
                        "Clerk".to_string(),
                    ],
                    chip_type: ChipType::Auth.as_str().to_string(),
                    priority: 9,
                    action_prompt: "Agrega Supabase Auth con login, signup y perfil de usuario"
                        .to_string(),
                });
            }
        }

        // Database suggestion
        if !project.has_feature("database") {
            let score = patterns.chip_preference_score("database");
            if score >= 0.3 {
                steps.push(NextStep {
                    id: "next-database".to_string(),
                    title: "💾 Agregar Database".to_string(),
                    why: "Sin base de datos los datos se pierden al recargar. Supabase Postgres es la opción más integrada con ByeBut.".to_string(),
                    alternatives: vec![
                        "Supabase Postgres (recomendado)".to_string(),
                        "Firebase Firestore".to_string(),
                        "SQLite local".to_string(),
                    ],
                    chip_type: ChipType::Database.as_str().to_string(),
                    priority: 8,
                    action_prompt: "Agrega Supabase Postgres con las tablas necesarias para esta app".to_string(),
                });
            }
        }

        // Charts for dashboard/fitness/analytics apps
        let needs_charts = matches!(
            project.app_type.as_str(),
            "dashboard" | "fitness" | "analytics" | "saas"
        );
        if needs_charts && !project.has_feature("charts") {
            steps.push(NextStep {
                id: "next-charts".to_string(),
                title: "📊 Agregar Charts & Analytics".to_string(),
                why: format!(
                    "Las apps de {} sin visualización de datos pierden el 60% del valor percibido.",
                    project.app_type
                ),
                alternatives: vec![
                    "Recharts (recomendado, nativo React)".to_string(),
                    "Chart.js".to_string(),
                    "D3.js (avanzado)".to_string(),
                ],
                chip_type: ChipType::Charts.as_str().to_string(),
                priority: 8,
                action_prompt:
                    "Agrega charts de progreso y estadísticas usando Recharts con datos reales"
                        .to_string(),
            });
        }

        // Realtime for messaging/chat apps
        let needs_realtime = matches!(project.app_type.as_str(), "messaging" | "saas")
            || project.has_feature("chat");
        if needs_realtime && !project.has_feature("realtime") {
            steps.push(NextStep {
                id: "next-realtime".to_string(),
                title: "⚡ Agregar Realtime (WebSockets)".to_string(),
                why: "Tu app tiene funcionalidades colaborativas que requieren actualizaciones en tiempo real sin recargar.".to_string(),
                alternatives: vec![
                    "Supabase Realtime (recomendado)".to_string(),
                    "Pusher".to_string(),
                    "Socket.io".to_string(),
                ],
                chip_type: ChipType::Realtime.as_str().to_string(),
                priority: 9,
                action_prompt:
                    "Agrega Supabase Realtime para sincronización en tiempo real entre usuarios"
                        .to_string(),
            });
        }

        // Payments for ecommerce/saas
        let needs_payments = matches!(project.app_type.as_str(), "ecommerce" | "saas");
        if needs_payments && !project.has_feature("payments") {
            steps.push(NextStep {
                id: "next-payments".to_string(),
                title: "💳 Agregar Payments (Stripe)".to_string(),
                why: format!(
                    "Una app de {} sin sistema de pagos no puede monetizarse.",
                    project.app_type
                ),
                alternatives: vec![
                    "Stripe (recomendado)".to_string(),
                    "MercadoPago (LATAM)".to_string(),
                    "BYE Token (crypto)".to_string(),
                ],
                chip_type: ChipType::Payments.as_str().to_string(),
                priority: 7,
                action_prompt: "Integra Stripe con checkout, webhooks y gestión de suscripciones"
                    .to_string(),
            });
        }

        // Multilingual always suggested (ByeBut is global)
        if !project.has_feature("multilingual") && project.total_iterations >= 1 {
            steps.push(NextStep {
                id: "next-i18n".to_string(),
                title: "🌍 Agregar Multilingual (i18n)".to_string(),
                why: "ByeBut opera en LATAM y Europa. i18n (es-UY, en, pt) expande tu mercado 3x."
                    .to_string(),
                alternatives: vec![
                    "next-intl (recomendado)".to_string(),
                    "react-i18next".to_string(),
                ],
                chip_type: ChipType::Multilingual.as_str().to_string(),
                priority: 5,
                action_prompt:
                    "Agrega soporte multilingual con español (Uruguay), inglés y portugués"
                        .to_string(),
            });
        }

        // Sort by priority desc
        steps.sort_by(|a, b| b.priority.cmp(&a.priority));
        steps
    }

    /// Generate contextual AI chips based on project state and message
    pub async fn generate_chips(
        &self,
        project: &ProjectState,
        message: &str,
    ) -> Vec<AIChipSuggestion> {
        let msg = message.to_lowercase();
        let patterns = self.user_patterns.read().await;

        let all_chips = vec![
            (ChipType::BrandLogo, true),
            (ChipType::HeroImage, true),
            (ChipType::Auth, !project.has_feature("auth")),
            (ChipType::Database, !project.has_feature("database")),
            (ChipType::Charts, !project.has_feature("charts")),
            (ChipType::Realtime, !project.has_feature("realtime")),
            (ChipType::Payments, !project.has_feature("payments")),
            (ChipType::Audio, true),
            (ChipType::Notifications, true),
            (ChipType::Multilingual, !project.has_feature("multilingual")),
        ];

        all_chips
            .into_iter()
            .map(|(chip, available)| {
                let contextual = is_chip_contextual(&chip, &msg, project);
                let score = patterns.chip_preference_score(chip.as_str());
                let enabled = project.enabled_chips.contains(&chip.as_str().to_string());

                AIChipSuggestion {
                    id: format!("chip-{}", chip.as_str()),
                    label: chip.label().to_string(),
                    icon: chip.icon().to_string(),
                    action: format!("Agregar {} a {}", chip.label(), project.app_name),
                    chip_type: chip.as_str().to_string(),
                    enabled,
                    contextual: contextual && available,
                    priority_score: if contextual { score + 0.4 } else { score },
                }
            })
            .collect()
    }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

fn derive_app_name(msg: &str, app_type: &str) -> String {
    // Try to extract a noun phrase after "app de", "crea una", "build a", etc.
    let patterns = [
        "app de ",
        "una app ",
        "an app ",
        "build a ",
        "create a ",
        "crea una ",
    ];
    for pat in patterns {
        if let Some(idx) = msg.find(pat) {
            let rest = &msg[idx + pat.len()..];
            let end = rest.find([' ', ',', '.', '\n']).unwrap_or(rest.len());
            let word = &rest[..end];
            if !word.is_empty() && word.len() > 2 {
                let mut name = word.to_string();
                name = name
                    .chars()
                    .enumerate()
                    .map(|(i, c)| if i == 0 { c.to_ascii_uppercase() } else { c })
                    .collect();
                return format!("{}App", name);
            }
        }
    }
    // Fallback to app type
    format!(
        "{}App",
        app_type
            .chars()
            .enumerate()
            .map(|(i, c)| if i == 0 { c.to_ascii_uppercase() } else { c })
            .collect::<String>()
    )
}

fn is_chip_contextual(chip: &ChipType, msg: &str, project: &ProjectState) -> bool {
    match chip {
        ChipType::Auth => {
            msg.contains("login")
                || msg.contains("auth")
                || msg.contains("user")
                || msg.contains("perfil")
                || matches!(project.app_type.as_str(), "saas" | "fitness" | "dashboard")
        }
        ChipType::Database => {
            msg.contains("database")
                || msg.contains("save")
                || msg.contains("guardar")
                || msg.contains("data")
        }
        ChipType::Charts => {
            msg.contains("chart")
                || msg.contains("graph")
                || msg.contains("stats")
                || msg.contains("dashboard")
                || matches!(
                    project.app_type.as_str(),
                    "dashboard" | "fitness" | "analytics"
                )
        }
        ChipType::Realtime => {
            msg.contains("real")
                || msg.contains("live")
                || msg.contains("chat")
                || matches!(project.app_type.as_str(), "messaging")
        }
        ChipType::Payments => {
            msg.contains("pay")
                || msg.contains("pago")
                || msg.contains("checkout")
                || matches!(project.app_type.as_str(), "ecommerce" | "saas")
        }
        ChipType::BrandLogo | ChipType::HeroImage => true, // always contextual
        ChipType::Audio => msg.contains("audio") || msg.contains("music") || msg.contains("sound"),
        ChipType::Multilingual => {
            msg.contains("multi") || msg.contains("i18n") || msg.contains("language")
        }
        ChipType::Notifications => {
            msg.contains("notif")
                || msg.contains("alert")
                || msg.contains("push")
                || matches!(project.app_type.as_str(), "saas" | "fitness")
        }
        ChipType::Ai | ChipType::ThreeDimensional => false,
    }
}

// ─── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_infer_fitness_app() {
        let state = ContextAwarenessEngine::infer_from_message(
            "Crea una app de fitness con dashboard de entrenamiento",
        );
        assert_eq!(state.app_type, "fitness");
        assert_eq!(state.template, "nextjs");
    }

    #[test]
    fn test_infer_ecommerce_app() {
        let state = ContextAwarenessEngine::infer_from_message("Build a shop for handmade jewelry");
        assert_eq!(state.app_type, "ecommerce");
    }

    #[test]
    fn test_infer_features() {
        let state = ContextAwarenessEngine::infer_from_message(
            "Crea app con login, database y charts de analytics",
        );
        assert!(state.has_feature("auth"));
        assert!(state.has_feature("database"));
        assert!(state.has_feature("charts"));
    }

    #[tokio::test]
    async fn test_predict_next_steps_fitness() {
        let engine = ContextAwarenessEngine::new();
        let project = ProjectState::new("FitnessApp", "fitness", "nextjs");
        let steps = engine.predict_next_steps(&project).await;
        assert!(!steps.is_empty());
        let ids: Vec<&str> = steps.iter().map(|s| s.id.as_str()).collect();
        assert!(ids.contains(&"next-bise-logo"));
        assert!(ids.contains(&"next-auth"));
    }

    #[test]
    fn test_chip_type_str() {
        assert_eq!(ChipType::Auth.as_str(), "auth");
        assert_eq!(ChipType::BrandLogo.as_str(), "brand_logo");
    }
}
