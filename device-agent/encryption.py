# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
E2E Encryption Module (OPCIONAL - feature flag)

Implementa cifrado end-to-end para telemetría sensible.
Solo se usa si E2E_ENABLED=true

Usa Fernet (symmetric encryption) de cryptography lib.

Created: 2026-08-31
"""

import os
import logging
from typing import Optional
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
import base64

logger = logging.getLogger(__name__)


class E2EEncryption:
    """E2E encryption wrapper para device agent"""

    def __init__(self, enabled: bool = False, user_secret: Optional[str] = None):
        """
        Args:
            enabled: Si E2E está habilitado (E2E_ENABLED env var)
            user_secret: Secreto del usuario (ej: user_id + master_key)
        """
        self.enabled = enabled
        self.user_secret = user_secret or ""
        self.fernet: Optional[Fernet] = None

        if self.enabled:
            if not self.user_secret:
                logger.warning("E2E enabled but user_secret is empty")
            else:
                self._init_fernet()
                logger.info("E2EEncryption initialized (enabled)")
        else:
            logger.info("E2EEncryption initialized (disabled)")

    def _init_fernet(self) -> None:
        """Inicializa Fernet cipher con key derivada de user_secret"""
        try:
            # Derive key desde user_secret con PBKDF2
            salt = b"byebut_e2e_salt_v1"  # Fixed salt (en prod: único por usuario)
            kdf = PBKDF2HMAC(
                algorithm=hashes.SHA256(),
                length=32,
                salt=salt,
                iterations=100000,
            )
            key = base64.urlsafe_b64encode(kdf.derive(self.user_secret.encode("utf-8")))
            self.fernet = Fernet(key)

        except Exception as e:
            logger.error(f"Failed to initialize Fernet: {e}")
            self.enabled = False

    def encrypt(self, plaintext: str) -> str:
        """
        Cifra plaintext

        Args:
            plaintext: Texto a cifrar

        Returns:
            Ciphertext (base64 string) o plaintext si E2E disabled
        """
        if not self.enabled or not self.fernet:
            return plaintext

        try:
            ciphertext = self.fernet.encrypt(plaintext.encode("utf-8"))
            return ciphertext.decode("utf-8")
        except Exception as e:
            logger.error(f"Encryption error: {e}")
            # Fallback: retornar plaintext (no romper flujo)
            return plaintext

    def decrypt(self, ciphertext: str) -> str:
        """
        Descifra ciphertext

        Args:
            ciphertext: Texto cifrado (base64)

        Returns:
            Plaintext o ciphertext si E2E disabled
        """
        if not self.enabled or not self.fernet:
            return ciphertext

        try:
            plaintext = self.fernet.decrypt(ciphertext.encode("utf-8"))
            return plaintext.decode("utf-8")
        except Exception as e:
            logger.error(f"Decryption error: {e}")
            # Fallback: retornar ciphertext (no romper flujo)
            return ciphertext

    def encrypt_dict(self, data: dict) -> str:
        """
        Cifra un dict a JSON cifrado

        Args:
            data: Dict a cifrar

        Returns:
            Ciphertext (base64 string)
        """
        import json

        plaintext = json.dumps(data, sort_keys=True)
        return self.encrypt(plaintext)

    def decrypt_dict(self, ciphertext: str) -> dict:
        """
        Descifra JSON cifrado a dict

        Args:
            ciphertext: JSON cifrado

        Returns:
            Dict original
        """
        import json

        plaintext = self.decrypt(ciphertext)
        try:
            return json.loads(plaintext)
        except json.JSONDecodeError:
            logger.error("Failed to parse decrypted JSON")
            return {}

    def is_enabled(self) -> bool:
        """Retorna si E2E está activo"""
        return self.enabled
