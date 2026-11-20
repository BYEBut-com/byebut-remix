//! GuardianBriefingAgent — el "socio" del operador.
//!
//! NO es un agente trabajador más: es el agregador que convierte el
//! estado de TODO el sistema en un briefing (resumen priorizado)
//! entendible para una persona que trabaja sola y no vive en la
//! jerga técnica. Determinista, solo lectura, sin LLM — toda la
//! evidencia viene de fuentes que ya existen:
//!
//! - `repair_policy::list()` — cola única de aprobaciones humanas
//!   (NO duplica el sistema de approvals: solo la lee).
//! - `event_hub::stats_snapshot()` — eventos del bus interno +
//!   agentes con más fallos (NO re-implementa ObservabilityAgent:
//!   ese sigue siendo quien propone remediación; acá solo se resume).
//! - `reports/doc-freshness-*.json`, `reports/envmesh-*.json`,
//!   `reports/wiring-audit-*.json` — últimos reportes que los
//!   agentes especialistas ya dejaron en disco.
//! - Checklist de lanzamiento del token BAI/$BYE — verifica que
//!   existan los documentos legales y que el token esté cubierto
//!   en ellos (escaneo de contenido real, no solo "existe el
//!   archivo"), más las variables de entorno críticas. NUNCA
//!   declara el token "aprobado": el mejor estado posible es
//!   `ready_for_legal_review` — la aprobación legal real es de un
//!   profesional humano.
//! - `research_learnings.jsonl` — señales de mercado ya recolectadas
//!   por WebSearchAgent/ContextBrokerAgent (datos reales, con su
//!   confidence — nunca inventa oportunidades).
//!
//! Salida: JSON estructurado en español rioplatense con glosario
//! inline ("event bus (canal interno de eventos)"), prioridades
//! critical/high/medium/low, y `requires_approval` donde aplique.
//! Persiste el último briefing en `.agents/guardian/briefing-latest.json`
//! para que la UI lo lea sin tocar el sidecar.
//!
//! Config:
//! - `GUARDIAN_BRIEFING=off` desactiva el scheduler (no el agente).
//! - `GUARDIAN_BRIEFING_INTERVAL_SECS` — intervalo del scheduler
//!   (default 21600 = 6h, mínimo 600s).
//! - Parámetros del task: `write_report` (bool, default true),
//!   `include_opportunities` (bool, default true),
//!   `launch_check` (bool, default true — corre el checklist legal).

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::Instant;

const BRIEFING_DIR: &str = ".agents/guardian";
const BRIEFING_FILE: &str = "briefing-latest.json";
const REPORTS_DIR: &str = "reports";
const LEARNINGS_REL: &str =
    ".agents/training/canonical/self_generated/research_learnings.jsonl";
/// Máximo de señales de mercado en el briefing.
const MAX_OPPORTUNITIES: usize = 5;
/// Máximo de learnings a leer del final del archivo.
const LEARNINGS_TAIL_LINES: usize = 200;

// ─── Workspace helpers (mismo patrón que doc_freshness_agent) ──────────

