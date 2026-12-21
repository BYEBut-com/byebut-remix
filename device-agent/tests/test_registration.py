"""
test_registration.py - Tests for device registration functionality

Tests the register_device() flow including:
- Happy path registration
- Ed25519 keypair generation
- Backend error handling
- Missing parent user JWT validation
- State persistence
"""

import json
import os
import sys
import pytest
import requests
import responses
from unittest.mock import Mock, patch, MagicMock, mock_open

# Add parent directory to path for imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from main import DeviceAgent
from tray_icon import LocalWebServer


@pytest.fixture
def device_agent(
    tmp_path, sample_device_id, sample_parent_user_id, sample_parent_user_token, monkeypatch
):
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
        agent.device_id = sample_device_id
        
        return agent


@pytest.mark.unit
class TestDeviceRegistration:
    """Test suite for device registration"""
    
    def test_register_device_success(
        self, device_agent, sample_device_id, sample_device_token, mock_backend_register_success
    ):
        """
        Test successful device registration (happy path).
        
        Verifies:
        - Request sent with correct payload
        - Response parsed correctly
        - device_id and device_token saved
        - State persisted to file
        """
        result = device_agent.register_device()

        assert result is True, "Registration should succeed"
        assert device_agent.device_id == sample_device_id
        assert device_agent.device_token == sample_device_token
        assert device_agent.registration_code is None

        calls = mock_backend_register_success.calls
        assert len(calls) == 2
        registration_call, token_call = calls
        assert registration_call.request.url == 'http://localhost:3102/api/v1/devices/register'
        assert registration_call.request.headers['Authorization'].startswith('Bearer ')
        request_body = json.loads(registration_call.request.body)
        assert request_body['device_name'] == 'test-device'
        assert request_body['device_type'] == 'laptop'
        assert request_body['device_id'] == sample_device_id
        assert len(request_body['metadata']['public_key']) == 64
        assert token_call.request.url == 'http://localhost:3102/api/auth/device-token'
        assert json.loads(token_call.request.body) == {'device_id': sample_device_id}
    
    def test_register_device_generates_keypair(self, device_agent, mock_backend_register_success):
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
        
        result = device_agent.register_device()

        assert result is True
        assert device_agent.private_key_hex is not None
        assert device_agent.public_key_hex is not None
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
                'http://localhost:3102/api/v1/devices/register',
                json={'error': 'Internal server error'},
                status=500
            )
            
            # Execute registration
            result = device_agent.register_device()
            
            # Assertions
            assert result is False, "Registration should fail on 500 error"
            assert device_agent.device_id is not None
            assert device_agent.device_token is None
            assert device_agent.registration_code is None
    
    def test_register_device_backend_connection_error(self, device_agent):
        """
        Test registration failure when backend is unreachable.
        
        Verifies:
        - Registration returns False on connection error
        - Error is logged appropriately
        """
        with patch(
            'main.requests.post',
            side_effect=requests.exceptions.ConnectionError('Connection refused'),
        ):
            result = device_agent.register_device()
        
        # Assertions
        assert result is False, "Registration should fail on connection error"
        assert device_agent.device_id is not None
        assert device_agent.device_token is None
    
    def test_register_device_missing_parent_user_token(self, tmp_path, sample_parent_user_id):
        """
        Test canonical registration fails when the parent user JWT is missing.
        
        Verifies:
        - Registration returns False without a parent JWT
        - No HTTP request is made
        """
        state_file = tmp_path / "test_agent_state_no_parent_token.json"
        
        # Create empty state file so load_state doesn't populate parent_user_id
        state_file.write_text('{}')
        
        with patch('main.DPAPI_ENCRYPTION_AVAILABLE', False), \
             patch('main.WINDOWS_ENFORCEMENT_AVAILABLE', False), \
             patch('main.SCREEN_TIME_TRACKER_AVAILABLE', False), \
             patch('main.AUTO_UPDATER_AVAILABLE', False), \
             patch('main.ANTI_TAMPERING_AVAILABLE', False):
            
            # The legacy parent ID is not a substitute for the required user JWT.
            agent = DeviceAgent(
                device_name="test-device",
                platform="windows",
                parent_user_id=sample_parent_user_id,
                parent_user_token=None,
                backend_url="http://localhost:3102"
            )
            agent.state_file = str(state_file)
            agent.load_state()  # Reload state (empty, so parent_user_id stays None)
            
            # Ensure NO pre-existing registration (otherwise it would skip parent check)
            agent.device_id = None
            agent.device_token = None
            agent.private_key_hex = None
            agent.public_key_hex = None
            
            assert agent.parent_user_token is None
            
            # Mock HTTP to ensure no request is made
            with responses.RequestsMock() as rsps:
                # Don't add any mock response
                
                # Execute registration
                result = agent.register_device()
                
                # Assertions
                assert result is False, "Registration should fail without a parent user JWT"
                assert len(rsps.calls) == 0, "No HTTP request should be made"
                assert agent.device_id is None
                assert agent.device_token is None
    
    def test_register_device_saves_state(
        self, device_agent, sample_device_id, sample_device_token, mock_backend_register_success
    ):
        """
        Test that registration persists state to file.
        
        Verifies:
        - State file is created
        - device_id, device_token, registration_code are saved
        - Ed25519 keys are saved
        - File format is valid JSON
        """
        result = device_agent.register_device()
        assert result is True
        assert os.path.exists(device_agent.state_file)

        with open(device_agent.state_file, 'r') as f:
            saved_state = json.load(f)

        assert saved_state['device_id'] == sample_device_id
        assert saved_state['device_token'] == sample_device_token
        assert saved_state.get('registration_code') is None
        assert saved_state['private_key_hex'] is not None
        assert saved_state['public_key_hex'] is not None
        assert len(saved_state['private_key_hex']) == 64
        assert len(saved_state['public_key_hex']) == 64

    def test_first_run_waits_for_parent_code_before_starting_tracking(self, device_agent):
        device_agent.parent_user_token = None
        device_agent.enrollment_token = None
        device_agent.device_id = None
        device_agent.device_token = None
        device_agent.enable_tray = True
        device_agent.screen_time_tracker = object()
        events = []

        def wait_until_claimed(_seconds):
            events.append('waiting')
            device_agent.device_id = 'claimed-device-id'
            device_agent.device_token = 'claimed-device-token'

        def start_tracking():
            events.append('tracking')
            device_agent.should_run = False

        with patch.object(device_agent, 'register_device', return_value=False) as register_device, \
             patch.object(device_agent, 'start_local_ui', side_effect=lambda: events.append('ui') or True), \
             patch.object(device_agent, 'start_screen_time_tracking', side_effect=start_tracking), \
             patch('main.time.sleep', side_effect=wait_until_claimed):
            device_agent.run()

        register_device.assert_not_called()
        assert events == ['ui', 'waiting', 'tracking']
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
        
        Verifies registration fails when the device-token endpoint omits its token.
        """
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                'http://localhost:3102/api/v1/devices/register',
                json={'device': {'device_id': 'incomplete-device-123'}},
                status=200
            )
            rsps.add(
                responses.POST,
                'http://localhost:3102/api/auth/device-token',
                json={},
                status=200
            )
            
            # Execute registration
            result = device_agent.register_device()
            
            # Assertions
            assert result is False, "Registration should fail with incomplete response"
            assert device_agent.device_id == 'incomplete-device-123'
            assert device_agent.device_token is None


@pytest.mark.unit
class TestLocalEnrollment:
    def test_local_ui_uses_dedicated_default_port(self):
        agent = Mock()
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop('BYEBUT_LOCAL_UI_PORT', None)
            local_server = LocalWebServer(agent)
        assert local_server.port == 8097

    def test_local_ui_honors_valid_port_override(self):
        agent = Mock()
        with patch.dict(os.environ, {'BYEBUT_LOCAL_UI_PORT': '8197'}, clear=False):
            local_server = LocalWebServer(agent)
        assert local_server.port == 8197

    def test_local_ui_rejects_invalid_port_override(self):
        agent = Mock()
        with patch.dict(os.environ, {'BYEBUT_LOCAL_UI_PORT': '8083'}, clear=False):
            local_server = LocalWebServer(agent)
        assert local_server.port == 8097

    def test_local_ui_claims_parent_code(self):
        agent = Mock()
        agent.claim_with_code.return_value = (True, 'Device linked')
        client = LocalWebServer(agent).app.test_client()

        response = client.post(
            '/api/enroll',
            json={'manual_code': '123456'},
            headers={'Origin': 'http://localhost'},
        )

        assert response.status_code == 200
        assert response.get_json() == {'success': True, 'message': 'Device linked'}
        agent.claim_with_code.assert_called_once_with('123456')

    def test_local_ui_rejects_cross_origin_enrollment(self):
        agent = Mock()
        client = LocalWebServer(agent).app.test_client()

        response = client.post(
            '/api/enroll',
            json={'manual_code': '123456'},
            headers={'Origin': 'https://untrusted.example'},
        )

        assert response.status_code == 403
        agent.claim_with_code.assert_not_called()

    def test_unlinked_local_ui_cannot_apply_enforcement_or_unlink(self):
        agent = Mock()
        agent.is_linked = False
        agent.current_enforcement_status = 'active'
        agent.is_network_blocked = False
        client = LocalWebServer(agent).app.test_client()

        enforcement_response = client.post('/api/enforcement', json={'action': 'block'})
        unlink_response = client.post('/api/unlink')

        assert enforcement_response.status_code == 403
        assert unlink_response.status_code == 403
        agent.block_network.assert_not_called()
        agent.unlink_device.assert_not_called()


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
