use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use ed25519_dalek::{Keypair, PublicKey, SecretKey, Signer, Verifier};
use hkdf::Hkdf;
use rand::rngs::OsRng;
use sha2::Sha256;
use zeroize::Zeroize;

/// Servicio criptográfico para el Device Agent
/// 
/// NOTA DE SEGURIDAD: Esta versión usa una clave de desarrollo fija.
/// En producción, esto debe cambiarse a:
/// - Windows: DPAPI (CryptProtectData)
/// - Linux: Keyring del sistema
/// - macOS: Keychain
pub struct CryptoService {
    /// Clave maestra para cifrado de estado (DESARROLLO SOLAMENTE)
    state_key: [u8; 32],
    
    /// Keypair Ed25519 para firmar heartbeats
    keypair: Keypair,
}

impl CryptoService {
    /// Crear nuevo servicio criptográfico
    pub fn new() -> Self {
        let mut cs = Self {
            state_key: [0u8; 32],
            keypair: Keypair::generate(&mut OsRng),
        };
        
        // En desarrollo, usamos una clave fija para facilitar testing
        // EN PRODUCCIÓN: Esto debe generarse aleatoriamente y protegerse con DPAPI
        cs.state_key.copy_from_slice(b"byebut-dev-key-32-bytes-long-fixed!");
        
        cs
    }
    
    /// Obtener clave pública (para registrar en backend)
    pub fn public_key(&self) -> [u8; 32] {
        self.keypair.public.to_bytes()
    }
    
    /// Obtener clave secreta (para fines de backup - usar con cuidado)
    pub fn secret_key(&self) -> [u8; 32] {
        self.keypair.secret.to_bytes()
    }
    
    /// Restaurar desde clave secreta existente
    pub fn from_secret_key(secret_key_bytes: [u8; 32]) -> Self {
        let secret_key = SecretKey::from_bytes(secret_key_bytes);
        let public_key = PublicKey::from(&secret_key);
        let keypair = Keypair { secret: secret_key, public };
        
        let mut cs = Self {
            state_key: [0u8; 32],
            keypair,
        };
        
        cs.state_key.copy_from_slice(b"byebut-dev-key-32-bytes-long-fixed!");
        cs
    }
    
    /// Firmar datos con Ed25519
    pub fn sign(&self, data: &[u8]) -> [u8; 64] {
        self.keypair.sign(data).to_bytes()
    }
    
    /// Verificar firma con clave pública
    pub fn verify(&self, signature: &[u8], data: &[u8], public_key: &[u8]) -> bool {
        let pk = PublicKey::from_bytes(public_key);
        let sig = ed25519_dalek::Signature::from_bytes(signature);
        
        pk.verify(data, &sig).is_ok()
    }
    
    /// Cifrar estado del agente con AES-GCM
    pub fn encrypt_state(&self, plaintext: &[u8]) -> Result<Vec<u8>, anyhow::Error> {
        let cipher = Aes256Gcm::new(&self.state_key.into());
        let nonce = Aes256Gcm::generate_nonce(&mut OsRng);
        
        let ciphertext = cipher
            .encrypt(&nonce, plaintext)
            .map_err(|e| anyhow::anyhow!("Encryption failed: {}", e))?;
        
        // Nonce (12 bytes) + ciphertext
        let mut result = Vec::with_capacity(12 + ciphertext.len());
        result.extend_from_slice(&nonce);
        result.extend_from_slice(&ciphertext);
        
        Ok(result)
    }
    
    /// Descifrar estado del agente
    pub fn decrypt_state(&self, ciphertext: &[u8]) -> Result<Vec<u8>, anyhow::Error> {
        if ciphertext.len() < 12 {
            return Err(anyhow::anyhow!("Ciphertext too short"));
        }
        
        let cipher = Aes256Gcm::new(&self.state_key.into());
        let (nonce, encrypted) = ciphertext.split_at(12);
        
        let nonce = Nonce::from_slice(nonce);
        
        let plaintext = cipher
            .decrypt(nonce, encrypted)
            .map_err(|e| anyhow::anyhow!("Decryption failed: {}", e))?;
        
        Ok(plaintext)
    }
    
    /// Derivar clave desde master key usando HKDF
    pub fn derive_key(&self, info: &[u8], salt: &[u8]) -> [u8; 32] {
        let hk = Hkdf::<Sha256>::new(Some(salt), &self.state_key);
        let mut output = [0u8; 32];
        hk.expand(info, &mut output).expect("HKDF expand failed");
        output
    }
}

impl Default for CryptoService {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_sign_and_verify() {
        let crypto = CryptoService::new();
        let data = b"test data to sign";
        
        let signature = crypto.sign(data);
        let public_key = crypto.public_key();
        
        assert!(crypto.verify(&signature, data, &public_key));
        
        // Modificar datos debe fallar verificación
        assert!(!crypto.verify(&signature, b"modified data", &public_key));
    }
    
    #[test]
    fn test_encrypt_decrypt() {
        let crypto = CryptoService::new();
        let plaintext = b"sensitive state data";
        
        let encrypted = crypto.encrypt_state(plaintext).unwrap();
        let decrypted = crypto.decrypt_state(&encrypted).unwrap();
        
        assert_eq!(plaintext, decrypted.as_slice());
    }
    
    #[test]
    fn test_key_derivation() {
        let crypto = CryptoService::new();
        
        let key1 = crypto.derive_key(b"purpose1", b"salt1");
        let key2 = crypto.derive_key(b"purpose2", b"salt1");
        let key3 = crypto.derive_key(b"purpose1", b"salt2");
        
        // Mismo propósito + mismo salt = misma clave
        assert_eq!(key1, crypto.derive_key(b"purpose1", b"salt1"));
        
        // Diferente propósito = diferente clave
        assert_ne!(key1, key2);
        
        // Diferente salt = diferente clave
        assert_ne!(key1, key3);
    }
}