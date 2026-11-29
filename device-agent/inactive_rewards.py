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
import hmac
import hashlib
import uuid
from typing import Optional, Dict, Any, List
from datetime import datetime, timedelta
from enum import Enum
import requests

logger = logging.getLogger(__name__)


class ActionType(Enum):
    """Types of sustainable actions for Ecosystem Fusion Engine"""
    INACTIVE_PERIOD = "inactive_period"
    SCREEN_TIME_REDUCTION = "screen_time_reduction"
    ENERGY_EFFICIENCY = "energy_efficiency"
    CARBON_OFFSET = "carbon_offset"
    WELLNESS_ACHIEVEMENT = "wellness_achievement"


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

        # Sustainable actions tracking
        self.pending_actions: List[Dict[str, Any]] = []  # Queue of actions to sync
        self.last_screen_time_check: float = time.time()
        self.screen_time_baseline: float = 0.0  # Baseline for reduction detection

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
        # Anti-spam: ignore periods below the minimum threshold and
        # negative/invalid durations (also guards direct callers that
        # bypass record_activity's check).
        if inactive_seconds < self.MIN_INACTIVE_SECONDS:
            return 0.0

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

    def _derive_device_secret(self) -> bytes:
        """Derive 32-byte device secret using HKDF-SHA256 (RFC 5869) compatible with Rust L1"""
        # Step 1: Extract (prk) with zero salt
        salt = bytes(32)
        prk = hmac.new(salt, self.device_id.encode('utf-8'), hashlib.sha256).digest()
        # Step 2: Expand (okm) with info=b"byebut-impact-proof-v1"
        info = b"byebut-impact-proof-v1"
        t1 = hmac.new(prk, info + bytes([1]), hashlib.sha256).digest()
        return t1[:32]

    def _create_l1_impact_proof(self, impact_value: float, timestamp_unix: int) -> Dict[str, Any]:
        """Creates an authenticated BlockImpactProof compatible with Proof-of-Impact L1 consensus"""
        device_secret = self._derive_device_secret()
        proof_id = f"proof_{uuid.uuid4().hex[:16]}"
        message = f"{self.device_id}|{impact_value}|{timestamp_unix}".encode('utf-8')
        signature = hmac.new(device_secret, message, hashlib.sha256).digest()

        return {
            "proof_id": proof_id,
            "device_id": self.device_id,
            "impact_type": "ScreenTime",
            "value": impact_value,
            "timestamp": timestamp_unix,
            "signature": list(signature),
            "metadata": {
                "source": "inactive_rewards_tracker",
                "user_id": self.user_id,
                "reward_bye": str(self.total_bye_earned_today)
            }
        }

    def sync_rewards_to_backend(self) -> bool:
        """Sync earned rewards to backend (Ecosystem Fusion Engine & ByeBut Chain L1)"""
        if self.total_bye_earned_today <= 0:
            return True

        try:
            headers = {}
            if self.device_token:
                headers["Authorization"] = f"Bearer {self.device_token}"

            now_unix = int(time.time())
            impact_hours = self.total_inactive_seconds_today / 3600.0
            l1_proof = self._create_l1_impact_proof(impact_hours, now_unix)

            # 1. Intentar minado directo a ByeBut Chain L1 si hay endpoint disponible
            try:
                proof_mint_payload = {
                    "validator_id": self.device_id,
                    "impact_score": {
                        "carbon_score": 10.0,
                        "screen_time_reduction": min(100.0, impact_hours * 20.0),
                        "wellness_impact": 15.0,
                        "energy_conservation": 10.0,
                        "esg_alignment": 15.0,
                        "total_weighted": min(100.0, impact_hours * 25.0)
                    },
                    "proof_id": l1_proof["proof_id"]
                }
                l1_res = requests.post(
                    f"{self.backend_url}/api/v1/blockchain/token/mint",
                    json=proof_mint_payload,
                    headers=headers,
                    timeout=5
                )
                if l1_res.status_code == 200:
                    logger.info(f"[L1 Chain] Proof-of-Impact mint verified and executed: {l1_proof['proof_id']}")
            except Exception as e:
                logger.debug(f"[L1 Chain] Direct mint skipped or deferred: {e}")

            # 2. Sincronizar al endpoint del ecosistema.
            # NOTA: /api/v1/ecosystem/inactive-reward fue REMOVIDO (Fase 4) —
            # quedó absorbido por POST /api/v1/ecosystem/fusion/action.
            # Contrato real (server/routes/ecosystem.ts): el server toma
            # user_id del token auth y solo reenvía {device_id, action_type,
            # inactive_seconds, timestamp} al sidecar Rust. reward_bye y
            # l1_proof no forman parte del contrato (el reward lo calcula el
            # motor de fusión).
            fusion_payload = {
                "device_id": self.device_id,
                "action_type": "inactive_period",
                "inactive_seconds": self.total_inactive_seconds_today,
                "timestamp": datetime.now().isoformat(),
            }
            response = requests.post(
                f"{self.backend_url}/api/v1/ecosystem/fusion/action",
                json=fusion_payload,
                headers=headers,
                timeout=10
            )

            # El endpoint proxea al sidecar Rust y devuelve su JSON; éxito =
            # HTTP 2xx + success:true en el body (o 200/202 sin success).
            synced = False
            if response.status_code in (200, 202):
                try:
                    body = response.json()
                    synced = body.get("success", True) is not False
                except ValueError:
                    synced = True

            if synced:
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


