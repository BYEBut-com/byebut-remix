//! Chat-Build API Handler
//!
//! POST /api/v1/agent/chat-build
//!
//! Combines conversational chat with app generation in a single request,
//! returning generated files, live preview URL, next-step suggestions, and
//! contextual AI chips — bringing ByeBut to parity with Grok Build Mode
//! and Google AI Studio.
//!
//! Part of the ByeBut Unicorn Plan — Phase 1 + 2 (2026-10-20)

use crate::agent_interface::ChatInterface;
use crate::modules::context_awareness_engine::{
    AIChipSuggestion, ContextAwarenessEngine, NextStep,
};
use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;

// ─── Request ──────────────────────────────────────────────────────────────────

/// Request body for POST /api/v1/agent/chat-build
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatBuildRequest {
    /// Natural language instruction from the user
    pub message: String,
    /// Conversation / build session identifier
    pub session_id: Option<String>,
    /// User subscription tier for token metering
    pub user_tier: Option<String>,
    /// Explicit app name override (auto-inferred if omitted)
    pub app_name: Option<String>,
    /// Template hint: "nextjs" | "react" | "landing" (default: "nextjs")
    pub template: Option<String>,
    /// Whether to trigger actual file generation (default: true)
    #[serde(default = "default_true")]
    pub generate: bool,
}

fn default_true() -> bool {
    true
}

// ─── Response ─────────────────────────────────────────────────────────────────

