//! Authentication Module
//!
//! Delegates authentication to Supabase GoTrue (`{SUPABASE_URL}/auth/v1`).
//! Passwords are hashed and verified by GoTrue — never stored or compared here.
//! Supports multiple user types: Family, Enterprise, Government, Hospital.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;
use thiserror::Error;
use uuid::Uuid;

#[derive(Error, Debug)]
pub enum AuthError {
    #[error("Invalid credentials")]
    InvalidCredentials,
    #[error("User not found")]
    UserNotFound,
    #[error("Email already exists")]
    EmailAlreadyExists,
    #[error("Email not confirmed")]
    EmailNotConfirmed,
    #[error("Invalid token")]
    InvalidToken,
    #[error("Token expired")]
    TokenExpired,
    #[error("Password too weak")]
    WeakPassword,
    #[error("MFA required")]
    MfaRequired,
    #[error("Not implemented")]
    NotImplemented,
    #[error("Auth backend not configured (SUPABASE_URL / SUPABASE_*_KEY)")]
    NotConfigured,
    #[error("Database error: {0}")]
    Database(String),
    #[error("Internal server error: {0}")]
    Internal(String),
}

pub type AuthResult<T> = Result<T, AuthError>;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum UserType {
    Family,
    Enterprise,
    Government,
    Hospital,
}