class SustainableActionDetector:
    """Detects various sustainable actions for Ecosystem Fusion Engine"""

    def __init__(self, rewards_tracker: InactiveRewardsTracker):
        self.tracker = rewards_tracker
        self.last_battery_level: Optional[float] = None
        self.last_screen_time_seconds: float = 0.0
        self.daily_wellness_goal: float = 7200.0  # 2 hours inactivity goal
        self.wellness_streak: int = 0

    def detect_screen_time_reduction(self, current_screen_time: float) -> Optional[Dict[str, Any]]:
        """
        Detect if screen time has reduced compared to baseline
        current_screen_time: seconds of screen time in current session
        """
        if self.tracker.screen_time_baseline == 0.0:
            # Set baseline on first call
            self.tracker.screen_time_baseline = current_screen_time
            return None

        reduction = self.tracker.screen_time_baseline - current_screen_time
        if reduction > 300:  # 5 minutes reduction minimum
            action = {
                "action_type": ActionType.SCREEN_TIME_REDUCTION.value,
                "device_id": self.tracker.device_id,
                "user_id": self.tracker.user_id,
                "value": reduction,
                "timestamp": datetime.now().isoformat(),
                "metadata": {
                    "baseline_seconds": self.tracker.screen_time_baseline,
                    "current_seconds": current_screen_time,
                    "reduction_seconds": reduction
                }
            }
            logger.info(f"Screen time reduction detected: {reduction:.1f}s")
            return action
        return None

    def detect_energy_efficiency(self, battery_level: float, power_save_mode: bool = False) -> Optional[Dict[str, Any]]:
        """
        Detect energy-efficient behavior
        battery_level: current battery percentage (0-100)
        power_save_mode: whether device is in power save mode
        """
        if self.last_battery_level is None:
            self.last_battery_level = battery_level
            return None

        # Detect efficient discharge rate (< 1% per hour)
        time_elapsed = time.time() - self.tracker.last_active_time
        if time_elapsed > 3600:  # At least 1 hour elapsed
            discharge_rate = (self.last_battery_level - battery_level) / (time_elapsed / 3600)
            if discharge_rate < 1.0 and discharge_rate > 0:
                action = {
                    "action_type": ActionType.ENERGY_EFFICIENCY.value,
                    "device_id": self.tracker.device_id,
                    "user_id": self.tracker.user_id,
                    "value": discharge_rate,
                    "timestamp": datetime.now().isoformat(),
                    "metadata": {
                        "discharge_rate_per_hour": discharge_rate,
                        "battery_level": battery_level,
                        "power_save_mode": power_save_mode
                    }
                }
                logger.info(f"Energy efficiency detected: {discharge_rate:.2f}%/h discharge")
                self.last_battery_level = battery_level
                return action

        # Detect power save mode activation
        if power_save_mode and battery_level < 30:
            action = {
                "action_type": ActionType.ENERGY_EFFICIENCY.value,
                "device_id": self.tracker.device_id,
                "user_id": self.tracker.user_id,
                "value": 10.0,  # Fixed reward for power save mode
                "timestamp": datetime.now().isoformat(),
                "metadata": {
                    "battery_level": battery_level,
                    "power_save_mode": power_save_mode,
                    "reason": "low_battery_power_save"
                }
            }
            logger.info(f"Power save mode detected at {battery_level}%")
            return action

        self.last_battery_level = battery_level
        return None

    def detect_wellness_achievement(self) -> Optional[Dict[str, Any]]:
        """
        Detect wellness achievement when daily inactivity goal is reached
        """
        if self.tracker.total_inactive_seconds_today >= self.daily_wellness_goal:
            action = {
                "action_type": ActionType.WELLNESS_ACHIEVEMENT.value,
                "device_id": self.tracker.device_id,
                "user_id": self.tracker.user_id,
                "value": self.tracker.total_inactive_seconds_today,
                "timestamp": datetime.now().isoformat(),
                "metadata": {
                    "goal_seconds": self.daily_wellness_goal,
                    "achieved_seconds": self.tracker.total_inactive_seconds_today,
                    "streak": self.wellness_streak
                }
            }
            self.wellness_streak += 1
            logger.info(f"Wellness achievement: {self.tracker.total_inactive_seconds_today:.0f}s ({self.wellness_streak} day streak)")
            return action
        return None

    def detect_carbon_offset(self, transport_mode: str, distance_km: float) -> Optional[Dict[str, Any]]:
        """
        Detect carbon offset through sustainable transport
        transport_mode: 'walking', 'cycling', 'public_transport'
        distance_km: distance traveled in km
        """
        carbon_factors = {
            'walking': 0.0,
            'cycling': 0.0,
            'public_transport': 0.05  # kg CO2 per km
        }

        if transport_mode in carbon_factors:
            carbon_saved = carbon_factors[transport_mode] * distance_km
            if carbon_saved > 0.01:  # Minimum 10g CO2
                action = {
                    "action_type": ActionType.CARBON_OFFSET.value,
                    "device_id": self.tracker.device_id,
                    "user_id": self.tracker.user_id,
                    "value": carbon_saved,
                    "timestamp": datetime.now().isoformat(),
                    "metadata": {
                        "transport_mode": transport_mode,
                        "distance_km": distance_km,
                        "carbon_saved_kg": carbon_saved
                    }
                }
                logger.info(f"Carbon offset: {carbon_saved:.3f}kg CO2 via {transport_mode}")
                return action
        return None


