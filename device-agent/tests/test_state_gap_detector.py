#!/usr/bin/env python3
"""
Tests for State Gap Detector - Layer 1 (Brain) of 5-Layer Architecture

Tests verify:
- Gap detection based on state changes
- Priority-based action generation
- Hypothesis queue management
- State-driven vs time-driven behavior
"""

import pytest
import time
from state_gap_detector import (
    StateGapDetector,
    StateSnapshot,
    StateGap,
    GapType,
    GapPriority
)


class TestStateGapDetector:
    """Tests for StateGapDetector"""
    
    def test_initialization(self):
        """Test that detector initializes correctly"""
        detector = StateGapDetector()
        
        assert detector.current_state is None
        assert detector.previous_state is None
        assert len(detector.pending_gaps) == 0
        assert len(detector.resolved_gaps) == 0
        assert len(detector.hypothesis_queue) == 0
    
    def test_state_snapshot_creation(self):
        """Test state snapshot creation"""
        snapshot = StateSnapshot(
            timestamp=time.time(),
            heartbeat_success=True,
            heartbeat_failures=0,
            enforcement_status="active",
            network_blocked=False,
            last_rules_check=time.time(),
            last_update_check=time.time(),
            screen_time_tracking=True,
            cpu_usage=50.0,
            memory_usage=60.0
        )
        
        assert snapshot.heartbeat_success is True
        assert snapshot.heartbeat_failures == 0
        assert snapshot.cpu_usage == 50.0
        assert snapshot.memory_usage == 60.0
    
    def test_heartbeat_failure_detection(self):
        """Test detection of heartbeat failures"""
        detector = StateGapDetector()
        
        # Create snapshot with heartbeat failures exceeding threshold
        snapshot = StateSnapshot(
            timestamp=time.time(),
            heartbeat_success=False,
            heartbeat_failures=5,  # Exceeds threshold of 3
            enforcement_status="active",
            network_blocked=False,
            last_rules_check=time.time(),
            last_update_check=time.time(),
            screen_time_tracking=True
        )
        
        detector.update_state(snapshot)
        
        # Should detect critical gap
        assert len(detector.pending_gaps) > 0
        assert any(g.gap_type == GapType.FAILURE_DETECTED for g in detector.pending_gaps)
        assert any(g.priority == GapPriority.CRITICAL for g in detector.pending_gaps)
    
    def test_cpu_anomaly_detection(self):
        """Test detection of CPU anomalies"""
        detector = StateGapDetector()
        
        # Create snapshot with high CPU usage
        snapshot = StateSnapshot(
            timestamp=time.time(),
            heartbeat_success=True,
            heartbeat_failures=0,
            enforcement_status="active",
            network_blocked=False,
            last_rules_check=time.time(),
            last_update_check=time.time(),
            screen_time_tracking=True,
            cpu_usage=95.0  # Exceeds threshold of 90
        )
        
        detector.update_state(snapshot)
        
        # Should detect anomaly gap
        assert len(detector.pending_gaps) > 0
        assert any(g.gap_type == GapType.ANOMALY for g in detector.pending_gaps)
        assert any("cpu" in g.description.lower() for g in detector.pending_gaps)
    
    def test_memory_anomaly_detection(self):
        """Test detection of memory anomalies"""
        detector = StateGapDetector()
        
        # Create snapshot with high memory usage
        snapshot = StateSnapshot(
            timestamp=time.time(),
            heartbeat_success=True,
            heartbeat_failures=0,
            enforcement_status="active",
            network_blocked=False,
            last_rules_check=time.time(),
            last_update_check=time.time(),
            screen_time_tracking=True,
            memory_usage=95.0  # Exceeds threshold of 90
        )
        
        detector.update_state(snapshot)
        
        # Should detect anomaly gap
        assert len(detector.pending_gaps) > 0
        assert any(g.gap_type == GapType.ANOMALY for g in detector.pending_gaps)
        assert any("memory" in g.description.lower() for g in detector.pending_gaps)
    
    def test_network_state_change_detection(self):
        """Test detection of network state changes"""
        detector = StateGapDetector()
        
        # First snapshot
        snapshot1 = StateSnapshot(
            timestamp=time.time(),
            heartbeat_success=True,
            heartbeat_failures=0,
            enforcement_status="active",
            network_blocked=False,
            last_rules_check=time.time(),
            last_update_check=time.time(),
            screen_time_tracking=True
        )
        detector.update_state(snapshot1)
        
        # Second snapshot with network blocked
        snapshot2 = StateSnapshot(
            timestamp=time.time() + 10,
            heartbeat_success=True,
            heartbeat_failures=0,
            enforcement_status="active",
            network_blocked=True,  # Changed
            last_rules_check=time.time(),
            last_update_check=time.time(),
            screen_time_tracking=True
        )
        detector.update_state(snapshot2)
        
        # Should detect state change gap
        assert len(detector.pending_gaps) > 0
        assert any("network" in g.description.lower() for g in detector.pending_gaps)
    
    def test_get_next_action_critical_priority(self):
        """Test that critical gaps get highest priority"""
        detector = StateGapDetector()
        
        # Add critical gap
        critical_gap = StateGap(
            gap_id="critical_1",
            gap_type=GapType.FAILURE_DETECTED,
            priority=GapPriority.CRITICAL,
            description="Critical failure",
            context={}
        )
        detector.pending_gaps.append(critical_gap)
        
        # Add high priority gap
        high_gap = StateGap(
            gap_id="high_1",
            gap_type=GapType.ANOMALY,
            priority=GapPriority.HIGH,
            description="High priority anomaly",
            context={}
        )
        detector.pending_gaps.append(high_gap)
        
        # Should return action for critical gap first
        action = detector.get_next_action()
        assert action is not None
        action_type, action_context = action
        assert action_type == "retry_heartbeat" or action_type == "investigate_failure"
        assert action_context["gap_id"] == "critical_1"
    
    def test_get_next_action_no_gaps(self):
        """Test that no action is returned when there are no gaps"""
        detector = StateGapDetector()
        
        # Create normal snapshot with no issues
        snapshot = StateSnapshot(
            timestamp=time.time(),
            heartbeat_success=True,
            heartbeat_failures=0,
            enforcement_status="active",
            network_blocked=False,
            last_rules_check=time.time(),
            last_update_check=time.time(),
            screen_time_tracking=True,
            cpu_usage=30.0,
            memory_usage=40.0
        )
        detector.update_state(snapshot)
        
        # Should return None (no action needed)
        action = detector.get_next_action()
        assert action is None
    
    def test_mark_gap_resolved(self):
        """Test marking a gap as resolved"""
        detector = StateGapDetector()
        
        # Add a gap
        gap = StateGap(
            gap_id="test_gap",
            gap_type=GapType.ANOMALY,
            priority=GapPriority.MEDIUM,
            description="Test gap",
            context={}
        )
        detector.pending_gaps.append(gap)
        
        assert len(detector.pending_gaps) == 1
        assert len(detector.resolved_gaps) == 0
        
        # Mark as resolved
        detector.mark_gap_resolved("test_gap", {"resolution": "test_resolution"})
        
        assert len(detector.pending_gaps) == 0
        assert len(detector.resolved_gaps) == 1
        assert detector.resolved_gaps[0].resolved is True
    
    def test_add_hypothesis(self):
        """Test adding a hypothesis to the queue"""
        detector = StateGapDetector()
        
        detector.add_hypothesis(
            hypothesis="Test hypothesis",
            context={"test": "data"},
            priority=GapPriority.MEDIUM
        )
        
        assert len(detector.hypothesis_queue) == 1
        assert detector.hypothesis_queue[0].gap_type == GapType.HYPOTHESIS_TO_TEST
        assert detector.hypothesis_queue[0].hypothesis == "Test hypothesis"
    
    def test_get_status(self):
        """Test getting detector status"""
        detector = StateGapDetector()
        
        # Add some gaps
        detector.pending_gaps.append(StateGap(
            gap_id="gap1",
            gap_type=GapType.ANOMALY,
            priority=GapPriority.MEDIUM,
            description="Gap 1",
            context={}
        ))
        
        detector.add_hypothesis("Test hypothesis", {}, GapPriority.MEDIUM)
        
        status = detector.get_status()
        
        assert status["pending_gaps"] == 1
        assert status["hypothesis_queue"] == 1
        assert "pending_gap_ids" in status
        assert "hypothesis_ids" in status
    
    def test_export_import_state(self):
        """Test exporting and importing detector state"""
        detector = StateGapDetector()
        
        # Add some state
        snapshot = StateSnapshot(
            timestamp=time.time(),
            heartbeat_success=True,
            heartbeat_failures=0,
            enforcement_status="active",
            network_blocked=False,
            last_rules_check=time.time(),
            last_update_check=time.time(),
            screen_time_tracking=True
        )
        detector.update_state(snapshot)
        
        detector.add_hypothesis("Test hypothesis", {}, GapPriority.MEDIUM)
        
        # Export
        exported = detector.export_state()
        assert exported is not None
        
        # Create new detector and import
        new_detector = StateGapDetector()
        new_detector.import_state(exported)
        
        # Verify state was imported
        assert len(new_detector.hypothesis_queue) == 1
        assert new_detector.current_state is not None


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
