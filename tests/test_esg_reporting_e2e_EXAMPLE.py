"""
ESG Reporting Engine End-to-End Tests (Example)
================================================

This file demonstrates the E2E test structure for HTTP endpoints.
Replace _EXAMPLE suffix and implement with actual server endpoints.

Prerequisites:
- Express backend running on http://localhost:3102
- Rust Sidecar running on http://localhost:8080

Usage:
    pytest tests/test_esg_reporting_e2e.py -v
    pytest tests/test_esg_reporting_e2e.py -v -k "latency"
"""

import pytest
import httpx
import json
import time
import re
from datetime import datetime, timedelta
from typing import List, Dict, Any

# Configuration
BASE_URL = "http://localhost:3102"
LATENCY_THRESHOLD_MS = 500
MERKLE_ROOT_LENGTH = 64

# ============================================================================
# Fixtures
# ============================================================================

@pytest.fixture(scope="session")
def http_client():
    """Create httpx client for the test session."""
    with httpx.Client(base_url=BASE_URL, timeout=30.0) as client:
        yield client


@pytest.fixture
def valid_batch():
    """Generate a valid batch of screen time events."""
    return {
        "org_id": "e2e-test-org",
        "events": [
            {
                "user_id": "u1",
                "device_type": "smartphone",
                "screen_time_reduced_minutes": 60,
                "timestamp": datetime.now().isoformat(),
            },
            {
                "user_id": "u2",
                "device_type": "tablet",
                "screen_time_reduced_minutes": 45,
                "timestamp": datetime.now().isoformat(),
            },
            {
                "user_id": "u3",
                "device_type": "smart_tv",
                "screen_time_reduced_minutes": 120,
                "timestamp": datetime.now().isoformat(),
            },
        ],
    }


@pytest.fixture
def large_batch():
    """Generate a large batch (1000 events) for performance testing."""
    events = []
    for i in range(1000):
        events.append({
            "user_id": f"user_{i}",
            "device_type": ["smartphone", "tablet", "smart_tv"][i % 3],
            "screen_time_reduced_minutes": 30 + (i % 90),
            "timestamp": datetime.now().isoformat(),
        })
    return {
        "org_id": "e2e-test-org-large",
        "events": events,
    }


# ============================================================================
# Helper Functions
# ============================================================================

def is_valid_sha256(hash_str: str) -> bool:
    """Validate SHA-256 hash format (64 hex characters)."""
    if not isinstance(hash_str, str):
        return False
    if len(hash_str) != 64:
        return False
    return all(c in "0123456789abcdef" for c in hash_str)


def validate_consolidated_esg_response(data: Dict[str, Any]) -> bool:
    """Validate that response contains required ESG fields."""
    required_fields = [
        "esg_score",
        "esg_rating",
        "merkle_root",
        "period_label",
        "events_verified",
    ]
    return all(field in data for field in required_fields)


def measure_latency(func, *args, **kwargs) -> tuple[Any, float]:
    """Measure latency of a function call in milliseconds."""
    start = time.time()
    result = func(*args, **kwargs)
    elapsed_ms = (time.time() - start) * 1000
    return result, elapsed_ms


# ============================================================================
# Phase 8.2: Test POST /api/v1/esg/report with Valid Events
# ============================================================================

def test_post_esg_report_with_valid_events(http_client, valid_batch):
    """
    Test: POST /api/v1/esg/report with valid batch
    Expected: 200 response with valid ConsolidatedEsgReport JSON
    """
    response, latency = measure_latency(
        http_client.post,
        "/api/v1/esg/report",
        json=valid_batch,
    )
    
    assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
    
    data = response.json()
    
    # Validate response structure
    assert validate_consolidated_esg_response(data), "Missing required ESG fields in response"
    
    # Validate ESG score range
    assert 0 <= data["esg_score"] <= 100, f"ESG score out of range: {data['esg_score']}"
    
    # Validate merkle root
    assert is_valid_sha256(data.get("merkle_root")), "Invalid merkle root format"
    
    # Log latency
    print(f"POST /esg/report latency: {latency:.2f}ms")
    assert latency < LATENCY_THRESHOLD_MS, f"Latency {latency:.2f}ms exceeds {LATENCY_THRESHOLD_MS}ms"


# ============================================================================
# Phase 8.3: Test GET /api/v1/esg/demo — Event Count Verification
# ============================================================================

def test_get_esg_demo_returns_correct_count(http_client):
    """
    Test: GET /api/v1/esg/demo?users=10&days=5
    Expected: 200 response with 50 events (10 users × 5 days)
    """
    response, latency = measure_latency(
        http_client.get,
        "/api/v1/esg/demo",
        params={"users": 10, "days": 5},
    )
    
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    
    data = response.json()
    
    # Validate event count
    events = data.get("events", [])
    expected_count = 10 * 5  # users × days
    
    assert len(events) == expected_count, \
        f"Expected {expected_count} events, got {len(events)}"
    
    # Validate event structure
    for event in events:
        assert "user_id" in event, "Missing user_id in event"
        assert "device_type" in event, "Missing device_type in event"
        assert "timestamp" in event, "Missing timestamp in event"
    
    print(f"GET /esg/demo latency: {latency:.2f}ms")
    assert latency < LATENCY_THRESHOLD_MS


