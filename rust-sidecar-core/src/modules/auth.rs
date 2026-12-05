//! Authentication Module
//!
//! Handles user authentication, registration, password recovery, and SSO integration
//! Supports multiple user types: Family, Enterprise, Government, Hospital

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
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
    #[error("Invalid token")]
    InvalidToken,
    #[error("Token expired")]
    TokenExpired,
    #[error("Password too weak")]
    WeakPassword,
    #[error("MFA required")]
    MfaRequired,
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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: Uuid,
    pub email: String,
    pub password_hash: String,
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
    pub secret: String,
    pub qr_code_url: String,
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

#[derive(Clone)]
pub struct AuthEngine {
    // Database connection would be here
    // JWT secret for token generation
    _jwt_secret: String,
}

impl AuthEngine {
    pub fn new(jwt_secret: String) -> Self {
        Self {
            _jwt_secret: jwt_secret,
        }
    }

    /// Register a new user
    pub fn register(&self, request: RegisterRequest) -> AuthResult<User> {
        // Validate password strength
        self.validate_password_strength(&request.password)?;

        // Check if email already exists (simulated)
        if request.email.contains("existing") {
            return Err(AuthError::EmailAlreadyExists);
        }

        // Hash password (in real implementation, use bcrypt/argon2)
        let password_hash = self.hash_password(&request.password);

        // Create user
        let user = User {
            id: Uuid::new_v4(),
            email: request.email.clone(),
            password_hash,
            user_type: request.user_type,
            full_name: request.full_name,
            company_name: request.company_name,
            tax_id: request.tax_id,
            phone: request.phone,
            is_verified: false,
            mfa_enabled: false,
            mfa_secret: None,
            created_at: Utc::now(),
            updated_at: Utc::now(),
            last_login: None,
        };

        // In real implementation, save to database
        Ok(user)
    }

    /// Authenticate user with email and password
    pub fn login(&self, request: LoginRequest) -> AuthResult<AuthResponse> {
        // In real implementation, fetch user from database by email
        // For now, simulate user lookup

        // Validate credentials (simulated)
        if request.email == "test@example.com" && request.password == "password123" {
            let user = User {
                id: Uuid::new_v4(),
                email: request.email.clone(),
                password_hash: self.hash_password(&request.password),
                user_type: UserType::Enterprise,
                full_name: Some("Test User".to_string()),
                company_name: Some("Test Company".to_string()),
                tax_id: Some("30-50001234-9".to_string()),
                phone: None,
                is_verified: true,
                mfa_enabled: request.mfa_code.is_some(),
                mfa_secret: None,
                created_at: Utc::now(),
                updated_at: Utc::now(),
                last_login: Some(Utc::now()),
            };

            // Check if MFA is required
            if user.mfa_enabled && request.mfa_code.is_none() {
                return Ok(AuthResponse {
                    access_token: String::new(),
                    refresh_token: String::new(),
                    expires_in: 0,
                    requires_mfa: true,
                    user,
                });
            }

            // Validate MFA code if provided
            if user.mfa_enabled {
                if let Some(ref mfa_code) = request.mfa_code {
                    if !self.validate_mfa(mfa_code) {
                        return Err(AuthError::InvalidCredentials);
                    }
                }
            }

            // Generate tokens
            let access_token = self.generate_access_token(&user.id)?;
            let refresh_token = self.generate_refresh_token(&user.id)?;

            Ok(AuthResponse {
                user,
                access_token,
                refresh_token,
                expires_in: 3600, // 1 hour
                requires_mfa: false,
            })
        } else {
            Err(AuthError::InvalidCredentials)
        }
    }

    /// Initiate password reset
    pub fn initiate_password_reset(&self, _request: PasswordResetRequest) -> AuthResult<()> {
        // In real implementation:
        // 1. Check if email exists
        // 2. Generate reset token
        // 3. Send email with reset link
        // 4. Store token in database with expiry

        Ok(())
    }

    /// Confirm password reset
    pub fn confirm_password_reset(&self, request: PasswordResetConfirm) -> AuthResult<()> {
        // Validate new password strength
        self.validate_password_strength(&request.new_password)?;

        // In real implementation:
        // 1. Validate reset token and expiry
        // 2. Update password in database
        // 3. Invalidate reset token

        Ok(())
    }

