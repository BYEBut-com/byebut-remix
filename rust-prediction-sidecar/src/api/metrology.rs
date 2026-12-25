//! Metrología — capa de certificación digital de calibración (interna).
//!
//! Registro de instrumentos → eventos de calibración (puntos medidos +
//! patrón de referencia + incertidumbres) → motor de conformidad
//! (`metrology_engine`: E_n ILAC G8 / banda de seguridad OIML R-76 /
//! tolerancia simple) → certificado JSON canónico (sha256) → anclaje en
//! ByeBut Chain L1 (`kind: "calibration_certificate"`) → verificación.
//!
//! Todo bajo `/api/v1/metrology*` — cubierto por el guard global
//! `x-sidecar-key` (NO está en la lista de exentos del factcheck).
//! Privacidad primero: consumo previsto vía proxy Express con auth de
//! admin; la página pública de verificación es decisión de fase posterior.
//!
//! Auth: `x-sidecar-key` (guard global del sidecar).
//! Store: `BYEBUT_METROLOGY_DB` (default `metrology.db`).
//! Chain: `BYEBUT_CHAIN_URL` (default `http://127.0.0.1:8080`).

use actix_web::{web, HttpRequest, HttpResponse, Responder};
use serde::Deserialize;
use serde_json::json;

use super::{issuer_store as issuers, metrology_engine as engine, metrology_store as store};

fn store_or_503() -> Option<()> {
    store::db().map(|_| ())
}

/// POST genérico al endpoint `/anchor` de la L1 con retry.
/// La L1 puede estar dormida (power governor): `ensure_url` la despierta
/// pero el primer request puede llegar antes de que bindee — por eso
/// timeout generoso (15s) y UN reintento tras re-ensure.
/// Devuelve (anchored, http_status, body).
async fn l1_anchor(
    kind: &str,
    ref_id: &str,
    payload: &serde_json::Value,
) -> (bool, u16, serde_json::Value) {
    let base =
        std::env::var("BYEBUT_CHAIN_URL").unwrap_or_else(|_| "http://127.0.0.1:8080".to_string());
    rust_shared_modules::power::ensure_url(&base).await;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let url = format!("{}/api/v1/blockchain-l1/anchor", base);
    let sign_path = reqwest::Url::parse(&url)
        .map(|u| u.path().to_string())
        .unwrap_or_else(|_| "/api/v1/blockchain-l1/anchor".to_string());
    for attempt in 0..2 {
        let mut req = client.post(&url).json(&json!({"kind": kind, "ref_id": ref_id, "payload": payload}));
        if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
            if !key.is_empty() {
                req = req.header("x-sidecar-key", key);
            }
        }
        req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", &sign_path);
        match req.send().await {
            Ok(resp) => {
                let status = resp.status();
                let body = resp.json::<serde_json::Value>().await.unwrap_or(json!({}));
                return (status.is_success(), status.as_u16(), body);
            }
            Err(e) => {
                if attempt == 0 {
                    rust_shared_modules::power::ensure_url(&base).await;
                    continue;
                }
                return (false, 0, json!({"error": format!("chain_unreachable: {}", e)}));
            }
        }
    }
    (false, 0, json!({"error": "chain_unreachable"}))
}

fn bad_request(msg: impl Into<String>) -> HttpResponse {
    HttpResponse::BadRequest().json(json!({"status": "error", "error": "bad_request", "message": msg.into()}))
}

fn not_found(what: &str) -> HttpResponse {
    HttpResponse::NotFound().json(json!({"status": "error", "error": "not_found", "message": what}))
}

// ============================================================================
// INSTRUMENTS
// ============================================================================

/// POST /api/v1/metrology/instruments
async fn create_instrument(body: web::Json<serde_json::Value>) -> impl Responder {
    if store_or_503().is_none() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"store_unavailable"}));
    }
    let Some(r) = body.get("ref").and_then(|v| v.as_str()) else {
        return bad_request("ref (string) is required");
    };
    if r.trim().is_empty() || r.len() > 128 {
        return bad_request("ref must be 1-128 chars");
    }
    if store::get_instrument(r).is_some() {
        return bad_request(format!("instrument with ref '{}' already exists", r));
    }
    match store::insert_instrument(&body) {
        Some(id) => {
            let inst = store::get_instrument(&id).unwrap_or(json!({}));
            HttpResponse::Created().json(json!({"status":"ok","instrument":inst}))
        }
        None => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":"insert_failed"})),
    }
}

/// GET /api/v1/metrology/instruments?limit=100
async fn list_instruments(req: HttpRequest) -> impl Responder {
    let limit = req
        .query_string()
        .split('&')
        .find_map(|p| p.strip_prefix("limit="))
        .and_then(|v| v.parse::<i64>().ok())
        .unwrap_or(100)
        .clamp(1, 500);
    HttpResponse::Ok().json(json!({
        "status": "ok",
        "instruments": store::list_instruments(limit),
    }))
}

/// GET /api/v1/metrology/instruments/{id}  (id = uuid o ref)
async fn get_instrument(path: web::Path<String>) -> impl Responder {
    match store::get_instrument(&path.into_inner()) {
        Some(inst) => {
            let id = inst["id"].as_str().unwrap_or_default().to_string();
            let events = store::list_events(&id, 50);
            let certs = store::list_certificates(Some(&id), 50);
            HttpResponse::Ok().json(json!({
                "status": "ok",
                "instrument": inst,
                "recent_events": events,
                "recent_certificates": certs,
            }))
        }
        None => not_found("instrument not found"),
    }
}

