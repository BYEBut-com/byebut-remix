# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
conftest.py - Pytest fixtures and configuration

Fixtures provided:
- mock_backend: Mock HTTP responses for backend API
- mock_state_file: Temporary agent_state.json file
- mock_windows_api: Mock Windows-specific APIs (firewall, adapters)
- mock_ed25519_keys: Pre-generated Ed25519 keypair for testing
- sample_device_id: Consistent device_id for tests
- sample_parent_user_id: Consistent parent UUID for tests
"""

import json
import os
import sys
import tempfile
from typing import Dict, Any
from unittest.mock import MagicMock, patch

import pytest
import responses

# Ensure parent directory is in path for imports
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


# ─── Test Data Fixtures ───────────────────────────────────────────────────────

@pytest.fixture
def sample_device_id() -> str:
    """Consistent device_id for testing"""
    return "test-device-12345"


@pytest.fixture
def sample_parent_user_id() -> str:
    """Consistent parent user UUID for testing"""
    return "550e8400-e29b-41d4-a716-446655440000"


@pytest.fixture
def sample_parent_user_token() -> str:
    """Non-functional bearer fixture; never use as a credential outside mocked tests."""
    return "test-fixture-parent-user-jwt"


@pytest.fixture
def mock_ed25519_keys() -> Dict[str, str]:
    """
    Pre-generated Ed25519 keypair for testing.
    
    Returns:
        Dict with 'private_key_hex' and 'public_key_hex'
    """
    # Generated once for consistency across tests
    # Private key (64 hex chars = 32 bytes)
    private_key = "a1b2c3d4e5f6071829384756abcdef0123456789abcdef0123456789abcdef01"
    # Public key (64 hex chars = 32 bytes)
    public_key = "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef"
    
    return {
        'private_key_hex': private_key,
        'public_key_hex': public_key,
    }


@pytest.fixture
def sample_device_token() -> str:
    """Sample JWT device token for testing"""
    return "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJkZXZpY2VfaWQiOiJ0ZXN0LWRldmljZS0xMjM0NSJ9.test"


# ─── File System Fixtures ─────────────────────────────────────────────────────

@pytest.fixture
def mock_state_file(tmp_path):
    """
    Creates a temporary agent_state.json file for testing.
    
    Usage:
        def test_something(mock_state_file):
            state_path = mock_state_file
            # Write to state_path
    """
    state_path = tmp_path / "agent_state.json"
    
    # Create empty state file
    state_path.write_text("{}")
    
    yield str(state_path)
    
    # Cleanup handled automatically by tmp_path


@pytest.fixture
def mock_state_file_with_data(tmp_path, sample_device_id, sample_parent_user_id, 
                                mock_ed25519_keys, sample_device_token):
    """
    Creates a temporary agent_state.json with realistic test data.
    """
    state_path = tmp_path / "agent_state.json"
    
    state_data = {
        'device_id': sample_device_id,
        'device_token': sample_device_token,
        'registration_code': 'ABC123',
        'private_key_hex': mock_ed25519_keys['private_key_hex'],
        'public_key_hex': mock_ed25519_keys['public_key_hex'],
        'parent_user_id': sample_parent_user_id,
    }
    
    state_path.write_text(json.dumps(state_data, indent=2))
    
    yield str(state_path)


# ─── HTTP Mocking Fixtures ────────────────────────────────────────────────────

@pytest.fixture
def mock_backend():
    """
    Activate responses mock for HTTP requests.
    
    Usage:
        def test_register(mock_backend):
            mock_backend.post(
                'http://localhost:3102/api/v1/devices/register',
                json={'device': {'device_id': 'test-123'}},
                status=200
            )
    """
    with responses.RequestsMock() as rsps:
        yield rsps


@pytest.fixture
def mock_backend_register_success(mock_backend, sample_device_id, sample_device_token):
    """
    Pre-configured mocks for canonical registration followed by device-token issuance.
    """
    mock_backend.post(
        'http://localhost:3102/api/v1/devices/register',
        json={
            'message': 'Device registered successfully',
            'device': {'device_id': sample_device_id},
        },
        status=200
    )
    mock_backend.post(
        'http://localhost:3102/api/auth/device-token',
        json={'device_token': sample_device_token},
        status=200
    )
    return mock_backend


@pytest.fixture
def mock_backend_heartbeat_success(mock_backend, sample_device_id):
    """
    Pre-configured mock for successful heartbeat.
    """
    mock_backend.post(
        f'http://localhost:3102/api/child-devices/{sample_device_id}/heartbeat',
        json={
            'status': 'ok',
            'unlock_token': None,
            'enforcement_rules': [],
            'commands': []
        },
        status=200
    )
    return mock_backend


# ─── Windows API Mocking ──────────────────────────────────────────────────────

@pytest.fixture
def mock_windows_api():
    """
    Mock Windows-specific APIs (subprocess calls, win32api, etc.)
    
    This prevents tests from requiring admin privileges or making
    actual system changes.
    """
    with patch('subprocess.run') as mock_subprocess, \
         patch('subprocess.Popen') as mock_popen, \
         patch('os.system') as mock_os_system:
        
        # Configure default successful responses
        mock_subprocess.return_value = MagicMock(
            returncode=0,
            stdout='',
            stderr=''
        )
        
        mock_popen_instance = MagicMock()
        mock_popen_instance.returncode = 0
        mock_popen_instance.communicate.return_value = ('', '')
        mock_popen.return_value = mock_popen_instance
        
        mock_os_system.return_value = 0
        
        yield {
            'subprocess_run': mock_subprocess,
            'subprocess_popen': mock_popen,
            'os_system': mock_os_system,
        }


@pytest.fixture
def mock_psutil():
    """
    Mock psutil library for system resource monitoring.
    """
    with patch('psutil.cpu_percent') as mock_cpu, \
         patch('psutil.virtual_memory') as mock_memory, \
         patch('psutil.disk_usage') as mock_disk, \
         patch('psutil.net_io_counters') as mock_net:
        
        # Configure default responses
        mock_cpu.return_value = 25.0
        
        mock_memory_obj = MagicMock()
        mock_memory_obj.percent = 50.0
        mock_memory_obj.available = 8 * 1024**3  # 8 GB
        mock_memory.return_value = mock_memory_obj
        
        mock_disk_obj = MagicMock()
        mock_disk_obj.percent = 60.0
        mock_disk_obj.free = 100 * 1024**3  # 100 GB
        mock_disk.return_value = mock_disk_obj
        
        mock_net_obj = MagicMock()
        mock_net_obj.bytes_sent = 1000000
        mock_net_obj.bytes_recv = 5000000
        mock_net.return_value = mock_net_obj
        
        yield {
            'cpu': mock_cpu,
            'memory': mock_memory,
            'disk': mock_disk,
            'net': mock_net,
        }


# ─── Environment Fixtures ─────────────────────────────────────────────────────

@pytest.fixture
def clean_environment(monkeypatch):
    """
    Provides a clean environment with no BYEBUT_* env vars.
    Useful for testing env var handling.
    """
    # Remove any BYEBUT_* env vars
    for key in list(os.environ.keys()):
        if key.startswith('BYEBUT_'):
            monkeypatch.delenv(key, raising=False)
    
    yield monkeypatch


@pytest.fixture
def mock_env_vars(monkeypatch, sample_parent_user_id):
    """
    Set up common environment variables for testing.
    """
    monkeypatch.setenv('BYEBUT_PARENT_USER_ID', sample_parent_user_id)
    monkeypatch.setenv('BYEBUT_BACKEND_URL', 'http://localhost:3102')
    monkeypatch.setenv('BYEBUT_ENV', 'test')
    
    yield monkeypatch


# ─── Pytest Configuration ─────────────────────────────────────────────────────

def pytest_configure(config):
    """
    Custom pytest configuration.
    Runs once at pytest startup.
    """
    # Register custom markers
    config.addinivalue_line(
        "markers", "unit: Unit tests with mocked dependencies"
    )
    config.addinivalue_line(
        "markers", "integration: Integration tests requiring backend"
    )
    config.addinivalue_line(
        "markers", "windows: Windows-specific tests"
    )
    config.addinivalue_line(
        "markers", "slow: Tests that take >1 second"
    )
    config.addinivalue_line(
        "markers", "network: Tests requiring network access"
    )


def pytest_collection_modifyitems(config, items):
    """
    Modify test collection.
    Auto-mark tests based on their module names.
    """
    for item in items:
        # Auto-mark integration tests
        if "integration" in item.nodeid:
            item.add_marker(pytest.mark.integration)
        
        # Auto-mark Windows tests
        if "windows" in item.nodeid.lower():
            item.add_marker(pytest.mark.windows)
