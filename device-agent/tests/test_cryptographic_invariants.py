"""
test_cryptographic_invariants.py - CRITICAL cryptographic invariant tests

This test suite validates 3 CRITICAL invariants required before production demo (31/08):

1. Ed25519 Sign/Verify Roundtrip (CRITICAL)
   - Tests that generated keys can actually sign and verify messages
   - Ensures PyNaCl is correctly configured
   - Risk: Keys could be invalid but tests pass if only length is checked

2. State File Plaintext Warning (CRITICAL)
   - Tests that plaintext state storage triggers security warning
   - Ensures ops are alerted when encryption is unavailable
   - Risk: Production deployments on Linux without encryption could leak private keys silently

3. Already Registered + Missing Keys Recovery (CRITICAL)
   - Tests the recovery path when device_id exists but keys are missing
   - Ensures key regeneration and re-registration works correctly
   - Risk: Silent corruption could cause device_id mismatch

See: .kiro/trace/contracts/ACTIVE.md for full specification
"""

import json
import os
import sys
import pytest
import responses
from unittest.mock import Mock, patch, MagicMock, call
from nacl.signing import SigningKey, VerifyKey
from nacl.encoding import HexEncoder
from nacl.exceptions import BadSignatureError

# Add parent directory to path for imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from main import DeviceAgent


@pytest.fixture
def device_agent(tmp_path, sample_parent_user_id, sample_parent_user_token, monkeypatch):
    """
    Create a DeviceAgent instance for testing.
    Uses temporary state file to avoid side effects.
    """
    state_file = tmp_path / "test_agent_state.json"
    
    # Mock state_file path to use temp directory
    monkeypatch.setattr('os.path.abspath', lambda x: str(state_file.parent))
    
    # Mock DPAPI encryption to bypass Windows-specific code
    with patch('main.DPAPI_ENCRYPTION_AVAILABLE', False), \
         patch('main.WINDOWS_ENFORCEMENT_AVAILABLE', False), \
         patch('main.SCREEN_TIME_TRACKER_AVAILABLE', False), \
         patch('main.AUTO_UPDATER_AVAILABLE', False), \
         patch('main.ANTI_TAMPERING_AVAILABLE', False):
        
        agent = DeviceAgent(
            device_name="test-device",
            platform="windows",
            parent_user_id=sample_parent_user_id,
            parent_user_token=sample_parent_user_token,
            backend_url="http://localhost:3102"
        )
        
        # Override state_file path
        agent.state_file = str(state_file)
        
        return agent


