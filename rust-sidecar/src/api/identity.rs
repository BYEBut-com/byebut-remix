//! Sovereign Identity API — /api/identity/*
//!
//! Capa de identidad soberana: setup de identidades con vault Ed25519,
//! personas, selective disclosure, auth-requests (ZK-SSO), recovery
//! (Shamir + escrow timelock) y atestaciones web reales.
//!
//! Comparte el VerifiableCredentialsEngine con /api/vc/*.

use crate::modules::identity::IdentityEngine;
use crate::modules::recovery::{RecoveryPackage, Share};
use crate::modules::verifiable_credentials::{VcError, VerifiableCredential};
use crate::modules::web_attestation::WebAttestationEngine;
use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use uuid::Uuid;

fn vc_err(e: VcError) -> HttpResponse {
    match e {
        VcError::CredentialNotFound | VcError::IdentityNotFound => {
            HttpResponse::NotFound().json(serde_json::json!({
                "error": "not_found", "message": e.to_string()
            }))
        }
        VcError::InvalidCredential | VcError::InvalidSignature | VcError::InvalidDid => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "invalid", "message": e.to_string()
            }))
        }
        _ => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "internal", "message": e.to_string()
        })),
    }
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
pub struct SetupIdentityRequest {
    pub user_id: Uuid,
    /// (threshold, total) opcional para recovery Shamir k-of-n.
    pub recovery: Option<RecoveryParams>,
}

#[derive(Debug, Deserialize)]
pub struct RecoveryParams {
    pub threshold: u8,
    pub total: u8,
}

#[derive(Debug, Deserialize)]
pub struct CreatePersonaRequest {
    pub user_id: Uuid,
    pub alias: String,
    #[serde(default = "default_purpose")]
    pub purpose: String,
}

fn default_purpose() -> String {
    "general".to_string()
}

