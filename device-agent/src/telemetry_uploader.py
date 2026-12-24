"""
Telemetry uploader for ByeBut device agents.

This module provides the `TelemetryUploader` class, which collects system
metrics using `psutil` and sends them to the ByeBut backend API.
It runs in a background thread and respects lifecycle controls (start/stop).
"""

import logging
import os
import threading
import time
from dataclasses import dataclass
from typing import Callable, Dict, List, Optional

import psutil
import requests

logger = logging.getLogger(__name__)


@dataclass
class TelemetrySample:
    """Represents a single telemetry metric sample."""
    ts: float
    metric: str
    value: float
    unit: Optional[str] = None
    metadata: Optional[Dict] = None


class TelemetryUploader:
    """
    Background uploader for system telemetry metrics.

    Attributes:
        backend_url: Base URL of the ByeBut backend API.
        device_id_getter: Callable returning the current device ID.
        device_token_getter: Callable returning the current device token.
        interval_s: Interval in seconds between uploads.
    """

    MAX_SAMPLES_PER_REQUEST = 100
    REQUEST_TIMEOUT_S = 10

    def __init__(
        self,
        backend_url: str,
        device_id_getter: Callable[[], Optional[str]],
        device_token_getter: Callable[[], Optional[str]],
        interval_s: Optional[int] = None,
    ) -> None:
        self.backend_url = backend_url.rstrip("/")
        self.device_id_getter = device_id_getter
        self.device_token_getter = device_token_getter
        self.interval_s = interval_s if interval_s is not None else int(os.getenv("BYEBUT_TELEMETRY_INTERVAL_S", "60"))
        self._stop_event = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self._prev_net_io: Optional[psutil._common.snetio] = None

    def start(self) -> None:
        """Start the telemetry uploader background thread."""
        if self._thread is not None and self._thread.is_alive():
            logger.debug("TelemetryUploader already running")
            return

        self._stop_event.clear()
        self._thread = threading.Thread(target=self._run_loop, daemon=True, name="TelemetryUploader")
        self._thread.start()
        logger.info("TelemetryUploader started with interval %ds", self.interval_s)

    def stop(self) -> None:
        """Stop the telemetry uploader background thread."""
        if self._thread is None:
            return

        self._stop_event.set()
        if self._thread.is_alive():
            self._thread.join(timeout=self.interval_s + 5)
        logger.info("TelemetryUploader stopped")

    def _run_loop(self) -> None:
        """Main loop that collects and uploads telemetry."""
        while not self._stop_event.is_set():
            try:
                self._collect_and_upload()
            except Exception as e:
                logger.error("Error in telemetry upload cycle: %s", e, exc_info=True)

            # Sleep in small increments to allow quick shutdown
            for _ in range(self.interval_s * 10):
                if self._stop_event.is_set():
                    break
                time.sleep(0.1)

    def _is_upload_enabled(self) -> bool:
        """Check if telemetry upload is enabled via environment variable."""
        return os.getenv("BYEBUT_TELEMETRY_UPLOAD_ENABLED", "1") != "0"

    def _get_device_credentials(self) -> tuple[Optional[str], Optional[str]]:
        """Get current device ID and token."""
        try:
            device_id = self.device_id_getter()
            device_token = self.device_token_getter()
            return device_id, device_token
        except Exception as e:
            logger.error("Error getting device credentials: %s", e)
            return None, None

    def _collect_metrics(self) -> List[TelemetrySample]:
        """Collect current system metrics."""
        samples: List[TelemetrySample] = []
        # Backend contract: ts is epoch MILLISECONDS (new Date(ts) server-side).
        now_ts = time.time() * 1000

        # CPU percent
        try:
            cpu_percent = psutil.cpu_percent(interval=None)
            samples.append(TelemetrySample(ts=now_ts, metric="cpu_percent", value=cpu_percent, unit="percent"))
        except Exception as e:
            logger.debug("Error collecting cpu_percent: %s", e)

        # RAM percent
        try:
            ram_percent = psutil.virtual_memory().percent
            samples.append(TelemetrySample(ts=now_ts, metric="ram_percent", value=ram_percent, unit="percent"))
        except Exception as e:
            logger.debug("Error collecting ram_percent: %s", e)

        # Disk percent
        try:
            disk_percent = psutil.disk_usage("/").percent
            samples.append(TelemetrySample(ts=now_ts, metric="disk_percent", value=disk_percent, unit="percent"))
        except Exception as e:
            logger.debug("Error collecting disk_percent: %s", e)

        # Network IO (delta)
        try:
            net_io = psutil.net_io_counters()
            if self._prev_net_io is not None:
                sent_delta_mb = (net_io.bytes_sent - self._prev_net_io.bytes_sent) / (1024 * 1024)
                recv_delta_mb = (net_io.bytes_recv - self._prev_net_io.bytes_recv) / (1024 * 1024)
                # Only add if positive (avoid negative deltas due to resets)
                if sent_delta_mb >= 0:
                    samples.append(TelemetrySample(ts=now_ts, metric="net_sent_mb", value=sent_delta_mb, unit="mb"))
                if recv_delta_mb >= 0:
                    samples.append(TelemetrySample(ts=now_ts, metric="net_recv_mb", value=recv_delta_mb, unit="mb"))
            self._prev_net_io = net_io
        except Exception as e:
            logger.debug("Error collecting net_io: %s", e)

        # Temperature
        try:
            temps = psutil.sensors_temperatures()
            if temps:
                # Get first available temperature
                for key, entries in temps.items():
                    if entries:
                        temp_celsius = entries[0].current
                        samples.append(TelemetrySample(ts=now_ts, metric="temperature_celsius", value=temp_celsius, unit="celsius"))
                        break
        except Exception as e:
            logger.debug("Error collecting temperature: %s", e)

        # Active processes
        try:
            active_processes = len(psutil.pids())
            samples.append(TelemetrySample(ts=now_ts, metric="active_processes", value=active_processes, unit="count"))
        except Exception as e:
            logger.debug("Error collecting active_processes: %s", e)

        return samples

    def _build_payload(self, samples: List[TelemetrySample]) -> Dict:
        """Build the API payload from samples."""
        # Truncate to max samples if needed
        if len(samples) > self.MAX_SAMPLES_PER_REQUEST:
            samples = samples[: self.MAX_SAMPLES_PER_REQUEST]

        payload_samples = []
        for sample in samples:
            sample_dict = {
                "ts": sample.ts,
                "metric": sample.metric,
                "value": sample.value,
            }
            if sample.unit:
                sample_dict["unit"] = sample.unit
            if sample.metadata:
                sample_dict["metadata"] = sample.metadata
            payload_samples.append(sample_dict)

        return {"samples": payload_samples}

    def _upload(self, device_id: str, device_token: str, payload: Dict) -> None:
        """Upload telemetry payload to backend."""
        url = f"{self.backend_url}/api/v1/devices/{device_id}/telemetry"
        headers = {
            "Authorization": f"Bearer {device_token}",
            "Content-Type": "application/json",
        }

        try:
            response = requests.post(url, json=payload, headers=headers, timeout=self.REQUEST_TIMEOUT_S)
            if response.status_code >= 400:
                logger.warning("Telemetry upload failed with status %s: %s", response.status_code, response.text)
            else:
                logger.debug("Telemetry uploaded successfully (%d samples)", len(payload["samples"]))
        except requests.exceptions.RequestException as e:
            logger.error("Telemetry upload request error: %s", e)

    def _collect_and_upload(self) -> None:
        """Collect metrics and upload if conditions are met."""
        if not self._is_upload_enabled():
            logger.debug("Telemetry upload disabled by environment")
            return

        device_id, device_token = self._get_device_credentials()
        if not device_id or not device_token:
            logger.debug("No device credentials available, skipping upload")
            return

        samples = self._collect_metrics()
        if not samples:
            logger.debug("No samples collected, skipping upload")
            return

        payload = self._build_payload(samples)
        self._upload(device_id, device_token, payload)