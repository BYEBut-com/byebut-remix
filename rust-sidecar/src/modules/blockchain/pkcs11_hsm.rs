//! Backend PKCS#11 real para HSM — ByeBut Chain L1
//!
//! Implementación genuina sobre la API PKCS#11 (vía crate `cryptoki`):
//! carga una librería PKCS#11 (.so/.dll — SoftHSM2, YubiHSM, AWS CloudHSM
//! client, Nitrokey, etc.), abre sesión en un slot/token, hace login con
//! PIN y genera/usa claves Ed25519 (CKK_EC_EDWARDS + CKM_EDDSA) **dentro
//! del token**: la clave privada nunca sale del dispositivo.
//!
//! Configuración por variables de entorno:
//! - `BYEBUT_PKCS11_LIB`: ruta a la librería PKCS#11 (requerida para
//!   activar este backend; sin ella el cliente usa el backend de software)
//! - `BYEBUT_PKCS11_SLOT`: índice de slot dentro de los slots con token
//!   (default: el primero)
//! - `BYEBUT_HSM_PIN`: PIN de usuario del token (opcional; si el token no
//!   requiere login para las operaciones usadas, se omite)
//!
//! NO hay fallback silencioso: si `BYEBUT_PKCS11_LIB` está seteada y la
//! librería/token/PIN fallan, `connect()` devuelve error explícito.

use cryptoki::context::{CInitializeArgs, CInitializeFlags, Pkcs11};
use cryptoki::mechanism::eddsa::{EddsaParams, EddsaSignatureScheme};
use cryptoki::mechanism::Mechanism;
use cryptoki::object::{Attribute, KeyType, ObjectClass};
use cryptoki::session::{Session, UserType};
use cryptoki::slot::Slot;
use cryptoki::types::AuthPin;
use serde::{Deserialize, Serialize};
use std::env;
use std::path::PathBuf;
use tracing::{debug, info};

use super::hsm_integration::HsmError;

/// Backend PKCS#11 conectado a un token real.
///
/// Las sesiones PKCS#11 se abren por operación (los object handles son
/// válidos por sesión); las claves se identifican por `CKA_LABEL` =
/// `key_id`, que es estable entre sesiones.
pub struct Pkcs11Backend {
    pkcs11: Pkcs11,
    slot: Slot,
    pin: Option<AuthPin>,
}

/// Estado del token reportado al conectarse.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Pkcs11TokenInfo {
    pub library: String,
    pub slot_index: usize,
    pub label: String,
    pub manufacturer_id: String,
    pub model: String,
    pub serial_number: String,
}

impl Pkcs11Backend {
    /// Intenta conectar usando la configuración por entorno.
    /// Devuelve `Ok(None)` si `BYEBUT_PKCS11_LIB` no está definida
    /// (backend no solicitado → el caller usa software).
    /// Devuelve `Err` si fue solicitado pero falló (sin fallback).
    pub fn connect_from_env() -> Result<Option<(Self, Pkcs11TokenInfo)>, HsmError> {
        let lib = match env::var("BYEBUT_PKCS11_LIB") {
            Ok(v) if !v.trim().is_empty() => PathBuf::from(v),
            _ => return Ok(None),
        };

        let pin = env::var("BYEBUT_HSM_PIN")
            .ok()
            .filter(|p| !p.is_empty())
            .map(|p| AuthPin::new(p.into()));

        let pkcs11 = Pkcs11::new(&lib).map_err(|e| {
            HsmError::ConnectionError(format!("No se pudo cargar la librería PKCS#11 {:?}: {}", lib, e))
        })?;

        pkcs11
            .initialize(CInitializeArgs::new(CInitializeFlags::OS_LOCKING_OK))
            .map_err(|e| HsmError::ConnectionError(format!("C_Initialize falló: {}", e)))?;

        let slots = pkcs11.get_slots_with_token().map_err(|e| {
            HsmError::HsmUnavailable
        })?;
        if slots.is_empty() {
            return Err(HsmError::HsmUnavailable);
        }

        let slot_index = env::var("BYEBUT_PKCS11_SLOT")
            .ok()
            .and_then(|s| s.parse::<usize>().ok())
            .filter(|&i| i < slots.len())
            .unwrap_or(0);
        let slot = slots[slot_index];

        let token_info = pkcs11.get_token_info(slot).map_err(|e| {
            HsmError::ConnectionError(format!("C_GetTokenInfo falló: {}", e))
        })?;

        let info = Pkcs11TokenInfo {
            library: lib.display().to_string(),
            slot_index,
            label: token_info.label().to_string(),
            manufacturer_id: token_info.manufacturer_id().to_string(),
            model: token_info.model().to_string(),
            serial_number: token_info.serial_number().to_string(),
        };

        info!(
            "PKCS#11 backend conectado: {} slot {} token '{}' ({} {})",
            info.library, info.slot_index, info.label, info.manufacturer_id, info.model
        );

        Ok(Some((
            Self { pkcs11, slot, pin },
            info,
        )))
    }

    /// Abre sesión RW, hace login si hay PIN configurado, ejecuta `f` y
    /// cierra sesión (logout + close).
    fn with_session<T>(
        &self,
        f: impl FnOnce(&Session) -> Result<T, HsmError>,
    ) -> Result<T, HsmError> {
        let session = self
            .pkcs11
            .open_rw_session(self.slot)
            .map_err(|e| HsmError::ConnectionError(format!("C_OpenSession falló: {}", e)))?;

        if let Some(pin) = &self.pin {
            session
                .login(UserType::User, Some(pin))
                .map_err(|e| HsmError::AuthenticationError(format!("C_Login falló: {}", e)))?;
        }

        let result = f(&session);

        if self.pin.is_some() {
            let _ = session.logout();
        }
        let _ = session.close();
        result
    }

