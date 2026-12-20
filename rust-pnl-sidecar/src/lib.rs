//! Biblioteca de utilidades compartidas para `rust-pnl-sidecar`.
//!
//! Este crate implementa el "motor PNL" (Procedural Neural Lite) descrito en
//! `docs/PROCEDURAL_NEURAL_LITE_SPEC.md`. Aquí se centralizan:
//! - Configuración del servicio (puerto, clave de autenticación de sidecar).
//! - Autenticación mediante el header `x-sidecar-key`.
//! - Tipos de error comunes con `Result<T, E>`.
//! - Handlers de salud (`/health`, `/live`, `/ready`) reutilizables desde `main.rs`.

use std::env;
use std::fmt;

use actix_web::http::StatusCode;
use actix_web::{HttpRequest, HttpResponse, ResponseError};
use serde::{Deserialize, Serialize};

/// Nombre del header HTTP usado para autenticar llamadas entre sidecars.
pub const SIDECAR_KEY_HEADER: &str = "x-sidecar-key";

/// Variable de entorno que define la clave esperada del sidecar.
pub const SIDECAR_KEY_ENV: &str = "PNL_SIDECAR_KEY";

/// Variable de entorno que define el puerto de escucha del sidecar.
pub const SIDECAR_PORT_ENV: &str = "PNL_SIDECAR_PORT";

/// Puerto por defecto del sidecar PNL, según la convención de los demás
/// sidecars de ByeBut (`rust-prediction-sidecar`, `rust-llm-sidecar`, etc.).
pub const DEFAULT_PORT: u16 = 8095;

/// Errores comunes del dominio del sidecar PNL.
///
/// Se evita `unwrap()` en código de producción: todas las operaciones
/// falibles del crate deben devolver `Result<T, AppError>`.
#[derive(Debug)]
pub enum AppError {
    /// El header `x-sidecar-key` falta o no coincide con el valor esperado.
    Unauthorized(String),
    /// La petición del cliente es inválida (payload malformado, campos
    /// faltantes, etc.).
    BadRequest(String),
    /// Error interno no recuperable (I/O, procesos externos, parsing).
    Internal(String),
    /// Configuración ausente o inválida (p. ej. variable de entorno faltante).
    Config(String),
}

impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AppError::Unauthorized(msg) => write!(f, "no autorizado: {msg}"),
            AppError::BadRequest(msg) => write!(f, "solicitud inválida: {msg}"),
            AppError::Internal(msg) => write!(f, "error interno: {msg}"),
            AppError::Config(msg) => write!(f, "error de configuración: {msg}"),
        }
    }
}

impl std::error::Error for AppError {}

/// Cuerpo JSON estándar de respuesta de error, devuelto por todos los
/// endpoints del sidecar ante un fallo.
#[derive(Debug, Serialize)]
struct ErrorBody {
    error: String,
}

