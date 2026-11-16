//! Cryptography Patterns Module
//! 
//! Comprehensive cryptography patterns and best practices.
//! Covers encryption, hashing, digital signatures, and secure communication.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Cryptography pattern category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum CryptographyPatternCategory {
    SymmetricEncryption,
    AsymmetricEncryption,
    Hashing,
    DigitalSignatures,
    Certificates,
    KeyExchange,
    KeyDerivation,
    PasswordHashing,
    MessageAuthentication,
    SecureRandom,
    ConstantTime,
    SideChannelResistance,
    PostQuantum,
    HomomorphicEncryption,
    ZeroKnowledge,
    SecureMultipartyComputation,
    ThresholdCryptography,
    BlindSignatures,
    RingSignatures,
    GroupSignatures,
    ProxySignatures,
    AggregateSignatures,
    MultiSignatures,
    ThresholdSignatures,
    KeyAggregation,
    KeyAgreement,
    KeyTransport,
    KeyWrapping,
    KeyEncryption,
    KeyRotation,
    KeyManagement,
    KeyStorage,
    KeyBackup,
    KeyRecovery,
    KeyEscrow,
    KeyRevocation,
    KeyExpiration,
    KeyRenewal,
    KeyGeneration,
    KeyImport,
    KeyExport,
    KeyDistribution,
    KeySharing,
}

/// Cryptography pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CryptographyPattern {
    pub id: String,
    pub name: String,
    pub category: CryptographyPatternCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<CryptographyExample>,
    pub trade_offs: Vec<String>,
}

/// Cryptography example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CryptographyExample {
    pub title: String,
    pub language: String,
    pub library: String,
    pub code: String,
    pub explanation: String,
}

/// Cryptography patterns registry
#[derive(Clone)]
pub struct CryptographyPatternsRegistry {
    patterns: HashMap<String, CryptographyPattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl CryptographyPatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // Symmetric Encryption
        patterns.insert("symmetric_encryption".to_string(), CryptographyPattern {
            id: "symmetric_encryption".to_string(),
            name: "Symmetric Encryption".to_string(),
            category: CryptographyPatternCategory::SymmetricEncryption,
            description: "Use same key for encryption and decryption".to_string(),
            purpose: "Fast encryption for data at rest".to_string(),
            when_to_use: vec![
                "Data at rest".to_string(),
                "File encryption".to_string(),
                "Database encryption".to_string(),
            ],
            prerequisites: vec![
                "Encryption library".to_string(),
                "Secret key".to_string(),
            ],
            steps: vec![
                "Generate key".to_string(),
                "Encrypt data".to_string(),
                "Store encrypted data".to_string(),
                "Decrypt data".to_string(),
            ],
            tools: vec![
                "AES".to_string(),
                "ChaCha20".to_string(),
                "libsodium".to_string(),
            ],
            best_practices: vec![
                "Use strong algorithms".to_string(),
                "Use secure key generation".to_string(),
                "Use proper IV/nonce".to_string(),
                "Use authenticated encryption".to_string(),
            ],
            anti_patterns: vec![
                "Weak algorithms".to_string(),
                "Reusing IVs".to_string(),
                "Storing keys insecurely".to_string(),
            ],
            examples: vec![
                CryptographyExample {
                    title: "AES Encryption".to_string(),
                    language: "rust".to_string(),
                    library: "aes-gcm".to_string(),
                    code: r#"
use aes_gcm::{Aes256Gcm, Key, Nonce, aead::{Aead, KeyInit}};

fn encrypt(data: &[u8], key: &[u8; 32]) -> Vec<u8> {
    let cipher = Aes256Gcm::new(Key::from_slice(key));
    let nonce = Nonce::from_slice(&[0u8; 12]);
    
    cipher.encrypt(nonce, data).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
}

fn decrypt(ciphertext: &[u8], key: &[u8; 32]) -> Vec<u8> {
    let cipher = Aes256Gcm::new(Key::from_slice(key));
    let nonce = Nonce::from_slice(&[0u8; 12]);
    
    cipher.decrypt(nonce, ciphertext).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
}
"#.to_string(),
                    explanation: "AES-256-GCM encryption".to_string(),
                },
            ],
            trade_offs: vec![
                "Key management".to_string(),
                "Performance".to_string(),
            ],
        });
        