// ============================================================================
// EVENTS (calibration measurements)
// ============================================================================

#[derive(Debug, Deserialize)]
struct PointIn {
    nominal: Option<f64>,
    unit: Option<String>,
    reference_value: Option<f64>,
    u_ref: Option<f64>,
    measured_value: Option<f64>,
    u_inst: Option<f64>,
    tolerance: Option<f64>,
}

#[derive(Debug, Deserialize)]
struct EventIn {
    measured_at: Option<String>,
    procedure_ref: Option<String>,
    decision_rule: Option<String>,
    guard_band_factor: Option<f64>,
    tolerance: Option<f64>,
    environment: Option<serde_json::Value>,
    reference_standard: Option<serde_json::Value>,
    uncertainty_budget: Option<serde_json::Value>,
    points: Vec<PointIn>,
}

/// POST /api/v1/metrology/instruments/{id}/events
/// Registra una calibración: evalúa cada punto con el motor de conformidad
/// y persiste el evento con veredicto.
async fn create_event(
    path: web::Path<String>,
    body: web::Json<EventIn>,
) -> impl Responder {
    if store_or_503().is_none() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"store_unavailable"}));
    }
    let instrument = match store::get_instrument(&path.into_inner()) {
        Some(i) => i,
        None => return not_found("instrument not found"),
    };
    if body.points.is_empty() {
        return bad_request("points[] is required (at least 1)");
    }
    if body.points.len() > 500 {
        return bad_request("too many points (max 500)");
    }
    let rule_str = body
        .decision_rule
        .as_deref()
        .unwrap_or("ilac_g8_simple_acceptance");
    let Some(rule) = engine::DecisionRule::parse(rule_str) else {
        return bad_request(format!(
            "unknown decision_rule '{}' — valid: ilac_g8_simple_acceptance, oiml_r76_guard_band, simple_tolerance",
            rule_str
        ));
    };
    let guard_factor = body
        .guard_band_factor
        .unwrap_or(0.83)
        .clamp(0.0, 2.0);

    // Evaluar puntos.
    let mut results = Vec::with_capacity(body.points.len());
    let mut points_json = Vec::with_capacity(body.points.len());
    for p in &body.points {
        let unit = p
            .unit
            .clone()
            .or_else(|| instrument["unit"].as_str().map(|s| s.to_string()))
            .unwrap_or_default();
        let pin = engine::CalPointIn {
            nominal: p.nominal,
            unit: unit.clone(),
            reference_value: p.reference_value,
            u_ref: p.u_ref,
            measured_value: p.measured_value,
            u_inst: p.u_inst,
            tolerance: p.tolerance,
        };
        let res = engine::evaluate_point(&pin, rule, body.tolerance, guard_factor);
        points_json.push(json!({
            "nominal": p.nominal,
            "unit": unit,
            "reference_value": p.reference_value,
            "u_ref": p.u_ref,
            "measured_value": p.measured_value,
            "u_inst": p.u_inst,
            "tolerance": p.tolerance,
        }));
        results.push(res);
    }
    let verdict = engine::aggregate_verdict(&results);
    let point_results_json: Vec<serde_json::Value> = results.iter().map(|r| r.to_json()).collect();

    let instrument_id = instrument["id"].as_str().unwrap_or_default().to_string();
    let event_id = match store::insert_event(
        &instrument_id,
        body.measured_at.as_deref(),
        body.procedure_ref.as_deref(),
        rule.as_str(),
        Some(guard_factor),
        body.tolerance,
        body.environment.as_ref(),
        body.reference_standard.as_ref(),
        body.uncertainty_budget.as_ref(),
        &json!(points_json),
        &json!(point_results_json),
        verdict.as_str(),
    ) {
        Some(id) => id,
        None => {
            return HttpResponse::InternalServerError()
                .json(json!({"status":"error","error":"insert_failed"}))
        }
    };

    HttpResponse::Created().json(json!({
        "status": "ok",
        "event_id": event_id,
        "decision_rule": rule.as_str(),
        "verdict": verdict.as_str(),
        "points": point_results_json,
        "summary": {
            "total": results.len(),
            "pass": results.iter().filter(|r| r.status == engine::PointStatus::Pass).count(),
            "fail": results.iter().filter(|r| r.status == engine::PointStatus::Fail).count(),
            "not_evaluable": results.iter().filter(|r| r.status == engine::PointStatus::NotEvaluable).count(),
        }
    }))
}

/// GET /api/v1/metrology/instruments/{id}/events?limit=50
async fn list_events(path: web::Path<String>, req: HttpRequest) -> impl Responder {
    let instrument = match store::get_instrument(&path.into_inner()) {
        Some(i) => i,
        None => return not_found("instrument not found"),
    };
    let limit = req
        .query_string()
        .split('&')
        .find_map(|p| p.strip_prefix("limit="))
        .and_then(|v| v.parse::<i64>().ok())
        .unwrap_or(50)
        .clamp(1, 200);
    let id = instrument["id"].as_str().unwrap_or_default().to_string();
    HttpResponse::Ok().json(json!({
        "status": "ok",
        "events": store::list_events(&id, limit),
    }))
}

/// GET /api/v1/metrology/events/{id}
async fn get_event(path: web::Path<String>) -> impl Responder {
    match store::get_event(&path.into_inner()) {
        Some(e) => HttpResponse::Ok().json(json!({"status":"ok","event":e})),
        None => not_found("event not found"),
    }
}

