# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Personal System Widget - Tray Icon with Dashboard Control

Windows system tray widget for the Personal System Agent.
Allows toggling individual modules, viewing metrics, and controlling the agent.
"""

import os
import re
import subprocess
import threading
import time
from typing import Dict, Optional, Callable
from dataclasses import dataclass

from local_swarm_chat import LocalSwarmChatClient

try:
    import pystray
    from PIL import Image, ImageDraw
    PYSTRAY_AVAILABLE = True
except ImportError:
    PYSTRAY_AVAILABLE = False

try:
    import tkinter as tk
    from tkinter import ttk, filedialog
    TKINTER_AVAILABLE = True
except ImportError:
    TKINTER_AVAILABLE = False


@dataclass
class ModuleStatus:
    """Status of a telemetry module."""
    name: str
    enabled: bool
    active: bool
    metrics_collected: int
    last_updated: str


class PersonalSystemWidget:
    """System tray widget for Personal System Agent."""

    def __init__(self, on_shutdown: Optional[Callable] = None,
                 metrics_provider: Optional[Callable] = None):
        self.on_shutdown = on_shutdown
        self.metrics_provider = metrics_provider  # callable -> dict métricas live
        self.modules: Dict[str, ModuleStatus] = {}
        self.icon: Optional[pystray.Icon] = None
        self.running = False

        # Initialize default modules
        self._init_modules()

    def _init_modules(self) -> None:
        """Initialize default telemetry modules (nombres en español)."""
        self.modules = {
            "performance": ModuleStatus("Rendimiento", True, False, 0, ""),
            "cleanup": ModuleStatus("Limpieza", True, False, 0, ""),
            "usage": ModuleStatus("Uso de Apps", True, False, 0, ""),
            "carbon": ModuleStatus("Huella de Carbono", True, False, 0, ""),
            "filesystem": ModuleStatus("Auditoría de Archivos", True, False, 0, ""),
            "ui_observer": ModuleStatus("Observador de Pantalla", True, False, 0, ""),
            "mouse": ModuleStatus("Mouse", True, False, 0, ""),
            "keyboard": ModuleStatus("Teclado", True, False, 0, ""),
            "window": ModuleStatus("Ventanas", True, False, 0, ""),
            "screen": ModuleStatus("Grabación de Pantalla", True, False, 0, ""),
            "clipboard": ModuleStatus("Portapapeles", True, False, 0, ""),
            "network": ModuleStatus("Red Detallada", True, False, 0, ""),
            "audio": ModuleStatus("Audio Ambiente", True, False, 0, ""),
            "posture": ModuleStatus("Postura", True, False, 0, ""),
            "productivity": ModuleStatus("Productividad", True, False, 0, ""),
            "focus": ModuleStatus("Tiempo de Enfoque", True, False, 0, ""),
            "stress": ModuleStatus("Estrés", True, False, 0, ""),
            "burnout": ModuleStatus("Burnout", True, False, 0, ""),
            "creative_flow": ModuleStatus("Flujo Creativo", True, False, 0, ""),
            "learning": ModuleStatus("Aprendizaje", True, False, 0, ""),
            "debugging": ModuleStatus("Sesiones de Debug", True, False, 0, ""),
            "meeting": ModuleStatus("Reuniones", True, False, 0, ""),
        }

    def _create_icon_image(self) -> Image.Image:
        """Create the tray icon image."""
        # Simple "B" icon for ByeBut
        width = 64
        height = 64
        image = Image.new('RGB', (width, height), color=(11, 15, 25))
        draw = ImageDraw.Draw(image)

        # Draw "B" in cyan
        draw.text((20, 10), "B", fill=(0, 255, 255))

        return image

    def _create_menu(self) -> pystray.Menu:
        """Create the context menu."""
        items = []

        # Module toggles — el check indica estado, el texto es el nombre
        for key, module in self.modules.items():
            items.append(
                pystray.MenuItem(
                    module.name,
                    lambda k=key: self._toggle_module(k),
                    checked=lambda m=module: m.enabled
                )
            )

        items.append(pystray.Menu.SEPARATOR)

        # Dashboard
        items.append(pystray.MenuItem("Panel Personal", self._open_dashboard))

        # Chat con el LLM
        items.append(pystray.MenuItem("Chat ByeBut", self._open_chat))

        # Metrics summary
        items.append(pystray.MenuItem("Resumen de Métricas", self._show_metrics))

        items.append(pystray.Menu.SEPARATOR)

        # Exit
        items.append(pystray.MenuItem("Exit", self._exit))

        return pystray.Menu(*items)

    def _toggle_module(self, module_name: str) -> None:
        """Toggle a module on/off and propagate to the agent."""
        if module_name in self.modules:
            self.modules[module_name].enabled = not self.modules[module_name].enabled
            enabled = self.modules[module_name].enabled
            print(f"[Widget] Module {module_name}: {enabled}")
            # Propagar al agente si hay callback
            try:
                self._update_modules_callback({module_name: enabled})
            except Exception as e:
                print(f"[Widget] Error propagating toggle: {e}")
            # Refrescar checks del menú
            try:
                if self.icon:
                    self.icon.update_menu()
            except Exception:
                pass

    def _open_dashboard(self) -> None:
        """Open the dashboard window in its own thread (tkinter mainloop)."""
        if not TKINTER_AVAILABLE:
            print("[Widget] Tkinter not available - cannot open dashboard")
            return

        def run_dashboard():
            try:
                DashboardWindow(
                    self.modules,
                    self._update_modules_callback,
                    metrics_provider=self.metrics_provider,
                ).run()
            except Exception as e:
                print(f"[Widget] Dashboard error: {e}")

        thread = threading.Thread(target=run_dashboard, daemon=True)
        thread.start()

    def _open_chat(self) -> None:
        """Open the ByeBut chat window (LLM sidecar + local executor)."""
        if not TKINTER_AVAILABLE:
            print("[Widget] Tkinter not available - cannot open chat")
            return

        def run_chat():
            try:
                try:
                    from .chat_window import ChatWindow
                except ImportError:
                    from chat_window import ChatWindow  # type: ignore
                ChatWindow().run()
            except Exception as e:
                print(f"[Widget] Chat error: {e}")

        thread = threading.Thread(target=run_chat, daemon=True)
        thread.start()

    def _show_metrics(self) -> None:
        """Show metrics summary in a popup."""
        summary = "\n".join([
            f"{m.name}: {m.metrics_collected} metrics" + (f" (active)" if m.active else "")
            for m in self.modules.values()
        ])
        print(f"[Widget] Metrics Summary:\n{summary}")

    def _update_modules_callback(self, updates: Dict[str, bool]) -> None:
        """Callback from dashboard to update module status."""
        for key, enabled in updates.items():
            if key in self.modules:
                self.modules[key].enabled = enabled

    def _exit(self) -> None:
        """Exit the widget."""
        self.running = False
        if self.icon:
            self.icon.stop()
        if self.on_shutdown:
            self.on_shutdown()

    def update_module_status(self, module_name: str, active: bool, metrics_count: int) -> None:
        """Update the status of a module."""
        if module_name in self.modules:
            self.modules[module_name].active = active
            self.modules[module_name].metrics_collected = metrics_count
            self.modules[module_name].last_updated = time.strftime("%H:%M:%S")

    def start(self) -> None:
        """Start the tray icon."""
        if not PYSTRAY_AVAILABLE:
            print("[Widget] pystray not available - widget disabled")
            return

        self.running = True
        icon_image = self._create_icon_image()
        menu = self._create_menu()

        self.icon = pystray.Icon(
            "ByeBut Personal Agent",
            icon_image,
            menu=menu
        )

        # Run in a separate thread to avoid blocking
        def run_icon():
            self.icon.run()

        thread = threading.Thread(target=run_icon, daemon=True)
        thread.start()

        print("[Widget] Tray icon started")

    def stop(self) -> None:
        """Stop the tray icon."""
        self.running = False
        if self.icon:
            self.icon.stop()


class DashboardWindow:
    """Dashboard window for module control + live metrics."""

    def __init__(self, modules: Dict[str, ModuleStatus], callback: Callable[[Dict[str, bool]], None],
                 metrics_provider: Optional[Callable] = None):
        self.modules = modules
        self.callback = callback
        self.metrics_provider = metrics_provider

        self.root = tk.Tk()
        self.root.title("ByeBut — Panel Personal")
        self.root.geometry("640x720")
        self.root.configure(bg="#0B0F19")

        self._create_ui()

    def _create_ui(self) -> None:
        """Create the dashboard UI with tabs for Módulos and Chat Swarm Local."""
        self.chat_client = LocalSwarmChatClient()

        # Header
        header = tk.Label(
            self.root,
            text="ByeBut — Panel Personal",
            font=("Arial", 16, "bold"),
            bg="#0B0F19",
            fg="#00FFFF"
        )
        header.pack(pady=(10, 4))

        notebook = ttk.Notebook(self.root)
        notebook.pack(fill=tk.BOTH, expand=True, padx=10, pady=(0, 8))

        tab_modules = tk.Frame(notebook, bg="#0B0F19")
        tab_chat = tk.Frame(notebook, bg="#0B0F19")
        notebook.add(tab_modules, text="Módulos y Métricas")
        notebook.add(tab_chat, text="Chat Swarm (Local)")

        # === TAB 1: Módulos y Métricas ===
        self.metrics_frame = tk.Frame(tab_modules, bg="#1A1D2E", padx=10, pady=8)
        self.metrics_frame.pack(fill=tk.X, padx=10, pady=(8, 8))

        self.metrics_label = tk.Label(
            self.metrics_frame,
            text="Cargando métricas...",
            font=("Consolas", 10),
            bg="#1A1D2E",
            fg="#7FFF9F",
            justify=tk.LEFT,
            anchor="w"
        )
        self.metrics_label.pack(fill=tk.X)

        self._refresh_metrics()

        # Lista scrolleable de módulos
        canvas_frame = tk.Frame(tab_modules, bg="#0B0F19")
        canvas_frame.pack(fill=tk.BOTH, expand=True, padx=10)

        canvas = tk.Canvas(canvas_frame, bg="#0B0F19", highlightthickness=0)
        scrollbar = ttk.Scrollbar(canvas_frame, orient="vertical", command=canvas.yview)
        scrollable_frame = tk.Frame(canvas, bg="#0B0F19")

        scrollable_frame.bind(
            "<Configure>",
            lambda e: canvas.configure(scrollregion=canvas.bbox("all"))
        )
        canvas.create_window((0, 0), window=scrollable_frame, anchor="nw")
        canvas.configure(yscrollcommand=scrollbar.set)

        canvas.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        scrollbar.pack(side=tk.RIGHT, fill=tk.Y)

        # Mouse wheel scrolling
        canvas.bind_all("<MouseWheel>", lambda e: canvas.yview_scroll(int(-1 * (e.delta / 120)), "units"))

        self.checkboxes = {}

        for key, module in self.modules.items():
            row = tk.Frame(scrollable_frame, bg="#0B0F19")
            row.pack(fill=tk.X, pady=2)

            var = tk.BooleanVar(value=module.enabled)
            checkbox = tk.Checkbutton(
                row,
                text=module.name,
                variable=var,
                bg="#0B0F19",
                fg="white",
                selectcolor="#1A1D2E",
                activebackground="#0B0F19",
                activeforeground="white"
            )
            checkbox.pack(side=tk.LEFT, padx=5)

            status_label = tk.Label(
                row,
                text=f"{module.metrics_collected} métricas",
                bg="#0B0F19",
                fg="#888888"
            )
            status_label.pack(side=tk.RIGHT, padx=5)

            self.checkboxes[key] = var

        # Buttons (Tab 1)
        button_frame = tk.Frame(tab_modules, bg="#0B0F19")
        button_frame.pack(pady=10)

        apply_btn = tk.Button(
            button_frame,
            text="Aplicar Cambios",
            command=self._apply_changes,
            bg="#00FFFF",
            fg="#0B0F19",
            font=("Arial", 10, "bold")
        )
        apply_btn.pack(side=tk.LEFT, padx=5)

        close_btn = tk.Button(
            button_frame,
            text="Cerrar",
            command=self.root.destroy,
            bg="#333333",
            fg="white"
        )
        close_btn.pack(side=tk.LEFT, padx=5)

        # === TAB 2: Chat Swarm (Local-First) ===
        self._build_chat_tab(tab_chat)

    def _build_chat_tab(self, parent: tk.Frame) -> None:
        """Construye la pestaña de chat local-first con el Swarm."""
        top_bar = tk.Frame(parent, bg="#1A1D2E", padx=8, pady=6)
        top_bar.pack(fill=tk.X, padx=8, pady=(8, 4))

        tk.Label(top_bar, text="Modo:", bg="#1A1D2E", fg="#00FFFF", font=("Arial", 9, "bold")).pack(side=tk.LEFT)
        self.chat_mode_var = tk.StringVar(value="local_llm")
        mode_menu = ttk.Combobox(
            top_bar,
            textvariable=self.chat_mode_var,
            values=["local_llm", "local_swarm", "local_goal", "web"],
            state="readonly",
            width=14,
        )
        mode_menu.pack(side=tk.LEFT, padx=6)

        self.include_ctx_var = tk.BooleanVar(value=True)
        tk.Checkbutton(
            top_bar,
            text="Incluir métricas locales",
            variable=self.include_ctx_var,
            bg="#1A1D2E",
            fg="white",
            selectcolor="#0B0F19",
            activebackground="#1A1D2E",
            activeforeground="white",
        ).pack(side=tk.RIGHT)

        self.chat_log = tk.Text(
            parent,
            bg="#111625",
            fg="#E2E8F0",
            font=("Consolas", 10),
            wrap=tk.WORD,
            state=tk.DISABLED,
            padx=8,
            pady=8,
        )
        self.chat_log.tag_configure("header", foreground="#00FFFF", font=("Consolas", 10, "bold"))
        self.chat_log.tag_configure("ok", foreground="#7FFF9F", font=("Consolas", 10, "bold"))
        self.chat_log.tag_configure("err", foreground="#FF6B6B", font=("Consolas", 10, "bold"))
        self.chat_log.tag_configure("link", foreground="#38BDF8", underline=True)
        self.chat_log.tag_bind("link", "<Enter>", lambda _e: self.chat_log.configure(cursor="hand2"))
        self.chat_log.tag_bind("link", "<Leave>", lambda _e: self.chat_log.configure(cursor=""))
        self.chat_log.tag_bind("link", "<Button-1>", self._on_link_click)
        self.chat_log.pack(fill=tk.BOTH, expand=True, padx=8, pady=4)

        for item in self.chat_client.load_history(limit=30):
            prefix = "Vos" if item.get("role") == "user" else f"ByeBut ({item.get('mode', 'local')})"
            self._append_chat_line(f"{prefix}: {item.get('text', '')}\n")

        input_frame = tk.Frame(parent, bg="#0B0F19")
        input_frame.pack(fill=tk.X, padx=8, pady=(4, 8))

        self.plus_btn = tk.Button(
            input_frame,
            text="+",
            command=self._show_plus_menu,
            bg="#1A1D2E",
            fg="#00FFFF",
            font=("Arial", 11, "bold"),
            width=3,
        )
        self.plus_btn.pack(side=tk.LEFT, padx=(0, 6))

        self.chat_entry = tk.Entry(
            input_frame,
            bg="#1A1D2E",
            fg="white",
            insertbackground="#00FFFF",
            font=("Arial", 10),
        )
        self.chat_entry.pack(side=tk.LEFT, fill=tk.X, expand=True, padx=(0, 6), ipady=4)
        self.chat_entry.bind("<Return>", lambda _e: self._send_chat())

        self.send_btn = tk.Button(
            input_frame,
            text="Enviar",
            command=self._send_chat,
            bg="#00FFFF",
            fg="#0B0F19",
            font=("Arial", 10, "bold"),
        )
        self.send_btn.pack(side=tk.RIGHT)

    def _insert_token(self, token: str) -> None:
        """Inserta un token (@mención, archivo o carpeta) en el input del chat."""
        current = self.chat_entry.get()
        prefix = " " if current and not current.endswith(" ") else ""
        self.chat_entry.insert(tk.END, f"{prefix}{token} ")
        self.chat_entry.focus_set()

    def _pick_file(self) -> None:
        path = filedialog.askopenfilename(title="Seleccionar archivo")
        if path:
            self._insert_token(f"@archivo:{path}")

    def _pick_folder(self) -> None:
        path = filedialog.askdirectory(title="Seleccionar carpeta")
        if path:
            self._insert_token(f"@carpeta:{path}")

    def _show_plus_menu(self) -> None:
        """Despliega el menú '+' en español (Navegador, Acción, Menciones, Carpetas, Archivos)."""
        menu = tk.Menu(self.root, tearoff=0, bg="#1A1D2E", fg="white", activebackground="#00FFFF", activeforeground="#0B0F19")
        menu.add_command(label="🌐 Navegador", command=lambda: self._insert_token("@navegador"))
        menu.add_command(label="⚡ Acción", command=lambda: self._insert_token("@accion"))

        mentions_menu = tk.Menu(menu, tearoff=0, bg="#1A1D2E", fg="white", activebackground="#00FFFF", activeforeground="#0B0F19")
        for agent in ("PlanningAgent", "CodeGenerationAgent", "PatchAgent", "InsightsAgent", "WorkspaceWriterAgent"):
            mentions_menu.add_command(label=f"@{agent}", command=lambda a=agent: self._insert_token(f"@{a}"))
        menu.add_cascade(label="👤 Menciones", menu=mentions_menu)

        menu.add_separator()
        menu.add_command(label="📁 Carpetas", command=self._pick_folder)
        menu.add_command(label="📄 Archivos", command=self._pick_file)

        x = self.plus_btn.winfo_rootx()
        y = self.plus_btn.winfo_rooty() - 120
        menu.tk_popup(x, y)

    def _on_link_click(self, event: tk.Event) -> None:
        """Abre el archivo clickeado en VS Code o con el visor de Windows."""
        idx = self.chat_log.index(f"@{event.x},{event.y}")
        ranges = self.chat_log.tag_ranges("link")
        for i in range(0, len(ranges), 2):
            if self.chat_log.compare(ranges[i], "<=", idx) and self.chat_log.compare(idx, "<=", ranges[i + 1]):
                path = self.chat_log.get(ranges[i], ranges[i + 1]).strip()
                if not os.path.isabs(path):
                    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
                    path = os.path.join(repo_root, path)
                if os.path.exists(path):
                    try:
                        subprocess.Popen(["code", path], shell=True)
                    except Exception:
                        os.startfile(path)
                break

    def _append_chat_line(self, text: str, tag: Optional[str] = None) -> None:
        self.chat_log.configure(state=tk.NORMAL)
        if tag:
            self.chat_log.insert(tk.END, text + "\n", tag)
        else:
            # Resaltar rutas de archivos como links clickeables
            pattern = re.compile(r'((?:[A-Za-z]:\\|[\w.-]+/)[\w./\\-]+\.(?:py|ts|tsx|js|mjs|rs|md|json|sql|toml|cjs))')
            pos = 0
            for m in pattern.finditer(text):
                if m.start() > pos:
                    self.chat_log.insert(tk.END, text[pos:m.start()])
                self.chat_log.insert(tk.END, m.group(1), "link")
                pos = m.end()
            if pos < len(text):
                self.chat_log.insert(tk.END, text[pos:])
            self.chat_log.insert(tk.END, "\n")
        self.chat_log.see(tk.END)
        self.chat_log.configure(state=tk.DISABLED)

    def _poll_goal_loop(self, task_id: str) -> None:
        """Hace polling de un goal local hasta que termine y muestra el reporte estructurado."""
        for _ in range(48):  # hasta ~2 min
            time.sleep(2.5)
            try:
                data = self.chat_client.poll_goal(task_id)
                status = str(data.get("status", "")).upper()
                if status in ("COMPLETED", "SUCCEEDED", "DONE", "FAILED", "ERROR", "CANCELLED"):
                    summary = data.get("summary") or data.get("plan") or "Ejecución finalizada."
                    output = data.get("output") or data.get("result") or "(sin output)"
                    tag = "ok" if status in ("COMPLETED", "SUCCEEDED", "DONE") else "err"
                    def _render() -> None:
                        self._append_chat_line(f"─── Goal {task_id} [{status}] ───", tag)
                        self._append_chat_line("Qué se realizó:", "header")
                        self._append_chat_line(f"  {summary}")
                        self._append_chat_line("Output:", "header")
                        self._append_chat_line(f"  {output}")
                        self._append_chat_line("Estado:", "header")
                        self._append_chat_line(f"  {status} (verificado en :8084)\n", tag)
                    self.root.after(0, _render)
                    return
            except Exception as e:
                if "404" in str(e):
                    self.root.after(0, lambda: self._append_chat_line(
                        f"─── Goal {task_id}: ya no está en memoria de :8084 (finalizado o sidecar reiniciado) ───\n", "err"
                    ))
                    return

    def _send_chat(self) -> None:
        prompt = self.chat_entry.get().strip()
        if not prompt:
            return
        self.chat_entry.delete(0, tk.END)
        mode = self.chat_mode_var.get()
        self._append_chat_line(f"Vos [{mode}]: {prompt}", "header")

        ctx = None
        if self.include_ctx_var.get() and self.metrics_provider:
            try:
                ctx = self.metrics_provider()
            except Exception:
                ctx = None

        self.send_btn.configure(state=tk.DISABLED, text="...")

        def _worker() -> None:
            reply = self.chat_client.send_message(prompt, mode=mode, local_context=ctx)
            def _finish() -> None:
                self._append_chat_line(f"ByeBut [{mode}]: {reply}\n")
                self.send_btn.configure(state=tk.NORMAL, text="Enviar")
            try:
                self.root.after(0, _finish)
            except Exception:
                pass
            if mode == "local_goal":
                m = re.search(r"ID:\s*([A-Za-z0-9-]+)", reply)
                if m and m.group(1) != "enqueued":
                    threading.Thread(target=self._poll_goal_loop, args=(m.group(1),), daemon=True).start()

        threading.Thread(target=_worker, daemon=True).start()

    def _refresh_metrics(self) -> None:
        """Actualiza el panel de métricas en vivo (cada 2s)."""
        if not self.metrics_provider:
            return
        try:
            m = self.metrics_provider()
            if m:
                text = (
                    f"CPU: {m.get('cpu_percent', 0):.0f}%   "
                    f"RAM: {m.get('ram_percent', 0):.0f}%   "
                    f"Disco: {m.get('disk_percent', 0):.0f}%   "
                    f"Procesos: {m.get('active_processes', 0)}\n"
                    f"Temp: {m.get('temperature_celsius') or 'N/A'}°C   "
                    f"Red ↓{m.get('network_recv_mb', 0):.1f}MB ↑{m.get('network_sent_mb', 0):.1f}MB"
                )
                self.metrics_label.config(text=text)
        except Exception:
            pass
        # Reagendar
        try:
            self.root.after(2000, self._refresh_metrics)
        except Exception:
            pass

    def _apply_changes(self) -> None:
        """Apply changes from checkboxes."""
        updates = {}
        for key, var in self.checkboxes.items():
            updates[key] = var.get()

        self.callback(updates)
        print("[Dashboard] Changes applied")
        self.root.destroy()

    def run(self) -> None:
        """Run the dashboard window."""
        self.root.mainloop()


# Standalone test
if __name__ == "__main__":
    widget = PersonalSystemWidget()

    def on_shutdown():
        print("[Test] Shutdown callback")

    widget.on_shutdown = on_shutdown

    print("=== Personal System Widget Test ===")
    print("Available modules:")
    for key, module in widget.modules.items():
        print(f"  - {module.name}: {'enabled' if module.enabled else 'disabled'}")

    if PYSTRAY_AVAILABLE:
        print("\nStarting tray icon (Ctrl+C to exit)...")
        widget.start()
        try:
            while widget.running:
                time.sleep(1)
        except KeyboardInterrupt:
            widget.stop()
    else:
        print("\npystray not available - opening dashboard only...")
        if TKINTER_AVAILABLE:
            DashboardWindow(widget.modules, widget._update_modules_callback).run()