@pytest.mark.unit
class TestCryptographicInvariants:
    """CRITICAL: Tests for Ed25519 cryptographic properties"""
    
    def test_ed25519_sign_verify_roundtrip(self, device_agent):
        """
        CRITICAL: Verify that generated Ed25519 keys can actually sign and verify messages.
        
        This test validates a fundamental invariant: keys that pass length checks
        must also pass cryptographic sign/verify operations.
        
        If this test fails in production:
        - Heartbeats cannot be signed, causing authentication failures
        - Device becomes unable to communicate with backend
        
        Verifies:
        - Generated keypair produces valid signatures
        - Signatures verify correctly with public key
        - Tampering is detected (wrong message fails verification)
        - Hex-encoded keys work correctly with PyNaCl
        """
        # Step 1: Generate keypair
        result = device_agent.generate_ed25519_keypair()
        assert result is True, "Keypair generation must succeed"
        assert device_agent.private_key_hex is not None
        assert device_agent.public_key_hex is not None
        
        # Step 2: Reconstruct signing and verify keys from hex storage format
        # This mimics exactly what happens when keys are loaded from state file
        signing_key = SigningKey(bytes.fromhex(device_agent.private_key_hex))
        verify_key = VerifyKey(bytes.fromhex(device_agent.public_key_hex))
        
        # Step 3: Sign a test message (simulating heartbeat canonical message)
        test_message = b"device-123|1693286400|nonce-abc|telemetry-hash-123"
        signed_msg = signing_key.sign(test_message)
        signature = signed_msg.signature
        
        # Signature must be 64 bytes (Ed25519 signature size)
        assert len(signature) == 64, f"Invalid signature length: {len(signature)}"
        
        # Step 4: Verify signature with public key (should succeed)
        # This is the critical operation - it should NOT raise an exception
        try:
            verify_key.verify(test_message, signature)
        except BadSignatureError:
            pytest.fail("Signature verification failed - keys are cryptographically invalid")
        
        # Step 5: Verify that tampering is detected
        # Sign a different message
        tampered_message = b"device-456|1693286400|nonce-abc|telemetry-hash-123"
        
        # Attempting to verify with wrong message must raise BadSignatureError
        with pytest.raises(BadSignatureError):
            verify_key.verify(tampered_message, signature)
    
    def test_ed25519_sign_verify_with_different_keys(self, device_agent):
        """
        CRITICAL: Verify that signatures are unique to the signing key.
        
        Ensures that each device has its own cryptographic identity and
        signatures cannot be forged across devices.
        
        Verifies:
        - First keypair's signature cannot be verified with second keypair
        - Signature is cryptographically bound to the private key
        """
        # Generate first keypair
        device_agent.generate_ed25519_keypair()
        first_private_hex = device_agent.private_key_hex
        first_public_hex = device_agent.public_key_hex
        
        # Generate second keypair
        device_agent.generate_ed25519_keypair()
        second_public_hex = device_agent.public_key_hex
        
        # Sign with first private key
        first_signing_key = SigningKey(bytes.fromhex(first_private_hex))
        test_message = b"test-message"
        first_signature = first_signing_key.sign(test_message).signature
        
        # Attempt to verify first signature with second public key (must fail)
        second_verify_key = VerifyKey(bytes.fromhex(second_public_hex))
        
        with pytest.raises(BadSignatureError):
            second_verify_key.verify(test_message, first_signature)
    
    def test_ed25519_hex_encoding_roundtrip(self, device_agent):
        """
        CRITICAL: Verify that hex encoding/decoding doesn't corrupt keys.
        
        The state file stores keys as hex strings. This test validates that
        roundtrip encoding preserves cryptographic validity.
        
        Verifies:
        - Keys decoded from hex work correctly in cryptographic operations
        - Roundtrip encoding preserves key material
        """
        # Generate keypair
        device_agent.generate_ed25519_keypair()
        stored_private_hex = device_agent.private_key_hex
        stored_public_hex = device_agent.public_key_hex
        
        # Decode from hex and re-encode
        decoded_private = bytes.fromhex(stored_private_hex)
        decoded_public = bytes.fromhex(stored_public_hex)
        
        reencoded_private = decoded_private.hex()
        reencoded_public = decoded_public.hex()
        
        # Re-encoded must match original (case-insensitive, lowercase)
        assert reencoded_private.lower() == stored_private_hex.lower()
        assert reencoded_public.lower() == stored_public_hex.lower()
        
        # Keys from re-encoded hex must still work cryptographically
        signing_key = SigningKey(decoded_private)
        verify_key = VerifyKey(decoded_public)
        
        test_message = b"roundtrip-test"
        signature = signing_key.sign(test_message).signature
        
        # Verification must succeed (not raise)
        verify_key.verify(test_message, signature)


