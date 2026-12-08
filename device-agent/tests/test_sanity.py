"""
test_sanity.py - Sanity checks for pytest infrastructure

These tests verify that the testing infrastructure is working correctly.
"""

import os
import sys
import json
import pytest
import responses


def test_pytest_working():
    """Sanity check: pytest is running"""
    assert True


def test_python_version():
    """Verify Python version is 3.8+"""
    assert sys.version_info >= (3, 8), "Python 3.8+ required"


def test_imports_available():
    """Verify core dependencies are importable"""
    try:
        import requests
        import psutil
        import nacl.signing
        import pytest
        import responses
    except ImportError as e:
        pytest.fail(f"Missing dependency: {e}")


class TestFixtures:
    """Test that fixtures are working correctly"""
    
    def test_sample_device_id_fixture(self, sample_device_id):
        """Test sample_device_id fixture"""
        assert isinstance(sample_device_id, str)
        assert len(sample_device_id) > 0
    
    def test_sample_parent_user_id_fixture(self, sample_parent_user_id):
        """Test sample_parent_user_id fixture"""
        assert isinstance(sample_parent_user_id, str)
        # Check it looks like a UUID
        assert len(sample_parent_user_id) == 36
        assert sample_parent_user_id.count('-') == 4
    
    def test_mock_ed25519_keys_fixture(self, mock_ed25519_keys):
        """Test mock_ed25519_keys fixture"""
        assert 'private_key_hex' in mock_ed25519_keys
        assert 'public_key_hex' in mock_ed25519_keys
        assert len(mock_ed25519_keys['private_key_hex']) == 64
        assert len(mock_ed25519_keys['public_key_hex']) == 64
    
    def test_mock_state_file_fixture(self, mock_state_file):
        """Test mock_state_file fixture creates a temporary file"""
        assert os.path.exists(mock_state_file)
        with open(mock_state_file, 'r') as f:
            data = json.load(f)
            assert isinstance(data, dict)
    
    def test_mock_state_file_with_data_fixture(self, mock_state_file_with_data):
        """Test mock_state_file_with_data fixture"""
        assert os.path.exists(mock_state_file_with_data)
        with open(mock_state_file_with_data, 'r') as f:
            data = json.load(f)
            assert 'device_id' in data
            assert 'device_token' in data
            assert 'private_key_hex' in data
            assert 'public_key_hex' in data
    
    def test_mock_backend_fixture(self, mock_backend):
        """Test mock_backend fixture (responses library)"""
        import requests
        
        # Configure a mock response
        mock_backend.add(
            responses.GET,
            'http://test.example.com/test',
            json={'status': 'ok'},
            status=200
        )
        
        # Make request and verify
        response = requests.get('http://test.example.com/test')
        assert response.status_code == 200
        assert response.json() == {'status': 'ok'}
    
    def test_mock_windows_api_fixture(self, mock_windows_api):
        """Test mock_windows_api fixture"""
        assert 'subprocess_run' in mock_windows_api
        assert 'subprocess_popen' in mock_windows_api
        assert 'os_system' in mock_windows_api
    
    def test_mock_psutil_fixture(self, mock_psutil):
        """Test mock_psutil fixture"""
        assert 'cpu' in mock_psutil
        assert 'memory' in mock_psutil
        assert 'disk' in mock_psutil
        assert 'net' in mock_psutil


@pytest.mark.unit
def test_marked_as_unit():
    """Test that @pytest.mark.unit works"""
    assert True


def test_environment_isolation(clean_environment):
    """Test that clean_environment fixture removes BYEBUT_* vars"""
    byebut_vars = [k for k in os.environ.keys() if k.startswith('BYEBUT_')]
    assert len(byebut_vars) == 0, f"Found BYEBUT_* vars: {byebut_vars}"


def test_mock_env_vars_fixture(mock_env_vars):
    """Test that mock_env_vars fixture sets environment"""
    assert 'BYEBUT_PARENT_USER_ID' in os.environ
    assert 'BYEBUT_BACKEND_URL' in os.environ
    assert os.environ['BYEBUT_BACKEND_URL'] == 'http://localhost:3102'