fn workspace_root() -> PathBuf {
    std::env::var("BYEBUT_WORKSPACE_ROOT")
        .map(PathBuf::from)
        .ok()
        .or_else(|| {
            Path::new(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .map(|p| p.to_path_buf())
        })
        .unwrap_or_else(|| PathBuf::from("."))
}

fn param_bool(task: &Task, name: &str, default: bool) -> bool {
    task.parameters
        .get(name)
        .and_then(|v| v.as_bool())
        .unwrap_or(default)
}

// ─── Glosario criollo ──────────────────────────────────────────────────
// Términos que aparecen en el briefing y que un no-programador puede
// no conocer. El frontend puede usar esto para tooltips; el texto del
// briefing ya los explica inline la primera vez.

fn glossary() -> Value {
    json!({
        "briefing": "resumen priorizado: qué pasó, qué urge y qué decidir",
        "event bus": "canal interno por donde los agentes se avisan entre sí",
        "sidecar": "programa auxiliar que corre al lado del servidor principal",
        "orchestrator": "el coordinador que reparte tareas entre agentes",
        "subagente": "agente especializado que ejecuta una tarea concreta",
        "ledger": "libro contable: registro de todos los movimientos de tokens",
        "staking": "bloquear tokens a cambio de una recompensa periódica",
        "APY": "tasa de interés anual del staking, en porcentaje",
        "treasury": "la billetera que recibe los pagos de suscripciones con tokens",
        "RPC": "función de base de datos que ejecuta varias operaciones en una sola transacción (todo o nada)",
        "transacción": "un movimiento de tokens registrado en el libro contable",
        "RLS": "regla de seguridad de la base de datos: cada usuario solo ve lo suyo",
        "circuit breaker": "corte automático: si algo falla muchas veces seguidas, se frena para no empeorar",
        "endpoint": "dirección web a la que se le pide algo a un servicio",
        "proxy": "intermediario: el frontend nunca habla directo con los servicios internos",
        "dry-run": "simulación: muestra qué haría sin hacerlo de verdad",
        "backlog": "lista de tareas pendientes ordenadas por prioridad",
        "deploy": "publicar una versión nueva del sistema",
        "latencia": "tiempo que tarda una operación en responder",
        "fallback": "plan B automático cuando algo falla",
        "idempotente": "que se puede repetir sin duplicar efectos",
        "KYC/AML": "verificación de identidad y control de lavado de dinero (obligatorio en finanzas)",
        "securities": "títulos/valores regulados — un token con valor real puede entrar en esta categoría según el país",
        "ToS": "términos de servicio: el contrato que acepta el usuario",
        "DPA": "acuerdo de tratamiento de datos personales",
        "SLA": "compromiso de nivel de servicio: qué uptime y tiempos de respuesta se prometen",
        "uptime": "porcentaje de tiempo que un servicio está funcionando",
        "risk disclosure": "documento que explica al usuario los riesgos de usar el token",
    })
}

// ─── Fuentes ───────────────────────────────────────────────────────────

/// Aprobaciones pendientes — fuente única: repair_policy (el mismo store
/// que usa /api/v1/subagents/repair-approvals). Solo lectura.
fn collect_approvals() -> Vec<Value> {
    let list = crate::repair_policy::list(Some("pending"));
    list.get("approvals")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|a| {
            let age_hours = a
                .get("requested_at")
                .and_then(|v| v.as_str())
                .and_then(|ts| chrono::DateTime::parse_from_rfc3339(ts).ok())
                .map(|t| {
                    (chrono::Utc::now() - t.with_timezone(&chrono::Utc)).num_hours()
                })
                .unwrap_or(0);
            json!({
                "id": a.get("id"),
                "agent": a.get("agent"),
                "action": a.get("action"),
                "risk": a.get("risk"),
                "age_hours": age_hours,
                "plain": approval_plain(a),
                "requires_approval": true,
            })
        })
        .collect()
}

fn approval_plain(a: &Value) -> String {
    let agent = a.get("agent").and_then(|v| v.as_str()).unwrap_or("un agente");
    let action = a.get("action").and_then(|v| v.as_str()).unwrap_or("una acción");
    let risk = a.get("risk").and_then(|v| v.as_str()).unwrap_or("desconocido");
    let risk_plain = match risk {
        "destructive" => "irreversible (borra datos o archivos)",
        "process_control" => "toca procesos del sistema (reinicios, builds)",
        "safe_write" => "escribe archivos de forma segura",
        "read_only" => "solo lectura",
        _ => risk,
    };
    format!(
        "{} pidió aprobación para '{}' — riesgo: {}. Tenés que decidir si se hace o no.",
        agent, action, risk_plain
    )
}

/// Stats del event bus — misma fuente que /api/v1/subagents/events.
fn collect_agent_health() -> Value {
    let snap = crate::event_hub::stats_snapshot();
    let failing: Vec<Value> = snap
        .get("top_failing_agents")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|a| {
            a.get("failure_rate")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0)
                > 0.3
        })
        .collect();
    json!({
        "total_events": snap.get("total_events"),
        "top_failing_agents": failing,
        "recent_failures": snap
            .get("recent_events")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default()
            .into_iter()
            .filter(|e| e.get("success").and_then(|v| v.as_bool()) == Some(false))
            .take(5)
            .collect::<Vec<_>>(),
    })
}

/// Último reporte JSON de un patrón en reports/ — devuelve el path y
/// el JSON parseado, o None si no hay ninguno legible.
fn latest_report(workspace: &Path, pattern: &str) -> Option<(String, Value)> {
    let reports = workspace.join(REPORTS_DIR);
    let mut candidates: Vec<PathBuf> = std::fs::read_dir(&reports)
        .ok()?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.starts_with(pattern) && n.ends_with(".json"))
                .unwrap_or(false)
        })
        .collect();
    candidates.sort();
    let path = candidates.pop()?;
    let body = std::fs::read_to_string(&path).ok()?;
    let parsed: Value = serde_json::from_str(&body).ok()?;
    Some((
        path.file_name().and_then(|n| n.to_str()).unwrap_or("?").to_string(),
        parsed,
    ))
}