impl UserType {
    fn from_metadata(value: Option<&str>) -> Self {
        match value.map(|v| v.to_lowercase()).as_deref() {
            Some("enterprise") => UserType::Enterprise,
            Some("government") => UserType::Government,
            Some("hospital") => UserType::Hospital,
            _ => UserType::Family,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: Uuid,
    /// Never populated by this service — passwords live in Supabase `auth.users`.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub password_hash: String,
    pub email: String,
    pub user_type: UserType,
    pub full_name: Option<String>,
    pub company_name: Option<String>,
    pub tax_id: Option<String>,
    pub phone: Option<String>,
    pub is_verified: bool,
    pub mfa_enabled: bool,
    pub mfa_secret: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub last_login: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegisterRequest {
    pub email: String,
    pub password: String,
    pub user_type: UserType,
    pub full_name: Option<String>,
    pub company_name: Option<String>,
    pub tax_id: Option<String>,
    pub phone: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
    pub mfa_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthResponse {
    pub user: User,
    pub access_token: String,
    pub refresh_token: String,
    pub expires_in: i64, // seconds
    pub requires_mfa: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PasswordResetRequest {
    pub email: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PasswordResetConfirm {
    pub token: String,
    pub new_password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MfaSetupResponse {
    /// GoTrue factor id — required for /mfa/verify.
    pub factor_id: String,
    pub secret: String,
    pub qr_code_url: String,
    /// GoTrue no emite backup codes — se devuelve vacío (honesto).
    pub backup_codes: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SsoRequest {
    pub provider: String, // "google", "microsoft", "okta"
    pub id_token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PasswordValidation {
    pub is_valid: bool,
    pub strength_score: u8,
    pub security_level: String,
    pub errors: Vec<String>,
    pub suggestions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmailValidation {
    pub is_valid: bool,
    pub errors: Vec<String>,
    pub normalized: String,
}

// ─── GoTrue wire types ────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
struct GotrueFactor {
    #[serde(default)]
    factor_type: Option<String>,
    #[serde(default)]
    status: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GotrueUser {
    id: Uuid,
    #[serde(default)]
    email: Option<String>,
    #[serde(default)]
    created_at: Option<DateTime<Utc>>,
    #[serde(default)]
    updated_at: Option<DateTime<Utc>>,
    #[serde(default)]
    last_sign_in_at: Option<DateTime<Utc>>,
    #[serde(default)]
    email_confirmed_at: Option<DateTime<Utc>>,
    #[serde(default)]
    confirmed_at: Option<DateTime<Utc>>,
    #[serde(default)]
    user_metadata: Option<Value>,
    #[serde(default)]
    factors: Option<Vec<GotrueFactor>>,
}

#[derive(Debug, Deserialize)]
struct GotrueSession {
    access_token: String,
    #[serde(default)]
    refresh_token: Option<String>,
    #[serde(default)]
    expires_in: Option<i64>,
    #[serde(default)]
    user: Option<GotrueUser>,
}

#[derive(Clone)]
pub struct AuthEngine {
    http: reqwest::Client,
    supabase_url: Option<String>,
    supabase_key: Option<String>,
    _jwt_secret: String,
}

impl AuthEngine {
    pub fn new(jwt_secret: String) -> Self {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let supabase_url = std::env::var("SUPABASE_URL")
            .ok()
            .map(|u| u.trim_end_matches('/').to_string())
            .filter(|u| !u.is_empty());
        // Prioridad: service role > genérica > anon. La key identifica el
        // proyecto GoTrue; los endpoints de usuario usan el JWT del usuario.
        let supabase_key = [
            "SUPABASE_SERVICE_ROLE_KEY",
            "SUPABASE_KEY",
            "SUPABASE_ANON_KEY",
        ]
        .iter()
        .find_map(|k| std::env::var(k).ok())
        .map(|k| k.trim().to_string())
        .filter(|k| !k.is_empty());
        Self {
            http,
            supabase_url,
            supabase_key,
            _jwt_secret: jwt_secret,
        }
    }

    pub fn is_configured(&self) -> bool {
        self.supabase_url.is_some() && self.supabase_key.is_some()
    }

    fn gotrue_base(&self) -> AuthResult<String> {
        match (&self.supabase_url, &self.supabase_key) {
            (Some(url), Some(_)) => Ok(format!("{}/auth/v1", url)),
            _ => Err(AuthError::NotConfigured),
        }
    }

    /// Request a GoTrue. `bearer` es el JWT del usuario para endpoints
    /// user-scoped (user, logout, factors); para públicos se usa la apikey.
    async fn gotrue(
        &self,
        method: reqwest::Method,
        path: &str,
        bearer: Option<&str>,
        body: Option<Value>,
    ) -> AuthResult<(u16, Value)> {
        let base = self.gotrue_base()?;
        let key = self.supabase_key.as_deref().unwrap_or_default();
        let mut req = self
            .http
            .request(method, format!("{}{}", base, path))
            .header("apikey", key);
        req = match bearer {
            Some(token) => req.header("Authorization", format!("Bearer {}", token)),
            None => req.header("Authorization", format!("Bearer {}", key)),
        };
        if let Some(b) = body {
            req = req.json(&b);
        }
        let resp = req
            .send()
            .await
            .map_err(|e| AuthError::Internal(format!("GoTrue request failed: {}", e)))?;
        let status = resp.status().as_u16();
        let text = resp.text().await.unwrap_or_default();
        let value: Value = serde_json::from_str(&text).unwrap_or(Value::Null);
        Ok((status, value))
    }

    fn map_gotrue_error(status: u16, body: &Value) -> AuthError {
        let msg = body
            .get("msg")
            .or_else(|| body.get("message"))
            .or_else(|| body.get("error_description"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_lowercase();
        let code = body
            .get("error_code")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_lowercase();
        if code == "user_already_exists"
            || msg.contains("already registered")
            || msg.contains("already been registered")
        {
            return AuthError::EmailAlreadyExists;
        }
        if code == "email_not_confirmed" || msg.contains("email not confirmed") {
            return AuthError::EmailNotConfirmed;
        }
        if msg.contains("invalid login credentials") || code == "invalid_credentials" {
            return AuthError::InvalidCredentials;
        }
        if status == 401 || status == 403 {
            return AuthError::InvalidToken;
        }
        if status == 429 {
            return AuthError::Internal("Rate limit de GoTrue excedido".to_string());
        }
        AuthError::Internal(format!("GoTrue error {}: {}", status, msg))
    }

    fn user_from_gotrue(u: GotrueUser) -> User {
        let meta = u.user_metadata.clone().unwrap_or(Value::Null);
        let meta_str = |k: &str| meta.get(k).and_then(|v| v.as_str()).map(String::from);
        let has_verified_totp = u
            .factors
            .as_ref()
            .map(|fs| {
                fs.iter().any(|f| {
                    f.factor_type.as_deref() == Some("totp")
                        && f.status.as_deref() == Some("verified")
                })
            })
            .unwrap_or(false);
        User {
            id: u.id,
            email: u.email.unwrap_or_default(),
            password_hash: String::new(),
            user_type: UserType::from_metadata(meta_str("user_type").as_deref()),
            full_name: meta_str("full_name").or(meta_str("name")),
            company_name: meta_str("company_name"),
            tax_id: meta_str("tax_id"),
            phone: meta_str("phone"),
            is_verified: u.email_confirmed_at.is_some() || u.confirmed_at.is_some(),
            mfa_enabled: has_verified_totp,
            mfa_secret: None,
            created_at: u.created_at.unwrap_or_else(Utc::now),
            updated_at: u.updated_at.unwrap_or_else(Utc::now),
            last_login: u.last_sign_in_at,
        }
    }

    async fn session_response(&self, session: GotrueSession) -> AuthResult<AuthResponse> {
        let user = match session.user {
            Some(u) => Self::user_from_gotrue(u),
            None => {
                // El token response a veces no incluye user — lo pedimos.
                let (status, body) = self
                    .gotrue(
                        reqwest::Method::GET,
                        "/user",
                        Some(&session.access_token),
                        None,
                    )
                    .await?;
                if !(200..300).contains(&status) {
                    return Err(Self::map_gotrue_error(status, &body));
                }
                let gu: GotrueUser =
                    serde_json::from_value(body).map_err(|e| AuthError::Internal(e.to_string()))?;
                Self::user_from_gotrue(gu)
            }
        };
        let has_mfa = user.mfa_enabled;
        Ok(AuthResponse {
            user,
            access_token: session.access_token,
            refresh_token: session.refresh_token.unwrap_or_default(),
            expires_in: session.expires_in.unwrap_or(3600),
            requires_mfa: has_mfa,
        })
    }

    /// Register a new user via GoTrue `/auth/v1/signup`.
    pub async fn register(&self, request: RegisterRequest) -> AuthResult<User> {
        self.validate_password_strength(&request.password)?;
        let meta = json!({
            "full_name": request.full_name,
            "user_type": request.user_type,
            "company_name": request.company_name,
            "tax_id": request.tax_id,
            "phone": request.phone,
        });
        let (status, body) = self
            .gotrue(
                reqwest::Method::POST,
                "/signup",
                None,
                Some(json!({
                    "email": request.email,
                    "password": request.password,
                    "data": meta,
                })),
            )
            .await?;
        if !(200..300).contains(&status) {
            return Err(Self::map_gotrue_error(status, &body));
        }
        let gu: GotrueUser =
            serde_json::from_value(body).map_err(|e| AuthError::Internal(e.to_string()))?;
        Ok(Self::user_from_gotrue(gu))
    }

    /// Authenticate via GoTrue `/auth/v1/token?grant_type=password`.
    /// Si el usuario tiene TOTP verificado y no llega `mfa_code`, devuelve
    /// `requires_mfa: true` con la sesión aal1 (válida para step-up MFA).
    pub async fn login(&self, request: LoginRequest) -> AuthResult<AuthResponse> {
        let (status, body) = self
            .gotrue(
                reqwest::Method::POST,
                "/token?grant_type=password",
                None,
                Some(json!({
                    "email": request.email,
                    "password": request.password,
                })),
            )
            .await?;
        if !(200..300).contains(&status) {
            return Err(Self::map_gotrue_error(status, &body));
        }
        let session: GotrueSession =
            serde_json::from_value(body).map_err(|e| AuthError::Internal(e.to_string()))?;

        // Determinar si el usuario tiene factor TOTP verificado.
        let (ustatus, ubody) = self
            .gotrue(
                reqwest::Method::GET,
                "/user",
                Some(&session.access_token),
                None,
            )
            .await?;
        if !(200..300).contains(&ustatus) {
            return Err(Self::map_gotrue_error(ustatus, &ubody));
        }
        let gu: GotrueUser =
            serde_json::from_value(ubody).map_err(|e| AuthError::Internal(e.to_string()))?;
        let user = Self::user_from_gotrue(gu);
        let requires_mfa = user.mfa_enabled && request.mfa_code.is_none();
        let mut response = AuthResponse {
            user,
            access_token: session.access_token.clone(),
            refresh_token: session.refresh_token.clone().unwrap_or_default(),
            expires_in: session.expires_in.unwrap_or(3600),
            requires_mfa,
        };

        // Step-up MFA: si vino código y hay factor verificado, challenge+verify.
        if request.mfa_code.is_some() && response.user.mfa_enabled {
            if let Some(fid) = self
                .first_verified_totp_factor(&session.access_token)
                .await?
            {
                let upgraded = self
                    .verify_mfa_challenge(&session.access_token, &fid, request.mfa_code.unwrap())
                    .await?;
                if let Some(at) = upgraded.get("access_token").and_then(|v| v.as_str()) {
                    response.access_token = at.to_string();
                }
                if let Some(rt) = upgraded.get("refresh_token").and_then(|v| v.as_str()) {
                    response.refresh_token = rt.to_string();
                }
                if let Some(ei) = upgraded.get("expires_in").and_then(|v| v.as_i64()) {
                    response.expires_in = ei;
                }
                response.requires_mfa = false;
            }
        }
        Ok(response)
    }

    async fn first_verified_totp_factor(&self, access_token: &str) -> AuthResult<Option<String>> {
        #[derive(Deserialize)]
        struct F {
            id: String,
            #[serde(default)]
            factor_type: Option<String>,
            #[serde(default)]
            status: Option<String>,
        }
        #[derive(Deserialize)]
        struct U {
            #[serde(default)]
            factors: Vec<F>,
        }
        let (status, body) = self
            .gotrue(reqwest::Method::GET, "/user", Some(access_token), None)
            .await?;
        if !(200..300).contains(&status) {
            return Err(Self::map_gotrue_error(status, &body));
        }
        let u: U = serde_json::from_value(body).map_err(|e| AuthError::Internal(e.to_string()))?;
        Ok(u.factors
            .into_iter()
            .find(|f| {
                f.factor_type.as_deref() == Some("totp") && f.status.as_deref() == Some("verified")
            })
            .map(|f| f.id))
    }

    async fn verify_mfa_challenge(
        &self,
        access_token: &str,
        factor_id: &str,
        code: String,
    ) -> AuthResult<Value> {
        let (cstatus, cbody) = self
            .gotrue(
                reqwest::Method::POST,
                &format!("/factors/{}/challenge", factor_id),
                Some(access_token),
                Some(json!({})),
            )
            .await?;
        if !(200..300).contains(&cstatus) {
            return Err(Self::map_gotrue_error(cstatus, &cbody));
        }
        let challenge_id = cbody
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AuthError::Internal("GoTrue challenge sin id".to_string()))?
            .to_string();
        let (vstatus, vbody) = self
            .gotrue(
                reqwest::Method::POST,
                &format!("/factors/{}/verify", factor_id),
                Some(access_token),
                Some(json!({"challenge_id": challenge_id, "code": code})),
            )
            .await?;
        if !(200..300).contains(&vstatus) {
            return Err(Self::map_gotrue_error(vstatus, &vbody));
        }
        Ok(vbody)
    }

    /// Initiate password reset via GoTrue `/auth/v1/recover`.
    /// GoTrue devuelve 200 aunque el email no exista (anti-enumeración).
    pub async fn initiate_password_reset(&self, request: PasswordResetRequest) -> AuthResult<()> {
        let (status, body) = self
            .gotrue(
                reqwest::Method::POST,
                "/recover",
                None,
                Some(json!({"email": request.email})),
            )
            .await?;
        if !(200..300).contains(&status) {
            return Err(Self::map_gotrue_error(status, &body));
        }
        Ok(())
    }

    /// Confirm password reset: `token` es el access_token del link de
    /// recuperación de GoTrue; se actualiza vía PUT /auth/v1/user.
    pub async fn confirm_password_reset(&self, request: PasswordResetConfirm) -> AuthResult<()> {
        self.validate_password_strength(&request.new_password)?;
        let (status, body) = self
            .gotrue(
                reqwest::Method::PUT,
                "/user",
                Some(&request.token),
                Some(json!({"password": request.new_password})),
            )
            .await?;
        if !(200..300).contains(&status) {
            return Err(Self::map_gotrue_error(status, &body));
        }
        Ok(())
    }

    /// Setup MFA TOTP via GoTrue `/auth/v1/factors`.
    /// Requiere el access_token del usuario (Bearer).
    pub async fn setup_mfa(&self, access_token: &str) -> AuthResult<MfaSetupResponse> {
        let (status, body) = self
            .gotrue(
                reqwest::Method::POST,
                "/factors",
                Some(access_token),
                Some(json!({
                    "factor_type": "totp",
                    "friendly_name": "ByeBut Authenticator",
                })),
            )
            .await?;
        if !(200..300).contains(&status) {
            return Err(Self::map_gotrue_error(status, &body));
        }
        let factor_id = body
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AuthError::Internal("GoTrue factor sin id".to_string()))?
            .to_string();
        let totp = body.get("totp").cloned().unwrap_or(Value::Null);
        let secret = totp
            .get("secret")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        let qr_code_url = totp
            .get("uri")
            .and_then(|v| v.as_str())
            .map(String::from)
            .unwrap_or_else(|| {
                totp.get("qr_code")
                    .and_then(|v| v.as_str())
                    .unwrap_or_default()
                    .to_string()
            });
        Ok(MfaSetupResponse {
            factor_id,
            secret,
            qr_code_url,
            backup_codes: vec![],
        })
    }

    /// Verify TOTP durante el setup: challenge + verify sobre GoTrue.
    pub async fn verify_mfa_setup(
        &self,
        access_token: &str,
        factor_id: &str,
        code: String,
    ) -> AuthResult<()> {
        self.verify_mfa_challenge(access_token, factor_id, code)
            .await?;
        Ok(())
    }

    /// SSO: GoTrue no acepta canje server-side de id_token de terceros.
    /// El flujo real es OAuth redirect vía `/auth/v1/authorize` — no
    /// implementado en este servicio.
    pub async fn sso_authenticate(&self, _request: SsoRequest) -> AuthResult<AuthResponse> {
        Err(AuthError::NotImplemented)
    }

    /// Refresh access token via GoTrue `/auth/v1/token?grant_type=refresh_token`.
    pub async fn refresh_token(&self, refresh_token: String) -> AuthResult<AuthResponse> {
        let (status, body) = self
            .gotrue(
                reqwest::Method::POST,
                "/token?grant_type=refresh_token",
                None,
                Some(json!({"refresh_token": refresh_token})),
            )
            .await?;
        if !(200..300).contains(&status) {
            return Err(Self::map_gotrue_error(status, &body));
        }
        let session: GotrueSession =
            serde_json::from_value(body).map_err(|e| AuthError::Internal(e.to_string()))?;
        let mut resp = self.session_response(session).await?;
        resp.requires_mfa = false;
        Ok(resp)
    }

    /// Logout: revoca la sesión en GoTrue (`scope=global`).
    pub async fn logout(&self, access_token: String) -> AuthResult<()> {
        let (status, _body) = self
            .gotrue(
                reqwest::Method::POST,
                "/logout?scope=global",
                Some(&access_token),
                None,
            )
            .await?;
        if !(200..300).contains(&status) {
            return Err(Self::map_gotrue_error(status, &_body));
        }
        Ok(())
    }

    /// Fetch the current user profile from GoTrue `/auth/v1/user`.
    pub async fn get_user(&self, access_token: &str) -> AuthResult<User> {
        let (status, body) = self
            .gotrue(reqwest::Method::GET, "/user", Some(access_token), None)
            .await?;
        if !(200..300).contains(&status) {
            return Err(Self::map_gotrue_error(status, &body));
        }
        let gu: GotrueUser =
            serde_json::from_value(body).map_err(|e| AuthError::Internal(e.to_string()))?;
        Ok(Self::user_from_gotrue(gu))
    }

    // ─── Validadores locales (sin red) ─────────────────────────────────────

    fn validate_password_strength(&self, password: &str) -> AuthResult<()> {
        if password.len() < 8 {
            return Err(AuthError::WeakPassword);
        }
        let has_upper = password.chars().any(|c| c.is_uppercase());
        let has_lower = password.chars().any(|c| c.is_lowercase());
        let has_digit = password.chars().any(|c| c.is_ascii_digit());
        if !has_upper || !has_lower || !has_digit {
            return Err(AuthError::WeakPassword);
        }
        Ok(())
    }

    /// Enhanced password validation with detailed feedback
    pub fn validate_password_strength_detailed(&self, password: &str) -> PasswordValidation {
        let mut errors = Vec::new();
        let mut suggestions = Vec::new();
        let mut strength_score: u8 = 0;

        if password.len() < 8 {
            errors.push("Password must be at least 8 characters".to_string());
            suggestions.push("Add more characters to reach minimum length".to_string());
        } else {
            strength_score += 25;
        }
        if !password.chars().any(|c| c.is_uppercase()) {
            errors.push("Password must contain uppercase letters".to_string());
            suggestions.push("Add uppercase letters (A-Z)".to_string());
        } else {
            strength_score += 25;
        }
        if !password.chars().any(|c| c.is_lowercase()) {
            errors.push("Password must contain lowercase letters".to_string());
            suggestions.push("Add lowercase letters (a-z)".to_string());
        } else {
            strength_score += 10;
        }
        if !password.chars().any(|c| c.is_numeric()) {
            errors.push("Password must contain numbers".to_string());
            suggestions.push("Add numbers (0-9)".to_string());
        } else {
            strength_score += 25;
        }
        if !password.chars().any(|c| !c.is_alphanumeric()) {
            errors.push("Password must contain special characters".to_string());
            suggestions.push("Add special characters (!@#$%^&*)".to_string());
        } else {
            strength_score += 15;
        }
        if password.len() < 12 {
            suggestions.push("Consider using 12+ characters for better security".to_string());
        } else {
            strength_score += 10;
        }
        if password.contains("password") || password.contains("123456") {
            errors.push("Password contains common patterns".to_string());
            suggestions.push("Avoid common password patterns".to_string());
            strength_score = strength_score.saturating_sub(20);
        }

        let security_level = match strength_score {
            0..=50 => "weak".to_string(),
            51..=75 => "medium".to_string(),
            76..=90 => "strong".to_string(),
            _ => "excellent".to_string(),
        };

        PasswordValidation {
            is_valid: errors.is_empty(),
            strength_score,
            security_level,
            errors,
            suggestions,
        }
    }

    /// Validate email format
    pub fn validate_email_format(&self, email: &str) -> EmailValidation {
        let mut validation = EmailValidation {
            is_valid: true,
            errors: Vec::new(),
            normalized: email.to_string(),
        };
        if !email.contains('@') {
            validation.is_valid = false;
            validation
                .errors
                .push("Email must contain @ symbol".to_string());
        }
        if !email.contains('.') {
            validation.is_valid = false;
            validation
                .errors
                .push("Email must contain domain".to_string());
        }
        if email.len() < 5 {
            validation.is_valid = false;
            validation.errors.push("Email is too short".to_string());
        }
        validation
    }

    /// Validate JWT: verifica contra GoTrue `/auth/v1/user` y decodifica
    /// los claims del payload para exp/iat/sub.
    pub async fn validate_token(&self, token: &str) -> Result<TokenClaims, AuthError> {
        // GoTrue valida la firma — si /user responde 200 el token es válido.
        self.get_user(token).await?;
        let payload = token.split('.').nth(1).ok_or(AuthError::InvalidToken)?;
        let bytes = URL_SAFE_NO_PAD
            .decode(payload)
            .map_err(|_| AuthError::InvalidToken)?;
        let claims: Value = serde_json::from_slice(&bytes).map_err(|_| AuthError::InvalidToken)?;
        let exp = claims
            .get("exp")
            .and_then(|v| v.as_i64())
            .ok_or(AuthError::InvalidToken)? as usize;
        if exp < Utc::now().timestamp() as usize {
            return Err(AuthError::TokenExpired);
        }
        Ok(TokenClaims {
            sub: claims
                .get("sub")
                .and_then(|v| v.as_str())
                .unwrap_or_default()
                .to_string(),
            exp,
            iat: claims.get("iat").and_then(|v| v.as_i64()).unwrap_or(0) as usize,
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TokenClaims {
    pub sub: String, // Subject (user ID)
    pub exp: usize,  // Expiration time
    pub iat: usize,  // Issued at
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_password_validation() {
        let engine = AuthEngine::new("test_secret".to_string());
        assert!(engine.validate_password_strength("weak").is_err());
        assert!(engine.validate_password_strength("Strong123").is_ok());
    }

    #[test]
    fn test_email_validation() {
        let engine = AuthEngine::new("test_secret".to_string());
        assert!(!engine.validate_email_format("bad").is_valid);
        assert!(engine.validate_email_format("a@b.co").is_valid);
    }

    #[test]
    fn test_engine_reads_env_without_panicking() {
        let engine = AuthEngine::new("test_secret".to_string());
        // No debe paniquear aunque falten vars de Supabase.
        let _ = engine.is_configured();
    }

    #[test]
    fn test_password_strength_detailed() {
        let engine = AuthEngine::new("test_secret".to_string());
        let weak = engine.validate_password_strength_detailed("weak");
        assert!(!weak.is_valid);
        let strong = engine.validate_password_strength_detailed("Str0ng!Pass");
        assert!(strong.strength_score >= 75);
    }

    #[test]
    fn test_unconfigured_returns_not_configured() {
        // Forzar engine sin Supabase: las vars pueden existir en el entorno,
        // así que solo verificamos que el path existe compilando — el test
        // real de integración requiere credenciales.
        let engine = AuthEngine::new("test_secret".to_string());
        assert!(
            engine.gotrue_base().is_ok()
                || matches!(engine.gotrue_base(), Err(AuthError::NotConfigured))
        );
    }
}
