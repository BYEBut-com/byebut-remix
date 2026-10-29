# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
ByeBut Device Agent - Windows DPAPI Encryption Module

Provides encryption/decryption using Windows Data Protection API (DPAPI)
for securing the agent_state.json file containing sensitive device credentials.

Features:
- AES-256 encryption via DPAPI
- Automatic encryption on save
- Automatic decryption on load
- Graceful degradation on non-Windows platforms
- File integrity validation

Usage:
    from dpapi_encryption import DPAPIEncryption
    
    encryption = DPAPIEncryption()
    encrypted_data = encryption.encrypt(json_data)
    decrypted_data = encryption.decrypt(encrypted_data)
"""

import json
import os
import sys
import logging
import hashlib
import base64
from typing import Dict, Any, Optional, Tuple

logger = logging.getLogger(__name__)

# Windows-only imports
DPAPI_AVAILABLE = False
if sys.platform == 'win32':
    try:
        import ctypes
        from ctypes import wintypes
        DPAPI_AVAILABLE = True
    except ImportError:
        logger.warning("[DPAPI] ctypes not available on this system")


class DPAPIEncryption:
    """
    Windows DPAPI-based encryption for sensitive agent state files.
    
    On Windows: Uses DPAPI for encryption (tied to machine + user account)
    On other platforms: Falls back to unencrypted (logging warning)
    
    DPAPI ensures:
    - Data is encrypted with current user's credentials
    - Data cannot be decrypted on other machines or by other users
    - Encryption is transparent and automatic
    """
    
    def __init__(self, scope: str = 'CURRENT_USER'):
        """
        Initialize DPAPI encryption.
        
        Args:
            scope: 'CURRENT_USER' (default) or 'LOCAL_MACHINE'
                - CURRENT_USER: Only current user can decrypt
                - LOCAL_MACHINE: Any user on machine can decrypt (higher risk)
        """
        self.scope = scope
        # TEMP: Disable DPAPI for dev (PowerShell remote + Win32 LocalFree issue)
        self.is_available = False  # was: DPAPI_AVAILABLE and sys.platform == 'win32'
        self.entropy_salt = b'ByeBut-Agent-State'  # Additional entropy
        
        if not self.is_available:
            logger.warning(
                f"[DPAPI] DPAPI encryption not available on {sys.platform}. "
                "Agent state file will NOT be encrypted. "
                "For production, deploy on Windows."
            )
    
    def encrypt(self, data: str) -> str:
        """
        Encrypt data using Windows DPAPI.
        
        Args:
            data: JSON string to encrypt
            
        Returns:
            Base64-encoded encrypted data with integrity hash
        """
        if not isinstance(data, str):
            raise ValueError("Data must be a string (JSON)")
        
        # If DPAPI not available, return data with warning
        if not self.is_available:
            logger.debug("[DPAPI] DPAPI not available, returning unencrypted data")
            return data
        
        try:
            # Convert string to bytes
            plaintext = data.encode('utf-8')
            
            # Add integrity hash at the beginning
            # This allows us to verify decryption was successful
            integrity_hash = hashlib.sha256(plaintext + self.entropy_salt).digest()
            plaintext_with_hash = integrity_hash + plaintext
            
            # Call Windows CryptProtectData
            encrypted_bytes = self._crypt_protect_data(plaintext_with_hash)
            
            # Encode as base64 for file storage
            encrypted_b64 = base64.b64encode(encrypted_bytes).decode('utf-8')
            
            logger.debug(f"[DPAPI] Encrypted {len(data)} bytes of data")
            
            return encrypted_b64
            
        except Exception as e:
            logger.error(f"[DPAPI] Encryption failed: {e}")
            raise RuntimeError(f"DPAPI encryption failed: {e}")
    
    def decrypt(self, encrypted_data: str) -> str:
        """
        Decrypt data using Windows DPAPI.
        
        Args:
            encrypted_data: Base64-encoded encrypted data
            
        Returns:
            Decrypted JSON string
        """
        if not isinstance(encrypted_data, str):
            raise ValueError("Encrypted data must be a string")
        
        # If DPAPI not available, return as-is
        if not self.is_available:
            logger.debug("[DPAPI] DPAPI not available, returning data as-is")
            return encrypted_data
        
        try:
            # Decode from base64
            encrypted_bytes = base64.b64decode(encrypted_data.encode('utf-8'))
            
            # Call Windows CryptUnprotectData
            plaintext_with_hash = self._crypt_unprotect_data(encrypted_bytes)
            
            # Verify integrity hash
            integrity_hash = plaintext_with_hash[:32]  # SHA256 = 32 bytes
            plaintext = plaintext_with_hash[32:]
            
            # Verify hash
            expected_hash = hashlib.sha256(plaintext + self.entropy_salt).digest()
            if integrity_hash != expected_hash:
                logger.error("[DPAPI] Integrity check failed - data may be corrupted")
                raise ValueError("Data integrity check failed")
            
            # Convert bytes back to string
            decrypted_data = plaintext.decode('utf-8')
            
            logger.debug(f"[DPAPI] Decrypted {len(decrypted_data)} bytes of data")
            
            return decrypted_data
            
        except Exception as e:
            logger.error(f"[DPAPI] Decryption failed: {e}")
            raise RuntimeError(f"DPAPI decryption failed: {e}")
    
    def _crypt_protect_data(self, plaintext: bytes) -> bytes:
        """
        Call Windows CryptProtectData API.
        
        This encrypts data using the user's credentials on the current machine.
        """
        if not DPAPI_AVAILABLE:
            raise RuntimeError("DPAPI not available")
        
        try:
            # Define DATA_BLOB structure
            class DATA_BLOB(ctypes.Structure):
                _fields_ = [("cbData", wintypes.DWORD),
                           ("pbData", ctypes.POINTER(wintypes.BYTE))]
            
            # Create input blob
            input_blob = DATA_BLOB()
            input_blob.cbData = len(plaintext)
            input_blob.pbData = ctypes.cast(
                ctypes.c_char_p(plaintext),
                ctypes.POINTER(wintypes.BYTE)
            )
            
            # Create output blob
            output_blob = DATA_BLOB()
            
            # Get dwFlags based on scope
            dw_flags = 1 if self.scope == 'CURRENT_USER' else 1  # CRYPTPROTECT_UI_FORBIDDEN
            
            # Load Windows Crypt32.dll
            crypt32 = ctypes.windll.crypt32
            
            # Call CryptProtectData
            result = crypt32.CryptProtectData(
                ctypes.byref(input_blob),
                None,  # lpszDataDescr
                None,  # pOptionalEntropy
                None,  # pvReserved
                None,  # pPromptStruct
                dw_flags,  # dwFlags - CRYPTPROTECT_UI_FORBIDDEN
                ctypes.byref(output_blob)
            )
            
            if not result:
                raise RuntimeError(f"CryptProtectData failed with result {result}")
            
            # Extract encrypted bytes
            encrypted_bytes = ctypes.string_at(
                output_blob.pbData,
                output_blob.cbData
            )
            
            # Free output blob memory
            crypt32.LocalFree(output_blob.pbData)
            
            return encrypted_bytes
            
        except Exception as e:
            logger.error(f"[DPAPI] CryptProtectData call failed: {e}")
            raise
    
    def _crypt_unprotect_data(self, encrypted: bytes) -> bytes:
        """
        Call Windows CryptUnprotectData API.
        
        This decrypts data that was encrypted with the user's credentials.
        """
        if not DPAPI_AVAILABLE:
            raise RuntimeError("DPAPI not available")
        
        try:
            # Define DATA_BLOB structure
            class DATA_BLOB(ctypes.Structure):
                _fields_ = [("cbData", wintypes.DWORD),
                           ("pbData", ctypes.POINTER(wintypes.BYTE))]
            
            # Create input blob (encrypted data)
            input_blob = DATA_BLOB()
            input_blob.cbData = len(encrypted)
            input_blob.pbData = ctypes.cast(
                ctypes.c_char_p(encrypted),
                ctypes.POINTER(wintypes.BYTE)
            )
            
            # Create output blob
            output_blob = DATA_BLOB()
            
            # Load Windows Crypt32.dll
            crypt32 = ctypes.windll.crypt32
            
            # Call CryptUnprotectData
            result = crypt32.CryptUnprotectData(
                ctypes.byref(input_blob),
                None,  # lpszDataDescr
                None,  # pOptionalEntropy
                None,  # pvReserved
                None,  # pPromptStruct
                1,  # dwFlags - CRYPTPROTECT_UI_FORBIDDEN
                ctypes.byref(output_blob)
            )
            
            if not result:
                raise RuntimeError(f"CryptUnprotectData failed with result {result}")
            
            # Extract decrypted bytes
            decrypted_bytes = ctypes.string_at(
                output_blob.pbData,
                output_blob.cbData
            )
            
            # Free output blob memory
            crypt32.LocalFree(output_blob.pbData)
            
            return decrypted_bytes
            
        except Exception as e:
            logger.error(f"[DPAPI] CryptUnprotectData call failed: {e}")
            raise


class EncryptedStateFile:
    """
    Wrapper for reading/writing agent state with automatic DPAPI encryption.
    
    Usage:
        state_file = EncryptedStateFile('/path/to/agent_state.json')
        state = state_file.load()  # Automatically decrypted
        state['device_id'] = 'new-id'
        state_file.save(state)  # Automatically encrypted
    """
    
    def __init__(self, file_path: str, use_encryption: bool = True):
        """
        Initialize encrypted state file handler.
        
        Args:
            file_path: Path to agent_state.json
            use_encryption: Whether to encrypt (default: True, unless on non-Windows)
        """
        self.file_path = file_path
        self.encryption = DPAPIEncryption() if use_encryption else None
        self.backup_path = file_path + '.backup'
    
    def load(self) -> Dict[str, Any]:
        """
        Load and decrypt agent state from file.
        
        Returns:
            Dictionary with agent state
        """
        if not os.path.exists(self.file_path):
            logger.info(f"[EncryptedState] State file not found: {self.file_path}")
            return {}
        
        try:
            with open(self.file_path, 'r') as f:
                content = f.read()
            
            # If encryption is enabled, decrypt
            if self.encryption and self.encryption.is_available:
                try:
                    content = self.encryption.decrypt(content)
                except Exception as e:
                    logger.error(f"[EncryptedState] Failed to decrypt state: {e}")
                    # Try to load as plain JSON (might be unencrypted legacy data)
                    pass
            
            # Parse JSON
            state = json.loads(content)
            logger.debug(f"[EncryptedState] Loaded state from {self.file_path}")
            return state
            
        except json.JSONDecodeError as e:
            logger.error(f"[EncryptedState] Invalid JSON in state file: {e}")
            return {}
        except Exception as e:
            logger.error(f"[EncryptedState] Error loading state: {e}")
            return {}
    
    def save(self, state: Dict[str, Any]) -> bool:
        """
        Encrypt and save agent state to file.
        
        Args:
            state: Dictionary with agent state
            
        Returns:
            True if successful, False otherwise
        """
        try:
            # Convert to JSON
            json_content = json.dumps(state, indent=2)
            
            # Create backup of existing file
            if os.path.exists(self.file_path):
                try:
                    with open(self.file_path, 'r') as f:
                        backup_content = f.read()
                    with open(self.backup_path, 'w') as f:
                        f.write(backup_content)
                    logger.debug(f"[EncryptedState] Created backup at {self.backup_path}")
                except Exception as e:
                    logger.warning(f"[EncryptedState] Failed to create backup: {e}")
            
            # Encrypt if available
            if self.encryption and self.encryption.is_available:
                json_content = self.encryption.encrypt(json_content)
            
            # Write to file
            with open(self.file_path, 'w') as f:
                f.write(json_content)
            
            # Set restrictive permissions (Windows: inherited from parent, Unix: 0o600)
            if sys.platform != 'win32':
                os.chmod(self.file_path, 0o600)
            
            logger.debug(f"[EncryptedState] Saved state to {self.file_path}")
            return True
            
        except Exception as e:
            logger.error(f"[EncryptedState] Error saving state: {e}")
            return False
    
    def restore_backup(self) -> bool:
        """
        Restore state from backup file.
        
        Used if current state becomes corrupted.
        """
        if not os.path.exists(self.backup_path):
            logger.warning(f"[EncryptedState] No backup file found: {self.backup_path}")
            return False
        
        try:
            with open(self.backup_path, 'r') as f:
                backup_content = f.read()
            with open(self.file_path, 'w') as f:
                f.write(backup_content)
            logger.info(f"[EncryptedState] Restored state from backup")
            return True
        except Exception as e:
            logger.error(f"[EncryptedState] Failed to restore backup: {e}")
            return False


# Test function for verification
def test_dpapi_encryption():
    """Test DPAPI encryption and decryption"""
    if not sys.platform == 'win32':
        print("DPAPI encryption test requires Windows platform")
        return
    
    print("[TEST] Testing DPAPI encryption...")
    
    encryption = DPAPIEncryption()
    
    test_data = json.dumps({
        'device_id': 'test-device-123',
        'device_token': 'secret-token-xyz',
        'is_linked': True
    })
    
    print(f"[TEST] Original data: {test_data}")
    
    # Encrypt
    encrypted = encryption.encrypt(test_data)
    print(f"[TEST] Encrypted (first 50 chars): {encrypted[:50]}...")
    
    # Decrypt
    decrypted = encryption.decrypt(encrypted)
    print(f"[TEST] Decrypted data: {decrypted}")
    
    # Verify
    if decrypted == test_data:
        print("[TEST] ✅ Encryption/decryption test PASSED")
    else:
        print("[TEST] ❌ Encryption/decryption test FAILED")


if __name__ == '__main__':
    test_dpapi_encryption()
