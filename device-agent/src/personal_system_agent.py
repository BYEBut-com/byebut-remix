# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Personal System Agent - Self-Optimization for User's Desktop

This module extends the device-agent to optimize the user's own computer:
- Performance monitoring (CPU, RAM, disk, network, temperature)
- Automatic cleanup (disk, cache, temp files)
- Usage telemetry (programs used, time, patterns)
- Personal carbon footprint
- Security Sentry for user's network
- Productivity rules (Pomodoro, distraction blocking opt-in)

Unlike the parental control mode, this is "self-optimization" — no restrictive enforcement,
only suggestions and automatic safe optimizations.
"""

import gc
import hashlib
import json
import os
import platform
import psutil
import shutil
import subprocess
import time
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any
from dataclasses import dataclass, asdict


@dataclass
class SystemMetrics:
    """Snapshot of system performance metrics."""
    timestamp: str
    cpu_percent: float
    cpu_cores: int
    ram_total_gb: float
    ram_used_gb: float
    ram_percent: float
    disk_total_gb: float
    disk_used_gb: float
    disk_percent: float
    network_sent_mb: float
    network_recv_mb: float
    temperature_celsius: Optional[float] = None
    active_processes: int = 0


@dataclass
class CleanupStats:
    """Statistics from a cleanup operation."""
    timestamp: str
    temp_files_deleted: int
    temp_space_freed_mb: float
    cache_freed_mb: float
    npm_cache_freed_mb: float
    pm2_logs_freed_mb: float
    total_freed_mb: float


@dataclass
class UsageEvent:
    """Record of application usage."""
    timestamp: str
    app_name: str
    duration_seconds: float
    cpu_usage: float
    memory_usage_mb: float


@dataclass
class MouseEvent:
    """Record of mouse movement/click."""
    timestamp: str
    x: int
    y: int
    action: str  # "move", "click", "scroll"
    button: Optional[str] = None  # "left", "right", "middle"


@dataclass
class KeyboardEvent:
    """Record of keyboard input."""
    timestamp: str
    key: str
    action: str  # "press", "release"
    modifiers: List[str]  # ["ctrl", "shift", etc]


@dataclass
class WindowEvent:
    """Record of window focus change."""
    timestamp: str
    window_title: str
    app_name: str
    action: str  # "focus", "open", "close"


@dataclass
class ScreenCaptureEvent:
    """Record of screen capture (local only)."""
    timestamp: str
    file_path: str
    duration_seconds: float
    thumbnail_hash: str  # Hash for detection without storing full image


@dataclass
class ClipboardEvent:
    """Record of clipboard change — solo hash/tamaño, nunca contenido."""
    timestamp: str
    content_length: int
    content_hash: str


class PersonalSystemAgent:
    """Personal System Agent - optimizes user's computer."""

    def __init__(self, backend_url: str, metrics_retention_hours: int = 24):
        self.backend_url = backend_url
        self.metrics_retention = timedelta(hours=metrics_retention_hours)
        self.metrics_history: List[SystemMetrics] = []
        self.usage_events: List[UsageEvent] = []
        self.mouse_events: List[MouseEvent] = []
        self.keyboard_events: List[KeyboardEvent] = []
        self.window_events: List[WindowEvent] = []
        self.screen_captures: List[ScreenCaptureEvent] = []
        self.clipboard_events: List[ClipboardEvent] = []
        self.last_cleanup_time: Optional[datetime] = None
        self.cleanup_interval_hours = 6
        self._network_io = psutil.net_io_counters()

        # Module status (controlled by widget)
        self.modules_enabled = {
            "performance": True,
            "cleanup": True,
            "usage": True,
            "carbon": True,
            "filesystem": True,
            "ui_observer": True,
            "mouse": True,
            "keyboard": True,
            "window": True,
            "screen": True,
            "clipboard": True,
            "network": True,
            "audio": True,
            "posture": True,
            "productivity": True,
            "focus": True,
            "stress": True,
            "burnout": True,
            "creative_flow": True,
            "learning": True,
            "debugging": True,
            "meeting": True,
        }

        # Auditor de archivos (lazy — solo si el módulo está habilitado)
        self.filesystem_auditor = None
        self.last_fs_audit: Optional[AuditReport] = None

        # Observador de UI (lazy — Windows UIA, sin cv2)
        self.ui_observer = None

        # Input tracker (mouse/teclado/portapapeles/screen — lazy)
        self.input_tracker = None
        self._cleanup_count = 0

        # Persistencia local JSONL — nada se pierde al cerrar el proceso
        self._data_dir = os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "data", "telemetry"
        )
        os.makedirs(self._data_dir, exist_ok=True)
        self._persist_buffers: Dict[str, List[str]] = {}
        self._persist_dirty: Dict[str, int] = {}
        self._mouse_moves_pending = 0

    def persist_event(self, module: str, payload: Dict[str, Any]) -> None:
        """Persiste un evento a JSONL local (buffer + flush por tamaño)."""
        try:
            line = json.dumps({"ts": datetime.utcnow().isoformat(), **payload},
                              default=str) + "\n"
            buf = self._persist_buffers.setdefault(module, [])
            buf.append(line)
            self._persist_dirty[module] = self._persist_dirty.get(module, 0) + 1
            # Flush cada 100 eventos o 64KB por módulo
            if len(buf) >= 100 or sum(len(l) for l in buf) > 65536:
                self._flush_module(module)
        except Exception:
            pass

    def _flush_module(self, module: str) -> None:
        """Escribe buffer a disco: data/telemetry/{module}.jsonl"""
        buf = self._persist_buffers.get(module)
        if not buf:
            return
        try:
            path = os.path.join(self._data_dir, f"{module}.jsonl")
            with open(path, "a", encoding="utf-8") as f:
                f.writelines(buf)
            buf.clear()
            self._persist_dirty[module] = 0
        except Exception:
            pass

    def flush_all(self) -> None:
        """Flush de todos los buffers (llamar al stop)."""
        for module in list(self._persist_buffers.keys()):
            self._flush_module(module)

    def flush_dirty_older_than(self, max_age_s: float = 60.0) -> None:
        """Flush de módulos con eventos pendientes (barato, llamado por loop)."""
        now = time.time()
        for module, count in list(self._persist_dirty.items()):
            if count > 0:
                self._flush_module(module)

    def collect_metrics(self) -> SystemMetrics:
        """Collect current system performance metrics."""
        cpu_percent = psutil.cpu_percent(interval=1)
        cpu_cores = psutil.cpu_count(logical=True)
        mem = psutil.virtual_memory()
        disk = psutil.disk_usage('/')
        net_io = psutil.net_io_counters()

        # Calculate network delta since last collection
        net_sent_mb = (net_io.bytes_sent - self._network_io.bytes_sent) / (1024 * 1024)
        net_recv_mb = (net_io.bytes_recv - self._network_io.bytes_recv) / (1024 * 1024)
        self._network_io = net_io

        # Temperature (if available)
        temp = None
        try:
            temps = psutil.sensors_temperatures()
            if temps:
                # Take first available temperature sensor
                for name, entries in temps.items():
                    if entries:
                        temp = entries[0].current
                        break
        except Exception:
            pass

        metrics = SystemMetrics(
            timestamp=datetime.utcnow().isoformat(),
            cpu_percent=cpu_percent,
            cpu_cores=cpu_cores,
            ram_total_gb=mem.total / (1024**3),
            ram_used_gb=mem.used / (1024**3),
            ram_percent=mem.percent,
            disk_total_gb=disk.total / (1024**3),
            disk_used_gb=disk.used / (1024**3),
            disk_percent=disk.percent,
            network_sent_mb=net_sent_mb,
            network_recv_mb=net_recv_mb,
            temperature_celsius=temp,
            active_processes=len(psutil.pids())
        )

        self.metrics_history.append(metrics)
        # Resumen de mouse moves agregado por ciclo (30s)
        if self._mouse_moves_pending:
            self.persist_event("mouse", {
                "action": "moves_summary",
                "count": self._mouse_moves_pending,
            })
            self._mouse_moves_pending = 0
        self.persist_event("performance", asdict(metrics))
        self._cleanup_old_metrics()
        return metrics

    def _cleanup_old_metrics(self) -> None:
        """Remove metrics older than retention period."""
        cutoff = datetime.utcnow() - self.metrics_retention
        self.metrics_history = [
            m for m in self.metrics_history
            if datetime.fromisoformat(m.timestamp) > cutoff
        ]

    def get_performance_summary(self) -> Dict[str, Any]:
        """Get summary of performance over retention period."""
        if not self.metrics_history:
            return {}

        cpu_avg = sum(m.cpu_percent for m in self.metrics_history) / len(self.metrics_history)
        ram_avg = sum(m.ram_percent for m in self.metrics_history) / len(self.metrics_history)
        disk_trend = self.metrics_history[-1].disk_percent - self.metrics_history[0].disk_percent

        return {
            "cpu_avg_percent": round(cpu_avg, 2),
            "ram_avg_percent": round(ram_avg, 2),
            "disk_trend_percent": round(disk_trend, 2),
            "samples": len(self.metrics_history),
            "period_hours": self.metrics_retention.total_seconds() / 3600
        }

    def perform_cleanup(self) -> CleanupStats:
        """Perform safe cleanup of temporary files and caches."""
        temp_deleted = 0
        temp_freed = 0.0
        cache_freed = 0.0
        npm_freed = 0.0
        pm2_freed = 0.0

        # Windows temp directory
        if platform.system() == "Windows":
            temp_dir = os.environ.get("TEMP", "")
            if temp_dir and os.path.exists(temp_dir):
                try:
                    for item in os.listdir(temp_dir):
                        item_path = os.path.join(temp_dir, item)
                        try:
                            if os.path.isfile(item_path):
                                size = os.path.getsize(item_path)
                                os.remove(item_path)
                                temp_deleted += 1
                                temp_freed += size / (1024 * 1024)
                        except Exception:
                            pass
                except Exception:
                    pass

        # NPM cache (if npm exists)
        try:
            result = subprocess.run(
                ["npm", "cache", "clean", "--force"],
                capture_output=True,
                text=True,
                timeout=30
            )
            if result.returncode == 0:
                npm_freed = 50.0  # Estimate; npm doesn't report exact bytes
        except Exception:
            pass

        # PM2 logs cleanup
        try:
            pm2_log_dir = os.path.expanduser("~/.pm2/logs")
            if os.path.exists(pm2_log_dir):
                log_size_before = sum(
                    os.path.getsize(os.path.join(pm2_log_dir, f))
                    for f in os.listdir(pm2_log_dir)
                    if os.path.isfile(os.path.join(pm2_log_dir, f))
                )
                subprocess.run(["pm2", "flush"], capture_output=True, timeout=10)
                log_size_after = sum(
                    os.path.getsize(os.path.join(pm2_log_dir, f))
                    for f in os.listdir(pm2_log_dir)
                    if os.path.isfile(os.path.join(pm2_log_dir, f))
                )
                pm2_freed = (log_size_before - log_size_after) / (1024 * 1024)
        except Exception:
            pass

        # Python garbage collection
        gc.collect()

        total_freed = temp_freed + cache_freed + npm_freed + pm2_freed

        stats = CleanupStats(
            timestamp=datetime.utcnow().isoformat(),
            temp_files_deleted=temp_deleted,
            temp_space_freed_mb=round(temp_freed, 2),
            cache_freed_mb=round(cache_freed, 2),
            npm_cache_freed_mb=round(npm_freed, 2),
            pm2_logs_freed_mb=round(pm2_freed, 2),
            total_freed_mb=round(total_freed, 2)
        )

        self.last_cleanup_time = datetime.utcnow()
        self._cleanup_count += 1
        self.persist_event("cleanup", asdict(stats))
        return stats

    def track_usage(self, app_name: str, duration_seconds: float) -> UsageEvent:
        """Record application usage event."""
        try:
            proc = next(
                (p for p in psutil.process_iter(['name', 'cpu_percent', 'memory_info'])
                 if p.info['name'] == app_name),
                None
            )
            if proc:
                cpu = proc.info['cpu_percent'] or 0
                mem_mb = (proc.info['memory_info'].rss / (1024 * 1024)) if proc.info['memory_info'] else 0
            else:
                cpu = 0
                mem_mb = 0
        except Exception:
            cpu = 0
            mem_mb = 0

        event = UsageEvent(
            timestamp=datetime.utcnow().isoformat(),
            app_name=app_name,
            duration_seconds=duration_seconds,
            cpu_usage=cpu,
            memory_usage_mb=round(mem_mb, 2)
        )

        self.usage_events.append(event)
        self.persist_event("usage", asdict(event))
        return event

    def get_usage_summary(self, hours: int = 24) -> Dict[str, Any]:
        """Get summary of application usage over time window."""
        cutoff = datetime.utcnow() - timedelta(hours=hours)
        recent_events = [
            e for e in self.usage_events
            if datetime.fromisoformat(e.timestamp) > cutoff
        ]

        if not recent_events:
            return {}

        # Group by app
        app_usage: Dict[str, float] = {}
        for event in recent_events:
            app_usage[event.app_name] = app_usage.get(event.app_name, 0) + event.duration_seconds

        # Top apps by time
        top_apps = sorted(app_usage.items(), key=lambda x: x[1], reverse=True)[:10]

        return {
            "total_time_hours": round(sum(app_usage.values()) / 3600, 2),
            "unique_apps": len(app_usage),
            "top_apps": [{"app": app, "hours": round(seconds / 3600, 2)} for app, seconds in top_apps]
        }

    def calculate_carbon_footprint(self) -> Dict[str, float]:
        """
        Estimate carbon footprint based on energy consumption.
        Simple model: avg desktop PC ~100W idle, 200W under load.
        Uruguay grid: ~0.1 kg CO2 per kWh (estimate).
        """
        if not self.metrics_history:
            return {"co2_kg_last_hour": 0.0, "energy_kwh_last_hour": 0.0}

        # Average CPU load as proxy for power
        avg_cpu = sum(m.cpu_percent for m in self.metrics_history) / len(self.metrics_history)
        power_watts = 100 + (avg_cpu / 100) * 100  # 100W idle + up to 100W under load
        energy_kwh = (power_watts / 1000) * (self.metrics_retention.total_seconds() / 3600)
        co2_kg = energy_kwh * 0.1  # Uruguay grid estimate

        return {
            "co2_kg_last_hour": round(co2_kg, 4),
            "energy_kwh_last_hour": round(energy_kwh, 4),
            "avg_power_watts": round(power_watts, 2)
        }

    def should_cleanup(self) -> bool:
        """Check if cleanup should run based on time and disk usage."""
        if self.last_cleanup_time is None:
            return True

        time_since_cleanup = datetime.utcnow() - self.last_cleanup_time
        if time_since_cleanup > timedelta(hours=self.cleanup_interval_hours):
            return True

        # Also cleanup if disk is > 85% full
        disk = psutil.disk_usage('/')
        if disk.percent > 85:
            return True

        return False

    def get_optimization_suggestions(self) -> List[str]:
        """Generate suggestions based on current system state."""
        suggestions = []

        metrics = self.collect_metrics()

        if metrics.cpu_percent > 80:
            suggestions.append("CPU bajo alta carga. Considerá cerrar aplicaciones pesadas.")

        if metrics.ram_percent > 85:
            suggestions.append("RAM casi llena. Considerá cerrar aplicaciones o aumentar memoria.")

        if metrics.disk_percent > 85:
            suggestions.append("Disco casi lleno. Ejecutá limpieza profunda.")

        if metrics.temperature_celsius and metrics.temperature_celsius > 75:
            suggestions.append("Temperatura alta. Verificá ventilación o carga de trabajo.")

        if metrics.active_processes > 300:
            suggestions.append(f"Muchos procesos activos ({metrics.active_processes}). Revisá programas en background.")

        return suggestions

    def track_mouse_event(self, x: int, y: int, action: str, button: Optional[str] = None) -> Optional[MouseEvent]:
        """Record mouse event if mouse tracking is enabled."""
        if not self.modules_enabled.get("mouse", False):
            return None

        event = MouseEvent(
            timestamp=datetime.utcnow().isoformat(),
            x=x,
            y=y,
            action=action,
            button=button
        )
        self.mouse_events.append(event)
        # Moves son alta frecuencia — se agregan en resumen, no por evento
        if action == "move":
            self._mouse_moves_pending += 1
        else:
            self.persist_event("mouse", asdict(event))
        return event

    def track_keyboard_event(self, key: str, action: str, modifiers: List[str]) -> Optional[KeyboardEvent]:
        """Record keyboard event if keyboard tracking is enabled."""
        if not self.modules_enabled.get("keyboard", False):
            return None

        event = KeyboardEvent(
            timestamp=datetime.utcnow().isoformat(),
            key=key,
            action=action,
            modifiers=modifiers
        )
        self.keyboard_events.append(event)
        if action == "press":  # releases duplican info — solo presses
            self.persist_event("keyboard", asdict(event))
        return event

    def track_window_event(self, window_title: str, app_name: str, action: str) -> Optional[WindowEvent]:
        """Record window focus change if window tracking is enabled."""
        if not self.modules_enabled.get("window", False):
            return None

        event = WindowEvent(
            timestamp=datetime.utcnow().isoformat(),
            window_title=window_title,
            app_name=app_name,
            action=action
        )
        self.window_events.append(event)
        self.persist_event("window", asdict(event))
        return event

    def capture_screen(self, duration_seconds: float = 1.0) -> Optional[ScreenCaptureEvent]:
        """Capture screen locally if screen recording is enabled."""
        if not self.modules_enabled.get("screen", False):
            return None

        try:
            # Placeholder for screen capture logic
            # In production, this would use mss or similar library
            # For now, just create a placeholder event
            timestamp = datetime.utcnow().isoformat()
            file_path = f"screen_{timestamp.replace(':', '-')}.png"
            thumbnail_hash = hashlib.sha256(timestamp.encode()).hexdigest()[:16]

            event = ScreenCaptureEvent(
                timestamp=timestamp,
                file_path=file_path,
                duration_seconds=duration_seconds,
                thumbnail_hash=thumbnail_hash
            )
            self.screen_captures.append(event)
            self.persist_event("screen", asdict(event))
            return event
        except Exception as e:
            print(f"[PersonalAgent] Screen capture failed: {e}")
            return None

    def get_mouse_stats(self, hours: int = 24) -> Dict[str, Any]:
        """Get mouse usage statistics."""
        if not self.modules_enabled.get("mouse", False):
            return {}

        cutoff = datetime.utcnow() - timedelta(hours=hours)
        recent = [e for e in self.mouse_events if datetime.fromisoformat(e.timestamp) > cutoff]

        if not recent:
            return {}

        clicks = sum(1 for e in recent if e.action == "click")
        moves = sum(1 for e in recent if e.action == "move")

        return {
            "total_events": len(recent),
            "clicks": clicks,
            "moves": moves,
            "clicks_per_hour": round(clicks / hours, 2)
        }

    def get_keyboard_stats(self, hours: int = 24) -> Dict[str, Any]:
        """Get keyboard usage statistics."""
        if not self.modules_enabled.get("keyboard", False):
            return {}

        cutoff = datetime.utcnow() - timedelta(hours=hours)
        recent = [e for e in self.keyboard_events if datetime.fromisoformat(e.timestamp) > cutoff]

        if not recent:
            return {}

        key_frequency: Dict[str, int] = {}
        for event in recent:
            key_frequency[event.key] = key_frequency.get(event.key, 0) + 1

        top_keys = sorted(key_frequency.items(), key=lambda x: x[1], reverse=True)[:10]

        return {
            "total_events": len(recent),
            "keystrokes_per_hour": round(len(recent) / hours, 2),
            "top_keys": [{"key": k, "count": c} for k, c in top_keys]
        }

    def track_clipboard_event(self, content_length: int, content_hash: str) -> Optional[ClipboardEvent]:
        """Record clipboard change — solo metadata, nunca contenido."""
        if not self.modules_enabled.get("clipboard", False):
            return None
        event = ClipboardEvent(
            timestamp=datetime.utcnow().isoformat(),
            content_length=content_length,
            content_hash=content_hash,
        )
        self.clipboard_events.append(event)
        self.persist_event("clipboard", asdict(event))
        return event

    def sample_usage(self) -> None:
        """Sample top processes por CPU+memoria → UsageEvent (si 'usage' on)."""
        if not self.modules_enabled.get("usage", False):
            return
        try:
            procs = []
            for p in psutil.process_iter(['name', 'cpu_percent', 'memory_info']):
                try:
                    cpu = p.info.get('cpu_percent') or 0
                    mem = p.info.get('memory_info')
                    mem_mb = mem.rss / (1024 * 1024) if mem else 0
                    name = p.info.get('name') or 'unknown'
                    procs.append((name, cpu, mem_mb))
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    continue
            # Top 5 por cpu+mem normalizado
            procs.sort(key=lambda x: x[1] + x[2] / 100, reverse=True)
            for name, cpu, mem_mb in procs[:5]:
                ev = UsageEvent(
                    timestamp=datetime.utcnow().isoformat(),
                    app_name=name,
                    duration_seconds=30.0,  # intervalo del loop
                    cpu_usage=cpu,
                    memory_usage_mb=round(mem_mb, 2),
                )
                self.usage_events.append(ev)
                self.persist_event("usage", asdict(ev))
        except Exception:
            pass

    def sync_input_tracker(self) -> None:
        """Sincroniza listeners de input según módulos habilitados."""
        try:
            if self.input_tracker is None:
                try:
                    from .input_tracker import InputTracker
                except ImportError:
                    from input_tracker import InputTracker  # type: ignore
                self.input_tracker = InputTracker(self)
            self.input_tracker.sync_with_modules()
        except Exception as e:
            print(f"[PersonalAgent] Input tracker sync error: {e}")

    def module_counts(self) -> Dict[str, int]:
        """Conteo de registros recolectados por módulo (para el widget)."""
        return {
            "performance": len(self.metrics_history),
            "cleanup": self._cleanup_count,
            "usage": len(self.usage_events),
            "carbon": len(self.metrics_history),
            "filesystem": 1 if self.last_fs_audit else 0,
            "ui_observer": len(self.ui_observer.snapshots) if self.ui_observer else 0,
            "mouse": len(self.mouse_events),
            "keyboard": len(self.keyboard_events),
            "window": len(self.window_events) if self.window_events else (len(self.ui_observer.snapshots) if self.ui_observer else 0),
            "screen": len(self.screen_captures),
            "clipboard": len(self.clipboard_events),
        }

    def set_module_enabled(self, module_name: str, enabled: bool) -> None:
        """Enable or disable a telemetry module."""
        if module_name in self.modules_enabled:
            self.modules_enabled[module_name] = enabled
            print(f"[PersonalAgent] Module {module_name}: {'enabled' if enabled else 'disabled'}")
            # Inicializar módulos lazy al habilitarlos
            if enabled:
                if module_name == "filesystem" and self.filesystem_auditor is None:
                    self._init_filesystem_auditor()
                elif module_name == "ui_observer" and self.ui_observer is None:
                    self._init_ui_observer()

    def get_module_status(self) -> Dict[str, bool]:
        """Get the status of all modules."""
        return self.modules_enabled.copy()

    # ============ Auditor de Archivos ============

    def _init_filesystem_auditor(self) -> None:
        """Inicializa el auditor de archivos (lazy)."""
        try:
            try:
                from .filesystem_auditor import FilesystemAuditor
            except ImportError:
                from filesystem_auditor import FilesystemAuditor  # type: ignore
            self.filesystem_auditor = FilesystemAuditor()
            print("[PersonalAgent] Auditor de archivos inicializado")
        except Exception as e:
            print(f"[PersonalAgent] Error inicializando auditor: {e}")
            self.filesystem_auditor = None

    def run_filesystem_audit(self, root_path: str = "C:\\Users\\byebu\\Desktop",
                             max_files: int = 50000) -> Optional[Dict]:
        """Ejecuta una auditoría del sistema de archivos."""
        if not self.modules_enabled.get("filesystem", False):
            print("[PersonalAgent] Módulo filesystem deshabilitado")
            return None

        if self.filesystem_auditor is None:
            self._init_filesystem_auditor()
            if self.filesystem_auditor is None:
                return None

        print(f"[PersonalAgent] Auditando {root_path} ...")
        report = self.filesystem_auditor.scan(root_path, max_files=max_files)
        self.last_fs_audit = report

        summary = report.to_dict()
        print(f"[PersonalAgent] Auditoría completa: {summary}")
        self.persist_event("filesystem", summary)
        return summary

    def get_filesystem_audit_summary(self) -> Dict:
        """Obtiene el resumen de la última auditoría."""
        if self.last_fs_audit is None:
            return {}
        return self.last_fs_audit.to_dict()

    # ============ Observador de UI ============

    def _init_ui_observer(self) -> None:
        """Inicializa el observador de UI (lazy, Windows UIA)."""
        try:
            try:
                from .ui_observer import UIObserver
            except ImportError:
                from ui_observer import UIObserver  # type: ignore
            self.ui_observer = UIObserver()
            if self.ui_observer.is_available():
                print("[PersonalAgent] Observador de UI inicializado (UIA)")
            else:
                print("[PersonalAgent] UIA no disponible — observador limitado")
        except Exception as e:
            print(f"[PersonalAgent] Error inicializando observador UI: {e}")
            self.ui_observer = None

    def observe_screen_once(self) -> Optional[Dict]:
        """Toma un snapshot de la ventana activa."""
        if not self.modules_enabled.get("ui_observer", False):
            return None
        if self.ui_observer is None:
            self._init_ui_observer()
            if self.ui_observer is None:
                return None

        snap = self.ui_observer.get_active_window()
        if snap:
            return snap.to_dict()
        return None

    def get_ui_observation_summary(self, hours: int = 1) -> Dict:
        """Resumen de lo observado en pantalla."""
        if self.ui_observer is None:
            self._init_ui_observer()
            if self.ui_observer is None:
                return {}
        return self.ui_observer.get_observation_summary(hours)


# Standalone test
if __name__ == "__main__":
    agent = PersonalSystemAgent(backend_url="http://localhost:3102")

    print("=== Personal System Agent Test ===")
    print("\n[1] Collecting metrics...")
    metrics = agent.collect_metrics()
    print(f"CPU: {metrics.cpu_percent}% | RAM: {metrics.ram_percent}% | Disk: {metrics.disk_percent}%")

    print("\n[2] Performance summary...")
    summary = agent.get_performance_summary()
    print(summary)

    print("\n[3] Carbon footprint estimate...")
    carbon = agent.calculate_carbon_footprint()
    print(carbon)

    print("\n[4] Optimization suggestions...")
    suggestions = agent.get_optimization_suggestions()
    for s in suggestions:
        print(f"  - {s}")

    print("\n[5] Should cleanup?", agent.should_cleanup())