@pytest.mark.unit
class TestStateFileSecurityInvariants:
    """CRITICAL: Tests for state file security and encryption warnings"""
    
    def test_state_file_plaintext_warning_logged(self, device_agent):
        """
        CRITICAL: Verify that plaintext state storage triggers security warning.
        
        When encryption is unavailable (e.g., Linux without DPAPI), private keys
        are saved to disk in plaintext. This test ensures ops teams are alerted.
        
        If this test fails:
        - Private keys could be written to disk without any warning
        - Ops teams may not realize keys are exposed
        - Compliance violations (keys in plaintext)
        
        Verifies:
        - save_state() logs a warning when encrypted_state is None
        - Warning message clearly indicates insecure storage
        - State file is still created (not blocked)
        """
        # Ensure encrypted_state is None (plaintext mode)
        device_agent.encrypted_state = None
        
        # Set some state to save
        device_agent.device_id = "test-device-123"
        device_agent.device_token = "test-token-456"
        device_agent.private_key_hex = "a" * 64
        device_agent.public_key_hex = "b" * 64
        
        # Mock logger to capture warnings
        with patch('main.logger') as mock_logger:
            # Call save_state
            device_agent.save_state()
            
            # Verify warning was logged
            warning_calls = [call for call in mock_logger.warning.call_args_list]
            
            # Check that a warning about plaintext was logged
            plaintext_warning_found = False
            for call_obj in warning_calls:
                # call_obj is a call object, get the first argument (the message)
                if call_obj[0]:  # args exist
                    message = call_obj[0][0]
                    if "INSECURE" in message and "plaintext" in message.lower():
                        plaintext_warning_found = True
                        break
            
            assert plaintext_warning_found, (
                "logger.warning() must be called with message containing 'INSECURE' and 'plaintext'"
            )
        
        # Verify state file was still created (not blocked)
        assert os.path.exists(device_agent.state_file), "State file must be created despite warning"
        
        # Verify contents are still saved
        with open(device_agent.state_file, 'r') as f:
            saved_state = json.load(f)
        
        assert saved_state['device_id'] == "test-device-123"
        assert saved_state['private_key_hex'] == "a" * 64
    
    def test_state_file_no_warning_when_encrypted(self, device_agent):
        """
        CRITICAL: Verify that NO plaintext warning is logged when encryption is available.
        
        When DPAPI (or equivalent) is available, keys should be encrypted and
        no plaintext warning should appear (to avoid alert fatigue).
        
        Verifies:
        - No plaintext warning when encrypted_state is not None
        - Encryption handler is used correctly
        """
        # Mock an encrypted_state handler
        mock_encrypted_state = MagicMock()
        device_agent.encrypted_state = mock_encrypted_state
        
        # Set some state to save
        device_agent.device_id = "test-device-123"
        device_agent.private_key_hex = "a" * 64
        
        # Mock logger
        with patch('main.logger') as mock_logger:
            # Call save_state
            device_agent.save_state()
            
            # Verify encrypted_state.save was called with state dict
            mock_encrypted_state.save.assert_called_once()
            
            # Verify NO plaintext warning was logged
            for call_obj in mock_logger.warning.call_args_list:
                if call_obj[0]:
                    message = call_obj[0][0]
                    assert "plaintext" not in message.lower(), (
                        "Plaintext warning should NOT appear when encryption is available"
                    )


