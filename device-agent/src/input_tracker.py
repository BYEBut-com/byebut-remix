# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Input Tracker — mouse, teclado, portapapeles y screen capture local.

Todo opt-in por módulo, todo local. Sin uploads. Las dependencias
(pynput, mss, pyperclip) son opcionales — si faltan, el tracker queda idle.
"""

import hashlib
import os
import threading
import time
from datetime import datetime
from typing import Callable, Dict, Optional


class InputTracker:
    """Listeners de input del usuario — todos desactivados por defecto."""

    def __init__(self, agent):
        self.agent = agent  # PersonalSystemAgent — usa sus track_* methods
        self._listeners_started = False
        self._listener_threads: Dict[str, threading.Thread] = {}
        self._stop_event = threading.Event()
        self._clipboard_last = ""
        self._screen_dir = os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "data", "screen_captures"
        )

    def sync_with_modules(self) -> None:
        """Llamar periódicamente — arranca listeners según flags del agente."""
        mods = self.agent.modules_enabled
        if mods.get("mouse") and "mouse" not in self._listener_threads:
            self._start_mouse()
        if mods.get("keyboard") and "keyboard" not in self._listener_threads:
            self._start_keyboard()
        if mods.get("clipboard") and "clipboard" not in self._listener_threads:
            self._start_clipboard()
        if mods.get("screen") and "screen" not in self._listener_threads:
            self._start_screen_capture()

    # ---------- Mouse ----------

    def _start_mouse(self) -> None:
        try:
            from pynput import mouse
        except ImportError:
            print("[InputTracker] pynput no instalado — mouse tracking off")
            return

        def on_move(x, y):
            try:
                self.agent.track_mouse_event(x, y, "move")
            except Exception:
                pass

        def on_click(x, y, button, pressed):
            try:
                btn = getattr(button, "name", str(button))
                self.agent.track_mouse_event(x, y, "click" if pressed else "release", btn)
            except Exception:
                pass

        def on_scroll(x, y, dx, dy):
            try:
                self.agent.track_mouse_event(x, y, "scroll")
            except Exception:
                pass

        listener = mouse.Listener(on_move=on_move, on_click=on_click, on_scroll=on_scroll)
        t = threading.Thread(target=listener.start, daemon=True)
        t.start()
        self._listener_threads["mouse"] = t
        print("[InputTracker] Mouse tracking ON")

    # ---------- Keyboard ----------

    def _start_keyboard(self) -> None:
        try:
            from pynput import keyboard
        except ImportError:
            print("[InputTracker] pynput no instalado — keyboard tracking off")
            return

        def on_press(key):
            try:
                name = getattr(key, "char", None) or getattr(key, "name", str(key))
                mods = self._current_modifiers()
                self.agent.track_keyboard_event(name, "press", mods)
            except Exception:
                pass

        def on_release(key):
            try:
                name = getattr(key, "char", None) or getattr(key, "name", str(key))
                self.agent.track_keyboard_event(name, "release", [])
            except Exception:
                pass

        listener = keyboard.Listener(on_press=on_press, on_release=on_release)
        t = threading.Thread(target=listener.start, daemon=True)
        t.start()
        self._listener_threads["keyboard"] = t
        print("[InputTracker] Keyboard tracking ON")

    def _current_modifiers(self):
        try:
            import ctypes
            mods = []
            if ctypes.windll.user32.GetAsyncKeyState(0x11) & 0x8000:
                mods.append("ctrl")
            if ctypes.windll.user32.GetAsyncKeyState(0x10) & 0x8000:
                mods.append("shift")
            if ctypes.windll.user32.GetAsyncKeyState(0x12) & 0x8000:
                mods.append("alt")
            if ctypes.windll.user32.GetAsyncKeyState(0x5B) & 0x8000:
                mods.append("win")
            return mods
        except Exception:
            return []

    # ---------- Clipboard ----------

    def _start_clipboard(self) -> None:
        try:
            import pyperclip
        except ImportError:
            print("[InputTracker] pyperclip no instalado — clipboard tracking off")
            return

        def poll():
            while not self._stop_event.is_set():
                try:
                    content = pyperclip.paste()
                    if content and content != self._clipboard_last:
                        self._clipboard_last = content
                        h = hashlib.sha256(content.encode("utf-8", errors="ignore")).hexdigest()[:16]
                        # Solo guardamos hash + tamaño + timestamp — nunca el contenido
                        self.agent.track_clipboard_event(len(content), h)
                except Exception:
                    pass
                time.sleep(3)

        t = threading.Thread(target=poll, daemon=True)
        t.start()
        self._listener_threads["clipboard"] = t
        print("[InputTracker] Clipboard tracking ON (solo hashes, nunca contenido)")

    # ---------- Screen capture ----------

    def _start_screen_capture(self) -> None:
        try:
            import mss
            from PIL import Image
        except ImportError:
            print("[InputTracker] mss/Pillow no instalados — screen capture off")
            return

        os.makedirs(self._screen_dir, exist_ok=True)

        def capture_loop():
            interval = float(os.getenv("BYEBUT_SCREEN_INTERVAL_S", "10"))
            max_age_hours = float(os.getenv("BYEBUT_SCREEN_RETENTION_H", "24"))
            while not self._stop_event.is_set():
                try:
                    with mss.mss() as sct:
                        monitor = sct.monitors[1]  # monitor primario
                        shot = sct.grab(monitor)
                        img = Image.frombytes("RGB", shot.size, shot.bgra, "raw", "BGRX")
                        # Thumbnail chico para hash — no guardamos frame completo por defecto
                        thumb = img.resize((64, 36))
                        import io
                        buf = io.BytesIO()
                        thumb.save(buf, format="PNG")
                        data = buf.getvalue()
                        h = hashlib.sha256(data).hexdigest()[:16]

                        event = self.agent.capture_screen(duration_seconds=interval)
                        if event:
                            event.thumbnail_hash = h
                            # Guardar thumbnail local (privacidad: nunca sube)
                            fname = f"{event.timestamp.replace(':', '-')}_{h}.png"
                            thumb.save(os.path.join(self._screen_dir, fname))
                            self._cleanup_screen_dir(max_age_hours)
                except Exception as e:
                    print(f"[InputTracker] Screen capture error: {e}")
                time.sleep(interval)

        t = threading.Thread(target=capture_loop, daemon=True)
        t.start()
        self._listener_threads["screen"] = t
        print(f"[InputTracker] Screen capture ON (thumbnails locales, retención {os.getenv('BYEBUT_SCREEN_RETENTION_H', '24')}h)")

    def _cleanup_screen_dir(self, max_age_hours: float) -> None:
        """Borra thumbnails más viejos que max_age_hours."""
        try:
            cutoff = time.time() - max_age_hours * 3600
            for f in os.listdir(self._screen_dir):
                fp = os.path.join(self._screen_dir, f)
                if os.path.getmtime(fp) < cutoff:
                    os.remove(fp)
        except Exception:
            pass

    def stop(self) -> None:
        self._stop_event.set()