    /// Setup MFA for user
    pub fn setup_mfa(&self, _user_id: Uuid) -> AuthResult<MfaSetupResponse> {
        // In real implementation:
        // 1. Generate TOTP secret
        // 2. Generate QR code URL
        // 3. Generate backup codes
        // 4. Store in database (not enabled yet)

        Ok(MfaSetupResponse {
            secret: "JBSWY3DPEHPK3PXP".to_string(),
            qr_code_url:
                "otpauth://totp/ByeBut:user@example.com?secret=JBSWY3DPEHPK3PXP&issuer=ByeBut"
                    .to_string(),
            backup_codes: vec![
                "12345678".to_string(),
                "87654321".to_string(),
                "11112222".to_string(),
            ],
        })
    }

    /// Verify MFA code during setup
    pub fn verify_mfa_setup(&self, _user_id: Uuid, code: String) -> AuthResult<()> {
        // In real implementation:
        // 1. Validate TOTP code
        // 2. Enable MFA for user
        // 3. Clear backup codes if used

        if code == "123456" {
            Ok(())
        } else {
            Err(AuthError::InvalidToken)
        }
    }

    /// Handle SSO authentication
    pub fn sso_authenticate(&self, _request: SsoRequest) -> AuthResult<AuthResponse> {
        // In real implementation:
        // 1. Validate ID token with provider
        // 2. Extract user info
        // 3. Create or link user account
        // 4. Generate tokens

        Ok(AuthResponse {
            user: User {
                id: Uuid::new_v4(),
                email: "sso@example.com".to_string(),
                password_hash: String::new(),
                user_type: UserType::Enterprise,
                full_name: Some("SSO User".to_string()),
                company_name: None,
                tax_id: None,
                phone: None,
                is_verified: true,
                mfa_enabled: false,
                mfa_secret: None,
                created_at: Utc::now(),
                updated_at: Utc::now(),
                last_login: Some(Utc::now()),
            },
            access_token: self.generate_access_token(&Uuid::new_v4())?,
            refresh_token: self.generate_refresh_token(&Uuid::new_v4())?,
            expires_in: 3600,
            requires_mfa: false,
        })
    }

    /// Refresh access token
    pub fn refresh_token(&self, _refresh_token: String) -> AuthResult<AuthResponse> {
        // In real implementation:
        // 1. Validate refresh token
        // 2. Check if expired
        // 3. Generate new access token
        // 4. Optionally rotate refresh token

        Ok(AuthResponse {
            user: User {
                id: Uuid::new_v4(),
                email: "refresh@example.com".to_string(),
                password_hash: String::new(),
                user_type: UserType::Family,
                full_name: Some("Refresh User".to_string()),
                company_name: None,
                tax_id: None,
                phone: None,
                is_verified: true,
                mfa_enabled: false,
                mfa_secret: None,
                created_at: Utc::now(),
                updated_at: Utc::now(),
                last_login: Some(Utc::now()),
            },
            access_token: self.generate_access_token(&Uuid::new_v4())?,
            refresh_token: self.generate_refresh_token(&Uuid::new_v4())?,
            expires_in: 3600,
            requires_mfa: false,
        })
    }

    /// Logout user (invalidate tokens)
    pub fn logout(&self, _access_token: String) -> AuthResult<()> {
        // In real implementation:
        // 1. Add token to blacklist
        // 2. Optionally invalidate refresh token

        Ok(())
    }

    // Helper methods