impl ResponseError for AppError {
    fn status_code(&self) -> StatusCode {
        match self {
            AppError::Unauthorized(_) => StatusCode::UNAUTHORIZED,
            AppError::BadRequest(_) => StatusCode::BAD_REQUEST,
            AppError::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
            AppError::Config(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    fn error_response(&self) -> HttpResponse {
        HttpResponse::build(self.status_code()).json(ErrorBody {
            error: self.to_string(),
        })
    }
}

/// Configuración de arranque del sidecar, leída desde variables de entorno.
#[derive(Debug, Clone)]
pub struct AppConfig {
    /// Puerto TCP en el que escucha el servicio.
    pub port: u16,
    /// Clave compartida esperada en el header `x-sidecar-key`.
    pub sidecar_key: String,
}

impl AppConfig {
    /// Construye la configuración a partir del entorno del proceso.
    ///
    /// Devuelve `Err(AppError::Config)` si `PNL_SIDECAR_KEY` no está definida,
    /// evitando así arrancar el servicio sin autenticación configurada.
    pub fn from_env() -> Result<Self, AppError> {
        let sidecar_key = env::var(SIDECAR_KEY_ENV)
            .map_err(|_| AppError::Config(format!("falta variable de entorno {SIDECAR_KEY_ENV}")))?;

        if sidecar_key.trim().is_empty() {
            return Err(AppError::Config(format!(
                "{SIDECAR_KEY_ENV} no puede estar vacía"
            )));
        }

        let port = match env::var(SIDECAR_PORT_ENV) {
            Ok(raw_port) => raw_port
                .parse::<u16>()
                .map_err(|_| AppError::Config(format!("{SIDECAR_PORT_ENV} inválido: {raw_port}")))?,
            Err(_) => DEFAULT_PORT,
        };

        Ok(Self { port, sidecar_key })
    }
}

/// Verifica que la petición entrante incluya el header `x-sidecar-key`
/// correcto, comparándolo contra la clave esperada.
///
/// # Errores
/// Devuelve `AppError::Unauthorized` si el header falta, no es UTF-8 válido
/// o no coincide con `expected_key`.
pub fn verify_sidecar_key(req: &HttpRequest, expected_key: &str) -> Result<(), AppError> {
    let header_value = req
        .headers()
        .get(SIDECAR_KEY_HEADER)
        .ok_or_else(|| AppError::Unauthorized(format!("falta header {SIDECAR_KEY_HEADER}")))?;

    let provided_key = header_value
        .to_str()
        .map_err(|_| AppError::Unauthorized("header x-sidecar-key no es UTF-8 válido".to_string()))?;

    if provided_key != expected_key {
        return Err(AppError::Unauthorized("clave de sidecar incorrecta".to_string()));
    }

    Ok(())
}

/// Estado de salud reportado por los endpoints `/health`, `/live` y `/ready`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct HealthStatus {
    /// Nombre del servicio, para distinguirlo en logs/paneles agregados.
    pub service: String,
    /// Estado textual (`"ok"`, `"live"`, `"ready"`).
    pub status: String,
}

impl HealthStatus {
    /// Crea un nuevo estado de salud para el servicio `pnl-sidecar`.
    pub fn new(status: &str) -> Self {
        Self {
            service: "pnl-sidecar".to_string(),
            status: status.to_string(),
        }
    }
}

/// Construye la respuesta JSON de un chequeo de salud básico (`/health`).
pub fn health_response() -> HttpResponse {
    HttpResponse::Ok().json(HealthStatus::new("ok"))
}

/// Construye la respuesta JSON del chequeo de "liveness" (`/live`).
pub fn live_response() -> HttpResponse {
    HttpResponse::Ok().json(HealthStatus::new("live"))
}

/// Construye la respuesta JSON del chequeo de "readiness" (`/ready`).
pub fn ready_response() -> HttpResponse {
    HttpResponse::Ok().json(HealthStatus::new("ready"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::test::TestRequest;
    use std::sync::Mutex;

    /// Mutex global para serializar los tests que tocan variables de entorno
    /// del proceso, evitando condiciones de carrera entre tests paralelos.
    static ENV_MUTEX: Mutex<()> = Mutex::new(());

    #[test]
    fn verify_sidecar_key_acepta_clave_correcta() {
        let req = TestRequest::default()
            .insert_header((SIDECAR_KEY_HEADER, "clave-secreta"))
            .to_http_request();

        let result = verify_sidecar_key(&req, "clave-secreta");

        assert!(result.is_ok());
    }

    #[test]
    fn verify_sidecar_key_rechaza_clave_incorrecta() {
        let req = TestRequest::default()
            .insert_header((SIDECAR_KEY_HEADER, "clave-incorrecta"))
            .to_http_request();

        let result = verify_sidecar_key(&req, "clave-secreta");

        assert!(matches!(result, Err(AppError::Unauthorized(_))));
    }

    #[test]
    fn verify_sidecar_key_rechaza_header_ausente() {
        let req = TestRequest::default().to_http_request();

        let result = verify_sidecar_key(&req, "clave-secreta");

        assert!(matches!(result, Err(AppError::Unauthorized(_))));
    }

    #[test]
    fn health_status_contiene_servicio_esperado() {
        let status = HealthStatus::new("ok");

        assert_eq!(status.service, "pnl-sidecar");
        assert_eq!(status.status, "ok");
    }

    #[test]
    fn app_config_usa_puerto_por_defecto_si_no_se_define() {
        let _guard = ENV_MUTEX.lock().unwrap_or_else(|poisoned| poisoned.into_inner());

        // SAFETY: el acceso a variables de entorno está serializado mediante
        // `ENV_MUTEX` para evitar condiciones de carrera entre tests.
        unsafe {
            env::remove_var(SIDECAR_PORT_ENV);
            env::set_var(SIDECAR_KEY_ENV, "clave-de-prueba");
        }

        let config = AppConfig::from_env();

        unsafe {
            env::remove_var(SIDECAR_KEY_ENV);
        }

        let config = config.expect("la configuración debería construirse con la clave definida");

        assert_eq!(config.port, DEFAULT_PORT);
        assert_eq!(config.sidecar_key, "clave-de-prueba");
    }

    #[test]
    fn app_config_falla_si_falta_la_clave_de_sidecar() {
        let _guard = ENV_MUTEX.lock().unwrap_or_else(|po