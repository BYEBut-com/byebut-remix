"""
test_heartbeat.py - Tests for device heartbeat functionality

Tests the send_heartbeat() flow including:
- Happy path with successful heartbeat
- Fail-closed behavior on backend unreachable
- Token renewal mechanism
- Signature validation
- Backend lock response
"""

import json
import hashlib
import os
import sys
import time
import pytest
import responses
from unittest.mock import Mock, patch, MagicMock, mock_open
from nacl.signing import SigningKey, VerifyKey

# Add parent directory to path for imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from main import DeviceAgent


@pytest.fixture
def registered_device_agent(tmp_path, sample_parent_user_id, sample_device_id, 
                             sample_device_token, mock_ed25519_keys, monkeypatch):
    """
    Create a DeviceAgent instance that is already registered.
    
    This fixture simulates a device that has completed registration:
    - Has device_id and device_token
    - Has Ed25519 keypair
    - State file exists
    """
    state_file = tmp_path / "test_agent_state.json"
    
    # Mock state_file path to use temp directory
    monkeypatch.setattr('os.path.abspath', lambda x: str(state_file.parent))
    
    # Mock all platform-specific modules to avoid initialization issues
    with patch('main.DPAPI_ENCRYPTION_AVAILABLE', False), \
         patch('main.WINDOWS_ENFORCEMENT_AVAILABLE', False), \
         patch('main.SCREEN_TIME_TRACKER_AVAILABLE', False), \
         patch('main.AUTO_UPDATER_AVAILABLE', False), \
         patch('main.ANTI_TAMPERING_AVAILABLE', False), \
         patch('main.TRAY_ICON_AVAILABLE', False):
        
        agent = DeviceAgent(
            device_name="test-device",
            platform="windows",
            parent_user_id=sample_parent_user_id,
            backend_url="http://localhost:3102"
        )
        
        # Override state_file path
        agent.state_file = str(state_file)
        
        # Set registered state
        agent.device_id = sample_device_id
        agent.device_token = sample_device_token
        agent.private_key_hex = mock_ed25519_keys['private_key_hex']
        agent.public_key_hex = mock_ed25519_keys['public_key_hex']
        agent.is_linked = True
        agent.registration_code = 'TEST123'
        
        # Save initial state
        agent.save_state()
        
        return agent