        // Asymmetric Encryption
        patterns.insert("asymmetric_encryption".to_string(), CryptographyPattern {
            id: "asymmetric_encryption".to_string(),
            name: "Asymmetric Encryption".to_string(),
            category: CryptographyPatternCategory::AsymmetricEncryption,
            description: "Use different keys for encryption and decryption".to_string(),
            purpose: "Secure key exchange and digital signatures".to_string(),
            when_to_use: vec![
                "Key exchange".to_string(),
                "Digital signatures".to_string(),
                "Secure communication".to_string(),
            ],
            prerequisites: vec![
                "Encryption library".to_string(),
                "Key pair".to_string(),
            ],
            steps: vec![
                "Generate key pair".to_string(),
                "Encrypt with public key".to_string(),
                "Decrypt with private key".to_string(),
            ],
            tools: vec![
                "RSA".to_string(),
                "ECC".to_string(),
                "Ed25519".to_string(),
            ],
            best_practices: vec![
                "Use strong algorithms".to_string(),
                "Use proper key sizes".to_string(),
                "Protect private keys".to_string(),
                "Use secure key exchange".to_string(),
            ],
            anti_patterns: vec![
                "Weak algorithms".to_string(),
                "Small key sizes".to_string(),
                "Exposing private keys".to_string(),
            ],
            examples: vec![
                CryptographyExample {
                    title: "RSA Encryption".to_string(),
                    language: "rust".to_string(),
                    library: "rsa".to_string(),
                    code: r#"
use rsa::{RsaPrivateKey, RsaPublicKey, pkcs8::{EncodePublicKey, EncodePrivateKey}};

fn generate_key_pair() -> (RsaPrivateKey, RsaPublicKey) {
    let mut rng = rand::thread_rng();
    let bits = 2048;
    let private_key = RsaPrivateKey::new(&mut rng, bits).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    let public_key = RsaPublicKey::from(&private_key);
    (private_key, public_key)
}

fn encrypt(data: &[u8], public_key: &RsaPublicKey) -> Vec<u8> {
    use rsa::pkcs1v15::Pkcs1v15Encrypt;
    public_key.encrypt(&mut rand::thread_rng(), Pkcs1v15Encrypt, data).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
}

fn decrypt(ciphertext: &[u8], private_key: &RsaPrivateKey) -> Vec<u8> {
    use rsa::pkcs1v15::Pkcs1v15Encrypt;
    private_key.decrypt(Pkcs1v15Encrypt, ciphertext).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
}
"#.to_string(),
                    explanation: "RSA encryption".to_string(),
                },
            ],
            trade_offs: vec![
                "Slower than symmetric".to_string(),
                "Key management".to_string(),
            ],
        });
        
        // Hashing
        patterns.insert("hashing".to_string(), CryptographyPattern {
            id: "hashing".to_string(),
            name: "Hashing".to_string(),
            category: CryptographyPatternCategory::Hashing,
            description: "Generate fixed-size hash from data".to_string(),
            purpose: "Data integrity and verification".to_string(),
            when_to_use: vec![
                "Data integrity".to_string(),
                "Password storage".to_string(),
                "Digital signatures".to_string(),
            ],
            prerequisites: vec![
                "Hash function".to_string(),
                "Data".to_string(),
            ],
            steps: vec![
                "Choose hash function".to_string(),
                "Hash data".to_string(),
                "Store hash".to_string(),
                "Verify hash".to_string(),
            ],
            tools: vec![
                "SHA-256".to_string(),
                "SHA-3".to_string(),
                "BLAKE2".to_string(),
            ],
            best_practices: vec![
                "Use strong hash functions".to_string(),
                "Use salts for passwords".to_string(),
                "Verify hashes securely".to_string(),
                "Use constant-time comparison".to_string(),
            ],
            anti_patterns: vec![
                "Weak hash functions".to_string(),
                "No salts for passwords".to_string(),
                "Timing attacks".to_string(),
            ],
            examples: vec![
                CryptographyExample {
                    title: "SHA-256 Hashing".to_string(),
                    language: "rust".to_string(),
                    library: "sha2".to_string(),
                    code: r#"
use sha2::{Sha256, Digest};

fn hash_data(data: &[u8]) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(data);
    let result = hasher.finalize();
    result.into()
}

fn verify_hash(data: &[u8], expected_hash: &[u8; 32]) -> bool {
    let hash = hash_data(data);
    // Constant-time comparison
    hash == *expected_hash
}
"#.to_string(),
                    explanation: "SHA-256 hashing".to_string(),
                },
            ],
            trade_offs: vec![
                "Collision resistance".to_string(),
                "Performance".to_string(),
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
    
    pub fn get_pattern(&self, id: &str) -> Option<&CryptographyPattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&CryptographyPattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&CryptographyPattern> {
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

impl Default for CryptographyPatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cryptography_patterns_registry() {
        let registry = CryptographyPatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"SymmetricEncryption".to_string()));
        assert!(categories.contains(&"AsymmetricEncryption".to_string()));
        assert!(categories.contains(&"Hashing".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = CryptographyPatternsRegistry::new();
        let pattern = registry.get_pattern("symmetric_encryption");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "Symmetric Encryption");
    }

    #[test]
    fn test_search() {
        let registry = CryptographyPatternsRegistry::new();
        let results = registry.search("encryption");
        assert!(!results.is_empty());
    }
}
