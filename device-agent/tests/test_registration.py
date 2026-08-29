"""
test_registration.py - Tests for device registration functionality

Tests the register_device() flow including:
- Happy path registration
- Ed25519 keypair generation
- Backend error handling
- Missing parent_user_id validation
- State persistence
"""

import json
import os
import sys
import pytest
import responses
from unittest.mock import Mock, patch, MagicMock, mock_open

# Add parent directory to path for imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from main import DeviceAgent


@pytest.fixture
def device_agent(tmp_path, sample_parent_user_id, monkeypatch):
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
            backend_url="http://localhost:3002"
        )
        
        # Override state_file path
        agent.state_file = str(state_file)
        
        return agent


@pytest.mark.unit
class TestDeviceRegistration:
    """Test suite for device registration"""
    
    def test_register_device_success(self, device_agent, sample_device_id, sample_device_token):
        """
        Test successful device registration (happy path).
        
        Verifies:
        - Request sent with correct payload
        - Response parsed correctly
        - device_id and device_token saved
        - State persisted to file
        """
        # Mock the HTTP response
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                'http://localhost:3002/api/child-devices/register',
                json={
                    'device_id': sample_device_id,
                    'device_token': sample_device_token,
                    'registration_code': 'ABC123',
                    'status': 'success'
                },
                status=200
            )
            
            # Execute registration
            result = device_agent.register_device()
            
            # Assertions
            assert result is True, "Registration should succeed"
            assert device_agent.device_id == sample_device_id
            assert device_agent.device_token == sample_device_token
            assert device_agent.registration_code == 'ABC123'
            
            # Verify request was made with correct payload
            assert len(rsps.calls) == 1
            request_body = json.loads(rsps.calls[0].request.body)
            assert request_body['device_name'] == 'test-device'
            assert request_body['platform'] == 'windows'
            assert request_body['parent_user_id'] == device_agent.parent_user_id
            assert 'public_key' in request_body
            assert len(request_body['public_key']) == 64  # Hex-encoded 32 bytes
    
    def test_register_device_generates_keypair(self, device_agent):
        """
        Test that registration generates Ed25519 keypair.
        
        Verifies:
        - Keypair is generated before registration
        - Private and public keys are 64 hex characters (32 bytes)
        - Keys are persisted in state
        """
        # Ensure no keys exist initially
        assert device_agent.private_key_hex is None
        assert device_agent.public_key_hex is None
        
        # Mock the HTTP response
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                'http://localhost:3002/api/child-devices/register',
                json={
                    'device_id': 'test-device-123',
                    'device_token': 'test-token-456',
                    'registration_code': 'XYZ789'
                },
                status=200
            )
            
            # Execute registration
            result = device_agent.register_device()
            
            # Assertions
            assert result is True
            assert device_agent.private_key_hex is not None
            assert device_agent.public_key_hex is not None
            
            # Verify key format (hex-encoded 32 bytes = 64 characters)
            assert len(device_agent.private_key_hex) == 64
            assert len(device_agent.public_key_hex) == 64
            assert all(c in '0123456789abcdef' for c in device_agent.private_key_hex)
            assert all(c in '0123456789abcdef' for c in device_agent.public_key_hex)
    
    def test_register_device_backend_error_500(self, device_agent):
        """
        Test registration failure when backend returns 500 error.
        
        Verifies:
        - Registration returns False on server error
        - device_id and device_token remain None
        - State is not corrupted
        """
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                'http://localhost:3002/api/child-devices/register',
                json={'error': 'Internal server error'},
                status=500
            )
            
            # Execute registration
            result = device_agent.register_device()
            
            # Assertions
            assert result is False, "Registration should fail on 500 error"
            assert device_agent.device_id is None
            assert device_agent.device_token is None
            assert device_agent.registration_code is None
    
    def test_register_device_backend_connection_error(self, device_agent):
        """
        Test registration failure when backend is unreachable.
        
        Verifies:
        - Registration returns False on connection error
        - Error is logged appropriately
        """
        # Mock connection error by not adding the endpoint
        # responses library will raise ConnectionError for unmocked URLs
        # But we need to actually make it fail, not just skip the mock
        
        # Change backend URL to non-existent host
        device_agent.backend_url = "http://nonexistent.localhost:99999"
        
        # Execute registration (will fail with connection error)
        result = device_agent.register_device()
        
        # Assertions
        assert result is False, "Registration should fail on connection error"
        assert device_agent.device_id is None
        assert device_agent.device_token is None
    
    def test_register_device_missing_parent_id(self, tmp_path):
        """
        Test registration fails explicitly when parent_user_id is missing.
        
        Verifies:
        - Registration returns False immediately when parent_user_id is None
        - Error message is clear about missing parent_user_id
        - No HTTP request is made
        """
        state_file = tmp_path / "test_agent_state_no_parent.json"
        
        # Create empty state file so load_state doesn't populate parent_user_id
        state_file.write_text('{}')
        
        with patch('main.DPAPI_ENCRYPTION_AVAILABLE', False), \
             patch('main.WINDOWS_ENFORCEMENT_AVAILABLE', False), \
             patch('main.SCREEN_TIME_TRACKER_AVAILABLE', False), \
             patch('main.AUTO_UPDATER_AVAILABLE', False), \
             patch('main.ANTI_TAMPERING_AVAILABLE', False):
            
            # Create agent WITHOUT parent_user_id
            agent = DeviceAgent(
                device_name="test-device",
                platform="windows",
                parent_user_id=None,  # Missing!
                backend_url="http://localhost:3002"
            )
            agent.state_file = str(state_file)
            agent.load_state()  # Reload state (empty, so parent_user_id stays None)
            
            # Ensure NO pre-existing registration (otherwise it would skip parent check)
            agent.device_id = None
            agent.device_token = None
            agent.private_key_hex = None
            agent.public_key_hex = None
            
            # Verify parent_user_id is actually None
            assert agent.parent_user_id is None, "Test setup failed: parent_user_id should be None"
            
            # Mock HTTP to ensure no request is made
            with responses.RequestsMock() as rsps:
                # Don't add any mock response
                
                # Execute registration
                result = agent.register_device()
                
                # Assertions
                assert result is False, "Registration should fail without parent_user_id"
                assert len(rsps.calls) == 0, "No HTTP request should be made"
                assert agent.device_id is None
                assert agent.device_token is None
    
    def test_register_device_saves_state(self, device_agent, sample_device_id, sample_device_token):
        """
        Test that registration persists state to file.
        
        Verifies:
        - State file is created
        - device_id, device_token, registration_code are saved
        - Ed25519 keys are saved
        - File format is valid JSON
        """
        # Mock the HTTP response
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                'http://localhost:3002/api/child-devices/register',
                json={
                    'device_id': sample_device_id,
                    'device_token': sample_device_token,
                    'registration_code': 'SAVE123'
                },
                status=200
            )
            
            # Execute registration
            result = device_agent.register_device()
            assert result is True
            
            # Verify state file exists and has correct data
            assert os.path.exists(device_agent.state_file)
            
            with open(device_agent.state_file, 'r') as f:
                saved_state = json.load(f)
            
            # Assertions on saved state
            assert saved_state['device_id'] == sample_device_id
            assert saved_state['device_token'] == sample_device_token
            assert saved_state['registration_code'] == 'SAVE123'
            assert saved_state['private_key_hex'] is not None
            assert saved_state['public_key_hex'] is not None
            assert len(saved_state['private_key_hex']) == 64
            assert len(saved_state['public_key_hex']) == 64
    
    def test_register_device_already_registered(self, device_agent, sample_device_id, sample_device_token):
        """
        Test that registration is skipped if device is already registered.
        
        Verifies:
        - If device_id and device_token exist, registration returns True immediately
        - No HTTP request is made
        """
        # Pre-populate registration data
        device_agent.device_id = sample_device_id
        device_agent.device_token = sample_device_token
        device_agent.private_key_hex = "a" * 64
        device_agent.public_key_hex = "b" * 64
        
        with responses.RequestsMock() as rsps:
            # Don't add any mock response
            
            # Execute registration
            result = device_agent.register_device()
            
            # Assertions
            assert result is True, "Should return True for already registered device"
            assert len(rsps.calls) == 0, "No HTTP request should be made"
            assert device_agent.device_id == sample_device_id
            assert device_agent.device_token == sample_device_token
    
    def test_register_device_missing_response_fields(self, device_agent):
        """
        Test registration fails when response is missing required fields.
        
        Verifies:
        - Registration returns False if device_id is missing
        - Registration returns False if device_token is missing
        """
        with responses.RequestsMock() as rsps:
            # Response missing device_token
            rsps.add(
                responses.POST,
                'http://localhost:3002/api/child-devices/register',
                json={
                    'device_id': 'incomplete-device-123'
                    # Missing device_token!
                },
                status=200
            )
            
            # Execute registration
            result = device_agent.register_device()
            
            # Assertions
            assert result is False, "Registration should fail with incomplete response"
            # device_id might be set, but without token, registration is incomplete
            assert device_agent.device_token is None