// ============================================================================
// CERTIFICATES
// ============================================================================

#[derive(Debug, Deserialize)]
struct CertificateIn {
    instrument_id: Option<String>,
    event_id: Option<String>,
    valid_until: Option<String>,
    issuer: Option<serde_json::Value>,
    supersedes: Option<String>,
    /// Evidencia pesada referenciada por hash ({type, sha256, uri}) —
    /// las URLs apuntan a storage externo; el envelope solo lleva hashes.
    /// Máx 50 entradas, cada sha256 debe ser hex de 64 chars.
    evidence: Option<Vec<serde_json::Value>>,
}

/// POST /api/v1/metrology/certificates
/// Emite un certificado de calibración: construye el envelope canónico,
/// hashea (sha256) y ancla en la L1 (`calibration_certificate`).
async fn create_certificate(body: web::Json<CertificateIn>) -> impl Responder {
    if store_or_503().is_none() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"store_unavailable"}));
    }
    // Bootstrap del issuer ByeBut (trusted service) — idempotente.
    let _ = issuers::ensure_byebut_issuer();
    let (Some(inst_ref), Some(evt_ref)) = (&body.instrument_id, &body.event_id) else {
        return bad_request("instrument_id and event_id are required");
    };
    let instrument = match store::get_instrument(inst_ref) {
        Some(i) => i,
        None => return not_found("instrument not found"),
    };
    let event = match store::get_event(evt_ref) {
        Some(e) => e,
        None => return not_found("event not found"),
    };
    // El evento debe pertenecer al instrumento.
    if event["instrument_id"].as_str() != instrument["id"].as_str() {
        return bad_request("event does not belong to instrument");
    }

    let now = chrono::Utc::now();
    let issued_at = now.to_rfc3339();
    // Vigencia default: 12 meses (convención habitual de calibración).
    let valid_until = body.valid_until.clone().unwrap_or_else(|| {
        (now + chrono::Duration::days(365)).format("%Y-%m-%d").to_string()
    });
    // Validar evidence[]: {type, sha256 (64-hex), uri?} — el envelope
    // canónico hashea estos punteros, no los blobs (límite L1 256KB).
    let evidence = body.evidence.clone().unwrap_or_default();
    if evidence.len() > 50 {
        return bad_request("too many evidence entries (max 50)");
    }
    for ev in &evidence {
        let sha = ev.get("sha256").and_then(|v| v.as_str()).unwrap_or("");
        let is_hex64 = sha.len() == 64
            && sha.chars().all(|c| c.is_ascii_hexdigit());
        if !is_hex64 {
            return bad_request("each evidence entry requires sha256 (64 hex chars)");
        }
    }

    let certificate_id = format!("mc_{}", uuid::Uuid::new_v4().simple());
    let issuer = body.issuer.clone().unwrap_or_else(|| {
        json!({
            "did": "did:web:byebut.com",
            "legal_name": "ByeBut",
            "role": "verification_authority"
        })
    });

    // Envelope canónico (metrology-cert/v1).
    let envelope = json!({
        "v": 1,
        "type": "calibration_certificate",
        "schema": "byebut/metrology-cert/v1",
        "id": format!("urn:byebut:metrology:{}", certificate_id),
        "certificate_id": certificate_id.clone(),
        "issued_at": issued_at,
        "valid_from": now.format("%Y-%m-%d").to_string(),
        "valid_until": valid_until,
        "subject": {
            "kind": instrument["kind"],
            "ref": instrument["ref"],
            "serial": instrument["serial"],
            "description": instrument["description"],
            "instrument_class": instrument["instrument_class"],
            "range": instrument["range"],
            "unit": instrument["unit"],
            "resolution": instrument["resolution"],
            "location": instrument["location"],
        },
        "measurement": {
            "procedure_ref": event["procedure_ref"],
            "decision_rule": event["decision_rule"],
            "guard_band_factor": event["guard_band_factor"],
            "environment": event["environment"],
            "points": event["point_results"],
            "verdict": event["verdict"],
            "uncertainty_budget": event["uncertainty_budget"],
            "measured_at": event["measured_at"],
        },
        "traceability": {
            "reference_standard": event["reference_standard"],
        },
        "issuer": issuer,
        "domain_pack": "metrology.calibration",
        "evidence": evidence,
        "supersedes": body.supersedes,
        "status_ref": serde_json::Value::Null,
        "note": "Capa de verificación digital: la calibración física fue realizada por el laboratorio emisor bajo el patrón de referencia declarado. Este certificado prueba integridad del dato y conformidad calculada — no constituye acreditación OUA.",
    });

    let canonical_hash = engine::canonical_hash(&envelope);
    let envelope_str = engine::canonicalize(&envelope);

    let valid_from = now.format("%Y-%m-%d").to_string();
    let row_id = match store::insert_certificate(
        &certificate_id,
        instrument["id"].as_str().unwrap_or_default(),
        event["id"].as_str().unwrap_or_default(),
        &canonical_hash,
        &envelope_str,
        Some(valid_from.as_str()),
        Some(valid_until.as_str()),
    ) {
        Some(id) => id,
        None => {
            return HttpResponse::InternalServerError()
                .json(json!({"status":"error","error":"insert_failed"}))
        }
    };
    let _ = row_id;

    // Anclaje en L1 (se espera respuesta — el claim "certificado emitido"
    // solo es verificable si el anclaje realmente ocurrió; si la chain
    // está caída se reporta honestamente, mismo criterio que
    // calibration_anchor_handler).
    let (anchored, chain_status, anchor_resp) =
        l1_anchor("calibration_certificate", &canonical_hash, &envelope).await;
    if anchored {
        store::mark_certificate_anchored(&canonical_hash, &anchor_resp);
    }

    // Supersesión: si el nuevo cert referencia a uno anterior, el viejo
    // queda 'superseded' (DB autoritativo) + evento anclado en L1.
    let mut superseded = serde_json::Value::Null;
    if anchored {
        if let Some(old_ref) = body.supersedes.as_deref() {
            if let Some(old) = store::get_certificate(old_ref) {
                if let Some(old_hash) = old["canonical_hash"].as_str() {
                    let reason = format!("superseded_by:{}", certificate_id);
                    if store::set_cert_status(old_hash, "superseded", Some(&reason), Some("metrology_api")) {
                        let ok = anchor_status_event(
                            old_hash,
                            "superseded",
                            Some(&reason),
                            "metrology_api",
                        )
                        .await;
                        superseded = json!({
                            "canonical_hash": old_hash,
                            "status": "superseded",
                            "status_anchored": ok,
                        });
                    }
                }
            }
        }
    }

    HttpResponse::Created().json(json!({
        "status": "ok",
        "certificate_id": certificate_id,
        "canonical_hash": canonical_hash,
        "anchored": anchored,
        "chain_status": chain_status,
        "anchor_response": anchor_resp,
        "verify": {
            "local": format!("GET /api/v1/metrology/verify/{}", canonical_hash),
            "chain": format!("GET /api/v1/blockchain-l1/anchor/calibration_certificate/{}", canonical_hash),
            "public_page": format!("/verify/{}", canonical_hash),
        },
        "vc": format!("GET /api/v1/metrology/certificates/{}/vc", certificate_id),
        "envelope": serde_json::from_str::<serde_json::Value>(&envelope_str).unwrap_or(json!({})),
        "superseded": superseded,
    }))
}

