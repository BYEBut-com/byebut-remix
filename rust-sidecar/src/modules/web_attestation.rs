use chrono::{DateTime, Utc};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use thiserror::Error;

/// Transformaciones aplicables a un claim extraído para convertirlo a booleano u otro formato.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ClaimTransform {
    None,
    BoolNonZero,
    BoolEqualsZero,
    BoolNonEmpty,
}

/// Especificación de un claim individual a extraer de la respuesta HTTP.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimSpec {
    pub claim_name: String,
    pub json_path: String,
    #[serde(default)]
    pub transform: Option<ClaimTransform>,
}

/// Plantilla estática para realizar una atestación web basada en APIs públicas.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttestationTemplate {
    pub id: String,
    pub name: String,
    pub description: String,
    pub url_template: String,
    pub claims_spec: Vec<ClaimSpec>,
}

/// Resultado de una atestación ejecutada exitosamente.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttestationResult {
    pub template_id: String,
    pub claims: Value,
    pub source_url: String,
    pub source_hash: String,
    pub fetched_at: DateTime<Utc>,
    pub http_status: u16,
}

/// Errores posibles durante el proceso de atestación web.
#[derive(Error, Debug)]
pub enum AttestationError {
    #[error("Plantilla de atestación no encontrada: {0}")]
    TemplateNotFound(String),