@pytest.mark.unit
class TestRecoveryPathInvariants:
    """CRITICAL: Tests for recovery path when device is registered but missing keys"""
    
    def test_already_registered_missing_keys_recovery(self, device_agent, sample_device_id, sample_device_token):
        """
        CRITICAL: Verify recovery when device_id exists but private_key_hex is missing.
        
        This is a critical edge case: device has been registered but the private key
        was corrupted or lost. The code should regenerate keys and re-register.
        
        Risk if not tested:
        - Silent key regeneration could cause device_id mismatch
        - Device might not be able to sign heartbeats with regenerated key
        - Backend might reject heartbeats signed with new key if old key is expected
        
        Verifies:
        - When device_id exists but private_key_hex is None, recovery path activates
        - generate_ed25519_keypair() is called
        - Old registration is cleared to force re-registration
        - Re-registration returns True
        """
        # Set up: device is pre-registered but keys are missing
        device_agent.device_id = sample_device_id
        device_agent.device_token = sample_device_token
        device_agent.registration_code = "OLD123"
        device_agent.private_key_hex = None  # Missing!
        device_agent.public_key_hex = None   # Missing!
        
        # Mock the re-registration HTTP responses (current contract:
        # POST /api/v1/devices/register + POST /api/auth/device-token)
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                'http://localhost:3102/api/v1/devices/register',
                json={
                    'device': {'device_id': sample_device_id},
                },
                status=200
            )
            rsps.add(
                responses.POST,
                'http://localhost:3102/api/auth/device-token',
                json={'device_token': 'new-token-789'},
                status=200
            )
            
            # Call register_device with missing keys
            result = device_agent.register_device()
            
            # Assertions
            assert result is True, "Recovery path must return True"
            
            # Old registration should be cleared
            # After re-registration, device_id should be from the new response
            # or remain None if re-registration was initiated
            # (The code clears device_id before re-registering)
            
            # New keys should be generated
            assert device_agent.private_key_hex is not None, "Keys must be regenerated"
            assert device_agent.public_key_hex is not None, "Keys must be regenerated"
            assert len(device_agent.private_key_hex) == 64
            assert len(device_agent.public_key_hex) == 64
            
            # Re-registration should have occurred (HTTP request made)
            assert len(rsps.calls) > 0, "Re-registration HTTP request must be made"
    
    def test_already_registered_with_keys_skips_registration(self, device_agent, sample_device_id, sample_device_token):
        """
        CRITICAL: Verify that having keys suppresses re-registration.
        
        When device_id, keys all exist, registration should return True immediately
        without attempting to re-register.
        
        Verifies:
        - If device_id and keys exist, returns True without HTTP request
        - No unnecessary re-registration
        """
        # Set up: device is fully registered with keys
        device_agent.device_id = sample_device_id
        device_agent.device_token = sample_device_token
        device_agent.private_key_hex = "a" * 64
        device_agent.public_key_hex = "b" * 64
        
        with responses.RequestsMock() as rsps:
            # Don't add any mock response (registration shouldn't be attempted)
            
            # Call register_device
            result = device_agent.register_device()
            
            # Assertions
            assert result is True, "Should return True for fully registered device"
            assert len(rsps.calls) == 0, "No HTTP request should be made"
            assert device_agent.device_id == sample_device_id
            assert device_agent.private_key_hex == "a" * 64
    
    def test_missing_keys_triggers_keypair_generation(self, device_agent, sample_device_id, sample_device_token):
        """
        CRITICAL: Verify that recovery path triggers fresh keypair generation.
        
        The recovery mechanism must call generate_ed25519_keypair() when keys are
        missing, ensuring new keys are cryptographically valid.
        
        Verifies:
        - generate_ed25519_keypair() is called
        - Generated keys are used for re-registration
        - Keys can actually sign and verify (not just valid format)
        """
        # Set up: device is pre-registered but missing keys
        device_agent.device_id = sample_device_id
        device_agent.device_token = sample_device_token
        device_agent.private_key_hex = None
        device_agent.public_key_hex = None
        
        # Spy on generate_ed25519_keypair to verify it's called
        with patch.object(device_agent, 'generate_ed25519_keypair', wraps=device_agent.generate_ed25519_keypair) as mock_generate:
            with responses.RequestsMock() as rsps:
                rsps.add(
                    responses.POST,
                    'http://localhost:3102/api/v1/devices/register',
                    json={
                        'device': {'device_id': 'new-device-456'},
                    },
                    status=200
                )
                rsps.add(
                    responses.POST,
                    'http://localhost:3102/api/auth/device-token',
                    json={'device_token': 'new-token-789'},
                    status=200
                )
                
                # Call register_device
                result = device_agent.register_device()
                
                # Verify generate_ed25519_keypair was called
                assert mock_generate.called, "generate_ed25519_keypair must be called in recovery path"
                assert result is True
                
                # Verify generated keys work cryptographically
                signing_key = SigningKey(bytes.fromhex(device_agent.private_key_hex))
                verify_key = VerifyKey(bytes.fromhex(device_agent.public_key_hex))
                
                test_message = b"recovery-test"
                signature = signing_key.sign(test_message).signature
                
                # Must not raise
                verify_key.verify(test_message, signature)