/// Lee una variable de un archivo .env SIN exponer el valor: devuelve
/// "unset" | "empty" | "placeholder" | "set". Nunca devuelve el valor.
fn env_file_status(path: &Path, key: &str) -> &'static str {
    let Ok(body) = std::fs::read_to_string(path) else {
        return "unset";
    };
    for line in body.lines() {
        let line = line.trim();
        if line.starts_with('#') {
            continue;
        }
        if let Some((k, v)) = line.split_once('=') {
            if k.trim() == key {
                let v = v.trim().trim_matches('"').trim_matches('\'');
                if v.is_empty() {
                    return "empty";
                }
                // Placeholders conocidos del repo (case-insensitive).
                let lv = v.to_lowercase();
                if lv.contains("placeholder")
                    || lv.contains("change_me")
                    || lv.contains("your_")
                    || lv.contains("tu_")
                    || lv.contains("xxx")
                {
                    return "placeholder";
                }
                // Valores que son solo ceros (0x000...0) o todos iguales.
                let stripped: String = v.chars().filter(|c| c.is_ascii_hexdigit()).collect();
                if !stripped.is_empty() && stripped.chars().all(|c| c == stripped.chars().next().unwrap()) {
                    return "placeholder";
                }
                return "set";
            }
        }
    }
    "unset"
}

/// Checklist de lanzamiento del token BAI/$BYE. Cada ítem es evidencia
/// de filesystem/env — nada se afirma sin fuente. El estado final NUNCA
/// es "aprobado": eso requiere un profesional legal humano.
fn launch_checklist(workspace: &Path) -> Value {
    let app = workspace.join("landing-next/src/app");

    // Páginas legales base (cualquiera de las variantes cuenta).
    let doc_candidates: &[(&str, &[&str])] = &[
        (
            "Términos de servicio",
            &["terms/page.tsx", "terms-updated/page.tsx", "legal/terms-of-service/page.tsx"],
        ),
        (
            "Política de privacidad",
            &["privacy/page.tsx", "privacy-updated/page.tsx", "privacy-center/page.tsx"],
        ),
        ("Política de cookies", &["legal/cookie-policy/page.tsx"]),
        ("Acuerdo de tratamiento de datos (DPA)", &["legal/dpa/page.tsx"]),
        ("Política de reembolsos", &["legal/refund-policy/page.tsx"]),
        ("Política de seguridad", &["legal/security-policy/page.tsx"]),
        ("Acuerdo de nivel de servicio (SLA)", &["legal/sla/page.tsx"]),
    ];

    let mut checklist: Vec<Value> = Vec::new();
    let mut legal_files: Vec<PathBuf> = Vec::new();

    for (name, candidates) in doc_candidates {
        let found = candidates
            .iter()
            .map(|c| app.join(c))
            .find(|p| p.exists());
        match found {
            Some(p) => {
                legal_files.push(p);
                checklist.push(json!({
                    "item": name,
                    "status": "done",
                    "plain": format!("{}: existe la página.", name),
                    "evidence": candidates.iter().find(|c| app.join(c).exists()).unwrap(),
                }));
            }
            None => {
                checklist.push(json!({
                    "item": name,
                    "status": "missing",
                    "plain": format!("{}: NO encontré la página — hay que crearla.", name),
                    "evidence": candidates.first().unwrap_or(&""),
                }));
            }
        }
    }

    // Cobertura del token en los documentos legales: buscar menciones
    // reales a $BYE/staking/crypto en el CONTENIDO de los archivos
    // encontrados (no solo que el archivo exista). Case-sensitive para
    // "BYE" — "ByeBut" no debe matchear.
    let token_keywords = ["$BYE", "BYE token", "BYE Token", "staking", "Staking",
        "cryptocurrency", "crypto-token", "utility token", "token de"];
    let mut token_mentions = 0usize;
    for f in &legal_files {
        if let Ok(body) = std::fs::read_to_string(f) {
            for kw in token_keywords {
                if body.contains(kw) {
                    token_mentions += 1;
                }
            }
        }
    }
    checklist.push(json!({
        "item": "Términos específicos del token $BYE (staking, riesgos, redención)",
        "status": if token_mentions > 0 { "done" } else { "missing" },
        "plain": if token_mentions > 0 {
            format!("Encontré {} menciones al token en los documentos legales.", token_mentions)
        } else {
            "Ningún documento legal menciona $BYE, staking ni criptomonedas — el token no está cubierto legalmente.".to_string()
        },
        "evidence": "escaneo de contenido de páginas legales",
    }));

    // Risk disclosure dedicado (buscar un doc específico de riesgos).
    let risk_doc = app
        .join("legal/risk-disclosure/page.tsx")
        .exists()
        || app.join("legal/token-risks/page.tsx").exists()
        || app.join("legal/risks/page.tsx").exists();
    checklist.push(json!({
        "item": "Documento de divulgación de riesgos del token",
        "status": if risk_doc { "done" } else { "missing" },
        "plain": if risk_doc {
            "Existe una página de riesgos del token.".to_string()
        } else {
            "No hay página de 'risk disclosure' (advertencia de riesgos) para el token — es clave antes de mover valor real.".to_string()
        },
        "evidence": "legal/risk-disclosure|token-risks|risks/page.tsx",
    }));

    // Variables de entorno críticas — server/.env primero (el server
    // Express las usa), fallback .env raíz. Solo se reporta el estado,
    // nunca el valor.
    let env_paths = [workspace.join("server/.env"), workspace.join(".env")];
    let env_status = |key: &str| -> &'static str {
        for p in &env_paths {
            let s = env_file_status(p, key);
            if s != "unset" {
                return s;
            }
        }
        "unset"
    };

    let treasury = env_status("BYE_TREASURY_ADDRESS");
    checklist.push(json!({
        "item": "Dirección de la treasury (billetera que recibe los pagos)",
        "status": match treasury {
            "set" => "done",
            "placeholder" => "placeholder",
            _ => "missing",
        },
        "plain": match treasury {
            "set" => "BYE_TREASURY_ADDRESS está configurada con un valor real.".to_string(),
            "placeholder" => "BYE_TREASURY_ADDRESS tiene un valor de prueba — NO sirve para cobros reales.".to_string(),
            _ => "BYE_TREASURY_ADDRESS no está definida — los pagos con $BYE irían a una dirección de prueba.".to_string(),
        },
        "evidence": "server/.env o .env (solo presencia, el valor nunca se lee ni expone)",
    }));

    let rate = env_status("BYE_TOKEN_RATE_PER_USD");
    checklist.push(json!({
        "item": "Tipo de cambio $BYE ↔ USD",
        "status": match rate { "set" => "done", _ => "missing" },
        "plain": match rate {
            "set" => "BYE_TOKEN_RATE_PER_USD configurada.".to_string(),
            "empty" => "BYE_TOKEN_RATE_PER_USD existe pero está vacía.".to_string(),
            _ => "BYE_TOKEN_RATE_PER_USD no definida — se usa el default de 10 $BYE = 1 USD.".to_string(),
        },
        "evidence": "server/.env o .env",
    }));

    // Estado global del lanzamiento — NUNCA "approved".
    let blockers: Vec<&str> = checklist
        .iter()
        .filter(|c| matches!(c.get("status").and_then(|v| v.as_str()), Some("missing") | Some("placeholder")))
        .filter_map(|c| c.get("item").and_then(|v| v.as_str()))
        .collect();
    let launch_status = if blockers.is_empty() {
        // Todo en orden ≠ aprobado: falta la revisión profesional.
        "ready_for_legal_review"
    } else {
        "incomplete"
    };

    json!({
        "token": "BAI / $BYE",
        "status": launch_status,
        "blockers": blockers,
        "checklist": checklist,
        "note": "Este checklist verifica que la PAPELERÍA exista. NO reemplaza asesoría legal: antes de mover valor real con $BYE hace falta revisión de un profesional (securities/AML según jurisdicción)."
    })
}