#[derive(Debug, Deserialize)]
pub struct CreatePresentationRequest {
    pub user_id: Uuid,
    pub vc_id: String,
    pub disclosed_fields: Vec<String>,
    pub domain: String,
    pub nonce: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct VerifyPresentationRequest {
    pub presentation: VerifiableCredential,
}

#[derive(Debug, Deserialize)]
pub struct CreateAuthRequestBody {
    pub app_name: String,
    pub domain: String,
    pub required_claims: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct RespondAuthRequestBody {
    pub user_id: Uuid,
}

#[derive(Debug, Deserialize)]
pub struct ReconstructRequest {
    pub package: RecoveryPackage,
    pub shares: Vec<Share>,
}

#[derive(Debug, Deserialize)]
pub struct EscrowRequest {
    pub user_id: Uuid,
    pub shares: Vec<Share>,
    pub delay_secs: u64,
}

#[derive(Debug, Deserialize)]
pub struct AttestRequest {
    pub user_id: Uuid,
    pub template_id: String,
    #[serde(default)]
    pub params: std::collections::HashMap<String, String>,
    /// Emitir VC firmada (default true). Si false, devuelve solo los claims.
    #[serde(default = "default_true")]
    pub issue_vc: bool,
}

fn default_true() -> bool {
    true
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

/// POST /setup — crea identidad soberana (devuelve vault_seed + shares UNA vez).
async fn setup_identity(
    engine: web::Data<IdentityEngine>,
    body: web::Json<SetupIdentityRequest>,
) -> impl Responder {
    let recovery = body.recovery.as_ref().map(|r| (r.threshold, r.total));
    match engine.setup_identity(body.user_id, recovery) {
        Ok(v) => HttpResponse::Ok().json(v),
        Err(e) => vc_err(e),
    }
}

/// GET /{user_id} — estado de la identidad.
async fn get_identity(
    engine: web::Data<IdentityEngine>,
    path: web::Path<Uuid>,
) -> impl Responder {
    let user_id = path.into_inner();
    match engine.get_identity(user_id) {
        Some(identity) => HttpResponse::Ok().json(serde_json::json!({
            "identity": identity,
            "personas": engine.list_personas(user_id),
        })),
        None => vc_err(VcError::IdentityNotFound),
    }
}

/// GET /{user_id}/did — DID document del usuario con su clave pública real.
async fn get_user_did(
    engine: web::Data<IdentityEngine>,
    path: web::Path<Uuid>,
) -> impl Responder {
    let user_id = path.into_inner();
    match engine.get_user_did_document(user_id) {
        Some(doc) => HttpResponse::Ok().json(doc),
        None => vc_err(VcError::IdentityNotFound),
    }
}

/// POST /{user_id}/personas — crea sub-identidad.
async fn create_persona(
    engine: web::Data<IdentityEngine>,
    body: web::Json<CreatePersonaRequest>,
) -> impl Responder {
    match engine.create_persona(body.user_id, body.alias.clone(), body.purpose.clone()) {
        Ok(p) => HttpResponse::Ok().json(p),
        Err(e) => vc_err(e),
    }
}

/// GET /{user_id}/personas — lista sub-identidades.
async fn list_personas(
    engine: web::Data<IdentityEngine>,
    path: web::Path<Uuid>,
) -> impl Responder {
    let user_id = path.into_inner();
    HttpResponse::Ok().json(serde_json::json!({
        "personas": engine.list_personas(user_id),
    }))
}

/// POST /presentations — selective disclosure presentation.
async fn create_presentation(
    engine: web::Data<IdentityEngine>,
    body: web::Json<CreatePresentationRequest>,
) -> impl Responder {
    match engine.create_presentation(
        body.user_id,
        &body.vc_id,
        &body.disclosed_fields,
        &body.domain,
        body.nonce.clone(),
    ) {
        Ok(v) => HttpResponse::Ok().json(v),
        Err(e) => vc_err(e),
    }
}

/// POST /presentations/verify — verifica presentation + devuelve nullifier.
async fn verify_presentation(
    engine: web::Data<IdentityEngine>,
    body: web::Json<VerifyPresentationRequest>,
) -> impl Responder {
    match engine.verify_presentation(&body.presentation) {
        Ok(v) => HttpResponse::Ok().json(v),
        Err(e) => vc_err(e),
    }
}

/// POST /auth-requests — una app solicita claims (ZK-SSO).
async fn create_auth_request(
    engine: web::Data<IdentityEngine>,
    body: web::Json<CreateAuthRequestBody>,
) -> impl Responder {
    let req = engine.create_auth_request(
        body.app_name.clone(),
        body.domain.clone(),
        body.required_claims.clone(),
    );
    HttpResponse::Ok().json(serde_json::json!({
        "request_id": req.id,
        "nonce": req.nonce,
        "status": req.status,
        "expires_at": req.expires_at,
        "status_url": format!("/api/identity/auth-requests/{}", req.id),
    }))
}

/// GET /auth-requests/{id} — relying party consulta estado/resultado.
async fn get_auth_request(
    engine: web::Data<IdentityEngine>,
    path: web::Path<Uuid>,
) -> impl Responder {
    let id = path.into_inner();
    match engine.get_auth_request(id) {
        Some(req) => HttpResponse::Ok().json(req),
        None => vc_err(VcError::CredentialNotFound),
    }
}

/// POST /auth-requests/{id}/respond — el holder responde con su VC.
async fn respond_auth_request(
    engine: web::Data<IdentityEngine>,
    path: web::Path<Uuid>,
    body: web::Json<RespondAuthRequestBody>,
) -> impl Responder {
    match engine.respond_auth_request(path.into_inner(), body.user_id) {
        Ok(v) => HttpResponse::Ok().json(v),
        Err(e) => vc_err(e),
    }
}

/// POST /recovery/reconstruct — reconstruye vault_seed desde shares k-of-n.
async fn reconstruct(
    engine: web::Data<IdentityEngine>,
    body: web::Json<ReconstructRequest>,
) -> impl Responder {
    match engine.reconstruct_vault_seed(&body.package, &body.shares) {
        Ok(v) => HttpResponse::Ok().json(v),
        Err(e) => vc_err(e),
    }
}

/// POST /recovery/escrow — deposita shares con liberación retardada.
async fn escrow(
    engine: web::Data<IdentityEngine>,
    body: web::Json<EscrowRequest>,
) -> impl Responder {
    match engine.escrow_shares(body.user_id, body.shares.clone(), body.delay_secs) {
        Ok(v) => HttpResponse::Ok().json(v),
        Err(e) => vc_err(e),
    }
}

/// POST /recovery/escrow/claim — reclama shares si venció el timelock.
async fn claim_escrow(
    engine: web::Data<IdentityEngine>,
    body: web::Json<ClaimEscrowBody>,
) -> impl Responder {
    match engine.claim_escrow(body.user_id) {
        Ok(v) => HttpResponse::Ok().json(v),
        Err(e) => vc_err(e),
    }
}

#[derive(Debug, Deserialize)]
pub struct ClaimEscrowBody {
    pub user_id: Uuid,
}

/// GET /attest/templates — catálogo de atestaciones web disponibles.
async fn attest_templates(
    engine: web::Data<WebAttestationEngine>,
) -> impl Responder {
    let templates: Vec<serde_json::Value> = engine
        .list_templates()
        .into_iter()
        .map(|t| {
            serde_json::json!({
                "id": t.id,
                "name": t.name,
                "description": t.description,
                "url_template": t.url_template,
                "claims": t.claims_spec.iter().map(|c| serde_json::json!({
                    "claim": c.claim_name,
                    "path": c.json_path,
                    "transform": format!("{:?}", c.transform),
                })).collect::<Vec<_>>(),
            })
        })
        .collect();
    HttpResponse::Ok().json(serde_json::json!({ "templates": templates }))
}

/// POST /attest/web — ejecuta atestación HTTPS real y opcionalmente emite VC.
async fn attest_web(
    engine: web::Data<IdentityEngine>,
    attestor: web::Data<WebAttestationEngine>,
    body: web::Json<AttestRequest>,
) -> impl Responder {
    let result = match attestor.attest(&body.template_id, body.params.clone()).await {
        Ok(r) => r,
        Err(e) => {
            return HttpResponse::BadGateway().json(serde_json::json!({
                "error": "attestation_failed",
                "message": e.to_string(),
            }));
        }
    };

    let attestation = serde_json::json!({
        "template_id": result.template_id,
        "claims": result.claims.clone(),
        "source_url": result.source_url.clone(),
        "source_hash": result.source_hash.clone(),
        "fetched_at": result.fetched_at,
        "http_status": result.http_status,
    });

    if !body.issue_vc {
        return HttpResponse::Ok().json(serde_json::json!({ "attestation": attestation }));
    }

    match engine.issue_web_attestation_vc(
        body.user_id,
        &result.template_id,
        result.claims,
        &result.source_url,
        &result.source_hash,
        result.fetched_at,
        result.http_status,
    ) {
        Ok(vc) => HttpResponse::Ok().json(serde_json::json!({
            "attestation": attestation,
            "credential": vc,
        })),
        Err(e) => vc_err(e),
    }
}

/// POST /attest/reclaim — emite VC ZkTLSAttestation desde un proof Reclaim
/// ya verificado por verifyProof en Express. NO verifica el proof acá:
/// la verificación criptográfica es responsabilidad del caller (Express).
#[derive(Debug, Deserialize)]
pub struct ReclaimVcRequest {
    pub user_id: Uuid,
    pub provider_id: String,
    pub claims: serde_json::Value,
    pub session_id: String,
    pub proof_hash: String,
    #[serde(default)]
    pub context: String,
}

async fn attest_reclaim(
    engine: web::Data<IdentityEngine>,
    body: web::Json<ReclaimVcRequest>,
) -> impl Responder {
    match engine.issue_reclaim_vc(
        body.user_id,
        &body.provider_id,
        body.claims.clone(),
        &body.session_id,
        &body.proof_hash,
        &body.context,
    ) {
        Ok(vc) => HttpResponse::Ok().json(serde_json::json!({
            "credential": vc,
            "attestation_type": "reclaim_zktls",
        })),
        Err(e) => vc_err(e),
    }
}

/// GET /health — health del módulo.
async fn health() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "service": "identity",
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// Configura las rutas del scope /identity.
pub fn configure_identity_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(web::resource("/health").route(web::get().to(health)))
        .service(
            web::resource("/setup")
                .route(web::post().to(setup_identity)),
        )
        .service(
            web::resource("/{user_id}/did")
                .route(web::get().to(get_user_did)),
        )
        .service(
            web::resource("/{user_id}/personas")
                .route(web::post().to(create_persona))
                .route(web::get().to(list_personas)),
        )
        .service(
            web::resource("/{user_id}")
                .route(web::get().to(get_identity)),
        )
        .service(
            web::resource("/presentations")
                .route(web::post().to(create_presentation)),
        )
        .service(
            web::resource("/presentations/verify")
                .route(web::post().to(verify_presentation)),
        )
        .service(
            web::resource("/auth-requests")
                .route(web::post().to(create_auth_request)),
        )
        .service(
            web::resource("/auth-requests/{id}/respond")
                .route(web::post().to(respond_auth_request)),
        )
        .service(
            web::resource("/auth-requests/{id}")
                .route(web::get().to(get_auth_request)),
        )
        .service(
            web::resource("/recovery/reconstruct")
                .route(web::post().to(reconstruct)),
        )
        .service(
            web::resource("/recovery/escrow")
                .route(web::post().to(escrow)),
        )
        .service(
            web::resource("/recovery/escrow/claim")
                .route(web::post().to(claim_escrow)),
        )
        .service(
            web::resource("/attest/templates")
                .route(web::get().to(attest_templates)),
        )
        .service(
            web::resource("/attest/web")
                .route(web::post().to(attest_web)),
        )
        .service(
            web::resource("/attest/reclaim")
                .route(web::post().to(attest_reclaim)),
        );
}
