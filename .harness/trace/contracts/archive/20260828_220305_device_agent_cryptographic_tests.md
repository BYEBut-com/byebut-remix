# Contract: Device Agent Cryptographic Invariants Testing

**Status**: ACTIVE  
**Created**: 2026-08-28  
**Deadline**: 2026-08-31 (Demo)  
**Scope**: `device-agent/main.py` + test suite

---

## 🎯 Objective

Write 3 CRITICAL tests to validate Ed25519 signing, state file security, and recovery paths in device-agent before production demo (31/08).

**Success Criteria**:

- ✅ All 3 critical tests pass
- ✅ Tests validate real cryptographic operations (not mocks of key generation)
- ✅ State file handling includes security warnings where appropriate
- ✅ Recovery path (already_registered + missing_keys) has explicit test coverage
- ✅ No modifications to production code logic (only additions for warnings/validation)

---

## 📍 Scope: What Touches

### Will Modify:

- `device-agent/tests/test_*.py` — Add 3 new test functions:
  1. `test_ed25519_sign_verify_roundtrip()` — CRITICAL
  2. `test_state_file_plaintext_warning()` — CRITICAL
  3. `test_already_registered_missing_keys_recovery()` — CRITICAL

- `device-agent/main.py` — **MINIMAL changes only**:
  - Line ~296-301 (`save_state`): Add `logger.warning("INSECURE: Saving state in plaintext")` when `self.encrypted_state is None`
  - No logic changes to registration, heartbeat, or key generation

### Will NOT Modify:

- ❌ `server/` backend logic
- ❌ `landing-next/` frontend
- ❌ `rust-sidecar/` experimental code
- ❌ Database schema or migrations
- ❌ Authentication flows
- ❌ Device registration API endpoint

---

## 🔍 Invariants Being Tested

### CRITICAL

#### 1. Ed25519 Sign/Verify Roundtrip (Lines 304-321)

**Current State**: Tests verify keys are 64 chars, but never actually sign/verify a message.  
**Risk**: PyNaCl misconfiguration could pass tests but fail in production heartbeats.

**Test Must**:

- Generate a real Ed25519 keypair
- Sign a test message with private key
- Verify signature with public key (should succeed)
- Verify tampering is detected (verify wrong message should fail)
- Use hex-encoded keys as they're stored in state

#### 2. State File Plaintext Warning (Lines 296-301)

**Current State**: On non-Windows or when `DPAPI_ENCRYPTION_AVAILABLE=False`, keys saved to JSON plaintext without warning.  
**Risk**: Prod deployments on Linux with encryption disabled could leak private keys to disk without alerting ops.

**Test Must**:

- Mock `self.encrypted_state = None` (plaintext mode)
- Call `save_state()`
- Assert that a `logger.warning()` was called with "INSECURE: Saving state in plaintext"
- Verify state file was still written (not blocked)

#### 3. Already Registered + Missing Keys Recovery (Lines 328-340)

**Current State**: If `device_id` exists but `private_key_hex is None`, code regenerates keys and re-registers. No test covers this path.  
**Risk**: Silent key regeneration could cause device_id mismatch if not tested.

**Test Must**:

- Set `agent.device_id = "existing-device"` and `agent.device_token = "token123"`
- Set `agent.private_key_hex = None` and `agent.public_key_hex = None` (simulate corrupted state)
- Call `register_device()`
- Assert that:
  - `generate_ed25519_keypair()` was called
  - Old `device_id` was cleared (set to None)
  - Method returns `True` (registration proceeds)

---

## 🚫 Constraints

1. **No mocking of `generate_ed25519_keypair()`** — Tests must use real PyNaCl signing/verification
2. **No changes to registration API calls** — Keep the mock backend responses as-is
3. **Preserve existing test structure** — Add to `test_*.py`, don't refactor existing tests
4. **State file warnings are logged, not raised** — `logger.warning()` only, not exceptions
5. **Recovery path must not break existing "already_registered" behavior** — If device already has keys, should return `True` immediately (existing behavior)

---

## ✅ Definition of Done

- [ ] Three new test functions written and passing
- [ ] `logger.warning("INSECURE: Saving state in plaintext")` added to `save_state()` where `self.encrypted_state is None`
- [ ] All tests use real Ed25519 operations (PyNaCl, not mocks)
- [ ] Existing tests still pass
- [ ] Device-agent main.py logic unchanged (only warnings added)
- [ ] Tests runnable via `pytest device-agent/tests/`
- [ ] Commit message: "test: Add 3 CRITICAL invariant tests (Ed25519, state security, recovery path)"

---

## 👥 Review Gate

**This contract is self-contained**: Agent writes tests + minimal warning logs. No external review required before merging to main, but notify team for awareness.

**Verify before demo**:

```bash
cd device-agent
pytest tests/test_*.py -v
```

---

## References

- `device-agent/main.py` lines 249-340 (target lines for testing)
- `device-agent/tests/` (existing test suite)
- `T2_INVARIANTES_FALTANTES.md` (full analysis document)