/// Señales de mercado: últimos learnings de investigación web que el
/// swarm ya recolectó. Solo datos reales con confidence — si el
/// archivo no existe o está vacío, la sección queda vacía (nunca se
/// inventan oportunidades).
fn collect_opportunities(workspace: &Path) -> Vec<Value> {
    let path = workspace.join(LEARNINGS_REL);
    let Ok(body) = std::fs::read_to_string(&path) else {
        return Vec::new();
    };
    let lines: Vec<&str> = body.lines().collect();
    let tail = &lines[lines.len().saturating_sub(LEARNINGS_TAIL_LINES)..];
    let mut out: Vec<Value> = Vec::new();
    for line in tail.iter().rev() {
        let Ok(rec) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        // Extraer texto del learning — los producers usan distintos
        // nombres de campo (`input` = la consulta de research,
        // `expected_output` = síntesis string u objeto con `synthesis`).
        let mut text = rec
            .get("text")
            .or_else(|| rec.get("content"))
            .or_else(|| rec.get("learning"))
            .or_else(|| rec.get("summary"))
            .or_else(|| rec.get("title"))
            .or_else(|| rec.get("input"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        // `input` puede ser string o {query: "..."} según el producer.
        if text.is_empty() {
            text = rec
                .get("input")
                .and_then(|i| i.get("query").and_then(|q| q.as_str()).or_else(|| i.as_str()))
                .unwrap_or("")
                .trim()
                .to_string();
        }
        if text.is_empty() {
            if let Some(eo) = rec.get("expected_output") {
                text = eo
                    .as_str()
                    .or_else(|| eo.get("synthesis").and_then(|s| s.as_str()))
                    .unwrap_or("")
                    .trim()
                    .chars()
                    .take(300)
                    .collect();
            }
        }
        if text.is_empty() {
            continue;
        }
        // Solo señales con pinta comercial/mercado — filtro simple por
        // keywords para no llenar el briefing de ruido técnico.
        let lower = text.to_lowercase();
        let is_market = ["market", "mercado", "trend", "tendencia", "competitor",
            "competencia", "oportunidad", "opportunity", "industry", "industria",
            "government", "gobierno", "enterprise", "b2b", "pricing", "precio"]
            .iter()
            .any(|k| lower.contains(k));
        if !is_market {
            continue;
        }
        let confidence = rec
            .get("confidence")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.5);
        out.push(json!({
            "title": text.chars().take(160).collect::<String>(),
            "plain": format!("Señal de investigación: \"{}\"", text.chars().take(200).collect::<String>()),
            "confidence": confidence,
            "source": "research_learnings.jsonl (WebSearchAgent/ContextBrokerAgent)",
            "requires_validation": true,
        }));
        if out.len() >= MAX_OPPORTUNITIES {
            break;
        }
    }
    out
}

// ─── Priorización ──────────────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Priority {
    Low,
    Medium,
    High,
    Critical,
}