/// GET /api/v1/metrology/certificates?instrument_id=&limit=
async fn list_certificates(req: HttpRequest) -> impl Responder {
    let qs = req.query_string();
    let get = |k: &str| -> Option<String> {
        qs.split('&')
            .find_map(|p| p.strip_prefix(&format!("{}=", k)))
            .map(|v| v.to_string())
    };
    let limit = get("limit")
        .and_then(|v| v.parse::<i64>().ok())
        .unwrap_or(100)
        .clamp(1, 500);
    HttpResponse::Ok().json(json!({
        "status": "ok",
        "certificates": store::list_certificates(get("instrument_id").as_deref(), limit),
    }))
}

/// GET /api/v1/metrology/certificates/{id}  (id | certificate_id | hash)
async fn get_certificate(path: web::Path<String>) -> impl Responder {
    match store::get_certificate(&path.into_inner()) {
        Some(c) => HttpResponse::Ok().json(json!({"status":"ok","certificate":c})),
        None => not_found("certificate not found"),
    }
}

/// POST /api/vc/issue-document en el monolito rust-sidecar (:8080 —
/// mismo host que la L1, `BYEBUT_CHAIN_URL`). Devuelve (ok, status, body).
async fn vc_issue_document(payload: &serde_json::Value) -> (bool, u16, serde_json::Value) {
    let base =
        std::env::var("BYEBUT_CHAIN_URL").unwrap_or_else(|_| "http://127.0.0.1:8080".to_string());
    rust_shared_modules::power::ensure_url(&base).await;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let url = format!("{}/api/vc/issue-document", base);
    let sign_path = reqwest::Url::parse(&url)
        .map(|u| u.path().to_string())
        .unwrap_or_else(|_| "/api/vc/issue-document".to_string());
    for attempt in 0..2 {
        let mut req = client.post(&url).json(payload);
        if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
            if !key.is_empty() {
                req = req.header("x-sidecar-key", key);
            }
        }
        req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", &sign_path);
        match req.send().await {
            Ok(resp) => {
                let status = resp.status();
                let body = resp.json::<serde_json::Value>().await.unwrap_or(json!({}));
                return (status.is_success(), status.as_u16(), body);
            }
            Err(e) => {
                if attempt == 0 {
                    rust_shared_modules::power::ensure_url(&base).await;
                    continue;
                }
                return (false, 0, json!({"error": format!("vc_sidecar_unreachable: {}", e)}));
            }
        }
    }
    (false, 0, json!({"error": "vc_sidecar_unreachable"}))
}

