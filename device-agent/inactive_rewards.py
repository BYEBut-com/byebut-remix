# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Inactive Rewards Tracker - Micro-rewards for device inactivity

Like walking apps but reversed: the LESS you use your device, the MORE you earn.

Rewards calculation:
- 30 seconds inactivity = 0.00005 $BYE
- Formula: (inactive_seconds / 30) * 0.00005 $BYE
- Max rewards per hour: 0.006 $BYE (anti-cheat)
- Daily cap: 0.1 $BYE (prevent abuse)

Usage:
    tracker = InactiveRewardsTracker(user_id, device_id)
    tracker.record_inactive_period(30)  # 30 seconds = 0.00005 $BYE
    tracker.sync_rewards_to_backend()
"""

import time
import logging
from typing import Optional, Dict, Any
from datetime import datetime, timedelta
import requests

logger = logging.getLogger(__name__)


class InactiveRewardsTracker:
    """Tracks inactive periods and calculates $BYE micro-rewards"""

    # Reward constants (CONSERVATIVE based on tokenomics prediction)
    BASE_REWARD_SECONDS = 30  # 30 seconds for base reward
    BASE_REWARD_BYE = 0.00001  # 0.00001 $BYE per 30 seconds (5x less generous)
    HOURLY_CAP_BYE = 0.0012  # Max 0.0012 $BYE per hour (5x less generous)
    DAILY_CAP_BYE = 0.02  # Max 0.02 $BYE per day (5x less generous)
    MIN_INACTIVE_SECONDS = 10  # Minimum 10 seconds to count (prevent spam)

    def __init__(self, user_id: str, device_id: str, backend_url: str, device_token: Optional[str] = None):
        self.user_id = user_id
        self.device_id = device_id
        self.backend_url = backend_url.rstrip('/')
        self.device_token = device_token

        # Tracking state
        self.current_inactive_start: Optional[float] = None
        self.last_active_time: float = time.time()
        self.total_inactive_seconds_today: float = 0.0
        self.total_bye_earned_today: float = 0.0
        self.last_reset_date: Optional[str] = None

        # Anti-cheat: hourly tracking
        self.hourly_inactive_seconds: Dict[str, float] = {}  # hour_key -> seconds
        self.hourly_bye_earned: Dict[str, float] = {}  # hour_key -> $BYE

    def record_activity(self) -> None:
        """Called when user becomes active (clicks, types, moves mouse)"""
        now = time.time()

        # If we were tracking inactive period, calculate rewards
        if self.current_inactive_start is not None:
            inactive_seconds = now - self.current_inactive_start

            if inactive_seconds >= self.MIN_INACTIVE_SECONDS:
                logger.info(f"Inactive period: {inactive_seconds:.1f}s")
                self.calculate_rewards(inactive_seconds)

            self.current_inactive_start = None

        self.last_active_time = now

    def start_inactive_tracking(self) -> None:
        """Start tracking inactive period"""
        if self.current_inactive_start is None:
            self.current_inactive_start = time.time()
            logger.debug("Started inactive tracking")

    def calculate_rewards(self, inactive_seconds: float) -> float:
        """Calculate $BYE rewards for inactive period"""
        # Reset daily if new day
        self.check_daily_reset()

        # Calculate base reward
        reward_units = inactive_seconds / self.BASE_REWARD_SECONDS
        base_reward = reward_units * self.BASE_REWARD_BYE

        # Check hourly cap
        hour_key = datetime.now().strftime("%Y-%m-%d-%H")
        hourly_earned = self.hourly_bye_earned.get(hour_key, 0.0)
        if hourly_earned + base_reward > self.HOURLY_CAP_BYE:
            capped_reward = self.HOURLY_CAP_BYE - hourly_earned
            logger.warning(f"Hourly cap reached: {capped_reward:.8f} $BYE (was {base_reward:.8f})")
            base_reward = max(0.0, capped_reward)

        # Check daily cap
        if self.total_bye_earned_today + base_reward > self.DAILY_CAP_BYE:
            capped_reward = self.DAILY_CAP_BYE - self.total_bye_earned_today
            logger.warning(f"Daily cap reached: {capped_reward:.8f} $BYE (was {base_reward:.8f})")
            base_reward = max(0.0, capped_reward)

        # Update tracking
        self.total_inactive_seconds_today += inactive_seconds
        self.total_bye_earned_today += base_reward
        self.hourly_inactive_seconds[hour_key] = self.hourly_inactive_seconds.get(hour_key, 0.0) + inactive_seconds
        self.hourly_bye_earned[hour_key] = self.hourly_bye_earned.get(hour_key, 0.0) + base_reward

        logger.info(f"Rewards: {inactive_seconds:.1f}s inactive = {base_reward:.8f} $BYE")

        return base_reward

    def check_daily_reset(self) -> None:
        """Reset daily counters if new day"""
        today = datetime.now().strftime("%Y-%m-%d")
        if self.last_reset_date != today:
            logger.info(f"Daily reset: {self.total_bye_earned_today:.8f} $BYE earned yesterday")
            self.total_inactive_seconds_today = 0.0
            self.total_bye_earned_today = 0.0
            self.last_reset_date = today

            # Keep hourly data for analytics, but don't reset
            # (old hours will naturally age out)

    def get_current_status(self) -> Dict[str, Any]:
        """Get current reward status"""
        if self.current_inactive_start is not None:
            current_inactive = time.time() - self.current_inactive_start
        else:
            current_inactive = 0.0

        return {
            "user_id": self.user_id,
            "device_id": self.device_id,
            "current_inactive_seconds": current_inactive,
            "total_inactive_seconds_today": self.total_inactive_seconds_today,
            "total_bye_earned_today": self.total_bye_earned_today,
            "daily_remaining_bye": max(0.0, self.DAILY_CAP_BYE - self.total_bye_earned_today),
            "last_reset_date": self.last_reset_date,
        }

    def sync_rewards_to_backend(self) -> bool:
        """Sync earned rewards to backend (Ecosystem Fusion Engine)"""
        if self.total_bye_earned_today <= 0:
            return True

        try:
            headers = {}
            if self.device_token:
                headers["Authorization"] = f"Bearer {self.device_token}"

            payload = {
                "user_id": self.user_id,
                "device_id": self.device_id,
                "action_type": "inactive_period",
                "inactive_seconds": self.total_inactive_seconds_today,
                "reward_bye": self.total_bye_earned_today,
                "timestamp": datetime.now().isoformat(),
            }

            response = requests.post(
                f"{self.backend_url}/api/v1/ecosystem/inactive-reward",
                json=payload,
                headers=headers,
                timeout=10
            )

            if response.status_code == 200:
                logger.info(f"Synced {self.total_bye_earned_today:.8f} $BYE to backend")
                # Reset after successful sync
                self.total_bye_earned_today = 0.0
                return True
            else:
                logger.error(f"Failed to sync rewards: {response.status_code} - {response.text}")
                return False

        except Exception as e:
            logger.error(f"Error syncing rewards: {e}")
            return False


class AutoRewardMonitor:
    """Monitors activity and auto-tracks inactive periods"""

    CHECK_INTERVAL = 5  # Check every 5 seconds

    def __init__(self, rewards_tracker: InactiveRewardsTracker):
        self.tracker = rewards_tracker
        self.running = False

    def start(self) -> None:
        """Start auto-monitoring"""
        self.running = True
        logger.info("Starting auto reward monitor")

    def stop(self) -> None:
        """Stop auto-monitoring"""
        self.running = False
        logger.info("Stopping auto reward monitor")

    def check_activity(self) -> None:
        """Check if user is active (to be called by platform-specific hooks)"""
        if self.running:
            self.tracker.record_activity()

    def check_inactive(self) -> None:
        """Check if user is inactive (to be called periodically)"""
        if self.running:
            self.tracker.start_inactive_tracking()