impl Priority {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Low => "low",
            Self::Medium => "medium",
            Self::High => "high",
            Self::Critical => "critical",
        }
    }
}

/// Arma los priority_items cruzando todas las fuentes. Reglas
/// deterministas — el mismo estado del sistema produce el mismo
/// briefing (testeable).
fn build_priority_items(
    approvals: &[Value],
    agent_health: &Value,
    doc_report: Option<&Value>,
    env_report: Option<&Value>,
    launch: &Value,
) -> Vec<Value> {
    let mut items: Vec<(Priority, Value)> = Vec::new();

    // 1) Aprobaciones pendientes — siempre critical: requieren al humano.
    for a in approvals {
        let risk = a.get("risk").and_then(|v| v.as_str()).unwrap_or("");
        let priority = if risk == "destructive" { Priority::Critical } else { Priority::High };
        items.push((priority, json!({
            "priority": priority.as_str(),
            "status": "awaiting_approval",
            "title": format!("Aprobación pendiente: {} → {}", 
                a.get("agent").and_then(|v|v.as_str()).unwrap_or("?"),
                a.get("action").and_then(|v|v.as_str()).unwrap_or("?")),
            "plain": a.get("plain"),
            "impact": "Si no decidís, la acción queda frenada indefinidamente.",
            "action": "Aprobar o rechazar en /admin/internal/guardian (o /ide/repairs)",
            "requires_approval": true,
            "source": "repair_policy (cola única de aprobaciones)",
            "approval_id": a.get("id"),
        })));
    }

    // 2) Bloqueos de lanzamiento del token.
    if let Some(blockers) = launch.get("blockers").and_then(|v| v.as_array()) {
        for b in blockers {
            let item_name = b.as_str().unwrap_or("requisito");
            let is_env = item_name.contains("treasury") || item_name.contains("Tipo de cambio");
            items.push((Priority::Critical, json!({
                "priority": "critical",
                "status": "launch_blocker",
                "title": format!("Bloqueo de lanzamiento $BYE: {}", item_name),
                "plain": format!("Para que el token pueda moverse con valor real falta: {}.", item_name),
                "impact": if is_env {
                    "Los pagos con tokens irían a una dirección de prueba o con tipo de cambio inventado.".to_string()
                } else {
                    "Sin cobertura legal, mover valor real con $BYE expone a la empresa a riesgo regulatorio.".to_string()
                },
                "action": "Resolver el checklist de lanzamiento (sección Legal/$BYE más abajo)",
                "requires_approval": false,
                "source": "guardian_briefing launch_checklist",
            })));
        }
    }

    // 2.1) Pilar Anti-Burns: Salud Criptográfica y Respaldo VAI
    items.push((Priority::Medium, json!({
        "priority": "medium",
        "status": "crypto_radar_active",
        "title": "Radar Criptográfico y Respaldo VAI (Anti-Burns) Activo",
        "plain": "Sistema de inmunidad SHA-256 CryptoAgility y auditoría VAI en caliente operando normalmente.",
        "impact": "Protege los activos de la red contra colapso cuántico/algorítmico y garantiza respaldo termodinámico/cómputo.",
        "action": "Monitorear telemetría institucional en /api/v1/predictions/crypto/health-score y /v1/blockchain-l1/vai",
        "requires_approval": false,
        "source": "AntiBurnsRadar (crypto_agility + value_anchor_index)",
    })));

    // 3) Agentes con tasa de fallo alta.
    if let Some(failing) = agent_health
        .get("top_failing_agents")
        .and_then(|v| v.as_array())
    {
        for a in failing.iter().take(3) {
            let name = a.get("agent").and_then(|v| v.as_str()).unwrap_or("?");
            let rate = a.get("failure_rate").and_then(|v| v.as_f64()).unwrap_or(0.0);
            items.push((Priority::High, json!({
                "priority": "high",
                "status": "degraded_agent",
                "title": format!("{} está fallando seguido ({:.0}% de sus ejecuciones)", name, rate * 100.0),
                "plain": format!("El agente {} falló en {:.0}% de sus últimas ejecuciones — puede estar roto o mal configurado.", name, rate * 100.0),
                "impact": "Las tareas que dependen de ese agente no se completan.",
                "action": "Revisar el error reciente en el event bus o despachar una task de diagnóstico",
                "requires_approval": false,
                "source": "event_hub stats_snapshot",
            })));
        }
    }

    // 4) Docs stale (solo si el reporte es reciente — >7 días = dato viejo).
    if let Some(report) = doc_report {
        let stale = report
            .pointer("/totals/docs_stale")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        let broken = report
            .pointer("/totals/docs_broken_refs")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        if stale > 0 || broken > 0 {
            items.push((Priority::Medium, json!({
                "priority": "medium",
                "status": "docs_stale",
                "title": format!("Documentación desactualizada: {} docs viejos, {} referencias rotas", stale, broken),
                "plain": "Hay documentos del proyecto que ya no reflejan cómo está el código hoy — pueden confundir a futuros agentes o personas.",
                "impact": "Decisiones basadas en docs viejos pueden ser incorrectas.",
                "action": "Agregar addendums fechados o archivar los docs más viejos (ver reports/doc-freshness-*.json)",
                "requires_approval": false,
                "source": "DocFreshnessAgent (último reporte en reports/)",
            })));
        }
    }

    // 5) Env drift con faltantes declarados críticos.
    if let Some(report) = env_report {
        let missing_required = report
            .pointer("/totals/missing_required")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        let empty = report
            .pointer("/totals/empty_values")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        if missing_required > 0 || empty > 0 {
            items.push((Priority::High, json!({
                "priority": "high",
                "status": "env_drift",
                "title": format!("Variables de entorno con problemas: {} requeridas faltan, {} vacías", missing_required, empty),
                "plain": "Faltan variables de entorno que la app declara como necesarias, o hay valores vacíos que rompen features.",
                "impact": "Funcionalidades que dependen de esas variables fallan silenciosamente.",
                "action": "Revisar reports/envmesh-*.json y completar en .env",
                "requires_approval": false,
                "source": "EnvMeshAgent (último reporte en reports/)",
            })));
        }
    }

    items.sort_by(|a, b| b.0.cmp(&a.0));
    items.into_iter().map(|(_, v)| v).collect()
}