    fn eddsa_mechanism() -> Mechanism<'static> {
        Mechanism::Eddsa(EddsaParams::new(EddsaSignatureScheme::Ed25519))
    }

    fn key_template(&self, label: &str, private: bool) -> Vec<Attribute> {
        let class = if private {
            ObjectClass::PRIVATE_KEY
        } else {
            ObjectClass::PUBLIC_KEY
        };
        let mut t = vec![
            Attribute::Class(class),
            Attribute::Token(true),
            Attribute::Private(private),
            Attribute::Label(label.as_bytes().to_vec()),
            Attribute::KeyType(KeyType::EC_EDWARDS),
            Attribute::Id(label.as_bytes().to_vec()),
        ];
        if private {
            t.push(Attribute::Sign(true));
            t.push(Attribute::Sensitive(true));
            t.push(Attribute::Extractable(false));
            t.push(Attribute::AlwaysSensitive(true));
        } else {
            t.push(Attribute::Verify(true));
        }
        t
    }

    /// Genera un par de claves Ed25519 en el token. Devuelve el `key_id`
    /// (= label) usado para referenciarla después.
    pub fn generate_key(&self, key_id: &str) -> Result<(), HsmError> {
        self.with_session(|session| {
            let (_pub, _priv) = session
                .generate_key_pair(
                    &Self::eddsa_mechanism(),
                    &self.key_template(key_id, false),
                    &self.key_template(key_id, true),
                )
                .map_err(|e| {
                    HsmError::KeyGenerationError(format!(
                        "C_GenerateKeyPair (ECC_EDWARDS_KEY_PAIR_GEN) falló: {}",
                        e
                    ))
                })?;
            Ok(())
        })
    }

    /// Busca el handle de la clave (privada o pública) por label.
    fn find_key(&self, session: &Session, key_id: &str, private: bool) -> Result<cryptoki::object::ObjectHandle, HsmError> {
        let template = vec![
            Attribute::Class(if private {
                ObjectClass::PRIVATE_KEY
            } else {
                ObjectClass::PUBLIC_KEY
            }),
            Attribute::Token(true),
            Attribute::Label(key_id.as_bytes().to_vec()),
            Attribute::KeyType(KeyType::EC_EDWARDS),
        ];
        let handles = session.find_objects(&template).map_err(|e| {
            HsmError::Internal(format!("C_FindObjects falló: {}", e))
        })?;
        handles.into_iter().next().ok_or_else(|| {
            HsmError::KeyNotFound(format!("{} en token PKCS#11", key_id))
        })
    }

    /// Firma `data` con la clave privada en el token. La clave nunca sale
    /// del dispositivo — solo viajan los bytes de la firma.
    pub fn sign(&self, key_id: &str, data: &[u8]) -> Result<Vec<u8>, HsmError> {
        self.with_session(|session| {
            let key = self.find_key(session, key_id, true)?;
            session
                .sign(&Self::eddsa_mechanism(), key, data)
                .map_err(|e| HsmError::SigningError(format!("C_Sign (CKM_EDDSA) falló: {}", e)))
        })
    }

    /// Verifica una firma Ed25519 contra la clave pública en el token.
    pub fn verify(&self, key_id: &str, data: &[u8], signature: &[u8]) -> Result<bool, HsmError> {
        self.with_session(|session| {
            let key = match self.find_key(session, key_id, false) {
                Ok(k) => k,
                Err(_) => return Err(HsmError::KeyNotFound(key_id.to_string())),
            };
            match session.verify(&Self::eddsa_mechanism(), key, data, signature) {
                Ok(()) => Ok(true),
                Err(cryptoki::error::Error::Pkcs11(
                    cryptoki::error::RvError::SignatureInvalid
                    | cryptoki::error::RvError::SignatureLenRange,
                    _,
                )) => Ok(false),
                Err(e) => Err(HsmError::SigningError(format!("C_Verify falló: {}", e))),
            }
        })
    }

    /// Lista los labels de claves privadas Ed25519 presentes en el token.
    pub fn list_key_labels(&self) -> Result<Vec<String>, HsmError> {
        self.with_session(|session| {
            let template = vec![
                Attribute::Class(ObjectClass::PRIVATE_KEY),
                Attribute::Token(true),
                Attribute::KeyType(KeyType::EC_EDWARDS),
            ];
            let handles = session.find_objects(&template).map_err(|e| {
                HsmError::Internal(format!("C_FindObjects falló: {}", e))
            })?;
            let mut labels = Vec::new();
            for h in handles {
                if let Ok(attrs) = session.get_attributes(h, &[cryptoki::object::AttributeType::Label]) {
                    for a in attrs {
                        if let Attribute::Label(l) = a {
                            if !l.is_empty() {
                                labels.push(String::from_utf8_lossy(&l).to_string());
                            }
                        }
                    }
                }
            }
            Ok(labels)
        })
    }

    /// Destruye la clave (privada y pública) con ese label.
    pub fn destroy_key(&self, key_id: &str) -> Result<(), HsmError> {
        self.with_session(|session| {
            for private in [true, false] {
                if let Ok(h) = self.find_key(session, key_id, private) {
                    let _ = session.destroy_object(h);
                }
            }
            Ok(())
        })
    }
}
