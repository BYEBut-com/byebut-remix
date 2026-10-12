//! Common API Validation Utilities
//!
//! Shared validation logic for all API endpoints to reduce code duplication.

use serde::{Deserialize, Serialize};

/// Common validation errors
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationError {
    pub field: String,
    pub message: String,
    pub code: String,
}

/// Validation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationResult {
    pub is_valid: bool,
    pub errors: Vec<ValidationError>,
}

impl ValidationResult {
    pub fn success() -> Self {
        ValidationResult {
            is_valid: true,
            errors: Vec::new(),
        }
    }

    pub fn failure(errors: Vec<ValidationError>) -> Self {
        ValidationResult {
            is_valid: false,
            errors,
        }
    }

    pub fn add_error(&mut self, field: &str, message: &str, code: &str) {
        self.errors.push(ValidationError {
            field: field.to_string(),
            message: message.to_string(),
            code: code.to_string(),
        });
        self.is_valid = false;
    }
}

/// Common validators
pub struct Validators;

impl Validators {
    /// Validate UUID format
    pub fn validate_uuid(value: &str) -> ValidationResult {
        let mut result = ValidationResult::success();

        if value.len() != 36 {
            result.add_error("uuid", "Invalid UUID format", "INVALID_UUID");
        }

        // Check for proper UUID format (8-4-4-4-12)
        let parts: Vec<&str> = value.split('-').collect();
        if parts.len() != 5
            || parts[0].len() != 8
            || parts[1].len() != 4
            || parts[2].len() != 4
            || parts[3].len() != 4
            || parts[4].len() != 12
        {
            result.add_error("uuid", "Invalid UUID format", "INVALID_UUID");
        }

        result
    }

    /// Validate email format
    pub fn validate_email(value: &str) -> ValidationResult {
        let mut result = ValidationResult::success();

        // Basic email validation
        if !value.contains('@') || !value.contains('.') {
            result.add_error("email", "Invalid email format", "INVALID_EMAIL");
        }

        result
    }

    /// Validate positive number
    pub fn validate_positive_number(value: f64, field: &str) -> ValidationResult {
        let mut result = ValidationResult::success();

        if value <= 0.0 {
            result.add_error(field, "Value must be positive", "INVALID_POSITIVE");
        }

        result
    }

    /// Validate wallet address (hex string, 64 chars)
    pub fn validate_wallet_address(value: &str) -> ValidationResult {
        let mut result = ValidationResult::success();

        if value.len() != 64 {
            result.add_error(
                "wallet_address",
                "Wallet address must be 64 characters",
                "INVALID_ADDRESS",
            );
        }

        if !value.chars().all(|c| c.is_ascii_hexdigit()) {
            result.add_error(
                "wallet_address",
                "Wallet address must be hexadecimal",
                "INVALID_ADDRESS",
            );
        }

        result
    }

    /// Validate enum value
    pub fn validate_enum(value: &str, allowed_values: &[&str], field: &str) -> ValidationResult {
        let mut result = ValidationResult::success();

        if !allowed_values.contains(&value) {
            result.add_error(
                field,
                &format!("Invalid value. Allowed: {:?}", allowed_values),
                "INVALID_ENUM",
            );
        }

        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_uuid() {
        let result = Validators::validate_uuid("550e8400-e29b-41d4-a716-446655440000");
        assert!(result.is_valid);

        let result = Validators::validate_uuid("invalid");
        assert!(!result.is_valid);
    }

    #[test]
    fn test_validate_email() {
        let result = Validators::validate_email("test@example.com");
        assert!(result.is_valid);

        let result = Validators::validate_email("invalid");
        assert!(!result.is_valid);
    }

    #[test]
    fn test_validate_positive_number() {
        let result = Validators::validate_positive_number(10.0, "amount");
        assert!(result.is_valid);

        let result = Validators::validate_positive_number(-5.0, "amount");
        assert!(!result.is_valid);
    }

    #[test]
    fn test_validate_wallet_address() {
        let result = Validators::validate_wallet_address(
            "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        );
        assert!(result.is_valid);

        let result = Validators::validate_wallet_address("invalid");
        assert!(!result.is_valid);
    }
}
