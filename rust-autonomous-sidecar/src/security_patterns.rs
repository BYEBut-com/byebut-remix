//! Security Patterns Module
//! 
//! Comprehensive security patterns and best practices.
//! Covers authentication, authorization, encryption, and secure coding.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Security pattern category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum SecurityPatternCategory {
    Authentication,
    Authorization,
    Encryption,
    Hashing,
    DigitalSignatures,
    Certificates,
    KeyManagement,
    SecretsManagement,
    InputValidation,
    OutputEncoding,
    SQLInjection,
    XSS,
    CSRF,
    SessionManagement,
    PasswordSecurity,
    Cryptography,
    SecureCommunication,
    DataProtection,
    Privacy,
    Compliance,
    SecurityTesting,
    PenetrationTesting,
    VulnerabilityManagement,
    IncidentResponse,
    SecurityMonitoring,
    SecurityLogging,
    SecurityAuditing,
    SecurityTraining,
    SecurityCulture,
    ThreatModeling,
    RiskAssessment,
    SecurityArchitecture,
    SecureDesign,
    SecureCoding,
    SecureTesting,
    SecureDeployment,
    SecureOperations,
    SecureMaintenance,
    SecureDecommissioning,
    SecureDisposal,
    SecureBackup,
    SecureRestore,
    SecureMigration,
    SecureUpgrade,
    SecureDowngrade,
    SecureRollback,
    SecureVersioning,
    SecureRelease,
    SecureRollout,
    SecureCanary,
    SecureBlueGreen,
    SecureFeatureFlag,
    SecureExperiment,
    SecureABTesting,
    SecureMultivariateTesting,
    SecureUserResearch,
    SecureUsabilityTesting,
    SecureAccessibilityTesting,
    SecurePerformanceTesting,
    SecureLoadTesting,
    SecureStressTesting,
    SecureSpikeTesting,
    SecureEnduranceTesting,
    SecureVolumeTesting,
    SecureScalabilityTesting,
    SecureReliabilityTesting,
    SecureAvailabilityTesting,
    SecureSecurityTesting,
    SecurePenetrationTesting,
    SecureVulnerabilityScanning,
    SecureCodeReview,
    SecureStaticAnalysis,
    SecureDynamicAnalysis,
    SecureFuzzing,
    SecureMutationTesting,
    SecurePropertyBasedTesting,
    SecureSnapshotTesting,
    SecureVisualRegressionTesting,
    SecureUserAcceptanceTesting,
    SecureIntegrationTesting,
    SecureSystemTesting,
    SecureAcceptanceTesting,
    SecureRegressionTesting,
    SecureSmokeTesting,
    SecureSanityTesting,
    SecureExploratoryTesting,
    SecureAdHocTesting,
    SecureMonkeyTesting,
    SecureGorillaTesting,
    SecureChaosEngineering,
    SecureResilienceTesting,
    SecureFaultToleranceTesting,
    SecureFailoverTesting,
    SecureDisasterRecoveryTesting,
    SecureBackupRestoreTesting,
}

/// Security pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityPattern {
    pub id: String,
    pub name: String,
    pub category: SecurityPatternCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<SecurityExample>,
    pub trade_offs: Vec<String>,
}

/// Security example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityExample {
    pub title: String,
    pub language: String,
    pub framework: String,
    pub code: String,
    pub explanation: String,
}

