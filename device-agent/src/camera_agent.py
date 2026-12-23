# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
ByeBut Camera Agent - "Robot Twin FPV" edge module (detections only).

Captures webcam frames at a configurable interval and emits detection
descriptors - NEVER raw frames. See docs/ROBOT_TWIN_FPV_SPEC.md sections
3.1 and 6: the device is the privacy boundary; only descriptors leave it.

Detection strategy (layered, all optional-dependency safe):
  1. Frame-diff motion/presence heuristic - always available when cv2 exists.
  2. Pluggable detector callable - MediaPipe / YOLO-nano / ONNX can be
     injected later without changing this module's contract.

cv2 is an OPTIONAL dependency: without it the agent stays idle and reports
camera_unavailable through the emitter instead of crashing the device agent.
"""

import json
import logging
import threading
import time
from dataclasses import dataclass, field, asdict
from typing import Any, Callable, Dict, List, Optional, Tuple

import requests

logger = logging.getLogger(__name__)

try:
    import cv2  # type: ignore
    import numpy as np  # type: ignore

    CV2_AVAILABLE = True
except ImportError:
    cv2 = None  # type: ignore
    np = None  # type: ignore
    CV2_AVAILABLE = False
    logger.warning("cv2/numpy not available - CameraAgent will idle (camera_unavailable)")


@dataclass
class Detection:
    """Detection descriptor - the only thing allowed to leave the device."""

    ts_ms: int
    seq: int
    label: str
    conf: float
    bbox: Tuple[int, int, int, int]
    track_id: Optional[int] = None
    model: str = "frame-diff-heuristic"

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d["bbox"] = list(self.bbox)
        return d


# ---------------------------------------------------------------------------
# Pure functions (unit-testable, no camera required)
# ---------------------------------------------------------------------------


def compute_motion_score(gray_a: Any, gray_b: Any, threshold: int = 25) -> float:
    """Ratio of pixels whose abs diff exceeds `threshold`, in [0, 1]."""
    if gray_a is None or gray_b is None or gray_a.shape != gray_b.shape:
        return 0.0
    diff = cv2.absdiff(gray_a, gray_b)
    changed = int((diff > threshold).sum())
    return changed / float(diff.size)


def bbox_from_motion_mask(mask: Any) -> Optional[Tuple[int, int, int, int]]:
    """Largest contour bbox of a binary motion mask -> (x, y, w, h)."""
    if mask is None or int((mask > 0).sum()) == 0:
        return None
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None
    x, y, w, h = cv2.boundingRect(max(contours, key=cv2.contourArea))
    return (int(x), int(y), int(w), int(h))


def motion_mask(gray_a: Any, gray_b: Any, threshold: int = 25) -> Any:
    if gray_a is None or gray_b is None or gray_a.shape != gray_b.shape:
        return None
    diff = cv2.absdiff(gray_a, gray_b)
    _, mask = cv2.threshold(diff, threshold, 255, cv2.THRESH_BINARY)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    return mask


def heuristic_detection(
    prev_gray: Any,
    curr_gray: Any,
    ts_ms: int,
    seq: int,
    motion_threshold: float = 0.02,
) -> Optional[Detection]:
    """Presence/motion detection from two grayscale frames."""
    score = compute_motion_score(prev_gray, curr_gray)
    if score < motion_threshold:
        return None
    mask = motion_mask(prev_gray, curr_gray)
    bbox = bbox_from_motion_mask(mask) or (0, 0, 0, 0)
    return Detection(
        ts_ms=ts_ms,
        seq=seq,
        label="motion" if score >= 0.05 else "presence",
        conf=min(1.0, score * 4.0),
        bbox=bbox,
        model="frame-diff-heuristic",
    )


# ---------------------------------------------------------------------------
# Transport
# ---------------------------------------------------------------------------


class DetectionEmitter:
    """POSTs detection descriptors to the Express ingest endpoint.

    Auth follows the device-agent convention: bearer device token.
    Failures are logged and swallowed - detection must never crash the agent.
    """

    def __init__(
        self,
        backend_url: str,
        device_token: str,
        endpoint: str = "/api/v1/device-agent/camera/detections",
        timeout_s: float = 5.0,
    ) -> None:
        self.url = backend_url.rstrip("/") + endpoint
        self.timeout_s = timeout_s
        self._session = requests.Session()
        self._session.headers.update(
            {"Authorization": f"Bearer {device_token}", "Content-Type": "application/json"}
        )

    def emit(self, detection: Detection) -> bool:
        try:
            resp = self._session.post(self.url, json=detection.to_dict(), timeout=self.timeout_s)
            if resp.status_code >= 400:
                logger.warning("detections endpoint %s -> %s", self.url, resp.status_code)
                return False
            return True
        except requests.RequestException as exc:
            logger.warning("detections emit failed: %s", exc)
            return False

    def emit_unavailable(self, reason: str) -> None:
        # No hay endpoint de status todavía — se loguea localmente para no
        # generar 404s contra una ruta inexistente (spec §9: naming abierto).
        logger.warning("camera unavailable: %s", reason)


# ---------------------------------------------------------------------------
# Agent
# ---------------------------------------------------------------------------


class CameraAgent:
    """Background capture loop. Owns no frames - only descriptors."""

    def __init__(
        self,
        camera_index: int = 0,
        interval_s: float = 5.0,
        width: int = 640,
        height: int = 480,
        motion_threshold: float = 0.02,
        emitter: Optional[DetectionEmitter] = None,
        detector: Optional[Callable[[Any], List[Detection]]] = None,
        on_detection: Optional[Callable[[Detection], None]] = None,
    ) -> None:
        self.camera_index = camera_index
        self.interval_s = max(0.5, interval_s)
        self.width = width
        self.height = height
        self.motion_threshold = motion_threshold
        self.emitter = emitter
        self.detector = detector
        self.on_detection = on_detection

        self._seq = 0
        self._latest: Optional[Detection] = None
        self._prev_gray: Any = None
        self._cap: Any = None
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None

    # -- public API ---------------------------------------------------------

    def latest(self) -> Optional[Detection]:
        return self._latest

    def start(self) -> bool:
        if not CV2_AVAILABLE:
            logger.error("CameraAgent.start() aborted: cv2 unavailable")
            if self.emitter:
                self.emitter.emit_unavailable("cv2_unavailable")
            return False
        self._cap = cv2.VideoCapture(self.camera_index)
        if not self._cap.isOpened():
            logger.error("CameraAgent: cannot open camera %s", self.camera_index)
            if self.emitter:
                self.emitter.emit_unavailable("camera_open_failed")
            return False
        self._cap.set(cv2.CAP_PROP_FRAME_WIDTH, self.width)
        self._cap.set(cv2.CAP_PROP_FRAME_HEIGHT, self.height)
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="camera-agent", daemon=True)
        self._thread.start()
        logger.info("CameraAgent started (interval=%.1fs, %dx%d)", self.interval_s, self.width, self.height)
        return True

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=3.0)
        if self._cap:
            self._cap.release()
            self._cap = None

    # -- internals ----------------------------------------------------------

    def _next_seq(self) -> int:
        self._seq += 1
        return self._seq

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                self._tick()
            except Exception as exc:  # never let the loop die silently
                logger.exception("CameraAgent tick failed: %s", exc)
            self._stop.wait(self.interval_s)

    def _tick(self) -> None:
        ok, frame = self._cap.read()
        if not ok or frame is None:
            return
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        gray = cv2.GaussianBlur(gray, (5, 5), 0)
        ts_ms = int(time.time() * 1000)

        detections: List[Detection] = []
        if self.detector is not None:
            try:
                detections.extend(self.detector(gray))
            except Exception as exc:
                logger.warning("pluggable detector failed: %s", exc)
        if self._prev_gray is not None:
            det = heuristic_detection(
                self._prev_gray, gray, ts_ms, self._next_seq(), self.motion_threshold
            )
            if det is not None:
                detections.append(det)
        self._prev_gray = gray

        for det in detections:
            if det.seq == 0:
                det.seq = self._next_seq()
            det.ts_ms = ts_ms
            self._dispatch(det)

    def _dispatch(self, det: Detection) -> None:
        self._latest = det
        if self.emitter is not None:
            self.emitter.emit(det)
        if self.on_detection is not None:
            try:
                self.on_detection(det)
            except Exception as exc:
                logger.warning("on_detection callback failed: %s", exc)


# ---------------------------------------------------------------------------
# Config helper
# ---------------------------------------------------------------------------


def agent_from_env(env: Optional[Dict[str, str]] = None) -> "CameraAgent":
    """Build a CameraAgent from environment variables (12-factor style).

    BYEBUT_CAMERA_ENABLED=1            master switch (default off)
    BYEBUT_CAMERA_INDEX=0              cv2 camera index
    BYEBUT_CAMERA_INTERVAL_S=5         seconds between captures
    BYEBUT_BACKEND_URL=http://...      Express base URL
    BYEBUT_DEVICE_TOKEN=...            device bearer token
    """
    import os

    env = env or dict(os.environ)
    emitter = None
    backend = env.get("BYEBUT_BACKEND_URL", "").strip()
    token = env.get("BYEBUT_DEVICE_TOKEN", "").strip()
    if backend and token:
        emitter = DetectionEmitter(backend, token)
    return CameraAgent(
        camera_index=int(env.get("BYEBUT_CAMERA_INDEX", "0")),
        interval_s=float(env.get("BYEBUT_CAMERA_INTERVAL_S", "5")),
        emitter=emitter,
    )