class EnhancedInactiveRewardsTracker(InactiveRewardsTracker):
    """Extended tracker with sustainable action detection"""

    def __init__(self, user_id: str, device_id: str, backend_url: str, device_token: Optional[str] = None):
        super().__init__(user_id, device_id, backend_url, device_token)
        self.action_detector = SustainableActionDetector(self)

    def record_sustainable_action(self, action: Dict[str, Any]) -> None:
        """Record a sustainable action for syncing"""
        self.pending_actions.append(action)
        logger.info(f"Queued action: {action['action_type']}")

    def sync_all_actions_to_backend(self) -> bool:
        """Sync all pending actions including inactive rewards"""
        success = True

        # Sync inactive rewards first
        if self.total_bye_earned_today > 0:
            if not self.sync_rewards_to_backend():
                success = False

        # Sync all pending sustainable actions
        if self.pending_actions:
            try:
                headers = {}
                if self.device_token:
                    headers["Authorization"] = f"Bearer {self.device_token}"

                for action in self.pending_actions:
                    response = requests.post(
                        f"{self.backend_url}/api/v1/ecosystem/device-action",
                        json=action,
                        headers=headers,
                        timeout=10
                    )

                    # /device-action devuelve 202 cuando encola en Bull y 200
                    # en fallback síncrono — ambos son éxito.
                    if response.status_code in (200, 202):
                        logger.info(f"Synced action: {action['action_type']}")
                    else:
                        logger.error(f"Failed to sync action: {response.status_code} - {response.text}")
                        success = False

                # Clear synced actions
                self.pending_actions.clear()

            except Exception as e:
                logger.error(f"Error syncing actions: {e}")
                success = False

        return success