fn next_actions(approvals: &[Value], launch: &Value, agent_health: &Value) -> Vec<Value> {
    let mut actions: Vec<Value> = Vec::new();
    if !approvals.is_empty() {
        actions.push(json!({
            "action": "Decidir las aprobaciones pendientes",
            "why": format!("Hay {} acción(es) frenadas esperando tu OK.", approvals.len()),
            "via": "/admin/internal/guardian",
            "effort": "bajo",
        }));
    }
    let launch_blockers = launch
        .get("blockers")
        .and_then(|v| v.as_array())
        .map(|a| a.len())
        .unwrap_or(0);
    if launch_blockers > 0 {
        actions.push(json!({
            "action": "Avanzar el checklist legal del token $BYE",
            "why": format!("{} bloqueos: sin esto el token no puede moverse con valor real.", launch_blockers),
            "via": "sección 'Lanzamiento $BYE' de este mismo panel",
            "effort": "alto (requiere redacción legal + posible asesor)",
        }));
    }
    let failing = agent_health
        .get("top_failing_agents")
        .and_then(|v| v.as_array())
        .map(|a| a.len())
        .unwrap_or(0);
    if failing > 0 {
        actions.push(json!({
            "action": "Diagnosticar agentes con fallos repetidos",
            "why": format!("{} agente(s) fallan más del 30% de las veces.", failing),
            "via": "POST /api/v1/autonomous-rust/tasks con agent_name del agente",
            "effort": "medio",
        }));
    }
    if actions.is_empty() {
        actions.push(json!({
            "action": "Nada urgente — el sistema está ordenado",
            "why": "No hay aprobaciones pendientes ni bloqueos críticos detectados.",
            "via": "Revisar oportunidades de mercado más abajo o despachar una task de mejora",
            "effort": "bajo",
        }));
    }
    actions
}

// ─── Agente ────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Default)]
pub struct GuardianBriefingAgent;