/// GET /api/v1/metrology/certificates/{id}/vc
/// Emite la Verifiable Credential W3C (firmada Ed25519 por el issuer
/// ByeBut) del certificado. Idempotente: la primera emisión se persiste
/// en mt_certificates y las siguientes llamadas la re-sirven — un
/// certificado nunca tiene dos VC vigentes con distinto vc_id.
async fn certificate_vc(path: web::Path<String>) -> impl Responder {
    if store_or_503().is_none() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"store_unavailable"}));
    }
    let cert = match store::get_certificate(&path.into_inner()) {
        Some(c) => c,
        None => return not_found("certificate not found"),
    };
    let canonical_hash = cert["canonical_hash"].as_str().unwrap_or_default().to_string();

    // Ya emitida → devolver la persistida (idempotencia real).
    if cert["vc_id"].is_string() && cert["vc"].is_object() {
        return HttpResponse::Ok().json(json!({
            "status": "ok",
            "vc_id": cert["vc_id"],
            "verifiable_credential": cert["vc"],
            "cached": true,
            "verify": {
                "vc": "POST /api/vc/verify {verifiable_credential}",
                "certificate": format!("GET /api/v1/metrology/verify/{}", canonical_hash),
            },
        }));
    }

    let envelope = &cert["envelope"];
    if envelope.is_null() {
        return HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":"envelope_missing"}));
    }
    let subject_id = envelope["id"]
        .as_str()
        .unwrap_or_else(|| canonical_hash.as_str())
        .to_string();
    let certificate_id = cert["certificate_id"].as_str().unwrap_or_default().to_string();

    // Expiración de la VC = valid_until del certificado (clamp 1..3650 días).
    let expiration_days = cert["valid_until"]
        .as_str()
        .and_then(|s| chrono::NaiveDate::parse_from_str(s, "%Y-%m-%d").ok())
        .map(|d| {
            let days = (d - chrono::Utc::now().date_naive()).num_days().clamp(1, 3650);
            days as u32
        });

    let instrument = &envelope["subject"];
    let measurement = &envelope["measurement"];
    let issuer = &envelope["issuer"];
    let claims = json!({
        "canonical_hash": canonical_hash,
        "certificate_id": certificate_id,
        "schema": envelope["schema"],
        "verdict": measurement["verdict"],
        "decision_rule": measurement["decision_rule"],
        "valid_from": envelope["valid_from"],
        "valid_until": envelope["valid_until"],
        "instrument": {
            "ref": instrument["ref"],
            "serial": instrument["serial"],
            "kind": instrument["kind"],
            "instrument_class": instrument["instrument_class"],
            "unit": instrument["unit"],
        },
        "issuer_did": issuer["did"],
        "issuer_name": issuer["legal_name"],
        "domain_pack": envelope["domain_pack"],
        "verify_url": format!("/verify/{}", canonical_hash),
    });

    let payload = json!({
        "subject_id": subject_id,
        "subject_type": "CalibrationCertificate",
        "vc_type": "CalibrationCertificate",
        "claims": claims.as_object().cloned().unwrap_or_default(),
        "certificate_id": certificate_id,
        "expiration_days": expiration_days,
    });

    let (ok, status, body) = vc_issue_document(&payload).await;
    if !ok {
        return HttpResponse::BadGateway().json(json!({
            "status": "error",
            "error": "vc_issuance_failed",
            "http_status": status,
            "detail": body,
        }));
    }
    let vc_id = body["vc_id"].as_str().unwrap_or_default().to_string();
    let vc = body["verifiable_credential"].clone();
    // Persistir para idempotencia — si falla el store igual devolvemos la VC.
    let _ = store::set_certificate_vc(&canonical_hash, &vc_id, &vc);

    HttpResponse::Ok().json(json!({
        "status": "ok",
        "vc_id": vc_id,
        "verifiable_credential": vc,
        "cached": false,
        "verify": {
            "vc": "POST /api/vc/verify {verifiable_credential}",
            "certificate": format!("GET /api/v1/metrology/verify/{}", canonical_hash),
        },
    }))
}

#[derive(Debug, Deserialize)]
struct RevokeIn {
    reason: Option<String>,
    status: Option<String>, // revoked | superseded (default revoked)
}

/// Ancla un evento `certificate_status` en la L1 (best-effort).
/// Devuelve true si la chain aceptó el anchor.
async fn anchor_status_event(
    canonical_hash: &str,
    status: &str,
    reason: Option<&str>,
    by: &str,
) -> bool {
    let status_payload = json!({
        "cert_hash": canonical_hash,
        "status": status,
        "reason": reason,
        "at": chrono::Utc::now().to_rfc3339(),
        "by": by,
    });
    let (anchored, _, _) = l1_anchor(
        "certificate_status",
        &format!("{}:{}", canonical_hash, status),
        &status_payload,
    )
    .await;
    anchored
}

/// POST /api/v1/metrology/certificates/{id}/revoke
/// Marca el certificado como revoked/superseded y ancla el evento de
/// estado en la L1 (kind `certificate_status`) — prueba pública de que
/// el estado cambió y cuándo.
async fn revoke_certificate(
    path: web::Path<String>,
    body: web::Json<RevokeIn>,
) -> impl Responder {
    if store_or_503().is_none() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"store_unavailable"}));
    }
    let cert = match store::get_certificate(&path.into_inner()) {
        Some(c) => c,
        None => return not_found("certificate not found"),
    };
    let hash = cert["canonical_hash"].as_str().unwrap_or_default().to_string();
    let new_status = body
        .status
        .as_deref()
        .map(|s| match s {
            "superseded" => "superseded",
            _ => "revoked",
        })
        .unwrap_or("revoked");
    if !store::set_cert_status(&hash, new_status, body.reason.as_deref(), Some("metrology_api")) {
        return HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":"status_update_failed"}));
    }

    // Anclar evento de estado (best-effort — el status DB ya es autoritativo).
    let anchored = anchor_status_event(&hash, new_status, body.reason.as_deref(), "metrology_api").await;

    HttpResponse::Ok().json(json!({
        "status": "ok",
        "certificate_id": cert["certificate_id"],
        "canonical_hash": hash,
        "new_status": new_status,
        "status_anchored": anchored,
    }))
}

// ============================================================================
// ISSUER REGISTRY (trust layer — quién puede emitir qué)
// ============================================================================

fn issuer_store_or_503() -> bool {
    issuers::db().is_some()
}

#[derive(Debug, Deserialize)]
struct IssuerIn {
    did: String,
    legal_name: String,
    jurisdiction: String,
    kind: Option<String>, // lab | org | person | authority (default lab)
}

