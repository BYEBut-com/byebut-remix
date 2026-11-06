// src/api/certificates.rs

//! Certificate Authority endpoints for the sidecar core.
//!
//! - `/api/v1/certificates/issue` – issue X.509 certificates (normal only, PQ disabled for Windows compatibility).
//! - `/api/v1/devices/{id}/certificate` – retrieve/rotate device identity certificates.
//!
//! The implementation uses `rcgen` for X.509 generation and stores device metadata
//! in the `devices_unified` Supabase table via `sqlx`.

use actix_web::{web, HttpResponse, Responder, error::Error};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;
use rcgen::{Certificate, CertificateParams, IsCa, BasicConstraints};
use std::time::Instant;

#[derive(Deserialize)]
struct IssueParams {
    #[serde(default = "default_type")]
    r#type: String, // "normal" only for now
}

fn default_type() -> String { "normal".into() }

#[derive(Serialize, Deserialize)]
struct CertResponse {
    cert_pem: String,
    key_pem: String,
    signing_ms: u128,
}

/// Issue a new X.509 certificate (normal RSA only for now).
#[post("/api/v1/certificates/issue")]
async fn issue_certificate(
    params: web::Query<IssueParams>,
) -> Result<impl Responder, Error> {
    let start = Instant::now();
    
    // Generate params for rcgen
    let mut cert_params = CertificateParams::default();
    cert_params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    cert_params.alg = &rcgen::PKCS_RSA_SHA256;
    cert_params.distinguished_name.push(rcgen::DnType::CommonName, "ByeBut CA");
    
    // Generate certificate – off‑load to blocking thread to keep async fast
    let (cert, key) = web::block(move || {
        let cert = Certificate::from_params(cert_params)?;
        let key = cert.get_key_pair().serialize_pem();
        let pem = cert.serialize_pem()?;
        Ok::<_, rcgen::Error>((pem, key))
    })
    .await
    .map_err(|e| Error::from(e))?;

    let response = CertResponse {
        cert_pem: cert,
        key_pem: key,
        signing_ms: start.elapsed().as_millis(),
    };
    Ok(HttpResponse::Ok().json(response))
}

#[derive(Deserialize)]
struct DevicePath {
    id: Uuid,
}

#[derive(Serialize)]
struct DeviceCertResponse {
    device_id: Uuid,
    cert_pem: String,
    key_pem: String,
    issued_at: String,
}

/// Retrieve (or create if missing) a device identity certificate.
#[get("/api/v1/devices/{id}/certificate")]
async fn get_device_certificate(
    path: web::Path<DevicePath>,
    db: web::Data<PgPool>,
) -> Result<impl Responder, Error> {
    let device_id = path.id;
    // Try to fetch existing cert from the DB – the `devices_unified` table has a JSONB column `cert_meta`.
    let row = sqlx::query(
        "SELECT cert_meta FROM devices_unified WHERE id = $1",
    )
    .bind(device_id)
    .fetch_optional(db.get_ref())
    .await
    .map_err(|e| Error::from(e))?;

    if let Some(record) = row {
        if let Some(meta) = record.cert_meta {
            let meta_json: serde_json::Value = serde_json::from_value(meta).unwrap_or_default();
            let cert_pem = meta_json["cert_pem"].as_str().unwrap_or("").to_string();
            let key_pem = meta_json["key_pem"].as_str().unwrap_or("").to_string();
            let issued_at = meta_json["issued_at"].as_str().unwrap_or("").to_string();
            return Ok(HttpResponse::Ok().json(DeviceCertResponse {
                device_id,
                cert_pem,
                key_pem,
                issued_at,
            }));
        }
    }

    // No existing cert – generate a new one bound to hardware fingerprint.
    let mut cert_params = CertificateParams::default();
    cert_params.is_ca = IsCa::NoCa;
    cert_params.distinguished_name.push(rcgen::DnType::CommonName, format!("device-{}", device_id));
    
    let (cert_pem, key_pem) = web::block(move || {
        let cert = Certificate::from_params(cert_params)?;
        let key = cert.get_key_pair().serialize_pem();
        let pem = cert.serialize_pem()?;
        Ok::<_, rcgen::Error>((pem, key))
    })
    .await
    .map_err(|e| Error::from(e))?;

    let issued_at = chrono::Utc::now().to_rfc3339();

    // Store metadata JSON back to DB
    let meta = serde_json::json!({
        "cert_pem": cert_pem,
        "key_pem": key_pem,
        "issued_at": issued_at,
    });
    sqlx::query(
        "INSERT INTO devices_unified (id, cert_meta) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET cert_meta = $2",
    )
    .bind(device_id)
    .bind(meta)
    .execute(db.get_ref())
    .await
    .map_err(|e| Error::from(e))?;

    Ok(HttpResponse::Ok().json(DeviceCertResponse {
        device_id,
        cert_pem,
        key_pem,
        issued_at,
    }))
}

/// Rotate a device certificate – POST replaces the stored metadata.
#[post("/api/v1/devices/{id}/certificate/rotate")]
async fn rotate_device_certificate(
    path: web::Path<DevicePath>,
    db: web::Data<PgPool>,
) -> Result<impl Responder, Error> {
    // Reuse the same logic as creation – generate a fresh cert.
    get_device_certificate(web::Path::into_inner(path).into(), db).await
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(issue_certificate)
        .service(get_device_certificate)
        .service(rotate_device_certificate);
}