/// Security patterns registry
#[derive(Clone)]
pub struct SecurityPatternsRegistry {
    patterns: HashMap<String, SecurityPattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl SecurityPatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // JWT Authentication
        patterns.insert("jwt_authentication".to_string(), SecurityPattern {
            id: "jwt_authentication".to_string(),
            name: "JWT Authentication".to_string(),
            category: SecurityPatternCategory::Authentication,
            description: "Use JSON Web Tokens for authentication".to_string(),
            purpose: "Secure API authentication".to_string(),
            when_to_use: vec![
                "API authentication".to_string(),
                "Stateless authentication".to_string(),
                "Microservices".to_string(),
            ],
            prerequisites: vec![
                "JWT library".to_string(),
                "Secret key".to_string(),
                "User database".to_string(),
            ],
            steps: vec![
                "Generate JWT token".to_string(),
                "Validate JWT token".to_string(),
                "Handle token expiration".to_string(),
                "Implement refresh tokens".to_string(),
            ],
            tools: vec![
                "jsonwebtoken".to_string(),
                "jwt-simple".to_string(),
                "Passport.js".to_string(),
            ],
            best_practices: vec![
                "Use strong secrets".to_string(),
                "Set token expiration".to_string(),
                "Use HTTPS".to_string(),
                "Implement refresh tokens".to_string(),
            ],
            anti_patterns: vec![
                "Weak secrets".to_string(),
                "No token expiration".to_string(),
                "Storing tokens in localStorage".to_string(),
            ],
            examples: vec![
                SecurityExample {
                    title: "JWT Authentication".to_string(),
                    language: "typescript".to_string(),
                    framework: "express".to_string(),
                    code: r#"
import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

const JWT_SECRET = process.env.JWT_SECRET || 'secret';

// Generate token
export function generateToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '1h' });
}

// Verify token
export function verifyToken(token: string): any {
  return jwt.verify(token, JWT_SECRET);
}

// Middleware
export function authenticate(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }
  
  try {
    const decoded = verifyToken(token);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}
"#.to_string(),
                    explanation: "JWT authentication implementation".to_string(),
                },
            ],
            trade_offs: vec![
                "Token size".to_string(),
                "Revocation complexity".to_string(),
            ],
        });
        
        // Password Hashing
        patterns.insert("password_hashing".to_string(), SecurityPattern {
            id: "password_hashing".to_string(),
            name: "Password Hashing".to_string(),
            category: SecurityPatternCategory::PasswordSecurity,
            description: "Hash passwords securely".to_string(),
            purpose: "Protect user passwords".to_string(),
            when_to_use: vec![
                "User authentication".to_string(),
                "Password storage".to_string(),
            ],
            prerequisites: vec![
                "Hashing library".to_string(),
                "Salt generation".to_string(),
            ],
            steps: vec![
                "Generate salt".to_string(),
                "Hash password".to_string(),
                "Store hash and salt".to_string(),
                "Verify password".to_string(),
            ],
            tools: vec![
                "bcrypt".to_string(),
                "argon2".to_string(),
                "scrypt".to_string(),
            ],
            best_practices: vec![
                "Use strong hashing algorithms".to_string(),
                "Use salts".to_string(),
                "Use appropriate cost factor".to_string(),
                "Never store plaintext passwords".to_string(),
            ],
            anti_patterns: vec![
                "Weak hashing algorithms".to_string(),
                "No salts".to_string(),
                "Storing plaintext passwords".to_string(),
            ],
            examples: vec![
                SecurityExample {
                    title: "Password Hashing".to_string(),
                    language: "typescript".to_string(),
                    framework: "bcrypt".to_string(),
                    code: r#"
import bcrypt from 'bcrypt';

const SALT_ROUNDS = 12;

// Hash password
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

// Verify password
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// Usage
const password = 'user123';
const hash = await hashPassword(password);
const isValid = await verifyPassword(password, hash);
"#.to_string(),
                    explanation: "Password hashing with bcrypt".to_string(),
                },
            ],
            trade_offs: vec![
                "Hashing time".to_string(),
                "Storage requirements".to_string(),
            ],
        });
        
        // Index entries
        for (id, pattern) in &patterns {
            let category_key = format!("{:?}", pattern.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
        }
        
        Self {
            patterns,
            by_category,
        }
    }
    
    pub fn get_pattern(&self, id: &str) -> Option<&SecurityPattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&SecurityPattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&SecurityPattern> {
        let query_lower = query.to_lowercase();
        self.patterns
            .values()
            .filter(|p| {
                p.name.to_lowercase().contains(&query_lower)
                    || p.description.to_lowercase().contains(&query_lower)
            })
            .collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
}

impl Default for SecurityPatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_security_patterns_registry() {
        let registry = SecurityPatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"Authentication".to_string()));
        assert!(categories.contains(&"PasswordSecurity".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = SecurityPatternsRegistry::new();
        let pattern = registry.get_pattern("jwt_authentication");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "JWT Authentication");
    }

    #[test]
    fn test_search() {
        let registry = SecurityPatternsRegistry::new();
        let results = registry.search("password");
        assert!(!results.is_empty());
    }
}