/// POST /api/v1/metrology/issuers
async fn create_issuer(body: web::Json<IssuerIn>) -> impl Responder {
    if !issuer_store_or_503() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"issuer_store_unavailable"}));
    }
    let did = body.did.trim();
    if did.is_empty() || did.len() > 256 || !did.starts_with("did:") {
        return bad_request("did must be a DID string (did:...) up to 256 chars");
    }
    if issuers::issuer_id_by_did(did).is_some() {
        return bad_request(format!("issuer with did '{}' already registered", did));
    }
    let kind = body.kind.as_deref().unwrap_or("lab");
    if !matches!(kind, "lab" | "org" | "person" | "authority") {
        return bad_request("kind must be lab|org|person|authority");
    }
    match issuers::create_issuer(did, body.legal_name.trim(), body.jurisdiction.trim(), kind) {
        Some(id) => {
            let issuer = issuers::get_issuer(&id).unwrap_or(json!({}));
            HttpResponse::Created().json(json!({"status":"ok","issuer":issuer}))
        }
        None => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":"insert_failed"})),
    }
}

/// GET /api/v1/metrology/issuers?status=&limit=
async fn list_issuers(req: HttpRequest) -> impl Responder {
    if !issuer_store_or_503() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"issuer_store_unavailable"}));
    }
    let q = req.query_string();
    let get = |key: &str| {
        q.split('&')
            .find_map(|p| p.strip_prefix(&format!("{}=", key)))
            .map(|v| v.to_string())
    };
    let limit = get("limit").and_then(|v| v.parse::<i64>().ok()).unwrap_or(100).clamp(1, 500);
    let status = get("status").filter(|s| !s.is_empty());
    HttpResponse::Ok().json(json!({
        "status": "ok",
        "issuers": issuers::list_issuers(status.as_deref(), limit),
    }))
}

/// GET /api/v1/metrology/issuers/{id} — issuer + acreditaciones + scopes + keys + events
async fn get_issuer_detail(path: web::Path<String>) -> impl Responder {
    if !issuer_store_or_503() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"issuer_store_unavailable"}));
    }
    let issuer = match issuers::get_issuer(&path.into_inner()) {
        Some(i) => i,
        None => return not_found("issuer not found"),
    };
    let id = issuer["id"].as_str().unwrap_or_default().to_string();
    HttpResponse::Ok().json(json!({
        "status": "ok",
        "issuer": issuer,
        "accreditations": issuers::list_accreditations(&id),
        "scopes": issuers::list_scopes(&id, None),
        "keys": issuers::list_keys(&id),
        "events": issuers::list_events(&id, 50),
    }))
}

#[derive(Debug, Deserialize)]
struct IssuerStatusIn {
    status: String,
    reason: Option<String>,
}

/// POST /api/v1/metrology/issuers/{id}/status  {status: active|suspended|revoked|pending}
async fn set_issuer_status(path: web::Path<String>, body: web::Json<IssuerStatusIn>) -> impl Responder {
    if !issuer_store_or_503() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"issuer_store_unavailable"}));
    }
    if !matches!(body.status.as_str(), "active" | "suspended" | "revoked" | "pending") {
        return bad_request("status must be active|suspended|revoked|pending");
    }
    let id = path.into_inner();
    if issuers::get_issuer(&id).is_none() {
        return not_found("issuer not found");
    }
    if !issuers::set_issuer_status(&id, &body.status, body.reason.as_deref(), "metrology_api") {
        return HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":"status_update_failed"}));
    }
    HttpResponse::Ok().json(json!({"status":"ok","issuer_id": id, "new_status": body.status}))
}

#[derive(Debug, Deserialize)]
struct AccreditationIn {
    body: String,               // organismo de acreditación (OUA, UKAS, DAkkS…)
    standard: String,           // ISO/IEC 17025, eIDAS…
    scope: Option<serde_json::Value>, // {"domain_packs":[...]} | "*" | [...]
    cert_number: Option<String>,
    valid_from: Option<String>,
    valid_to: Option<String>,
    evidence_hash: Option<String>,
}

/// POST /api/v1/metrology/issuers/{id}/accreditations — crea en status 'pending'
async fn add_accreditation(path: web::Path<String>, body: web::Json<AccreditationIn>) -> impl Responder {
    if !issuer_store_or_503() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"issuer_store_unavailable"}));
    }
    let issuer = match issuers::get_issuer(&path.into_inner()) {
        Some(i) => i,
        None => return not_found("issuer not found"),
    };
    let id = issuer["id"].as_str().unwrap_or_default().to_string();
    let scope = body.scope.clone().unwrap_or(json!("*"));
    match issuers::add_accreditation(
        &id,
        body.body.trim(),
        body.standard.trim(),
        &scope,
        body.cert_number.as_deref(),
        body.valid_from.as_deref(),
        body.valid_to.as_deref(),
        body.evidence_hash.as_deref(),
    ) {
        Some(acc_id) => HttpResponse::Created().json(json!({
            "status": "ok",
            "accreditation_id": acc_id,
            "accreditation_status": "pending",
            "note": "La acreditación entra como 'pending' — un admin la verifica con POST .../accreditations/{acc_id}/status {status:'verified'} tras revisar evidencia.",
        })),
        None => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":"insert_failed"})),
    }
}

#[derive(Debug, Deserialize)]
struct AccredStatusIn {
    status: String, // pending | verified | expired | revoked
}