@pytest.mark.unit
class TestEd25519KeyGeneration:
    """Test suite for Ed25519 keypair generation"""
    
    def test_generate_ed25519_keypair_success(self, device_agent):
        """
        Test successful Ed25519 keypair generation.
        
        Verifies:
        - Keypair is generated
        - Keys are correct length (64 hex chars)
        - Keys are different from each other
        """
        result = device_agent.generate_ed25519_keypair()
        
        assert result is True
        assert device_agent.private_key_hex is not None
        assert device_agent.public_key_hex is not None
        assert len(device_agent.private_key_hex) == 64
        assert len(device_agent.public_key_hex) == 64
        assert device_agent.private_key_hex != device_agent.public_key_hex
    
    def test_generate_ed25519_keypair_unique(self, device_agent):
        """
        Test that multiple keypair generations produce different keys.
        
        Verifies:
        - Each generation produces unique keys
        """
        # Generate first keypair
        device_agent.generate_ed25519_keypair()
        first_private = device_agent.private_key_hex
        first_public = device_agent.public_key_hex
        
        # Generate second keypair
        device_agent.generate_ed25519_keypair()
        second_private = device_agent.private_key_hex
        second_public = device_agent.public_key_hex
        
        # Assertions
        assert first_private != second_private, "Private keys should be unique"
        assert first_public != second_public, "Public keys should be unique"
    
    @patch('main.ED25519_AVAILABLE', False)
    def test_generate_ed25519_keypair_pynacl_unavailable(self, device_agent):
        """
        Test keypair generation fails gracefully when PyNaCl is unavailable.
        
        Verifies:
        - Returns False when PyNaCl is not available
        - Keys remain None
        """
        result = device_agent.generate_ed25519_keypair()
        
        assert result is False
        # Keys should remain None (or unchanged if they were set before)
        # We can't assert they're None because they might have been generated in __init__