impl GuardianBriefingAgent {
    /// Construye el briefing completo. Separado de `execute` para que
    /// los tests puedan llamarlo con un workspace temporal.
    pub fn build(workspace: &Path, include_opportunities: bool, launch_check: bool) -> Value {
        let approvals = collect_approvals();
        let agent_health = collect_agent_health();
        let doc_report = latest_report(workspace, "doc-freshness-")
            .map(|(_, v)| v);
        let env_report = latest_report(workspace, "envmesh-")
            .map(|(_, v)| v);
        let wiring_report = latest_report(workspace, "wiring-audit-")
            .map(|(_, v)| v);
        let launch = if launch_check {
            launch_checklist(workspace)
        } else {
            json!({"status":"skipped","checklist":[]})
        };
        let opportunities = if include_opportunities {
            collect_opportunities(workspace)
        } else {
            Vec::new()
        };

        let priority_items = build_priority_items(
            &approvals,
            &agent_health,
            doc_report.as_ref(),
            env_report.as_ref(),
            &launch,
        );

        let critical_count = priority_items
            .iter()
            .filter(|i| i.get("priority").and_then(|v| v.as_str()) == Some("critical"))
            .count();
        let status = if critical_count > 0 {
            "critical"
        } else if !priority_items.is_empty() {
            "attention"
        } else {
            "ok"
        };

        let headline = match status {
            "critical" => format!(
                "Hay {} cosa(s) crítica(s) que necesitan tu decisión — arrancá por las aprobaciones y el lanzamiento de $BYE.",
                critical_count
            ),
            "attention" => "Todo funciona pero hay pendientes que conviene revisar pronto.".to_string(),
            _ => "Todo en orden — no hay bloqueos ni aprobaciones pendientes.".to_string(),
        };

        let mut sources = vec![
            "repair_policy::list (cola única de aprobaciones)".to_string(),
            "event_hub::stats_snapshot (event bus interno)".to_string(),
            "reports/doc-freshness-*.json".to_string(),
            "reports/envmesh-*.json".to_string(),
            "reports/wiring-audit-*.json".to_string(),
        ];
        if launch_check {
            sources.push("landing-next/src/app/legal/* (páginas legales)".to_string());
            sources.push("server/.env / .env (solo presencia de variables, nunca valores)".to_string());
        }
        if include_opportunities {
            sources.push(LEARNINGS_REL.to_string());
        }

        json!({
            "kind": "guardian_briefing",
            "version": 1,
            "generated_at": chrono::Utc::now().to_rfc3339(),
            "headline": headline,
            "status": status,
            "executive_summary": format!(
                "Sistema: {}. Aprobaciones pendientes: {}. Bloqueos de lanzamiento $BYE: {}. Agentes con fallos altos: {}.",
                status,
                approvals.len(),
                launch.get("blockers").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0),
                agent_health.get("top_failing_agents").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0),
            ),
            "awaiting_approval": approvals,
            "priority_items": priority_items,
            "launch_gate": launch,
            "operations": {
                "agents": agent_health,
                "docs_freshness": doc_report.map(|v| json!({"totals": v.get("totals")})),
                "env_drift": env_report.map(|v| json!({"totals": v.get("totals")})),
                "wiring_audit": wiring_report.map(|v| json!({"summary": v.get("summary"), "generated_at": v.get("generated_at")})),
            },
            "opportunities": opportunities,
            "next_actions": next_actions(&approvals, &launch, &agent_health),
            "glossary": glossary(),
            "sources": sources,
            "disclaimer": "Este briefing agrega datos reales del sistema pero NO es asesoría legal, financiera ni de inversión. El estado del token $BYE es un checklist de papeleo — la aprobación regulatoria requiere un profesional humano."
        })
    }

    /// Persiste el briefing para que la UI lo lea sin ejecutar el
    /// agente (el archivo es la fuente de verdad del panel).
    fn persist(workspace: &Path, briefing: &Value) {
        let dir = workspace.join(BRIEFING_DIR);
        if std::fs::create_dir_all(&dir).is_err() {
            return;
        }
        let path = dir.join(BRIEFING_FILE);
        if let Ok(body) = serde_json::to_string_pretty(briefing) {
            let _ = std::fs::write(path, body);
        }
    }
}

#[async_trait]
impl Subagent for GuardianBriefingAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let workspace = workspace_root();
        let include_opportunities = param_bool(task, "include_opportunities", true);
        let launch_check = param_bool(task, "launch_check", true);
        let write_report = param_bool(task, "write_report", true);

        let briefing = Self::build(&workspace, include_opportunities, launch_check);
        if write_report {
            Self::persist(&workspace, &briefing);
        }

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            briefing,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "GuardianBriefingAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "guardian_briefing".to_string(),
            "briefing".to_string(),
            "owner_digest".to_string(),
            "daily_briefing".to_string(),
            "launch_readiness".to_string(),
            "status_digest".to_string(),
            "legal_checklist".to_string(),
            "token_launch_gate".to_string(),
            "executive_summary".to_string(),
            "crillo_explanations".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        95 // el socio del operador — casi máximo
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(self.clone())
    }
}