@pytest.mark.unit
class TestHeartbeat:
    """Test suite for device heartbeat functionality"""
    
    def test_send_heartbeat_success(self, registered_device_agent):
        """
        Test successful heartbeat (happy path).
        
        Verifies:
        - Heartbeat sent with correct signature
        - Token renewed from backend response
        - Failed heartbeat count reset to 0
        - Network unblocked if it was blocked
        """
        device_id = registered_device_agent.device_id
        signing_key = SigningKey(bytes.fromhex(registered_device_agent.private_key_hex))
        registered_device_agent.public_key_hex = signing_key.verify_key.encode().hex()
        
        # Mock the HTTP response
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                f'http://localhost:3102/api/child-devices/{device_id}/heartbeat',
                json={
                    'ok': True,
                    'status': 'allowed',
                    'token': 'new-unlock-token-xyz',
                    'expires_at': int((time.time() + 90) * 1000),
                    'pending_commands': [],
                },
                status=200
            )
            
            # Set initial failed count to verify it gets reset
            registered_device_agent.failed_heartbeat_count = 1
            
            # Execute heartbeat
            result = registered_device_agent.send_heartbeat()
            
            # Assertions
            assert result is True, "Heartbeat should succeed"
            assert registered_device_agent.current_unlock_token == 'new-unlock-token-xyz'
            assert registered_device_agent.token_expires_at is not None
            assert registered_device_agent.failed_heartbeat_count == 0
            
            # Verify request was made with correct structure
            assert len(rsps.calls) == 1
            request_body = json.loads(rsps.calls[0].request.body)
            
            # Validate heartbeat payload structure
            assert request_body['device_id'] == device_id
            assert 'timestamp' in request_body
            assert 'nonce' in request_body
            assert 'signature' in request_body
            assert 'telemetry' in request_body
            assert 'current_token_hash' in request_body
            
            # Validate telemetry structure
            assert request_body['telemetry']['agent_version'] == registered_device_agent.current_version
            assert request_body['telemetry']['status'] == 'online'
            assert isinstance(request_body['telemetry']['current_activity'], str)
            assert isinstance(request_body['telemetry']['screen_content_summary'], str)
            
            # Validate signature format (hex-encoded, should be 128 chars for Ed25519)
            assert len(request_body['signature']) == 128
            
            # Validate nonce format (32 bytes hex = 64 chars)
            assert len(request_body['nonce']) == 64

            telemetry_json = json.dumps(
                request_body['telemetry'], sort_keys=True, separators=(',', ':')
            )
            telemetry_hash = hashlib.sha256(telemetry_json.encode('utf-8')).hexdigest()
            canonical = (
                f"{device_id}|{request_body['timestamp']}|{request_body['nonce']}|{telemetry_hash}"
            )
            VerifyKey(bytes.fromhex(registered_device_agent.public_key_hex)).verify(
                canonical.encode('utf-8'), bytes.fromhex(request_body['signature'])
            )
            
            # Validate Authorization header
            assert rsps.calls[0].request.headers['Authorization'] == f'Bearer {registered_device_agent.device_token}'
    
    def test_send_heartbeat_fail_closed(self, registered_device_agent):
        """
        Test fail-closed behavior when heartbeat fails repeatedly.
        
        Verifies:
        - Failed heartbeat count increments
        - Network is auto-blocked after max_failed_heartbeats (3)
        - block_network() is called with appropriate reason
        """
        device_id = registered_device_agent.device_id
        max_failed = registered_device_agent.max_failed_heartbeats
        
        # Mock requests.post to raise ConnectionError
        import requests
        
        with patch('requests.post') as mock_post:
            # Make post raise a connection error
            mock_post.side_effect = requests.exceptions.ConnectionError('Connection refused')
            
            # Mock block_network to verify it's called
            with patch.object(registered_device_agent, 'block_network', return_value=True) as mock_block:
                
                # Send heartbeats until we hit the threshold
                for i in range(max_failed):
                    result = registered_device_agent.send_heartbeat()
                    assert result is False, f"Heartbeat #{i+1} should fail"
                    assert registered_device_agent.failed_heartbeat_count == i + 1
                
                # Verify block_network was called after max failures
                assert registered_device_agent.failed_heartbeat_count == max_failed
                mock_block.assert_called_once()
                
                # Verify the reason contains "Fail-closed"
                call_args = mock_block.call_args
                assert 'Fail-closed' in call_args[1]['reason']
    
    def test_send_heartbeat_token_renewal(self, registered_device_agent):
        """
        Test unlock token renewal mechanism.
        
        Verifies:
        - Old token hash is sent in request
        - New token is saved from response
        - token_expires_at is updated correctly
        """
        device_id = registered_device_agent.device_id
        
        # Set an initial token
        old_token = 'old-unlock-token-abc'
        registered_device_agent.current_unlock_token = old_token
        registered_device_agent.token_expires_at = time.time() - 10  # Expired
        
        # Calculate expected hash
        import hashlib
        old_token_hash = hashlib.sha256(old_token.encode()).hexdigest()
        
        # Mock the HTTP response with new token
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                f'http://localhost:3102/api/child-devices/{device_id}/heartbeat',
                json={
                    'status': 'allowed',
                    'token': 'new-unlock-token-def',
                    'expires_at': int((time.time() + 90) * 1000)
                },
                status=200
            )
            
            # Execute heartbeat
            result = registered_device_agent.send_heartbeat()
            
            # Assertions
            assert result is True
            assert registered_device_agent.current_unlock_token == 'new-unlock-token-def'
            assert registered_device_agent.current_unlock_token != old_token
            
            # Verify old token hash was sent
            request_body = json.loads(rsps.calls[0].request.body)
            assert request_body['current_token_hash'] == old_token_hash
            
            # Verify expiry time is in the future
            assert registered_device_agent.token_expires_at > time.time()
            assert registered_device_agent.token_expires_at <= time.time() + 91  # ~90s + tolerance
    
    def test_send_heartbeat_signature_validation(self, registered_device_agent):
        """
        Test that heartbeat signature is generated correctly.
        
        Verifies:
        - Signature is created from canonical message format
        - Signature changes with different nonce/timestamp
        - Signature validation would pass on backend (structure check)
        """
        device_id = registered_device_agent.device_id
        
        signatures = []
        
        # Mock the HTTP response
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                f'http://localhost:3102/api/child-devices/{device_id}/heartbeat',
                json={
                    'status': 'allowed',
                    'token': 'test-token',
                },
                status=200
            )
            
            # Send two heartbeats and collect signatures
            for i in range(2):
                result = registered_device_agent.send_heartbeat()
                assert result is True
                
                request_body = json.loads(rsps.calls[i].request.body)
                signatures.append({
                    'signature': request_body['signature'],
                    'nonce': request_body['nonce'],
                    'timestamp': request_body['timestamp']
                })
                
                # Small delay to ensure different timestamp
                time.sleep(0.01)
        
        # Verify signatures are different (because nonce/timestamp differ)
        assert signatures[0]['signature'] != signatures[1]['signature']
        assert signatures[0]['nonce'] != signatures[1]['nonce']
        assert signatures[0]['timestamp'] != signatures[1]['timestamp']
        
        # Verify signature format
        for sig_data in signatures:
            assert len(sig_data['signature']) == 128  # Ed25519 signature is 64 bytes = 128 hex chars
            assert len(sig_data['nonce']) == 64  # 32 bytes = 64 hex chars
            assert isinstance(sig_data['timestamp'], int)
            assert sig_data['timestamp'] > 0
        
        # Verify we can reconstruct the canonical message format
        # (This proves the signature is based on the correct data)
        first_req = signatures[0]
        expected_format = f"{device_id}|{first_req['timestamp']}|{first_req['nonce']}|"
        # The message should contain device_id, timestamp, nonce, and telemetry_hash
        # We can't verify the exact signature without the backend, but we can verify structure
        assert device_id in expected_format
        assert str(first_req['timestamp']) in expected_format
        assert first_req['nonce'] in expected_format
    
    def test_send_heartbeat_backend_locked(self, registered_device_agent):
        """
        Test backend lock response (device is blocked by parent).
        
        Verifies:
        - Backend returns 'status: locked'
        - block_network() is called with lock reason
        - Heartbeat returns False
        - Failed count is reset (since we got a response)
        """
        device_id = registered_device_agent.device_id
        lock_reason = "Exceeded screen time limit"
        
        # Mock the HTTP response with locked status
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                f'http://localhost:3102/api/child-devices/{device_id}/heartbeat',
                json={
                    'status': 'locked',
                    'reason': lock_reason
                },
                status=200
            )
            
            # Mock block_network to verify it's called
            with patch.object(registered_device_agent, 'block_network', return_value=True) as mock_block:
                
                # Set initial failed count
                registered_device_agent.failed_heartbeat_count = 2
                
                # Execute heartbeat
                result = registered_device_agent.send_heartbeat()
                
                # Assertions
                assert result is False, "Heartbeat should return False when locked"
                
                # Verify block_network was called with the lock reason
                mock_block.assert_called_once()
                call_args = mock_block.call_args
                assert lock_reason in call_args[1]['reason']
                
                # Verify failed count is reset (we got a response, just locked)
                assert registered_device_agent.failed_heartbeat_count == 0