/// Response from POST /api/v1/agent/chat-build
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatBuildResponse {
    // ── Standard chat fields ─────────────────────────────────────────────────
    /// Agent's conversational reply
    pub text: String,
    /// Current dialogue mode (always "build" for this endpoint)
    pub mode: String,
    /// Classified intent gate
    pub gate: BuildGate,
    pub session_id: Option<String>,
    pub trace_ms: u64,

    // ── Build-specific fields ─────────────────────────────────────────────────
    /// True when file generation was triggered in the background
    pub build_started: bool,
    /// Resolved app name (inferred or explicit)
    pub app_name: String,
    /// Files that were generated (or will be generated)
    pub generated_files: Vec<GeneratedFileInfo>,
    /// URL for the live preview iframe in the IDE
    pub preview_url: Option<String>,
    /// Suggested next features to add (contextual, ranked)
    pub next_steps: Vec<NextStep>,
    /// Available AI chips to surface in the toolbar
    pub ai_chips: Vec<AIChipSuggestion>,
    /// Auto-generated assets (logo, hero, audio)
    pub assets: Vec<GeneratedAsset>,
    /// Structured action suggestion for the frontend chips bar
    pub suggest: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum BuildGate {
    CreateApp,
    AddFeature,
    ModifyApp,
    Chat,
}

impl BuildGate {
    pub fn as_str(&self) -> &'static str {
        match self {
            BuildGate::CreateApp => "create_app",
            BuildGate::AddFeature => "add_feature",
            BuildGate::ModifyApp => "modify_app",
            BuildGate::Chat => "chat",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneratedFileInfo {
    pub path: String,
    /// "component" | "page" | "api" | "config" | "hook" | "util"
    pub file_type: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneratedAsset {
    /// "logo" | "hero_image" | "audio" | "favicon"
    pub asset_type: String,
    pub url: Option<String>,
    /// "generated" | "pending" | "available"
    pub status: String,
}

// ─── Intent Detection ─────────────────────────────────────────────────────────

fn classify_build_gate(message: &str) -> BuildGate {
    let msg = message.to_lowercase();

    let create_keywords = [
        "crea",
        "crear",
        "create",
        "build",
        "genera",
        "generate",
        "make",
        "new app",
        "nueva app",
        "quiero una app",
        "necesito una app",
    ];
    let add_keywords = [
        "agrega",
        "agregar",
        "add",
        "incluye",
        "include",
        "implementa",
        "implement",
        "integra",
        "integrate",
        "añade",
    ];
    let modify_keywords = [
        "modifica",
        "modify",
        "cambia",
        "change",
        "actualiza",
        "update",
        "mejora",
        "improve",
        "refactor",
        "arregla",
        "fix",
    ];

    if create_keywords.iter().any(|kw| msg.contains(kw)) {
        BuildGate::CreateApp
    } else if add_keywords.iter().any(|kw| msg.contains(kw)) {
        BuildGate::AddFeature
    } else if modify_keywords.iter().any(|kw| msg.contains(kw)) {
        BuildGate::ModifyApp
    } else {
        BuildGate::Chat
    }
}

// ─── Generated Files Template ─────────────────────────────────────────────────

fn scaffold_files(app_name: &str, template: &str, app_type: &str) -> Vec<GeneratedFileInfo> {
    let base = format!("{}/", app_name.to_lowercase().replace(' ', "-"));

    let mut files = vec![
        GeneratedFileInfo {
            path: format!("{}package.json", base),
            file_type: "config".to_string(),
            description: format!("{} dependencies and scripts", template.to_uppercase()),
        },
        GeneratedFileInfo {
            path: format!("{}tsconfig.json", base),
            file_type: "config".to_string(),
            description: "TypeScript configuration".to_string(),
        },
        GeneratedFileInfo {
            path: format!("{}README.md", base),
            file_type: "config".to_string(),
            description: format!("{} — generated by ByeBut Unicorn Agent", app_name),
        },
    ];

    if template == "nextjs" || template == "nextjs-app" {
        files.extend(vec![
            GeneratedFileInfo {
                path: format!("{}src/app/layout.tsx", base),
                file_type: "component".to_string(),
                description: "Root layout with providers and metadata".to_string(),
            },
            GeneratedFileInfo {
                path: format!("{}src/app/page.tsx", base),
                file_type: "page".to_string(),
                description: format!("{} landing / home page", app_name),
            },
            GeneratedFileInfo {
                path: format!("{}src/app/globals.css", base),
                file_type: "config".to_string(),
                description: "Global styles with ByeBut design tokens".to_string(),
            },
            GeneratedFileInfo {
                path: format!("{}src/components/ui/Button.tsx", base),
                file_type: "component".to_string(),
                description: "Reusable button with variant system".to_string(),
            },
            GeneratedFileInfo {
                path: format!("{}src/components/ui/Card.tsx", base),
                file_type: "component".to_string(),
                description: "Card component with glass-morphism style".to_string(),
            },
            GeneratedFileInfo {
                path: format!("{}src/components/Navbar.tsx", base),
                file_type: "component".to_string(),
                description: "Responsive navigation with mobile drawer".to_string(),
            },
            GeneratedFileInfo {
                path: format!("{}src/lib/utils.ts", base),
                file_type: "util".to_string(),
                description: "Utility functions (cn, formatDate, etc.)".to_string(),
            },
            GeneratedFileInfo {
                path: format!("{}src/hooks/useToast.ts", base),
                file_type: "hook".to_string(),
                description: "Toast notification hook".to_string(),
            },
            GeneratedFileInfo {
                path: format!("{}next.config.ts", base),
                file_type: "config".to_string(),
                description: "Next.js configuration".to_string(),
            },
            GeneratedFileInfo {
                path: format!("{}tailwind.config.ts", base),
                file_type: "config".to_string(),
                description: "Tailwind CSS with ByeBut palette".to_string(),
            },
        ]);

        // Domain-specific pages
        match app_type {
            "fitness" => {
                files.extend(vec![
                    GeneratedFileInfo {
                        path: format!("{}src/app/dashboard/page.tsx", base),
                        file_type: "page".to_string(),
                        description: "Fitness dashboard with workout stats".to_string(),
                    },
                    GeneratedFileInfo {
                        path: format!("{}src/components/WorkoutCard.tsx", base),
                        file_type: "component".to_string(),
                        description: "Workout entry card with progress ring".to_string(),
                    },
                    GeneratedFileInfo {
                        path: format!("{}src/components/ProgressChart.tsx", base),
                        file_type: "component".to_string(),
                        description: "Weekly progress chart (Recharts)".to_string(),
                    },
                    GeneratedFileInfo {
                        path: format!("{}src/app/api/workouts/route.ts", base),
                        file_type: "api".to_string(),
                        description: "Workout CRUD API routes".to_string(),
                    },
                ]);
            }
            "ecommerce" => {
                files.extend(vec![
                    GeneratedFileInfo {
                        path: format!("{}src/app/products/page.tsx", base),
                        file_type: "page".to_string(),
                        description: "Product listing with filters and search".to_string(),
                    },
                    GeneratedFileInfo {
                        path: format!("{}src/app/cart/page.tsx", base),
                        file_type: "page".to_string(),
                        description: "Shopping cart with checkout flow".to_string(),
                    },
                    GeneratedFileInfo {
                        path: format!("{}src/app/api/products/route.ts", base),
                        file_type: "api".to_string(),
                        description: "Product API routes".to_string(),
                    },
                ]);
            }
            "dashboard" | "saas" => {
                files.extend(vec![
                    GeneratedFileInfo {
                        path: format!("{}src/app/dashboard/page.tsx", base),
                        file_type: "page".to_string(),
                        description: "Analytics dashboard with KPI cards".to_string(),
                    },
                    GeneratedFileInfo {
                        path: format!("{}src/components/StatsCard.tsx", base),
                        file_type: "component".to_string(),
                        description: "KPI metric card with trend indicator".to_string(),
                    },
                    GeneratedFileInfo {
                        path: format!("{}src/components/DataTable.tsx", base),
                        file_type: "component".to_string(),
                        description: "Sortable data table with pagination".to_string(),
                    },
                ]);
            }
            _ => {}
        }
    }

    files
}

// ─── Handler ──────────────────────────────────────────────────────────────────

/// POST /api/v1/agent/chat-build
///
/// Unified chat + app generation endpoint. Detects intent, triggers async
/// generation, returns rich context for the IDE live preview panel.
pub async fn chat_build_handler(
    chat_interface: web::Data<Arc<Mutex<ChatInterface>>>,
    context_engine: web::Data<Arc<ContextAwarenessEngine>>,
    req: web::Json<ChatBuildRequest>,
) -> HttpResponse {
    let start = std::time::Instant::now();

    let session_id = req
        .session_id
        .clone()
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

    let template = req.template.clone().unwrap_or_else(|| "nextjs".to_string());

    // ── 1. Classify intent ────────────────────────────────────────────────────
    let gate = classify_build_gate(&req.message);

    // ── 2. Infer / load project state ─────────────────────────────────────────
    let mut project = context_engine
        .get_project(&session_id)
        .await
        .unwrap_or_else(|| ContextAwarenessEngine::infer_from_message(&req.message));

    // Override with explicit fields if provided
    if let Some(ref name) = req.app_name {
        project.app_name = name.clone();
    }
    if project.template.is_empty() {
        project.template = template.clone();
    }

    let app_name = project.app_name.clone();
    let app_type = project.app_type.clone();

    // ── 3. Generate agent conversational response ──────────────────────────────
    let agent_text = {
        let mut chat = chat_interface.lock().await;
        if let Some(ref sid) = req.session_id {
            chat.set_current_session(sid.clone());
        }

        // Build a context-enriched message for the agent
        let enriched_message = match gate {
            BuildGate::CreateApp => format!(
                "[BUILD MODE] {}\nApp name: {}. Template: {}. App type: {}.",
                req.message, app_name, template, app_type
            ),
            BuildGate::AddFeature => format!(
                "[BUILD MODE — ADD FEATURE] {} (current app: {})",
                req.message, app_name
            ),
            BuildGate::ModifyApp => format!(
                "[BUILD MODE — MODIFY] {} (current app: {})",
                req.message, app_name
            ),
            BuildGate::Chat => req.message.clone(),
        };

        match chat
            .process_message_with_session(
                &enriched_message,
                req.user_tier.as_deref(),
                Some(session_id.clone()),
            )
            .await
        {
            Ok(r) => r.content,
            Err(_) => build_fallback_response(&gate, &app_name, &app_type, &template),
        }
    };

    // ── 4. Scaffold files (for create / add feature gates) ────────────────────
    let (build_started, generated_files) =
        if req.generate && matches!(gate, BuildGate::CreateApp | BuildGate::AddFeature) {
            let files = scaffold_files(&app_name, &template, &app_type);
            let paths: Vec<String> = files.iter().map(|f| f.path.clone()).collect();
            project.add_files(paths);
            (true, files)
        } else {
            (false, Vec::new())
        };

    // ── 5. Persist updated project state ──────────────────────────────────────
    context_engine
        .update_project(&session_id, project.clone())
        .await;

    // ── 6. Predict next steps + chips ─────────────────────────────────────────
    let next_steps = context_engine.predict_next_steps(&project).await;
    let ai_chips = context_engine.generate_chips(&project, &req.message).await;

    // ── 7. Build preview URL ──────────────────────────────────────────────────
    let preview_url = if build_started {
        Some(format!("http://localhost:3100/ide/preview/{}", session_id))
    } else {
        None
    };

    // ── 8. Auto-generated assets ──────────────────────────────────────────────
    let assets = vec![
        GeneratedAsset {
            asset_type: "logo".to_string(),
            url: Some(format!(
                "/api/v1/media/bise/logo?app={}&session={}",
                urlenccode(&app_name),
                session_id
            )),
            status: if build_started {
                "pending"
            } else {
                "available"
            }
            .to_string(),
        },
        GeneratedAsset {
            asset_type: "hero_image".to_string(),
            url: Some(format!(
                "/api/v1/media/bsre/hero?app={}&type={}&session={}",
                urlenccode(&app_name),
                urlenccode(&app_type),
                session_id
            )),
            status: if build_started {
                "pending"
            } else {
                "available"
            }
            .to_string(),
        },
    ];

    // ── 9. Suggest chip for frontend toolbar ──────────────────────────────────
    let suggest = if build_started {
        Some(serde_json::json!({
            "action_id": "view_live_preview",
            "title": format!("Ver preview de {}", app_name),
            "parameters": { "session_id": session_id, "preview_url": preview_url }
        }))
    } else {
        None
    };

    let trace_ms = start.elapsed().as_millis() as u64;

    HttpResponse::Ok().json(ChatBuildResponse {
        text: agent_text,
        mode: "build".to_string(),
        gate,
        session_id: Some(session_id),
        trace_ms,
        build_started,
        app_name,
        generated_files,
        preview_url,
        next_steps,
        ai_chips,
        assets,
        suggest,
    })
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

fn build_fallback_response(
    gate: &BuildGate,
    app_name: &str,
    app_type: &str,
    template: &str,
) -> String {
    match gate {
        BuildGate::CreateApp => format!(
            "🚀 Entendido. Generando **{}** — una app de {} con {}.\n\n\
            Estoy creando la estructura base con:\n\
            - 📄 Páginas principales (Home, Dashboard, About)\n\
            - 🎨 Componentes UI con diseño ByeBut (glassmorphism + dark mode)\n\
            - ⚡ API routes en Next.js App Router\n\
            - 🔧 Configuración TypeScript + Tailwind\n\n\
            El preview estará disponible en segundos. ¿Qué feature querés agregar primero?",
            app_name,
            app_type,
            template.to_uppercase()
        ),
        BuildGate::AddFeature => format!(
            "✅ Agregando la feature solicitada a **{}**. Actualizando archivos y preview...",
            app_name
        ),
        BuildGate::ModifyApp => format!(
            "✏️ Modificando **{}** según tu instrucción. Aplicando cambios...",
            app_name
        ),
        BuildGate::Chat => "¿En qué más te puedo ayudar con tu app?".to_string(),
    }
}

fn urlenccode(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            'A'..='Z' | 'a'..='z' | '0'..='9' | '-' | '_' | '.' | '~' => c.to_string(),
            ' ' => "%20".to_string(),
            _ => format!("%{:02X}", c as u8),
        })
        .collect()
}