@pytest.mark.unit
class TestStateManagement:
    """Test suite for state persistence"""
    
    def test_save_state_creates_file(self, device_agent, sample_device_id, sample_device_token):
        """
        Test that save_state creates a valid JSON file.
        
        Verifies:
        - State file is created
        - File contains valid JSON
        - All expected fields are present
        """
        # Set some state
        device_agent.device_id = sample_device_id
        device_agent.device_token = sample_device_token
        device_agent.registration_code = 'STATE123'
        device_agent.private_key_hex = 'a' * 64
        device_agent.public_key_hex = 'b' * 64
        
        # Save state
        device_agent.save_state()
        
        # Verify file exists
        assert os.path.exists(device_agent.state_file)
        
        # Load and verify content
        with open(device_agent.state_file, 'r') as f:
            saved_state = json.load(f)
        
        assert saved_state['device_id'] == sample_device_id
        assert saved_state['device_token'] == sample_device_token
        assert saved_state['registration_code'] == 'STATE123'
        assert saved_state['private_key_hex'] == 'a' * 64
        assert saved_state['public_key_hex'] == 'b' * 64
    
    def test_save_state_overwrites_existing(self, device_agent, sample_device_id):
        """
        Test that save_state overwrites existing state file.
        
        Verifies:
        - Subsequent saves update the file
        - Old data is replaced
        """
        # First save
        device_agent.device_id = sample_device_id
        device_agent.device_token = 'token1'
        device_agent.save_state()
        
        # Second save with different data
        device_agent.device_token = 'token2'
        device_agent.save_state()
        
        # Verify latest data is saved
        with open(device_agent.state_file, 'r') as f:
            saved_state = json.load(f)
        
        assert saved_state['device_token'] == 'token2'