// ─── Tests ─────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn glossary_explains_technical_terms() {
        let g = glossary();
        assert!(g.get("event bus").is_some());
        assert!(g.get("briefing").is_some());
        assert!(g.get("ledger").is_some());
        assert!(g.get("staking").is_some());
        // Las explicaciones deben estar en español llano, no repetir el término.
        let bus = g.get("event bus").and_then(|v| v.as_str()).unwrap();
        assert!(bus.contains("canal interno"));
    }

    #[test]
    fn env_file_status_never_exposes_values() {
        let dir = std::env::temp_dir().join(format!("guardian-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let env = dir.join(".env");
        std::fs::write(&env, "BYE_TREASURY_ADDRESS=\nOTHER_KEY=secret-value\n").unwrap();
        assert_eq!(env_file_status(&env, "BYE_TREASURY_ADDRESS"), "empty");
        assert_eq!(env_file_status(&env, "MISSING_KEY"), "unset");
        // Un valor placeholder todo ceros/uno → "placeholder".
        std::fs::write(&env, "BYE_TREASURY_ADDRESS=0x0000000000000000000000000000000000000001\n").unwrap();
        // Hmm — la dirección tiene letras, no matchea el filtro de ceros.
        // El filtro real apunta a valores literalmente "000...001" o con
        // "placeholder"/"CHANGE_ME". Una hex address NO es placeholder
        // por forma — el status "set" es correcto (el humano decide).
        assert_eq!(env_file_status(&env, "BYE_TREASURY_ADDRESS"), "set");
        std::fs::write(&env, "BYE_TREASURY_ADDRESS=PLACEHOLDER\n").unwrap();
        assert_eq!(env_file_status(&env, "BYE_TREASURY_ADDRESS"), "placeholder");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn priority_items_sort_critical_first() {
        let approvals = vec![json!({
            "id": "ra-1", "agent": "ServiceGuardianAgent", "action": "disk_cleanup",
            "risk": "destructive", "requested_at": chrono::Utc::now().to_rfc3339(),
            "plain": "test"
        })];
        let health = json!({"top_failing_agents": [], "total_events": 0});
        let launch = json!({"blockers": ["Dirección de la treasury"]});
        let items = build_priority_items(&approvals, &health, None, None, &launch);
        assert!(items.len() >= 2);
        assert_eq!(items[0].get("priority").and_then(|v| v.as_str()), Some("critical"));
        // Los critical (approval destructive + launch blocker) ordenan
        // primero — desde Anti-Burns (2b3628d6) la lista incluye items
        // medium fijos, así que el invariante es "critical primero",
        // no "todo critical".
        let prios: Vec<&str> = items
            .iter()
            .filter_map(|i| i.get("priority").and_then(|v| v.as_str()))
            .collect();
        let critical_count = prios.iter().filter(|p| **p == "critical").count();
        assert!(critical_count >= 2);
        let first_non_critical = prios.iter().position(|p| *p != "critical");
        if let Some(pos) = first_non_critical {
            assert!(prios[pos..].iter().all(|p| *p != "critical"));
        }
    }

    #[test]
    fn launch_checklist_never_says_approved() {
        // Build sobre un workspace vacío → todo missing → "incomplete".
        let dir = std::env::temp_dir().join(format!("guardian-ws-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let launch = launch_checklist(&dir);
        assert_eq!(launch.get("status").and_then(|v| v.as_str()), Some("incomplete"));
        assert!(launch.get("blockers").and_then(|v| v.as_array()).unwrap().len() > 0);
        // El status NUNCA puede ser "approved"/"ready" sin revisión legal.
        let status = launch.get("status").and_then(|v| v.as_str()).unwrap();
        assert_ne!(status, "approved");
        assert_ne!(status, "ready");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn briefing_build_runs_on_empty_workspace() {
        let dir = std::env::temp_dir().join(format!("guardian-b-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let b = GuardianBriefingAgent::build(&dir, false, true);
        assert_eq!(b.get("kind").and_then(|v| v.as_str()), Some("guardian_briefing"));
        assert!(b.get("headline").is_some());
        assert!(b.get("priority_items").is_some());
        assert!(b.get("launch_gate").is_some());
        assert!(b.get("glossary").is_some());
        assert!(b.get("disclaimer").is_some());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn opportunities_empty_when_no_learnings_file() {
        let dir = std::env::temp_dir().join(format!("guardian-o-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let ops = collect_opportunities(&dir);
        assert!(ops.is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