# ============================================================================
# Phase 8.4: Test Response Latency <500ms for HTTP Requests
# ============================================================================

def test_esg_report_endpoint_http_latency_under_500ms(http_client, large_batch):
    """
    Test: POST /api/v1/esg/report with 1000 events
    Expected: Response latency < 500ms
    """
    response, latency = measure_latency(
        http_client.post,
        "/api/v1/esg/report",
        json=large_batch,
    )
    
    assert response.status_code == 200, f"Request failed: {response.status_code}"
    
    print(f"Large batch (1000 events) latency: {latency:.2f}ms")
    
    assert latency < LATENCY_THRESHOLD_MS, \
        f"Latency {latency:.2f}ms exceeds {LATENCY_THRESHOLD_MS}ms threshold"


# ============================================================================
# Phase 8.5: Test Merkle Root is Valid SHA-256 Hash
# ============================================================================

def test_esg_report_merkle_root_is_valid_sha256(http_client, valid_batch):
    """
    Test: Merkle root in response is valid SHA-256 hash
    Expected: 64 hexadecimal characters
    """
    response = http_client.post("/api/v1/esg/report", json=valid_batch)
    
    assert response.status_code == 200
    
    data = response.json()
    merkle_root = data.get("merkle_root")
    
    assert merkle_root is not None, "merkle_root is missing"
    assert isinstance(merkle_root, str), "merkle_root is not a string"
    assert len(merkle_root) == 64, f"merkle_root length {len(merkle_root)} != 64"
    assert all(c in "0123456789abcdef" for c in merkle_root), \
        f"merkle_root contains non-hex characters: {merkle_root}"


# ============================================================================
# Phase 8: Additional E2E Tests
# ============================================================================

def test_esg_report_response_contains_all_frameworks(http_client, valid_batch):
    """
    Test: Consolidated report includes all ESG frameworks
    Expected: gri_305, sasb, tcfd fields present
    """
    response = http_client.post("/api/v1/esg/report", json=valid_batch)
    
    assert response.status_code == 200
    
    data = response.json()
    
    # Validate frameworks
    assert "gri_305" in data or data.get("gri_305") is not None, "GRI 305 missing"
    assert "sasb" in data or data.get("sasb") is not None, "SASB missing"
    assert "tcfd" in data or data.get("tcfd") is not None, "TCFD missing"


def test_get_esg_demo_with_large_user_count(http_client):
    """
    Test: GET /api/v1/esg/demo with large user count (100 users, 30 days)
    Expected: 3000 events generated, <500ms latency
    """
    response, latency = measure_latency(
        http_client.get,
        "/api/v1/esg/demo",
        params={"users": 100, "days": 30},
    )
    
    assert response.status_code == 200
    
    data = response.json()
    events = data.get("events", [])
    
    assert len(events) == 3000, f"Expected 3000 events, got {len(events)}"
    assert latency < LATENCY_THRESHOLD_MS, f"Latency {latency:.2f}ms exceeds threshold"


def test_post_esg_report_with_empty_events(http_client):
    """
    Test: POST /api/v1/esg/report with empty events list
    Expected: 200 response with zero CO2 and valid merkle root
    """
    payload = {
        "org_id": "e2e-test-empty",
        "events": [],
    }
    
    response = http_client.post("/api/v1/esg/report", json=payload)
    
    assert response.status_code == 200
    
    data = response.json()
    
    # Validate empty batch handling
    assert data.get("events_verified", 0) == 0, "events_verified should be 0"
    assert data.get("total_co2_saved_tonnes", 0) == 0.0, "CO2 should be 0"
    assert is_valid_sha256(data.get("merkle_root")), "merkle_root should still be valid"


def test_post_esg_report_idempotency(http_client, valid_batch):
    """
    Test: POST /api/v1/esg/report is idempotent
    Expected: Two requests with same payload produce identical merkle_root
    """
    response1 = http_client.post("/api/v1/esg/report", json=valid_batch)
    response2 = http_client.post("/api/v1/esg/report", json=valid_batch)
    
    assert response1.status_code == 200
    assert response2.status_code == 200
    
    data1 = response1.json()
    data2 = response2.json()
    
    # Merkle roots should be identical (deterministic)
    assert data1["merkle_root"] == data2["merkle_root"], \
        "Merkle roots differ for identical input (not deterministic)"


# ============================================================================
# Running Tests
# ============================================================================

if __name__ == "__main__":
    """
    Run tests with: pytest tests/test_esg_reporting_e2e.py -v
    
    Prerequisites:
    1. Start Express backend: npm run dev (in landing-next directory)
    2. Start Rust Sidecar: cargo run (in rust-sidecar directory)
    3. Ensure servers are listening on expected ports
    """
    pytest.main([__file__, "-v", "--tb=short"])