/// POST /api/v1/metrology/issuers/{id}/accreditations/{acc_id}/status
async fn set_accreditation_status(
    path: web::Path<(String, String)>,
    body: web::Json<AccredStatusIn>,
) -> impl Responder {
    if !issuer_store_or_503() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"issuer_store_unavailable"}));
    }
    if !matches!(body.status.as_str(), "pending" | "verified" | "expired" | "revoked") {
        return bad_request("status must be pending|verified|expired|revoked");
    }
    let (id, acc_id) = path.into_inner();
    // Verificar que la acreditación pertenece al issuer.
    let accs = issuers::list_accreditations(&id);
    if !accs.iter().any(|a| a["id"].as_str() == Some(acc_id.as_str())) {
        return not_found("accreditation not found for issuer");
    }
    if !issuers::set_accreditation_status(&acc_id, &body.status, "metrology_api") {
        return HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":"status_update_failed"}));
    }
    HttpResponse::Ok().json(json!({"status":"ok","accreditation_id": acc_id, "new_status": body.status}))
}

#[derive(Debug, Deserialize)]
struct ScopeIn {
    cert_kind: String,               // calibration_certificate | …
    domain_pack: Option<String>,     // default '*'
    subscope: Option<String>,        // magnitud/dominio fino
}

/// POST /api/v1/metrology/issuers/{id}/scopes — otorga scope de emisión
async fn grant_issuer_scope(path: web::Path<String>, body: web::Json<ScopeIn>) -> impl Responder {
    if !issuer_store_or_503() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"issuer_store_unavailable"}));
    }
    let issuer = match issuers::get_issuer(&path.into_inner()) {
        Some(i) => i,
        None => return not_found("issuer not found"),
    };
    let id = issuer["id"].as_str().unwrap_or_default().to_string();
    if body.cert_kind.trim().is_empty() {
        return bad_request("cert_kind is required");
    }
    let ok = issuers::grant_scope(
        &id,
        body.cert_kind.trim(),
        body.domain_pack.as_deref().unwrap_or("*"),
        body.subscope.as_deref(),
        "metrology_api",
    );
    if !ok {
        return HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":"grant_failed"}));
    }
    HttpResponse::Ok().json(json!({"status":"ok","scope_granted": true}))
}

#[derive(Debug, Deserialize)]
struct ScopeRevokeIn {
    cert_kind: String,
    domain_pack: Option<String>,
    subscope: Option<String>,
}

/// POST /api/v1/metrology/issuers/{id}/scopes/revoke
async fn revoke_issuer_scope(path: web::Path<String>, body: web::Json<ScopeRevokeIn>) -> impl Responder {
    if !issuer_store_or_503() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"issuer_store_unavailable"}));
    }
    let issuer = match issuers::get_issuer(&path.into_inner()) {
        Some(i) => i,
        None => return not_found("issuer not found"),
    };
    let id = issuer["id"].as_str().unwrap_or_default().to_string();
    let ok = issuers::revoke_scope(
        &id,
        body.cert_kind.trim(),
        body.domain_pack.as_deref().unwrap_or("*"),
        body.subscope.as_deref(),
        "metrology_api",
    );
    if !ok {
        return not_found("scope not found");
    }
    HttpResponse::Ok().json(json!({"status":"ok","scope_revoked": true}))
}

#[derive(Debug, Deserialize)]
struct IssuerKeyIn {
    kid: String,
    alg: Option<String>,        // default Ed25519
    public_key: String,
}

/// POST /api/v1/metrology/issuers/{id}/keys — registra clave pública del emisor
async fn add_issuer_key(path: web::Path<String>, body: web::Json<IssuerKeyIn>) -> impl Responder {
    if !issuer_store_or_503() {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status":"error","error":"issuer_store_unavailable"}));
    }
    let issuer = match issuers::get_issuer(&path.into_inner()) {
        Some(i) => i,
        None => return not_found("issuer not found"),
    };
    let id = issuer["id"].as_str().unwrap_or_default().to_string();
    if body.kid.trim().is_empty() || body.public_key.trim().is_empty() {
        return bad_request("kid and public_key are required");
    }
    if !issuers::add_key(&id, body.kid.trim(), body.alg.as_deref().unwrap_or("Ed25519"), body.public_key.trim()) {
        return HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":"key_insert_failed"}));
    }
    HttpResponse::Created().json(json!({"status":"ok","kid": body.kid}))
}

// ============================================================================
// VERIFY
// ============================================================================

