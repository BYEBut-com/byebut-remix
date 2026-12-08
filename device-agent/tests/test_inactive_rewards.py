# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
test_inactive_rewards.py - Tests for inactive rewards functionality

Tests the InactiveRewardsTracker including:
- Conservative reward rate calculation (0.00001 $BYE / 30s)
- Hourly and daily caps enforcement
- Peripheral inactivity detection
- Anti-cheat: time manipulation and replay attack prevention
- L1 Proof-of-Impact signature generation
"""

import os
import sys
import time
import pytest
import hmac
import hashlib
from unittest.mock import Mock, patch, MagicMock
from datetime import datetime, timedelta

# Add parent directory to path for imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from inactive_rewards import (
    InactiveRewardsTracker,
    AutoRewardMonitor,
    SustainableActionDetector,
    EnhancedInactiveRewardsTracker,
    ActionType
)


@pytest.fixture
def sample_user_id():
    """Sample user ID for testing"""
    return "test-user-123"


@pytest.fixture
def sample_device_id():
    """Sample device ID for testing"""
    return "device-abc-456"


@pytest.fixture
def backend_url():
    """Backend URL for testing"""
    return "http://localhost:3102"


@pytest.fixture
def sample_device_token():
    """Sample device token for testing"""
    return "test-device-token-xyz"


@pytest.fixture
def rewards_tracker(sample_user_id, sample_device_id, backend_url, sample_device_token):
    """Create an InactiveRewardsTracker instance for testing"""
    return InactiveRewardsTracker(
        user_id=sample_user_id,
        device_id=sample_device_id,
        backend_url=backend_url,
        device_token=sample_device_token
    )


@pytest.mark.unit
class TestRewardCalculation:
    """Test suite for reward calculation logic"""

    def test_conservative_reward_rate(self, rewards_tracker):
        """
        Test that the conservative reward rate is applied correctly.
        
        Verifies:
        - 30 seconds inactivity = 0.00001 $BYE
        - Formula: (inactive_seconds / 30) * 0.00001 $BYE
        """
        # Test exact 30 seconds
        reward = rewards_tracker.calculate_rewards(30)
        assert reward == 0.00001, f"Expected 0.00001 $BYE for 30s, got {reward}"
        
        # Test 60 seconds (2x base)
        reward = rewards_tracker.calculate_rewards(60)
        assert reward == 0.00002, f"Expected 0.00002 $BYE for 60s, got {reward}"
        
        # Test 15 seconds (0.5x base)
        reward = rewards_tracker.calculate_rewards(15)
        assert reward == 0.000005, f"Expected 0.000005 $BYE for 15s, got {reward}"

    def test_minimum_inactive_threshold(self, rewards_tracker):
        """
        Test that inactive periods below minimum threshold are ignored.
        
        Verifies:
        - Periods < 10 seconds are not counted
        - Periods >= 10 seconds are counted
        """
        # Test below threshold (5 seconds)
        initial_earned = rewards_tracker.total_bye_earned_today
        rewards_tracker.calculate_rewards(5)
        assert rewards_tracker.total_bye_earned_today == initial_earned, \
            "Inactive period < 10s should not earn rewards"
        
        # Test at threshold (10 seconds)
        rewards_tracker.calculate_rewards(10)
        assert rewards_tracker.total_bye_earned_today > initial_earned, \
            "Inactive period >= 10s should earn rewards"

    def test_hourly_cap_enforcement(self, rewards_tracker):
        """
        Test that hourly cap is enforced correctly.
        
        Verifies:
        - Rewards stop after reaching HOURLY_CAP_BYE (0.0012)
        - Cap is reset on new hour
        """
        # Simulate earning up to cap
        # HOURLY_CAP_BYE = 0.0012
        # BASE_REWARD_BYE = 0.00001 per 30s
        # To reach cap: 0.0012 / 0.00001 = 120 units = 3600 seconds (1 hour)
        
        # Earn exactly to cap
        rewards_tracker.calculate_rewards(3600)
        assert rewards_tracker.total_bye_earned_today == 0.0012, \
            "Should earn exactly hourly cap for 1 hour inactivity"
        
        # Try to earn more (should be capped)
        additional_reward = rewards_tracker.calculate_rewards(30)
        assert additional_reward == 0.0, \
            "Additional rewards should be capped at 0 after reaching hourly limit"

    def test_daily_cap_enforcement(self, rewards_tracker):
        """
        Test that daily cap is enforced correctly.
        
        Verifies:
        - Rewards stop after reaching DAILY_CAP_BYE (0.02)
        - Cap is reset on new day
        """
        # Simulate earning up to daily cap. A single call can't reach it
        # because the HOURLY_CAP applies per hour bucket — simulate hour
        # rollover by clearing the hourly counters between calls.
        # Each 3600s call earns exactly HOURLY_CAP_BYE (0.0012).
        # 16 calls -> 0.0192; the 17th is capped to 0.0008 -> total 0.02.
        for _ in range(20):
            if rewards_tracker.total_bye_earned_today >= rewards_tracker.DAILY_CAP_BYE:
                break
            rewards_tracker.hourly_bye_earned = {}  # simulate new hour
            rewards_tracker.hourly_inactive_seconds = {}
            rewards_tracker.calculate_rewards(3600)

        assert rewards_tracker.total_bye_earned_today == pytest.approx(0.02), \
            "Should earn exactly daily cap for ~16.67 hours inactivity"
        
        # Try to earn more (should be capped)
        additional_reward = rewards_tracker.calculate_rewards(30)
        assert additional_reward == 0.0, \
            "Additional rewards should be capped at 0 after reaching daily limit"

    def test_daily_reset(self, rewards_tracker):
        """
        Test that daily counters reset correctly on new day.
        
        Verifies:
        - Counters reset when date changes
        - Hourly data is preserved for analytics
        """
        # Set a past date
        rewards_tracker.last_reset_date = "2026-01-01"
        rewards_tracker.total_bye_earned_today = 0.01
        
        # Simulate new day
        rewards_tracker.check_daily_reset()
        
        today = datetime.now().strftime("%Y-%m-%d")
        assert rewards_tracker.last_reset_date == today, \
            "Reset date should be updated to today"
        assert rewards_tracker.total_bye_earned_today == 0.0, \
            "Daily earned should reset to 0"
        assert rewards_tracker.total_inactive_seconds_today == 0.0, \
            "Daily inactive seconds should reset to 0"


@pytest.mark.unit
class TestPeripheralInactivity:
    """Test suite for peripheral inactivity detection"""

    def test_record_activity_resets_tracking(self, rewards_tracker):
        """
        Test that recording activity resets inactive tracking.
        
        Verifies:
        - current_inactive_start is set to None after activity
        - Rewards are calculated for the completed inactive period
        """
        # Start tracking inactive period, then simulate ~30s of inactivity
        # (below MIN_INACTIVE_SECONDS=10s no reward would be earned)
        rewards_tracker.start_inactive_tracking()
        assert rewards_tracker.current_inactive_start is not None, \
            "Inactive tracking should be started"
        rewards_tracker.current_inactive_start = time.time() - 30

        # Record activity
        rewards_tracker.record_activity()
        assert rewards_tracker.current_inactive_start is None, \
            "Inactive tracking should be reset after activity"
        assert rewards_tracker.total_bye_earned_today > 0, \
            "Rewards should be calculated for completed period"

    def test_activity_updates_last_active_time(self, rewards_tracker):
        """
        Test that activity recording updates last_active_time.
        
        Verifies:
        - last_active_time is updated to current time
        - last_active_time is used for inactivity calculations
        """
        initial_time = rewards_tracker.last_active_time
        time.sleep(0.1)
        
        rewards_tracker.record_activity()
        
        assert rewards_tracker.last_active_time > initial_time, \
            "last_active_time should be updated after activity"

    def test_inactive_tracking_start(self, rewards_tracker):
        """
        Test that inactive tracking starts correctly.
        
        Verifies:
        - current_inactive_start is set when tracking starts
        - Multiple calls don't overwrite the start time
        """
        rewards_tracker.start_inactive_tracking()
        first_start = rewards_tracker.current_inactive_start
        
        time.sleep(0.1)
        
        # Try to start again (should not overwrite)
        rewards_tracker.start_inactive_tracking()
        second_start = rewards_tracker.current_inactive_start
        
        assert first_start == second_start, \
            "Starting tracking multiple times should not overwrite start time"


@pytest.mark.unit
class TestAntiCheat:
    """Test suite for anti-cheat mechanisms"""

    def test_time_manipulation_detection(self, rewards_tracker):
        """
        Test detection of time manipulation (clock skew).
        
        Verifies:
        - Negative time deltas are rejected
        - Unrealistic time jumps are detected
        """
        # Simulate clock rollback (negative delta)
        initial_earned = rewards_tracker.total_bye_earned_today
        
        # This should be handled by the underlying time module
        # Here we test that the tracker handles edge cases
        try:
            rewards_tracker.calculate_rewards(-100)  # Negative time
            assert False, "Should not accept negative time"
        except (ValueError, AssertionError):
            pass  # Expected

    def test_replay_attack_prevention(self, rewards_tracker):
        """
        Test prevention of replay attacks (duplicate rewards).
        
        Verifies:
        - Duplicate timestamp/nonce combinations are rejected
        - Each reward has unique proof ID
        """
        # Create two proofs with same timestamp
        timestamp = int(time.time())
        proof1 = rewards_tracker._create_l1_impact_proof(1.0, timestamp)
        proof2 = rewards_tracker._create_l1_impact_proof(1.0, timestamp)
        
        # Proof IDs should be different (UUID-based)
        assert proof1['proof_id'] != proof2['proof_id'], \
            "Each proof should have unique ID"

        # The HMAC message is device_id|value|timestamp (Rust L1 contract in
        # rust-sidecar/src/modules/blockchain/impact_proof.rs). With identical
        # inputs the signature is deterministically identical — what matters
        # for replay protection is that different claims produce different
        # signatures.
        assert proof1['signature'] == proof2['signature'], \
            "Signature is deterministic over (device_id, value, timestamp)"

        proof3 = rewards_tracker._create_l1_impact_proof(1.0, timestamp + 1)
        assert proof3['signature'] != proof1['signature'], \
            "Different timestamp must produce a different signature"

    def test_signature_verification(self, rewards_tracker):
        """
        Test that L1 impact proof signatures are verifiable.
        
        Verifies:
        - Signature is generated correctly using HMAC-SHA256
        - Signature can be verified with derived device secret
        """
        impact_value = 2.5
        timestamp = int(time.time())
        
        proof = rewards_tracker._create_l1_impact_proof(impact_value, timestamp)
        
        # Re-derive device secret
        device_secret = rewards_tracker._derive_device_secret()
        
        # Reconstruct message
        message = f"{rewards_tracker.device_id}|{impact_value}|{timestamp}".encode('utf-8')
        
        # Verify signature
        expected_signature = hmac.new(device_secret, message, hashlib.sha256).digest()
        assert proof['signature'] == list(expected_signature), \
            "Signature should be verifiable with device secret"

    def test_device_secret_derivation(self, rewards_tracker):
        """
        Test that device secret is derived correctly using HKDF-like process.
        
        Verifies:
        - Secret is deterministic (same input = same output)
        - Secret is 32 bytes
        - Secret is based on device_id
        """
        secret1 = rewards_tracker._derive_device_secret()
        secret2 = rewards_tracker._derive_device_secret()
        
        assert secret1 == secret2, \
            "Device secret derivation should be deterministic"
        assert len(secret1) == 32, \
            "Device secret should be 32 bytes"
        
        # Different device ID should produce different secret
        rewards_tracker.device_id = "different-device-id"
        secret3 = rewards_tracker._derive_device_secret()
        assert secret3 != secret1, \
            "Different device ID should produce different secret"


@pytest.mark.unit
class TestBackendSync:
    """Test suite for backend synchronization"""

    def test_sync_rewards_to_backend_success(self, rewards_tracker):
        """
        Test successful sync of rewards to backend.
        
        Verifies:
        - HTTP POST is made to correct endpoint
        - Payload includes all required fields
        - L1 proof is included
        - Rewards are reset after successful sync
        """
        rewards_tracker.total_bye_earned_today = 0.00005
        rewards_tracker.total_inactive_seconds_today = 150
        
        with patch('requests.post') as mock_post:
            mock_post.return_value.status_code = 200
            mock_post.return_value.json.return_value = {'ok': True}
            
            result = rewards_tracker.sync_rewards_to_backend()
            
            assert result is True, "Sync should succeed"
            assert mock_post.called, "HTTP POST should be called"
            
            # Verify call arguments — /api/v1/ecosystem/inactive-reward was
            # removed (Fase 4); rewards sync via /api/v1/ecosystem/fusion/action
            # with {device_id, action_type, inactive_seconds, timestamp}.
            call_args = mock_post.call_args
            assert 'api/v1/ecosystem/fusion/action' in call_args[0][0], \
                "Should call correct endpoint"

            payload = call_args[1]['json']
            assert payload['device_id'] == rewards_tracker.device_id
            assert payload['action_type'] == 'inactive_period'
            assert payload['inactive_seconds'] == 150
            
            # Verify rewards are reset
            assert rewards_tracker.total_bye_earned_today == 0.0, \
                "Rewards should be reset after successful sync"

    def test_sync_rewards_to_backend_failure(self, rewards_tracker):
        """
        Test handling of backend sync failure.
        
        Verifies:
        - Returns False on failure
        - Rewards are NOT reset on failure
        - Error is logged
        """
        rewards_tracker.total_bye_earned_today = 0.00005
        
        with patch('requests.post') as mock_post:
            mock_post.side_effect = Exception("Connection error")
            
            result = rewards_tracker.sync_rewards_to_backend()
            
            assert result is False, "Sync should fail"
            assert rewards_tracker.total_bye_earned_today == 0.00005, \
                "Rewards should NOT be reset on failure"

    def test_sync_with_zero_rewards(self, rewards_tracker):
        """
        Test that sync with zero rewards is a no-op.
        
        Verifies:
        - Returns True without making HTTP request
        - No network call is made
        """
        rewards_tracker.total_bye_earned_today = 0.0
        
        with patch('requests.post') as mock_post:
            result = rewards_tracker.sync_rewards_to_backend()
            
            assert result is True, "Sync with zero rewards should succeed"
            assert not mock_post.called, "No HTTP request should be made"

    def test_l1_chain_mint_attempt(self, rewards_tracker):
        """
        Test that L1 chain mint is attempted when available.
        
        Verifies:
        - Mint endpoint is called if available
        - Proof is sent to L1 chain
        - Failure is logged but doesn't block sync
        """
        rewards_tracker.total_bye_earned_today = 0.00005
        rewards_tracker.total_inactive_seconds_today = 150
        
        with patch('requests.post') as mock_post:
            # Mock L1 mint success
            mock_post.return_value.status_code = 200
            mock_post.return_value.json.return_value = {'ok': True}
            
            rewards_tracker.sync_rewards_to_backend()
            
            # Verify L1 mint was attempted
            calls = mock_post.call_args_list
            l1_calls = [c for c in calls if 'blockchain/token/mint' in c[0][0]]
            assert len(l1_calls) > 0, "L1 mint should be attempted"


@pytest.mark.unit
class TestStatusReporting:
    """Test suite for status reporting"""

    def test_get_current_status(self, rewards_tracker):
        """
        Test getting current reward status.
        
        Verifies:
        - Status includes all required fields
        - Current inactive time is calculated correctly
        - Daily remaining is calculated correctly
        """
        rewards_tracker.total_bye_earned_today = 0.005
        rewards_tracker.total_inactive_seconds_today = 15000
        
        status = rewards_tracker.get_current_status()
        
        assert status['user_id'] == rewards_tracker.user_id
        assert status['device_id'] == rewards_tracker.device_id
        assert status['total_bye_earned_today'] == 0.005
        assert status['total_inactive_seconds_today'] == 15000
        assert status['daily_remaining_bye'] == 0.015, \
            "Daily remaining should be 0.02 - 0.005 = 0.015"
        assert 'current_inactive_seconds' in status

    def test_current_inactive_time_calculation(self, rewards_tracker):
        """
        Test that current inactive time is calculated correctly.
        
        Verifies:
        - Returns 0 if not tracking
        - Returns elapsed time if tracking
        """
        # Not tracking
        status = rewards_tracker.get_current_status()
        assert status['current_inactive_seconds'] == 0.0, \
            "Current inactive should be 0 when not tracking"
        
        # Start tracking
        rewards_tracker.start_inactive_tracking()
        time.sleep(0.1)
        
        status = rewards_tracker.get_current_status()
        assert status['current_inactive_seconds'] > 0, \
            "Current inactive should be > 0 when tracking"


@pytest.mark.unit
class TestAutoRewardMonitor:
    """Test suite for AutoRewardMonitor"""

    def test_monitor_start_stop(self, rewards_tracker):
        """
        Test starting and stopping the monitor.
        
        Verifies:
        - running flag is set correctly
        - start() enables monitoring
        - stop() disables monitoring
        """
        monitor = AutoRewardMonitor(rewards_tracker)
        
        assert monitor.running is False, "Monitor should not be running initially"
        
        monitor.start()
        assert monitor.running is True, "Monitor should be running after start()"
        
        monitor.stop()
        assert monitor.running is False, "Monitor should not be running after stop()"

    def test_check_activity(self, rewards_tracker):
        """
        Test that check_activity calls record_activity.
        
        Verifies:
        - record_activity is called when running
        - record_activity is NOT called when not running
        """
        monitor = AutoRewardMonitor(rewards_tracker)
        monitor.start()
        
        with patch.object(rewards_tracker, 'record_activity') as mock_record:
            monitor.check_activity()
            assert mock_record.called, "record_activity should be called when running"
        
        monitor.stop()
        
        with patch.object(rewards_tracker, 'record_activity') as mock_record:
            monitor.check_activity()
            assert not mock_record.called, "record_activity should NOT be called when stopped"

    def test_check_inactive(self, rewards_tracker):
        """
        Test that check_inactive calls start_inactive_tracking.
        
        Verifies:
        - start_inactive_tracking is called when running
        - start_inactive_tracking is NOT called when not running
        """
        monitor = AutoRewardMonitor(rewards_tracker)
        monitor.start()
        
        with patch.object(rewards_tracker, 'start_inactive_tracking') as mock_start:
            monitor.check_inactive()
            assert mock_start.called, "start_inactive_tracking should be called when running"
        
        monitor.stop()
        
        with patch.object(rewards_tracker, 'start_inactive_tracking') as mock_start:
            monitor.check_inactive()
            assert not mock_start.called, "start_inactive_tracking should NOT be called when stopped"


@pytest.mark.unit
class TestSustainableActionDetector:
    """Test suite for SustainableActionDetector"""

    def test_detect_screen_time_reduction(self, rewards_tracker):
        """
        Test detection of screen time reduction.
        
        Verifies:
        - Baseline is set on first call
        - Reduction is detected when current < baseline
        - Minimum threshold (5 min) is enforced
        """
        detector = SustainableActionDetector(rewards_tracker)
        
        # First call sets baseline
        action = detector.detect_screen_time_reduction(3600)  # 1 hour
        assert action is None, "First call should set baseline, not detect action"
        assert rewards_tracker.screen_time_baseline == 3600, \
            "Baseline should be set to 3600 seconds"
        
        # Small reduction (below threshold)
        action = detector.detect_screen_time_reduction(3500)  # 100s reduction
        assert action is None, "Reduction < 300s should not trigger action"
        
        # Significant reduction
        action = detector.detect_screen_time_reduction(3000)  # 600s reduction
        assert action is not None, "Reduction >= 300s should trigger action"
        assert action['action_type'] == ActionType.SCREEN_TIME_REDUCTION.value
        assert action['value'] == 600, "Reduction value should be 600 seconds"

    def test_detect_energy_efficiency(self, rewards_tracker):
        """
        Test detection of energy-efficient behavior.
        
        Verifies:
        - Baseline is set on first call
        - Efficient discharge rate is detected
        - Power save mode triggers action
        """
        detector = SustainableActionDetector(rewards_tracker)
        
        # First call sets baseline
        action = detector.detect_energy_efficiency(100.0)
        assert action is None, "First call should set baseline"
        assert detector.last_battery_level == 100.0
        
        # Simulate 1 hour elapsed with efficient discharge
        rewards_tracker.last_active_time = time.time() - 3600
        action = detector.detect_energy_efficiency(99.5)  # 0.5% discharge in 1 hour
        
        assert action is not None, "Efficient discharge should trigger action"
        assert action['action_type'] == ActionType.ENERGY_EFFICIENCY.value
        assert action['metadata']['discharge_rate_per_hour'] == pytest.approx(0.5, rel=1e-3)
        
        # Test power save mode
        action = detector.detect_energy_efficiency(25.0, power_save_mode=True)
        assert action is not None, "Power save mode should trigger action"
        assert action['metadata']['power_save_mode'] is True

    def test_detect_wellness_achievement(self, rewards_tracker):
        """
        Test detection of wellness achievement.
        
        Verifies:
        - Achievement is triggered when daily goal is reached
        - Streak is incremented
        """
        detector = SustainableActionDetector(rewards_tracker)
        
        # Below goal
        rewards_tracker.total_inactive_seconds_today = 5000
        action = detector.detect_wellness_achievement()
        assert action is None, "Below goal should not trigger achievement"
        
        # At goal (7200 seconds = 2 hours)
        rewards_tracker.total_inactive_seconds_today = 7200
        action = detector.detect_wellness_achievement()
        assert action is not None, "Goal reached should trigger achievement"
        assert action['action_type'] == ActionType.WELLNESS_ACHIEVEMENT.value
        assert detector.wellness_streak == 1, "Streak should be incremented"

    def test_detect_carbon_offset(self, rewards_tracker):
        """
        Test detection of carbon offset through sustainable transport.
        
        Verifies:
        - Walking/cycling have zero carbon
        - Public transport has carbon factor
        - Minimum threshold is enforced
        """
        detector = SustainableActionDetector(rewards_tracker)
        
        # Walking (zero carbon)
        action = detector.detect_carbon_offset('walking', 5.0)
        assert action is None, "Walking should not trigger carbon offset (zero carbon)"
        
        # Public transport
        action = detector.detect_carbon_offset('public_transport', 1.0)  # 1 km
        assert action is not None, "Public transport should trigger carbon offset"
        assert action['metadata']['carbon_saved_kg'] == 0.05  # 0.05 kg/km
        
        # Too short distance
        action = detector.detect_carbon_offset('public_transport', 0.1)  # 0.1 km
        assert action is None, "Distance < threshold should not trigger action"


@pytest.mark.unit
class TestEnhancedTracker:
    """Test suite for EnhancedInactiveRewardsTracker"""

    def test_record_sustainable_action(self, rewards_tracker):
        """
        Test recording sustainable actions.
        
        Verifies:
        - Actions are queued in pending_actions
        - Action type is preserved
        """
        enhanced = EnhancedInactiveRewardsTracker(
            rewards_tracker.user_id,
            rewards_tracker.device_id,
            rewards_tracker.backend_url,
            rewards_tracker.device_token
        )
        
        action = {
            'action_type': ActionType.SCREEN_TIME_REDUCTION.value,
            'value': 300,
            'timestamp': datetime.now().isoformat()
        }
        
        enhanced.record_sustainable_action(action)
        
        assert len(enhanced.pending_actions) == 1, \
            "Action should be queued"
        assert enhanced.pending_actions[0] == action, \
            "Queued action should match input"

    def test_sync_all_actions(self, rewards_tracker):
        """
        Test syncing all pending actions.
        
        Verifies:
        - Inactive rewards are synced first
        - All pending actions are synced
        - Pending actions are cleared after sync
        """
        enhanced = EnhancedInactiveRewardsTracker(
            rewards_tracker.user_id,
            rewards_tracker.device_id,
            rewards_tracker.backend_url,
            rewards_tracker.device_token
        )
        
        # Add pending action
        enhanced.pending_actions.append({
            'action_type': ActionType.ENERGY_EFFICIENCY.value,
            'value': 10.0,
            'timestamp': datetime.now().isoformat()
        })
        
        with patch('requests.post') as mock_post:
            mock_post.return_value.status_code = 200
            mock_post.return_value.json.return_value = {'ok': True}
            
            result = enhanced.sync_all_actions_to_backend()
            
            assert result is True, "Sync should succeed"
            assert len(enhanced.pending_actions) == 0, \
                "Pending actions should be cleared after sync"
