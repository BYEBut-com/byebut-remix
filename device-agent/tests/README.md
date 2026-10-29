# ByeBut Device Agent - Test Suite

## Setup

Install development dependencies:

```bash
cd device-agent
pip install -r requirements.txt
pip install -r requirements-dev.txt
```

## Running Tests

### Run all tests

```bash
pytest
```

### Run with coverage report

```bash
pytest --cov=. --cov-report=html
```

### Run specific test file

```bash
pytest tests/test_registration.py
```

### Run specific test

```bash
pytest tests/test_registration.py::test_register_device_success
```

### Run only unit tests (fast, no backend required)

```bash
pytest -m unit
```

### Run only integration tests (requires backend)

```bash
pytest -m integration
```

### Run with verbose output

```bash
pytest -v
```

### Run in parallel (faster)

```bash
pytest -n auto
```

## Test Organization

- `test_sanity.py` - Infrastructure sanity checks (14 tests)
- `test_registration.py` - Device registration tests (13 tests) ✅ T2
- `test_heartbeat.py` - Heartbeat and signature validation (8 tests) ✅ T3
- `test_enforcement.py` - Windows enforcement (firewall, blocking) ⏳ T4
- `test_screen_time.py` - Screen time tracking ⏳ T5

## Test Markers

Tests can be marked with decorators:

- `@pytest.mark.unit` - Unit test (mocked dependencies)
- `@pytest.mark.integration` - Integration test (requires backend)
- `@pytest.mark.windows` - Windows-specific test
- `@pytest.mark.slow` - Test takes >1 second
- `@pytest.mark.network` - Test requires network access

Example:

```python
@pytest.mark.unit
def test_something():
    assert True
```

## Fixtures

Available fixtures (defined in `conftest.py`):

### Test Data

- `sample_device_id` - Consistent device ID
- `sample_parent_user_id` - Consistent parent UUID
- `sample_parent_user_token` - Non-functional bearer fixture for mocked registration tests
- `sample_device_token` - Sample JWT token
- `mock_ed25519_keys` - Pre-generated keypair

### File System

- `mock_state_file` - Temporary empty state file
- `mock_state_file_with_data` - State file with test data

### HTTP Mocking

- `mock_backend` - Responses mock for HTTP
- `mock_backend_register_success` - Pre-configured registration mock
- `mock_backend_heartbeat_success` - Pre-configured heartbeat mock

`main.py` uses the canonical two-step registration contract: the parent user JWT
authorizes `POST /api/v1/devices/register`, then the same JWT authorizes
`POST /api/auth/device-token`. The registration response contains the device
under `device`; token issuance returns `device_token`. Heartbeats remain on the
legacy agent endpoint and are tested separately. The user-token fixture is
non-functional and must only be used with mocked requests.

### System Mocking

- `mock_windows_api` - Mock subprocess/Windows APIs
- `mock_psutil` - Mock system resource monitoring

### Environment

- `clean_environment` - Remove all BYEBUT_* env vars
- `mock_env_vars` - Set common test env vars

## Coverage

After running tests with coverage:

```bash
pytest --cov=. --cov-report=html
```

Open `htmlcov/index.html` in browser to view detailed coverage report.

Target coverage: **>70% overall**, **>80% per module**

## CI/CD Integration

Tests should run on every commit via GitHub Actions:

```yaml
- name: Run tests
  run: |
    cd device-agent
    pip install -r requirements.txt -r requirements-dev.txt
    pytest --cov=. --cov-report=xml
```

## Writing New Tests

1. Create test file: `tests/test_<module>.py`
2. Import fixtures: `from conftest import *`
3. Write test functions: `def test_<behavior>():`
4. Use fixtures as function parameters
5. Run and verify: `pytest tests/test_<module>.py`

Example:

```python
import pytest

@pytest.mark.unit
def test_device_registration(
    mock_backend_register_success, sample_device_id, sample_parent_user_token
):
    # Test implementation
    assert sample_device_id is not None
    assert sample_parent_user_token  # fixture only; HTTP calls are mocked
```

## Troubleshooting

### "ModuleNotFoundError: No module named 'pytest'"

```bash
pip install -r requirements-dev.txt
```

### "Permission denied" on Windows enforcement tests

- These tests mock Windows APIs and don't require admin privileges
- If you see this error, check that `mock_windows_api` fixture is being used

### Tests hang or timeout

- Check `pytest.ini` timeout setting (default: 10 seconds)
- Use `@pytest.mark.slow` for tests that legitimately take longer

### Coverage not including files

- Check `.coveragerc` omit patterns
- Ensure files are in the source directory (not excluded)

## Sprint 1 Goals

- **T1**: ✅ Setup pytest infrastructure (this)
- **T2**: ✅ 13 tests for registration — COMPLETADO
- **T3**: ✅ 8 tests for heartbeat — COMPLETADO
- **T4**: ⏳ 4+ tests for enforcement — PRÓXIMO
- **T5**: ⏳ 3+ tests for screen time
- **Current**: 35 tests total, 30.12% coverage on main.py