/// GET /api/v1/metrology/verify/{hash}
/// Verificación completa: registro local + attestation en L1 + estado.
/// (Interno por ahora — la página pública es decisión de fase posterior.)
async fn verify_certificate(path: web::Path<String>) -> impl Responder {
    let hash = path.into_inner();
    if hash.len() < 16 || hash.len() > 128 {
        return bad_request("invalid hash format");
    }

    let local = store::get_certificate(&hash);

    // La L1 indexa attestations por su propio hash (attestation.hash),
    // distinto del canonical_hash del envelope. Si el registro local
    // conoce el hash del anchor, se usa ese para consultar la chain.
    let l1_hash = local
        .as_ref()
        .and_then(|c| c["anchor_response"]["attestation"]["hash"].as_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| hash.clone());

    // Consulta a la L1 (best-effort — si está caída se reporta honesto).
    let base =
        std::env::var("BYEBUT_CHAIN_URL").unwrap_or_else(|_| "http://127.0.0.1:8080".to_string());
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let url = format!(
        "{}/api/v1/blockchain-l1/anchor/verify/{}",
        base, l1_hash
    );
    let mut req = client.get(&url);
    if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
        if !key.is_empty() {
            req = req.header("x-sidecar-key", key);
        }
    }
    if let Ok(u) = reqwest::Url::parse(&url) {
        req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "GET", u.path());
    }
    let anchor = match req.send().await {
        Ok(resp) => resp.json::<serde_json::Value>().await.unwrap_or(json!({})),
        Err(e) => json!({"error": format!("chain_unreachable: {}", e)}),
    };

    let anchor_valid = anchor["valid"].as_bool().unwrap_or(false);
    let found = local.is_some() || anchor_valid;
    let status = local
        .as_ref()
        .and_then(|c| c["status"].as_str())
        .unwrap_or("unknown");

    // Trust tier: el anchor prueba integridad del dato; el Issuer
    // Registry prueba que el EMISOR estaba autorizado a emitir.
    // issuer.did / domain_pack salen del envelope local o del payload
    // anclado en la L1 (sirve aunque el registro local se haya perdido).
    let _ = issuers::ensure_byebut_issuer();
    let issuer_did = local
        .as_ref()
        .and_then(|c| c["envelope"]["issuer"]["did"].as_str())
        .or_else(|| anchor["attestation"]["payload"]["issuer"]["did"].as_str())
        .map(|s| s.to_string());
    let domain_pack = local
        .as_ref()
        .and_then(|c| c["envelope"]["domain_pack"].as_str())
        .or_else(|| anchor["attestation"]["payload"]["domain_pack"].as_str())
        .unwrap_or("metrology.calibration");
    let trust = issuer_did
        .as_deref()
        .map(|did| issuers::trust_tier(did, "calibration_certificate", domain_pack))
        .unwrap_or_else(|| json!({"tier": 0, "reasons": ["issuer_did_missing"]}));

    HttpResponse::Ok().json(json!({
        "status": if found { "ok" } else { "not_found" },
        "found": found,
        "hash": hash,
        "canonical_hash": local.as_ref().and_then(|c| c["canonical_hash"].as_str()),
        "anchor_hash": local.as_ref().and_then(|c| c["anchor_response"]["attestation"]["hash"].as_str()),
        "verification": {
            "local_record": local.is_some(),
            "anchor_valid": anchor_valid,
            "anchor": anchor,
            "certificate_status": status,
            "trust": trust,
            "finality": "local_ledger",
            "note": "Attestation en registro ByeBut L1 (single-node). El hash es recomput-able: misma entrada → mismo sha256.",
        },
        "certificate": local,
    }))
}

// ============================================================================
// CONFIGURE
// ============================================================================

pub fn configure_metrology(cfg: &mut web::ServiceConfig) {
    cfg.route(
        "/api/v1/metrology/instruments",
        web::post().to(create_instrument),
    )
    .route(
        "/api/v1/metrology/instruments",
        web::get().to(list_instruments),
    )
    .route(
        "/api/v1/metrology/instruments/{id}/events",
        web::post().to(create_event),
    )
    .route(
        "/api/v1/metrology/instruments/{id}/events",
        web::get().to(list_events),
    )
    .route(
        "/api/v1/metrology/instruments/{id}",
        web::get().to(get_instrument),
    )
    .route("/api/v1/metrology/events/{id}", web::get().to(get_event))
    .route(
        "/api/v1/metrology/certificates",
        web::post().to(create_certificate),
    )
    .route(
        "/api/v1/metrology/certificates",
        web::get().to(list_certificates),
    )
    .route(
        "/api/v1/metrology/certificates/{id}/revoke",
        web::post().to(revoke_certificate),
    )
    // Issuer Registry (trust layer)
    .route(
        "/api/v1/metrology/issuers",
        web::post().to(create_issuer),
    )
    .route(
        "/api/v1/metrology/issuers",
        web::get().to(list_issuers),
    )
    .route(
        "/api/v1/metrology/issuers/{id}",
        web::get().to(get_issuer_detail),
    )
    .route(
        "/api/v1/metrology/issuers/{id}/status",
        web::post().to(set_issuer_status),
    )
    .route(
        "/api/v1/metrology/issuers/{id}/accreditations",
        web::post().to(add_accreditation),
    )
    .route(
        "/api/v1/metrology/issuers/{id}/accreditations/{acc_id}/status",
        web::post().to(set_accreditation_status),
    )
    .route(
        "/api/v1/metrology/issuers/{id}/scopes",
        web::post().to(grant_issuer_scope),
    )
    .route(
        "/api/v1/metrology/issuers/{id}/scopes/revoke",
        web::post().to(revoke_issuer_scope),
    )
    .route(
        "/api/v1/metrology/issuers/{id}/keys",
        web::post().to(add_issuer_key),
    )
    .route(
        "/api/v1/metrology/certificates/{id}",
        web::get().to(get_certificate),
    )
    .route(
        "/api/v1/metrology/certificates/{id}/vc",
        web::get().to(certificate_vc),
    )
    .route(
        "/api/v1/metrology/verify/{hash}",
        web::get().to(verify_certificate),
    )
    .route("/api/v1/metrology/health", web::get().to(|| async {
        HttpResponse::Ok().json(json!({
            "status": "ok",
            "engine": "metrology",
            "store": store_or_503().is_some(),
            "decision_rules": [
                "ilac_g8_simple_acceptance",
                "oiml_r76_guard_band",
                "simple_tolerance",
            ],
        }))
    }));
}