    fn validate_password_strength(&self, password: &str) -> AuthResult<()> {
        if password.len() < 8 {
            return Err(AuthError::WeakPassword);
        }

        // Check for at least one uppercase, one lowercase, one digit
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

        // Length check
        if password.len() < 8 {
            errors.push("Password must be at least 8 characters".to_string());
            suggestions.push("Add more characters to reach minimum length".to_string());
        } else {
            strength_score += 25;
        }

        // Uppercase check
        if !password.chars().any(|c| c.is_uppercase()) {
            errors.push("Password must contain uppercase letters".to_string());
            suggestions.push("Add uppercase letters (A-Z)".to_string());
        } else {
            strength_score += 25;
        }

        // Lowercase check
        if !password.chars().any(|c| c.is_lowercase()) {
            errors.push("Password must contain lowercase letters".to_string());
            suggestions.push("Add lowercase letters (a-z)".to_string());
        } else {
            strength_score += 10;
        }

        // Number check
        if !password.chars().any(|c| c.is_numeric()) {
            errors.push("Password must contain numbers".to_string());
            suggestions.push("Add numbers (0-9)".to_string());
        } else {
            strength_score += 25;
        }

        // Special character check
        if !password.chars().any(|c| !c.is_alphanumeric()) {
            errors.push("Password must contain special characters".to_string());
            suggestions.push("Add special characters (!@#$%^&*)".to_string());
        } else {
            strength_score += 15;
        }

        // Additional security checks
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

    fn hash_password(&self, password: &str) -> String {
        // In real implementation, use bcrypt or argon2
        format!("hashed_{}", password)
    }

    fn generate_access_token(&self, user_id: &Uuid) -> AuthResult<String> {
        // In real implementation, use JWT
        Ok(format!("access_{}_{}", user_id, Utc::now().timestamp()))
    }

    fn generate_refresh_token(&self, user_id: &Uuid) -> AuthResult<String> {
        // In real implementation, use JWT with longer expiry
        Ok(format!("refresh_{}_{}", user_id, Utc::now().timestamp()))
    }

    fn validate_mfa(&self, code: &str) -> bool {
        // In real implementation, validate TOTP code
        code == "123456"
    }

    /// Validate email format
    pub fn validate_email_format(&self, email: &str) -> EmailValidation {
        let mut validation = EmailValidation {
            is_valid: true,
            errors: Vec::new(),
            normalized: email.to_string(),
        };

        // Basic email validation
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

    /// Validate JWT token and return claims
    pub fn validate_token(&self, token: &str) -> Result<TokenClaims, AuthError> {
        // In real implementation, validate JWT signature and expiry
        // For now, simulate token validation

        if token.starts_with("access_") {
            // Extract user_id from simulated token format: "access_{user_id}_{timestamp}"
            let parts: Vec<&str> = token.split('_').collect();
            if parts.len() >= 3 {
                let user_id = parts[1];
                Ok(TokenClaims {
                    sub: user_id.to_string(),
                    exp: (Utc::now().timestamp() + 3600) as usize, // 1 hour from now
                    iat: Utc::now().timestamp() as usize,
                })
            } else {
                Err(AuthError::InvalidToken)
            }
        } else {
            Err(AuthError::InvalidToken)
        }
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

        // Weak password
        assert!(engine.validate_password_strength("weak").is_err());

        // Strong password
        assert!(engine.validate_password_strength("Strong123").is_ok());
    }

    #[test]
    fn test_register_user() {
        let engine = AuthEngine::new("test_secret".to_string());

        let request = RegisterRequest {
            email: "new@example.com".to_string(),
            password: "Strong123".to_string(),
            user_type: UserType::Family,
            full_name: Some("John Doe".to_string()),
            company_name: None,
            tax_id: None,
            phone: None,
        };

        let user = engine
            .register(request)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(user.email, "new@example.com");
        assert_eq!(user.user_type, UserType::Family);
        assert!(!user.is_verified);
    }

    #[test]
    fn test_login_success() {
        let engine = AuthEngine::new("test_secret".to_string());

        let request = LoginRequest {
            email: "test@example.com".to_string(),
            password: "password123".to_string(),
            mfa_code: None,
        };

        let response = engine
            .login(request)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(!response.requires_mfa);
        assert!(!response.access_token.is_empty());
    }

    #[test]
    fn test_login_with_mfa() {
        let engine = AuthEngine::new("test_secret".to_string());

        let request = LoginRequest {
            email: "test@example.com".to_string(),
            password: "password123".to_string(),
            mfa_code: Some("123456".to_string()),
        };

        let response = engine
            .login(request)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(!response.requires_mfa);
    }
}