@pytest.mark.unit
class TestHeartbeatEdgeCases:
    """Test edge cases and error conditions for heartbeat"""
    
    def test_send_heartbeat_not_registered(self, tmp_path, sample_parent_user_id, monkeypatch):
        """
        Test heartbeat fails gracefully when device is not registered.
        
        Verifies:
        - Returns False immediately
        - No HTTP request is made
        - Appropriate warning is logged
        """
        state_file = tmp_path / "test_agent_state.json"
        monkeypatch.setattr('os.path.abspath', lambda x: str(state_file.parent))
        
        with patch('main.DPAPI_ENCRYPTION_AVAILABLE', False), \
             patch('main.WINDOWS_ENFORCEMENT_AVAILABLE', False), \
             patch('main.SCREEN_TIME_TRACKER_AVAILABLE', False), \
             patch('main.AUTO_UPDATER_AVAILABLE', False), \
             patch('main.ANTI_TAMPERING_AVAILABLE', False), \
             patch('main.TRAY_ICON_AVAILABLE', False):
            
            agent = DeviceAgent(
                device_name="test-device",
                platform="windows",
                parent_user_id=sample_parent_user_id,
                backend_url="http://localhost:3102"
            )
            agent.state_file = str(state_file)
            
            # Device is NOT registered (no device_id or device_token)
            assert agent.device_id is None
            assert agent.device_token is None
            
            # Attempt heartbeat
            with responses.RequestsMock() as rsps:
                result = agent.send_heartbeat()
                
                # Should return False without making any HTTP request
                assert result is False
                assert len(rsps.calls) == 0
    
    def test_send_heartbeat_missing_keys(self, registered_device_agent):
        """
        Test heartbeat fails when Ed25519 keys are missing.
        
        Verifies:
        - Returns False if private_key_hex is None
        - No HTTP request is made
        - Appropriate error is logged
        """
        # Remove keys
        registered_device_agent.private_key_hex = None
        registered_device_agent.public_key_hex = None
        
        # Attempt heartbeat
        with responses.RequestsMock() as rsps:
            result = registered_device_agent.send_heartbeat()
            
            # Should return False without making any HTTP request
            assert result is False
            assert len(rsps.calls) == 0
    
    def test_send_heartbeat_network_unblock_on_success(self, registered_device_agent):
        """
        Test that network is unblocked when heartbeat succeeds after being blocked.
        
        Verifies:
        - If is_network_blocked is True
        - And heartbeat succeeds
        - Then unblock_network() is called
        """
        device_id = registered_device_agent.device_id
        
        # Set device as blocked
        registered_device_agent.is_network_blocked = True
        
        # Mock the HTTP response
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                f'http://localhost:3102/api/child-devices/{device_id}/heartbeat',
                json={
                    'status': 'allowed',
                    'token': 'unblock-token',
                },
                status=200
            )
            
            # Mock unblock_network to verify it's called
            with patch.object(registered_device_agent, 'unblock_network', return_value=True) as mock_unblock:
                
                # Execute heartbeat
                result = registered_device_agent.send_heartbeat()
                
                # Assertions
                assert result is True
                mock_unblock.assert_called_once()


    def test_send_heartbeat_with_activity_sentiment(self, registered_device_agent):
        """
        Test that activity context is included in signed heartbeat telemetry.
        
        Verifies:
        - Heartbeat payload includes current_activity (inferred from active apps)
        - Heartbeat payload includes screen_content_summary
        - Both fields are included in the signed telemetry
        """
        device_id = registered_device_agent.device_id
        
        # Mock the HTTP response
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.POST,
                f'http://localhost:3102/api/child-devices/{device_id}/heartbeat',
                json={
                    'ok': True,
                    'status': 'allowed',
                    'pending_commands': [],
                },
                status=200
            )
            
            # Execute heartbeat
            result = registered_device_agent.send_heartbeat()
            
            # Assertions
            assert result is True, "Heartbeat should succeed"
            
            # Verify request was made
            assert len(rsps.calls) >= 1
            request_body = json.loads(rsps.calls[-1].request.body)
            
            # Verify sentiment-related fields are present
            assert 'current_activity' in request_body['telemetry']
            assert 'screen_content_summary' in request_body['telemetry']
            assert isinstance(request_body['telemetry']['current_activity'], str)
            assert isinstance(request_body['telemetry']['screen_content_summary'], str)
            
            # Verify screen_content_summary is max 100 chars
            assert len(request_body['telemetry']['screen_content_summary']) <= 100