    #[error("Error en la solicitud HTTP: {0}")]
    HttpError(#[from] reqwest::Error),

    #[error("Código de estado HTTP no exitoso: {0}")]
    HttpStatus(u16),

    #[error("Error al parsear la respuesta JSON: {0}")]
    ParseError(#[from] serde_json::Error),

    #[error("Fallo al extraer el claim {0}: {1}")]
    ClaimExtractionFailed(String, String),

    #[error("Respuesta HTTP excede el límite de tamaño permitido")]
    BodyTooLarge,
}

/// Máximo de bytes aceptados del body de la fuente (2 MiB).
const MAX_BODY_BYTES: usize = 2 * 1024 * 1024;

/// Motor encargado de ejecutar atestaciones web contra fuentes públicas y confiables.
pub struct WebAttestationEngine {
    client: Client,
    templates: HashMap<String, AttestationTemplate>,
}

impl WebAttestationEngine {
    /// Crea una nueva instancia del motor con un cliente HTTP configurado (timeout de 10s).
    pub fn new() -> Self {
        let client = Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .user_agent("byebut-attestor/1.0")
            .build()
            .unwrap_or_else(|_| Client::new());

        let mut engine = Self {
            client,
            templates: HashMap::new(),
        };

        engine.register_default_templates();
        engine
    }

    /// Registra las plantillas iniciales soportadas por el motor.
    fn register_default_templates(&mut self) {
        // a) github_public
        self.register_template(AttestationTemplate {
            id: "github_public".to_string(),
            name: "GitHub Public Profile".to_string(),
            description: "Verifica datos públicos de un usuario en GitHub".to_string(),
            url_template: "https://api.github.com/users/{username}".to_string(),
            claims_spec: vec![
                ClaimSpec {
                    claim_name: "is_registered_developer".to_string(),
                    json_path: "public_repos".to_string(),
                    transform: Some(ClaimTransform::BoolNonZero),
                },
                ClaimSpec {
                    claim_name: "followers_count".to_string(),
                    json_path: "followers".to_string(),
                    transform: None,
                },
                ClaimSpec {
                    claim_name: "account_created_at".to_string(),
                    json_path: "created_at".to_string(),
                    transform: None,
                },
            ],
        });

        // b) domain_verified
        self.register_template(AttestationTemplate {
            id: "domain_verified".to_string(),
            name: "Google DoH Domain Resolution".to_string(),
            description: "Verifica la existencia de registros DNS via Google DoH".to_string(),
            url_template: "https://dns.google/resolve?name={domain}&type=A".to_string(),
            claims_spec: vec![ClaimSpec {
                claim_name: "domain_verified".to_string(),
                json_path: "Status".to_string(),
                transform: Some(ClaimTransform::BoolEqualsZero),
            }],
        });

        // c) npm_downloads
        self.register_template(AttestationTemplate {
            id: "npm_downloads".to_string(),
            name: "NPM Package Downloads".to_string(),
            description: "Verifica las descargas de un paquete en NPM durante la última semana"
                .to_string(),
            url_template: "https://api.npmjs.org/downloads/point/last-week/{package}".to_string(),
            claims_spec: vec![
                ClaimSpec {
                    claim_name: "weekly_downloads".to_string(),
                    json_path: "downloads".to_string(),
                    transform: None,
                },
                ClaimSpec {
                    claim_name: "package_name".to_string(),
                    json_path: "package".to_string(),
                    transform: None,
                },
            ],
        });
    }

    /// Registra o sobrescribe una plantilla en el catálogo.
    pub fn register_template(&mut self, template: AttestationTemplate) {
        self.templates.insert(template.id.clone(), template);
    }

    /// Obtiene una referencia a una plantilla por su ID.
    pub fn get_template(&self, template_id: &str) -> Option<&AttestationTemplate> {
        self.templates.get(template_id)
    }

    /// Lista todas las plantillas registradas (catálogo público del engine).
    pub fn list_templates(&self) -> Vec<&AttestationTemplate> {
        let mut templates: Vec<&AttestationTemplate> = self.templates.values().collect();
        templates.sort_by(|a, b| a.id.cmp(&b.id));
        templates
    }

    /// Renderiza la URL reemplazando los parámetros entre llaves {param}.
    pub fn render_url(template_str: &str, params: &HashMap<String, String>) -> String {
        let mut result = template_str.to_string();
        for (key, value) in params {
            let placeholder = format!("{{{}}}", key);
            result = result.replace(&placeholder, value);
        }
        result
    }

    /// Extrae un valor de un objeto JSON utilizando una ruta separada por puntos.
    pub fn extract_claim_value(json: &Value, path: &str) -> Result<Value, String> {
        let parts: Vec<&str> = path.split('.').collect();
        let mut current = json;

        for part in parts {
            match current {
                Value::Object(map) => {
                    if let Some(val) = map.get(part) {
                        current = val;
                    } else {
                        return Err(format!("Clave no encontrada en path: {}", part));
                    }
                }
                _ => {
                    return Err(format!(
                        "No se puede navegar por path '{path}' en tipo JSON no objeto"
                    ));
                }
            }
        }

        Ok(current.clone())
    }

    /// Aplica la transformación correspondiente sobre el valor extraído.
    pub fn apply_transform(
        value: &Value,
        transform: Option<ClaimTransform>,
    ) -> Result<Value, String> {
        let t = transform.unwrap_or(ClaimTransform::None);
        match t {
            ClaimTransform::None => Ok(value.clone()),
            ClaimTransform::BoolNonZero => {
                if let Some(n) = value.as_i64() {
                    Ok(Value::Bool(n != 0))
                } else if let Some(n) = value.as_u64() {
                    Ok(Value::Bool(n != 0))
                } else if let Some(f) = value.as_f64() {
                    Ok(Value::Bool(f != 0.0))
                } else {
                    Err("No se pudo aplicar BoolNonZero sobre valor no numérico".to_string())
                }
            }
            ClaimTransform::BoolEqualsZero => {
                if let Some(n) = value.as_i64() {
                    Ok(Value::Bool(n == 0))
                } else if let Some(n) = value.as_u64() {
                    Ok(Value::Bool(n == 0))
                } else if let Some(f) = value.as_f64() {
                    Ok(Value::Bool(f == 0.0))
                } else {
                    Err("No se pudo aplicar BoolEqualsZero sobre valor no numérico".to_string())
                }
            }
            ClaimTransform::BoolNonEmpty => {
                if let Some(s) = value.as_str() {
                    Ok(Value::Bool(!s.is_empty()))
                } else if let Some(arr) = value.as_array() {
                    Ok(Value::Bool(!arr.is_empty()))
                } else {
                    Err("No se pudo aplicar BoolNonEmpty sobre valor no string/array".to_string())
                }
            }
        }
    }

    /// Ejecuta una atestación web consultando la API real y extrayendo los claims.
    pub async fn attest(
        &self,
        template_id: &str,
        params: HashMap<String, String>,
    ) -> Result<AttestationResult, AttestationError> {
        let template = self
            .templates
            .get(template_id)
            .ok_or_else(|| AttestationError::TemplateNotFound(template_id.to_string()))?;

        let source_url = Self::render_url(&template.url_template, &params);

        let response = self.client.get(&source_url).send().await?;
        let http_status = response.status().as_u16();

        if !(200..300).contains(&http_status) {
            return Err(AttestationError::HttpStatus(http_status));
        }

        // Cap de tamaño: content-length declarado o body real.
        if let Some(len) = response.content_length() {
            if len as usize > MAX_BODY_BYTES {
                return Err(AttestationError::BodyTooLarge);
            }
        }
        let body_bytes = response.bytes().await?;
        if body_bytes.len() > MAX_BODY_BYTES {
            return Err(AttestationError::BodyTooLarge);
        }
        let body_text = String::from_utf8_lossy(&body_bytes);
        let json_body: Value = serde_json::from_str(&body_text)?;

        let mut extracted_claims = serde_json::Map::new();
        for spec in &template.claims_spec {
            let raw_val =
                Self::extract_claim_value(&json_body, &spec.json_path).map_err(|err| {
                    AttestationError::ClaimExtractionFailed(spec.claim_name.clone(), err)
                })?;

            let transformed_val =
                Self::apply_transform(&raw_val, spec.transform).map_err(|err| {
                    AttestationError::ClaimExtractionFailed(spec.claim_name.clone(), err)
                })?;

            extracted_claims.insert(spec.claim_name.clone(), transformed_val);
        }

        // Incluimos estado HTTP en los claims para auditoría de integridad
        extracted_claims.insert("http_status".to_string(), Value::from(http_status));

        let claims_value = Value::Object(extracted_claims);
        let canonical_subset = serde_json::to_string(&claims_value)?;

        // Computar source_hash = sha256(cuerpo canonizado + status)
        let mut hasher = Sha256::new();
        hasher.update(canonical_subset.as_bytes());
        hasher.update(http_status.to_string().as_bytes());
        let result_hash = format!("{:x}", hasher.finalize());

        Ok(AttestationResult {
            template_id: template_id.to_string(),
            claims: claims_value,
            source_url,
            source_hash: result_hash,
            fetched_at: Utc::now(),
            http_status,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_render_url_replaces_correctly() {
        let template = "https://api.github.com/users/{username}/repos?type={type}";
        let mut params = HashMap::new();
        params.insert("username".to_string(), "byebut-dev".to_string());
        params.insert("type".to_string(), "owner".to_string());

        let rendered = WebAttestationEngine::render_url(template, &params);
        assert_eq!(
            rendered,
            "https://api.github.com/users/byebut-dev/repos?type=owner"
        );
    }

    #[test]
    fn test_extract_claim_value_simple_and_nested() {
        let sample_json = json!({
            "public_repos": 42,
            "owner": {
                "login": "byebut"
            },
            "headers": {
                "X-Forwarded-Proto": "https"
            }
        });

        // Test campo plano
        let val_simple = WebAttestationEngine::extract_claim_value(&sample_json, "public_repos");
        assert!(val_simple.is_ok());
        assert_eq!(val_simple.unwrap(), json!(42));

        // Test campo anidado
        let val_nested = WebAttestationEngine::extract_claim_value(&sample_json, "owner.login");
        assert!(val_nested.is_ok());
        assert_eq!(val_nested.unwrap(), json!("byebut"));

        // Test campo anidado headers
        let val_headers =
            WebAttestationEngine::extract_claim_value(&sample_json, "headers.X-Forwarded-Proto");
        assert!(val_headers.is_ok());
        assert_eq!(val_headers.unwrap(), json!("https"));

        // Test campo inexistente
        let val_missing = WebAttestationEngine::extract_claim_value(&sample_json, "non_existent");
        assert!(val_missing.is_err());
    }

    #[test]
    fn test_claim_transforms() {
        // BoolNonZero
        let res_nz_zero =
            WebAttestationEngine::apply_transform(&json!(0), Some(ClaimTransform::BoolNonZero));
        assert!(res_nz_zero.is_ok());
        assert_eq!(res_nz_zero.unwrap(), json!(false));

        let res_nz_five =
            WebAttestationEngine::apply_transform(&json!(5), Some(ClaimTransform::BoolNonZero));
        assert!(res_nz_five.is_ok());
        assert_eq!(res_nz_five.unwrap(), json!(true));

        // BoolEqualsZero
        let res_ez_zero =
            WebAttestationEngine::apply_transform(&json!(0), Some(ClaimTransform::BoolEqualsZero));
        assert!(res_ez_zero.is_ok());
        assert_eq!(res_ez_zero.unwrap(), json!(true));

        let res_ez_five =
            WebAttestationEngine::apply_transform(&json!(5), Some(ClaimTransform::BoolEqualsZero));
        assert!(res_ez_five.is_ok());
        assert_eq!(res_ez_five.unwrap(), json!(false));
    }

    #[test]
    fn test_source_hash_is_deterministic() {
        let claims1 = json!({
            "is_registered_developer": true,
            "http_status": 200
        });

        let claims2 = json!({
            "is_registered_developer": true,
            "http_status": 200
        });

        let canon1 = serde_json::to_string(&claims1).unwrap();
        let canon2 = serde_json::to_string(&claims2).unwrap();

        let mut hasher1 = Sha256::new();
        hasher1.update(canon1.as_bytes());
        hasher1.update(b"200");
        let hash1 = format!("{:x}", hasher1.finalize());

        let mut hasher2 = Sha256::new();
        hasher2.update(canon2.as_bytes());
        hasher2.update(b"200");
        let hash2 = format!("{:x}", hasher2.finalize());

        assert_eq!(hash1, hash2);
        assert_eq!(hash1.len(), 64);
    }

    #[test]
    fn test_engine_template_registration() {
        let engine = WebAttestationEngine::new();
        assert!(engine.get_template("github_public").is_some());
        assert!(engine.get_template("domain_verified").is_some());
        assert!(engine.get_template("npm_downloads").is_some());
        assert!(engine.get_template("template_inexistente").is_none());
    }

    #[test]
    fn test_http_status_non_2xx_logic() {
        // Réplica de la lógica de attest(): solo 2xx pasa al parseo.
        let status_2xx = 200u16;
        let status_4xx = 404u16;
        assert!((200..300).contains(&status_2xx));
        assert!(!((200..300).contains(&status_4xx)));
    }
}
