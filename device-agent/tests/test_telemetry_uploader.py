import os
import time
from unittest.mock import MagicMock, patch, call
import pytest

from src.telemetry_uploader import TelemetrySample, TelemetryUploader


@pytest.fixture
def mock_psutil():
    """
    Mock psutil module functions to provide deterministic test data.
    """
    with patch('src.telemetry_uploader.psutil') as mock_psutil_module:
        # CPU
        mock_psutil_module.cpu_percent.return_value = 50.5
        # Memory
        mock_psutil_module.virtual_memory.return_value = MagicMock(
            percent=75.0,
            total=1024 * 1024 * 1024,
            used=768 * 1024 * 1024
        )
        # Disk
        mock_psutil_module.disk_usage.return_value = MagicMock(
            percent=60.0,
            total=500 * 1024 * 1024 * 1024,
            used=300 * 1024 * 1024 * 1024
        )
        # Network
        # Initial counters
        mock_psutil_module.net_io_counters.return_value = MagicMock(
            bytes_sent=1000,
            bytes_recv=2000
        )
        # Process count
        mock_psutil_module.pids.return_value = [1, 2, 3, 4, 5]

        yield mock_psutil_module


def _create_uploader(backend_url="http://localhost:8000", interval_s=60):
    """Helper to create a TelemetryUploader instance with mock getters."""
    device_id_getter = lambda: "device-123"
    device_token_getter = lambda: "token-abc"
    return TelemetryUploader(
        backend_url=backend_url,
        device_id_getter=device_id_getter,
        device_token_getter=device_token_getter,
        interval_s=interval_s
    )


def test_payload_shape_valid(mock_psutil):
    """
    Test that the payload sent to the backend has the correct structure:
    - samples is a list
    - metric names are correct
    - ts is a number
    - units are correct strings
    """
    uploader = _create_uploader()

    with patch('src.telemetry_uploader.requests.post') as mock_post:
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"status": "ok"}
        mock_post.return_value = mock_response

        # Run the upload cycle twice: net_*_mb are deltas vs the previous
        # cycle, so they only appear from the second collection onward.
        uploader._collect_and_upload()
        uploader._collect_and_upload()

        assert mock_post.call_count == 2
        args, kwargs = mock_post.call_args

        # Check URL
        expected_url = "http://localhost:8000/api/v1/devices/device-123/telemetry"
        assert args[0] == expected_url

        # Check Headers
        assert kwargs['headers']['Authorization'] == "Bearer token-abc"
        assert kwargs['headers']['Content-Type'] == "application/json"

        # Check JSON Payload
        payload = kwargs['json']
        assert 'samples' in payload
        samples = payload['samples']
        assert isinstance(samples, list)
        assert len(samples) > 0

        # Validate specific metrics
        metrics_dict = {s['metric']: s for s in samples}

        # Check CPU
        assert 'cpu_percent' in metrics_dict
        assert metrics_dict['cpu_percent']['value'] == 50.5
        assert metrics_dict['cpu_percent']['unit'] == 'percent'
        assert isinstance(metrics_dict['cpu_percent']['ts'], (int, float))

        # Check RAM
        assert 'ram_percent' in metrics_dict
        assert metrics_dict['ram_percent']['value'] == 75.0
        assert metrics_dict['ram_percent']['unit'] == 'percent'

        # Check Disk
        assert 'disk_percent' in metrics_dict
        assert metrics_dict['disk_percent']['value'] == 60.0
        assert metrics_dict['disk_percent']['unit'] == 'percent'

        # Check Active Processes
        assert 'active_processes' in metrics_dict
        assert metrics_dict['active_processes']['value'] == 5
        assert metrics_dict['active_processes']['unit'] == 'count'

        # Check Network (Delta calculation)
        # Since this is the first call in the test, delta might be 0 or calculated from internal state
        # The implementation usually initializes previous counters.
        # Assuming standard behavior: first call might report 0 or the current absolute if not tracking delta strictly in first run.
        # However, the prompt says "net_sent_mb/recv_mb como delta desde el ciclo anterior".
        # If it's the first cycle, delta is typically 0 or the current value.
        # Let's just ensure the keys exist and types are correct.
        assert 'net_sent_mb' in metrics_dict
        assert 'net_recv_mb' in metrics_dict
        assert isinstance(metrics_dict['net_sent_mb']['value'], (int, float))
        assert metrics_dict['net_sent_mb']['unit'] == 'mb'


def test_does_not_post_when_no_token(mock_psutil):
    """
    Test that no POST request is made if device_token_getter returns None.
    """
    device_id_getter = lambda: "device-123"
    device_token_getter = lambda: None  # No token

    uploader = TelemetryUploader(
        backend_url="http://localhost:8000",
        device_id_getter=device_id_getter,
        device_token_getter=device_token_getter,
        interval_s=60
    )

    with patch('src.telemetry_uploader.requests.post') as mock_post:
        uploader._collect_and_upload()

        assert not mock_post.called


def test_does_not_post_when_disabled_env(mock_psutil):
    """
    Test that no POST request is made if BYEBUT_TELEMETRY_UPLOAD_ENABLED is '0'.
    """
    uploader = _create_uploader()

    with patch.dict(os.environ, {'BYEBUT_TELEMETRY_UPLOAD_ENABLED': '0'}):
        with patch('src.telemetry_uploader.requests.post') as mock_post:
            uploader._collect_and_upload()

            assert not mock_post.called


def test_handles_request_exception(mock_psutil):
    """
    Test that the uploader does not crash if requests.post raises a RequestException.
    """
    uploader = _create_uploader()

    with patch('src.telemetry_uploader.requests.post') as mock_post:
        import requests as _requests
        mock_post.side_effect = _requests.exceptions.RequestException("Network Error")

        # Should not raise
        uploader._collect_and_upload()

        assert mock_post.called


def test_handles_http_500(mock_psutil):
    """
    Test that the uploader handles HTTP 500 errors gracefully without crashing.
    """
    uploader = _create_uploader()

    with patch('src.telemetry_uploader.requests.post') as mock_post:
        mock_response = MagicMock()
        mock_response.status_code = 500
        mock_response.raise_for_status.side_effect = Exception("HTTP 500")
        mock_post.return_value = mock_response

        # Should not raise
        uploader._collect_and_upload()

        assert mock_post.called


def test_respects_max_samples_truncation(mock_psutil):
    """
    Test that if more than 100 samples are generated (hypothetically),
    the list is truncated to 100.
    """
    uploader = _create_uploader()

    # Mock the internal method that generates samples to return > 100 items
    # We need to patch the method that builds the samples list
    with patch.object(uploader, '_collect_metrics', wraps=uploader._collect_metrics) as mock_collect:
        # Generate 150 dummy TelemetrySample objects (> MAX_SAMPLES_PER_REQUEST)
        dummy_samples = [
            TelemetrySample(ts=time.time(), metric=f"metric_{i}", value=1.0, unit="test")
            for i in range(150)
        ]
        mock_collect.return_value = dummy_samples

        with patch('src.telemetry_uploader.requests.post') as mock_post:
            mock_response = MagicMock()
            mock_response.status_code = 200
            mock_post.return_value = mock_response

            uploader._collect_and_upload()

            assert mock_post.called
            args, kwargs = mock_post.call_args
            payload = kwargs['json']
            samples = payload['samples']

            assert len(samples) == 100
            # Ensure the first 100 are the ones sent
            assert samples[0]['metric'] == "metric_0"
            assert samples[99]['metric'] == "metric_99"
            assert "metric_100" not in [s['metric'] for s in samples]