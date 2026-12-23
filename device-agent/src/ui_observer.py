# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Observador de UI — "ve" qué está en pantalla e interpreta elementos.

Windows: usa la librería `uiautomation` (UI Automation API nativa).
Extrae: ventana activa, proceso, título y árbol de controles accesible
(botones, campos, menús, textos, links). Todo local — no graba video,
no captura frames: solo la estructura accesible que las apps exponen.

El objetivo: aprender qué app usás y cómo interactuás.
"""

import time
from dataclasses import dataclass, field, asdict
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any


@dataclass
class UIElement:
    """Un elemento de UI accesible."""
    name: str
    control_type: str  # Button, Edit, Text, MenuItem, etc.
    automation_id: str = ""
    class_name: str = ""
    bounding_rect: Optional[List[int]] = None
    enabled: bool = True
    depth: int = 0


@dataclass
class WindowSnapshot:
    """Snapshot de la ventana activa."""
    timestamp: str
    process_name: str
    window_title: str
    pid: int
    elements: List[UIElement] = field(default_factory=list)
    element_count: int = 0
    snapshot_duration_ms: float = 0.0

    def to_dict(self) -> Dict:
        return {
            "timestamp": self.timestamp,
            "process": self.process_name,
            "title": self.window_title,
            "pid": self.pid,
            "element_count": self.element_count,
            "snapshot_ms": round(self.snapshot_duration_ms, 2),
            "top_elements": [asdict(e) for e in self.elements[:20]],
        }


@dataclass
class UIEvent:
    """Evento de interacción con UI."""
    timestamp: str
    event_type: str  # focus, invoke, value_change, selection
    element_name: str
    element_type: str
    window_title: str
    process_name: str


class UIObserver:
    """Observa la UI del escritorio via Windows UI Automation."""

    # Tipos de control que nos interesan
    INTERESTING_TYPES = {
        "ButtonControl", "EditControl", "TextControl", "MenuItemControl",
        "MenuControl", "TabItemControl", "ComboBoxControl", "CheckBoxControl",
        "RadioButtonControl", "HyperlinkControl", "ListItemControl",
        "TreeItemControl", "DataItemControl", "DocumentControl", "PaneControl",
        "GroupControl", "ToolBarControl", "SliderControl", "SpinnerControl",
        "DataGridControl", "CustomControl", "WindowControl",
    }

    def __init__(self, max_elements_per_snapshot: int = 200,
                 max_depth: int = 6):
        self.max_elements = max_elements_per_snapshot
        self.max_depth = max_depth
        self.snapshots: List[WindowSnapshot] = []
        self.events: List[UIEvent] = []
        self._uia = None
        self._available = False
        self._init_uia()

    def _init_uia(self) -> bool:
        """Inicializa uiautomation. Solo funciona en Windows."""
        try:
            import uiautomation as auto
            self._uia = auto
            self._available = True
            return True
        except Exception as e:
            print(f"[UIObserver] uiautomation no disponible: {e}")
            self._available = False
            return False

    def is_available(self) -> bool:
        return self._available

    def get_active_window(self) -> Optional[WindowSnapshot]:
        """Captura el árbol accesible de la ventana con foco."""
        if not self._available:
            return None

        start = time.time()
        try:
            wnd = self._uia.GetForegroundControl()
            if wnd is None:
                return None

            # Subir hasta la ventana top-level si el control es hijo
            top = wnd
            try:
                while top and top.ControlTypeName != "WindowControl":
                    parent = top.GetParentControl()
                    if parent is None or parent == top:
                        break
                    top = parent
            except Exception:
                pass

            elements = self._walk_element(top, depth=0)
            elements = elements[: self.max_elements]

            snap = WindowSnapshot(
                timestamp=datetime.utcnow().isoformat(),
                process_name=self._get_process_name(top),
                window_title=self._get_window_title(top),
                pid=self._get_pid(top),
                elements=elements,
                element_count=len(elements),
                snapshot_duration_ms=(time.time() - start) * 1000,
            )
            self.snapshots.append(snap)
            return snap
        except Exception as e:
            print(f"[UIObserver] Error capturando ventana: {e}")
            return None

    def _walk_element(self, control, depth: int) -> List[UIElement]:
        """Recorre el árbol de controles accesibles (BFS limitado)."""
        results: List[UIElement] = []
        queue = [(control, depth)]

        while queue and len(results) < self.max_elements:
            ctrl, d = queue.pop(0)
            if d > self.max_depth:
                continue

            try:
                ctype = ctrl.ControlTypeName
                if ctype in self.INTERESTING_TYPES and d > 0:
                    try:
                        rect = ctrl.BoundingRectangle
                        bounding = [
                            int(rect.left), int(rect.top),
                            int(rect.right() - rect.left()),
                            int(rect.bottom() - rect.top()),
                        ]
                    except Exception:
                        bounding = None

                    results.append(UIElement(
                        name=(ctrl.Name or "")[:100],
                        control_type=ctype,
                        automation_id=ctrl.AutomationId or "",
                        class_name=ctrl.ClassName or "",
                        bounding_rect=bounding,
                        enabled=ctrl.IsEnabled,
                        depth=d,
                    ))

                # Encolar hijos
                try:
                    child = ctrl.GetFirstChildControl()
                    count = 0
                    while child is not None and count < 30:
                        queue.append((child, d + 1))
                        child = child.GetNextSiblingControl()
                        count += 1
                except Exception:
                    pass
            except Exception:
                continue

        return results

    def _get_process_name(self, control) -> str:
        try:
            pid = control.ProcessId
            import psutil
            return psutil.Process(pid).name()
        except Exception:
            return "unknown"

    def _get_window_title(self, control) -> str:
        try:
            return control.Name or ""
        except Exception:
            return ""

    def _get_pid(self, control) -> int:
        try:
            return control.ProcessId
        except Exception:
            return 0

    def observe_for_seconds(self, duration_s: float = 5.0,
                            interval_s: float = 2.0) -> List[WindowSnapshot]:
        """Observa la ventana activa por un período."""
        snaps = []
        end = time.time() + duration_s
        while time.time() < end:
            snap = self.get_active_window()
            if snap:
                snaps.append(snap)
            time.sleep(interval_s)
        return snaps

    def get_observation_summary(self, hours: int = 1) -> Dict[str, Any]:
        """Resumen de lo observado en las últimas N horas."""
        cutoff = datetime.utcnow() - timedelta(hours=hours)
        recent = [s for s in self.snapshots if datetime.fromisoformat(s.timestamp) > cutoff]

        if not recent:
            return {"snapshots": 0}

        app_counts: Dict[str, int] = {}
        element_types: Dict[str, int] = {}
        for s in recent:
            app_counts[s.process_name] = app_counts.get(s.process_name, 0) + 1
            for el in s.elements:
                element_types[el.control_type] = element_types.get(el.control_type, 0) + 1

        top_apps = sorted(app_counts.items(), key=lambda x: x[1], reverse=True)[:10]
        top_types = sorted(element_types.items(), key=lambda x: x[1], reverse=True)[:10]

        return {
            "snapshots": len(recent),
            "unique_apps": len(app_counts),
            "top_apps": [{"app": a, "snapshots": c} for a, c in top_apps],
            "top_element_types": [{"type": t, "count": c} for t, c in top_types],
            "total_elements_seen": sum(s.element_count for s in recent),
        }

    def cleanup_old_snapshots(self, hours: int = 24) -> None:
        """Limpia snapshots viejos para no acumular memoria."""
        cutoff = datetime.utcnow() - timedelta(hours=hours)
        self.snapshots = [s for s in self.snapshots if datetime.fromisoformat(s.timestamp) > cutoff]
        self.events = [e for e in self.events if datetime.fromisoformat(e.timestamp) > cutoff]


# Standalone test
if __name__ == "__main__":
    observer = UIObserver()
    print("=== UI Observer Test ===")
    print(f"uiautomation disponible: {observer.is_available()}")

    if observer.is_available():
        snap = observer.get_active_window()
        if snap:
            print(f"\nVentana activa: {snap.process_name} — {snap.window_title[:60]}")
            print(f"Elementos encontrados: {snap.element_count}")
            print("\nTop 15 elementos:")
            for el in snap.elements[:15]:
                print(f"  [{el.control_type}] {el.name[:60]}")
        else:
            print("No se pudo capturar ventana activa")
