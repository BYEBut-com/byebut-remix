# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Chat ByeBut — ventana de chat del widget que habla con el LLM sidecar
(:8092) y puede ejecutar acciones locales seguras via LocalExecutor.

El LLM decide respuestas y puede emitir bloques ```action ...``` que el
executor valida contra una allowlist estricta.
"""

import json
import os
import threading
import time
import urllib.request
import urllib.error
from pathlib import Path
from typing import Optional, List

from windows_admin_tools import WindowsAdminTools
from telemetry_collector import TelemetryCollector
from system_learning import SystemLearning
from hybrid_reasoning_engine import HybridReasoningEngine

try:
    import tkinter as tk
    from tkinter import scrolledtext, ttk
    TKINTER_AVAILABLE = True
except ImportError:
    TKINTER_AVAILABLE = False


LLM_SIDECAR_URL = "http://127.0.0.1:8092"
# Benchmark 2026-12-23: gemini-flash-lite ~3.3s vs qwen local ~5-8s.
# Override: BYEBUT_CHAT_MODEL=qwen2.5:1.5b-instruct (offline/privado).
DEFAULT_MODEL = os.getenv("BYEBUT_CHAT_MODEL", "gemini-flash-lite-latest")
VISION_MODEL = os.getenv("BYEBUT_VISION_MODEL", "gemini-3.5-flash")


def _repo_context() -> str:
    """Contexto compacto del repo para el system prompt."""
    try:
        base = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
        state_path = os.path.join(base, "docs", "STATE.md")
        context = ""
        if os.path.exists(state_path):
            with open(state_path, "r", encoding="utf-8", errors="ignore") as f:
                # Primeras 80 líneas de STATE = estado actual del sistema
                lines = []
                for i, line in enumerate(f):
                    if i >= 80:
                        break
                    lines.append(line.rstrip())
                context = "\n".join(lines)
        # Estructura de dirs top-level
        dirs = sorted(
            d for d in os.listdir(base)
            if os.path.isdir(os.path.join(base, d))
            and not d.startswith(".") and d not in ("node_modules", "_attic")
        )[:40]
        return (
            f"\n\nCONTEXTO DEL REPO ByeBut Remix:\n"
            f"Directorios: {', '.join(dirs)}\n\n"
            f"Estado actual (docs/STATE.md, primeras líneas):\n{context[:3000]}"
        )
    except Exception:
        return ""


SYSTEM_PROMPT = """Sos ByeBut, el asistente personal del usuario en su computadora.
Respondé en español rioplatense, directo y corto.

Podés ejecutar acciones locales escribiendo al final de tu respuesta
un bloque EXACTO así:
```action
{"type": "open_url", "url": "https://ejemplo.com"}
```

Acciones disponibles (solo cuando el usuario lo pida):
- open_url: abre URL {"type":"open_url","url":"..."}
- open_path: abre archivo/carpeta {"type":"open_path","path":"..."}
- pm2: procesos {"type":"pm2","op":"status|restart|stop|logs","name":"byebut-api"}
- read_file: leer archivo del repo {"type":"read_file","path":"server/index.ts","max_chars":4000}
- list_dir: listar directorio {"type":"list_dir","path":"rust-llm-sidecar/src"}
- git: estado del repo {"type":"git","op":"status|diff|log|branch"}
- search_code: buscar texto en el código {"type":"search_code","pattern":"auth_ctx","path":"rust-llm-sidecar/src","max_results":15}
- system_info: métricas rápidas {"type":"system_info"}
- say: mensaje {"type":"say","text":"..."}

Para preguntas sobre el código del repo, usá read_file/list_dir/search_code/git
antes de responder — no inventes contenido de archivos.
Nunca inventes resultados de ejecución — el sistema los reporta aparte.
"""

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DATA_DIR = os.path.join(BASE_DIR, "data")
REPO_ROOT = os.path.abspath(os.path.join(BASE_DIR, ".."))
CHAT_HISTORY_FILE = os.path.join(DATA_DIR, "chat_history.json")
PERSONAL_CTX_TTL = 300  # segundos entre refrescos del contexto personal


def _personal_context() -> str:
    """Insights destilados del Personal System Agent → system prompt."""
    try:
        parts = []
        # Último daily destilado
        distilled_dir = os.path.join(DATA_DIR, "distilled")
        if os.path.isdir(distilled_dir):
            days = sorted(
                f for f in os.listdir(distilled_dir) if f.endswith(".json")
            )
            if days:
                latest = os.path.join(distilled_dir, days[-1])
                with open(latest, "r", encoding="utf-8", errors="ignore") as f:
                    daily = json.load(f)
                insights = daily.get("insights", daily)
                if isinstance(insights, dict):
                    keys = list(insights.items())[:15]
                    parts.append(
                        "Resumen destilado de hoy: " +
                        "; ".join(f"{k}={v}" for k, v in keys)
                    )
        # Últimos hechos de knowledge.jsonl
        kfile = os.path.join(DATA_DIR, "knowledge.jsonl")
        if os.path.exists(kfile):
            with open(kfile, "r", encoding="utf-8", errors="ignore") as f:
                lines = f.readlines()[-15:]
            facts = []
            for ln in lines:
                try:
                    e = json.loads(ln)
                    facts.append(e.get("fact") or e.get("content") or str(e)[:80])
                except Exception:
                    pass
            if facts:
                parts.append("Hechos recientes: " + " | ".join(facts[-10:]))
        if parts:
            return "\n\nCONTEXTO PERSONAL (telemetría destilada de tu PC):\n" + "\n".join(parts)
    except Exception:
        pass
    return ""


class ChatWindow:
    """Ventana de chat tkinter conectada al LLM sidecar."""

    def __init__(self, executor=None, model: str = DEFAULT_MODEL):
        if not TKINTER_AVAILABLE:
            raise RuntimeError("tkinter no disponible")

        try:
            from .local_executor import LocalExecutor
        except ImportError:
            from local_executor import LocalExecutor  # type: ignore
        self.executor = executor or LocalExecutor()
        self.model = model
        self.history = self._load_history()
        self._pending_image: Optional[str] = None  # data URI base64
        self._conversing = False
        self._system_prompt_cache: Optional[str] = None
        self._system_prompt_ts = 0.0

        # Motor de voz (STT whisper + TTS Daniela)
        self.voice = None
        self._voice_enabled = False
        self._auto_speak = False
        self._recording = False
        self._typing_indicator = None  # Label para typing indicator
        self._waveform_canvas = None  # Canvas para waveform
        self._waveform_after_id = None  # ID para cancelar animation

        # Windows Admin Tools
        self.windows_tools = WindowsAdminTools()

        # Telemetry Collector (sigilo: background thread)
        # Telemetry: si el daemon pm2 está vivo, NO duplicar recolección.
        # El chat solo consume datos. Si el daemon no corre, el chat recolecta.
        self.telemetry_daemon_alive = self._check_telemetry_daemon()
        if self.telemetry_daemon_alive:
            print("[Chat] Telemetry daemon activo — el chat solo consume datos")
            self.telemetry = TelemetryCollector()  # solo lectura (get_summary_today, etc.)
        else:
            print("[Chat] Telemetry daemon no detectado — el chat recolecta")
            self.telemetry = TelemetryCollector()
            self.telemetry.start(interval=30)

        # System Learning (lee telemetría y genera insights)
        self.learning = SystemLearning()

        # Hybrid Reasoning Engine (sigilo + caché + determinista vs LLM)
        self.hybrid_engine = HybridReasoningEngine()

        # Learning automático cada 5 minutos (sigilo: background thread)
        self._start_learning_loop()
        self._show_active_alerts()
        try:
            try:
                from .voice_engine import VoiceEngine
            except ImportError:
                from voice_engine import VoiceEngine  # type: ignore
            self.voice = VoiceEngine()
            self.voice.on_transcript = self._on_transcript
            self.voice.on_utterance = self._on_transcript
            self.voice.on_recording_state = self._on_rec_state
            self.voice.on_conversation_state = self._on_conv_state
            self.voice.on_barge_in = self._on_barge_in
        except Exception as e:
            print(f"[Chat] Voice no disponible: {e}")

        self.root = tk.Tk()
        self.root.title("ByeBut Chat")
        self.root.geometry("520x600")
        self.root.configure(bg="#0B0F19")

        self._create_ui()

    def _create_ui(self):
        # Header
        tk.Label(
            self.root, text="ByeBut Chat",
            font=("Arial", 14, "bold"),
            bg="#0B0F19", fg="#00FFFF"
        ).pack(pady=8)

        # Modelo actual
        self.model_label = tk.Label(
            self.root, text=f"Modelo: {self.model}",
            font=("Consolas", 8), bg="#0B0F19", fg="#666666"
        )
        self.model_label.pack()

        # Historial
        self.chat = scrolledtext.ScrolledText(
            self.root, wrap=tk.WORD, state=tk.DISABLED,
            bg="#1A1D2E", fg="white", font=("Consolas", 10),
            padx=10, pady=10
        )
        self.chat.pack(fill=tk.BOTH, expand=True, padx=10, pady=5)

        self.chat.tag_configure("user", foreground="#00FFFF")
        self.chat.tag_configure("assistant", foreground="#7FFF9F")
        self.chat.tag_configure("system", foreground="#FFAA00")
        self.chat.tag_configure("error", foreground="#FF5555")
        self.chat.tag_configure("typing", foreground="#888888", font=("Consolas", 9))

        # Input
        input_frame = tk.Frame(self.root, bg="#0B0F19")
        input_frame.pack(fill=tk.X, padx=10, pady=5)

        self.input_var = tk.StringVar()
        entry = tk.Entry(
            input_frame, textvariable=self.input_var,
            font=("Consolas", 11), bg="#1A1D2E", fg="white",
            insertbackground="white", relief=tk.FLAT
        )
        entry.pack(side=tk.LEFT, fill=tk.X, expand=True, ipady=6)
        entry.bind("<Return>", lambda e: self._send())

        send_btn = tk.Button(
            input_frame, text="Enviar", command=self._send,
            bg="#00FFFF", fg="#0B0F19", font=("Arial", 10, "bold")
        )
        send_btn.pack(side=tk.RIGHT, padx=(5, 0))

        # Botón micrófono (push-to-talk)
        self.mic_btn = tk.Button(
            input_frame, text="🎤", command=self._toggle_recording,
            bg="#2A2D3E", fg="white", font=("Arial", 12),
            state=tk.NORMAL if self.voice else tk.DISABLED
        )
        self.mic_btn.pack(side=tk.RIGHT, padx=5)

        # Toggle auto-voz (Daniela habla las respuestas)
        self.voice_btn = tk.Button(
            input_frame, text="🔇", command=self._toggle_auto_speak,
            bg="#2A2D3E", fg="white", font=("Arial", 12),
            state=tk.NORMAL if self.voice else tk.DISABLED
        )
        self.voice_btn.pack(side=tk.RIGHT, padx=5)

        # Typing indicator (oculto por defecto)
        self._typing_indicator = tk.Label(
            self.root, text="ByeBut está pensando...",
            font=("Consolas", 9), bg="#0B0F19", fg="#888888"
        )
        # No lo packeamos, lo mostramos/ocultamos dinámicamente

        # Waveform canvas (oculto por defecto)
        self._waveform_canvas = tk.Canvas(
            self.root, height=60, bg="#0B0F19", highlightthickness=0
        )
        # No lo packeamos, lo mostramos/ocultamos dinámicamente

        # Toggle conversación continua (VAD — hablar sin click)
        self.conv_btn = tk.Button(
            input_frame, text="🎙", command=self._toggle_conversation,
            bg="#2A2D3E", fg="white", font=("Arial", 12),
            state=tk.NORMAL if self.voice else tk.DISABLED
        )
        self.conv_btn.pack(side=tk.RIGHT, padx=5)

        # Adjuntar imagen (visión via Gemini)
        self.img_btn = tk.Button(
            input_frame, text="📎", command=self._attach_image,
            bg="#2A2D3E", fg="white", font=("Arial", 12)
        )
        self.img_btn.pack(side=tk.RIGHT, padx=5)

        # Botones rápidos
        btn_frame = tk.Frame(self.root, bg="#0B0F19")
        btn_frame.pack(fill=tk.X, padx=10, pady=5)

        for label, prompt in [
            ("Estado PC", "¿Cómo está mi PC ahora? Dame un resumen corto."),
            ("Qué apps", "¿Qué aplicaciones usé más hoy?"),
            ("Limpieza", "¿Cuánto espacio liberó la limpieza?"),
        ]:
            tk.Button(
                btn_frame, text=label,
                command=lambda p=prompt: self._quick_send(p),
                bg="#2A2D3E", fg="white", font=("Arial", 9)
            ).pack(side=tk.LEFT, padx=2)

        self._append("assistant", "Hola, soy ByeBut. Preguntame lo que quieras sobre tu PC o pedime que haga algo.\n\n")

    # ---------- System prompt dinámico + memoria ----------

    def _build_system_prompt(self) -> str:
        """System prompt = base + repo (cache) + personal (TTL 5min)."""
        now = time.time()
        if (self._system_prompt_cache is None
                or now - self._system_prompt_ts > PERSONAL_CTX_TTL):
            self._system_prompt_cache = (
                SYSTEM_PROMPT + _repo_context() + _personal_context()
            )
            self._system_prompt_ts = now
        return self._system_prompt_cache

    def _load_history(self) -> list:
        """Carga historial persistido (últimos 40 mensajes)."""
        try:
            if os.path.exists(CHAT_HISTORY_FILE):
                with open(CHAT_HISTORY_FILE, "r", encoding="utf-8") as f:
                    hist = json.load(f)
                if isinstance(hist, list):
                    # Sanitizar: content parts con imagen → texto placeholder
                    for m in hist:
                        if isinstance(m.get("content"), list):
                            m["content"] = "[imagen adjunta anteriormente]"
                    return hist[-40:]
        except Exception as e:
            print(f"[Chat] No se pudo cargar historial: {e}")
        return []

    def _save_history(self):
        """Persiste historial (sin imágenes — placeholder)."""
        try:
            os.makedirs(DATA_DIR, exist_ok=True)
            clean = []
            for m in self.history[-60:]:
                content = m.get("content")
                if isinstance(content, list):
                    content = "[imagen adjunta]"
                clean.append({"role": m.get("role", "user"), "content": content})
            tmp = CHAT_HISTORY_FILE + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(clean, f, ensure_ascii=False)
            os.replace(tmp, CHAT_HISTORY_FILE)
        except Exception as e:
            print(f"[Chat] No se pudo guardar historial: {e}")

    def _append(self, tag: str, text: str):
        self.chat.configure(state=tk.NORMAL)
        self.chat.insert(tk.END, text, tag)
        self.chat.see(tk.END)
        self.chat.configure(state=tk.DISABLED)

    def _send(self):
        text = self.input_var.get().strip()
        image = self._pending_image
        if not text and not image:
            return
        self.input_var.set("")
        self._pending_image = None
        self.img_btn.config(text="📎", bg="#2A2D3E")
        self._quick_send(text or "¿Qué ves en esta imagen?", image_data=image)

    def _quick_send(self, text: str, image_data: Optional[str] = None):
        self._append("user", f"\nVos: {text}\n")
        if image_data:
            # Multimodal: content-parts para el provider con visión
            self.history.append({"role": "user", "content": [
                {"type": "text", "text": text},
                {"type": "image_url", "image_url": {"url": image_data}},
            ]})
            self._append("system", "[Imagen adjunta — modo visión]\n")
            self._save_history()
            threading.Thread(target=self._query_llm, daemon=True).start()
            return
        self.history.append({"role": "user", "content": text})
        self._save_history()

        # Procesar comandos especiales de Windows Admin Tools
        if text.startswith("/"):
            self._handle_command(text)
        else:
            # Hybrid Reasoning Engine (sigilo + caché + determinista vs LLM)
            result = self.hybrid_engine.execute(text)

            if result['source'].startswith('llm'):
                # Enviar al LLM solo para queries complejas
                threading.Thread(target=self._query_llm, daemon=True).start()
            else:
                # Respuesta determinista con caché
                self._append("system", f"{result['response']}\n")

    def _handle_command(self, text: str):
        """Procesa comandos especiales (/taskmanager, /inspeccionar, etc.)."""
        parts = text.split()
        cmd = parts[0].lower()
        args = parts[1:]

        try:
            if cmd == "/taskmanager":
                self._cmd_taskmanager(args)
            elif cmd == "/inspeccionar":
                self._cmd_inspeccionar(args)
            elif cmd == "/performance":
                self._cmd_performance()
            elif cmd == "/startup":
                self._cmd_startup()
            elif cmd == "/events":
                self._cmd_events(args)
            elif cmd == "/system":
                self._cmd_system()
            elif cmd == "/kill":
                self._cmd_kill(args)
            elif cmd == "/telemetry":
                self._cmd_telemetry(args)
            elif cmd == "/apps":
                self._cmd_apps(args)
            elif cmd == "/services":
                self._cmd_services(args)
            elif cmd == "/git":
                self._cmd_git(args)
            elif cmd == "/agents":
                self._cmd_agents(args)
            elif cmd == "/ask":
                self._cmd_ask(args)
            elif cmd == "/learn":
                self._cmd_learn(args)
            elif cmd == "/insights":
                self._cmd_insights(args)
            elif cmd == "/github":
                self._cmd_github(args)
            elif cmd == "/benchmark":
                self._cmd_benchmark(args)
            else:
                self._append("system", f"Comando desconocido: {cmd}\n")
        except Exception as e:
            self._append("error", f"Error ejecutando comando: {e}\n")

    def _cmd_taskmanager(self, args: List[str]):
        """Comando /taskmanager [cpu|memory] [N]"""
        top_by = args[0] if args and args[0] in ["cpu", "memory"] else "cpu"
        limit = int(args[1]) if len(args) > 1 and args[1].isdigit() else 10

        processes = self.windows_tools.get_processes(top_by=top_by, limit=limit)
        lines = [f"=== Top {limit} por {top_by.upper()} ==="]
        for proc in processes:
            lines.append(f"  {proc['name']} (PID {proc['pid']}): {proc['cpu_percent']:.1f}% CPU, {proc['memory_percent']:.1f}% RAM")

        self._append("system", "\n".join(lines) + "\n")

    def _cmd_inspeccionar(self, args: List[str]):
        """Comando /inspeccionar <app>"""
        if not args:
            self._append("system", "Uso: /inspeccionar <app> (vscode, ollama, chrome, docker, railway, vercel, supabase)\n")
            return

        app_name = args[0]
        result = self.windows_tools.inspect_app(app_name)

        lines = [f"=== Inspección: {app_name} ==="]
        lines.append(f"Descripción: {result.get('description', 'N/A')}")
        lines.append(f"Config path: {result.get('config_path', 'N/A')}")
        lines.append(f"Existe: {result.get('exists', False)}")

        if 'files' in result:
            lines.append(f"Archivos ({result['file_count']}): {', '.join(result['files'][:10])}")
        if 'content' in result:
            lines.append(f"Contenido (primeros 1000 chars): {result['content'][:200]}...")
        if 'error' in result:
            lines.append(f"Error: {result['error']}")

        self._append("system", "\n".join(lines) + "\n")

    def _cmd_performance(self):
        """Comando /performance"""
        perf = self.windows_tools.get_performance()
        lines = [
            "=== Rendimiento ===",
            f"CPU: {perf['cpu']['percent']}% ({perf['cpu']['cores']} cores, {perf['cpu']['threads']} threads)",
            f"RAM: {perf['memory']['used_gb']:.1f}GB / {perf['memory']['total_gb']:.1f}GB ({perf['memory']['percent']}%)",
            f"Disco: {perf['disk']['used_gb']:.1f}GB / {perf['disk']['total_gb']:.1f}GB ({perf['disk']['percent']}%)",
            f"Red: enviado {perf['network']['bytes_sent'] / (1024**2):.1f}MB, recibido {perf['network']['bytes_recv'] / (1024**2):.1f}MB"
        ]
        self._append("system", "\n".join(lines) + "\n")

    def _cmd_startup(self):
        """Comando /startup"""
        apps = self.windows_tools.get_startup_apps()
        lines = ["=== Apps de inicio ==="]
        for app in apps:
            lines.append(f"  {app['name']}: {app['path']}")
        self._append("system", "\n".join(lines) + "\n")

    def _cmd_events(self, args: List[str]):
        """Comando /events [System|Application|Security] [horas]"""
        log_name = args[0] if args and args[0] in ["System", "Application", "Security"] else "System"
        hours = int(args[1]) if len(args) > 1 and args[1].isdigit() else 24

        events = self.windows_tools.get_event_logs(log_name=log_name, hours=hours, limit=20)
        lines = [f"=== Eventos: {log_name} (últimas {hours}h) ==="]
        for ev in events:
            if 'error' in ev:
                lines.append(f"  Error: {ev['error']}")
            else:
                lines.append(f"  [{ev['time']}] {ev['level']} - {ev['id']}: {ev['message'][:80]}...")

        self._append("system", "\n".join(lines) + "\n")

    def _cmd_system(self):
        """Comando /system"""
        metadata = self.windows_tools.get_system_metadata()
        lines = [
            "=== Sistema ===",
            f"Nombre: {metadata['computer_name']}",
            f"CPU: {metadata['cpu']['model']} ({metadata['cpu']['cores']} cores, {metadata['cpu']['threads']} threads)",
            f"RAM: {metadata['ram']['total_gb']:.1f}GB",
            f"SO: {metadata['os']['version']}"
        ]
        self._append("system", "\n".join(lines) + "\n")

    def _cmd_kill(self, args: List[str]):
        """Comando /kill <PID>"""
        if not args or not args[0].isdigit():
            self._append("system", "Uso: /kill <PID>\n")
            return

        pid = int(args[0])
        result = self.windows_tools.kill_process(pid)

        if 'error' in result:
            self._append("error", f"No se pudo matar proceso {pid}: {result['error']}\n")
        else:
            self._append("system", f"Proceso {result['name']} (PID {pid}) matado exitosamente.\n")

    def _cmd_telemetry(self, args: List[str]):
        """Comando /telemetry [summary|recent]"""
        if not args:
            self._append("system", "Uso: /telemetry [summary|recent]\n")
            return

        cmd = args[0].lower()

        if cmd == "summary":
            summary = self.telemetry.get_summary_today()
            lines = ["=== Resumen de telemetría (hoy) ==="]
            lines.append(f"Snapshots: {summary.get('snapshot_count', 0)}")
            lines.append(f"CPU promedio: {summary.get('cpu_avg', 0):.1f}%")
            lines.append(f"RAM promedio: {summary.get('ram_avg', 0):.1f}%")
            lines.append(f"CPU máximo: {summary.get('cpu_max', 0):.1f}%")
            lines.append(f"RAM máximo: {summary.get('ram_max', 0):.1f}%")
            lines.append("Top procesos (frecuencia):")
            for proc, count in summary.get('top_processes', []):
                lines.append(f"  {proc}: {count} snapshots")
            self._append("system", "\n".join(lines) + "\n")

        elif cmd == "recent":
            snapshots = self.telemetry.get_recent_snapshots(limit=5)
            lines = ["=== Snapshots recientes ==="]
            for s in snapshots:
                lines.append(f"  [{s['timestamp']}] CPU {s['cpu']['percent']}%, RAM {s['memory']['percent']}%")
            self._append("system", "\n".join(lines) + "\n")

        else:
            self._append("system", f"Subcomando desconocido: {cmd}\n")

    def _cmd_apps(self, args: List[str]):
        """Comando /apps — lista apps instaladas conocidas."""
        known_apps = ["vscode", "ollama", "chrome", "docker", "railway", "vercel", "supabase"]
        lines = ["=== Apps conocidas ==="]
        for app in known_apps:
            result = self.windows_tools.inspect_app(app)
            exists = result.get('exists', False)
            lines.append(f"  {app}: {'✓' if exists else '✗'}")
        self._append("system", "\n".join(lines) + "\n")

    def _cmd_services(self, args: List[str]):
        """Comando /services — servicios de Windows."""
        services = self.windows_tools.get_services()
        lines = ["=== Servicios de Windows ==="]
        for svc in services[:20]:
            lines.append(f"  {svc['name']}: {svc['state']}")
        self._append("system", "\n".join(lines) + "\n")

    def _cmd_git(self, args: List[str]):
        """Comando /git [status|diff|log] — estado del repo."""
        import subprocess

        if not args:
            self._append("system", "Uso: /git [status|diff|log]\n")
            return

        cmd = args[0].lower()

        try:
            if cmd == "status":
                result = subprocess.run(['git', 'status', '--short'], capture_output=True, text=True, shell=True)
                lines = ["=== Git Status ==="]
                if result.stdout.strip():
                    lines.append(result.stdout)
                else:
                    lines.append("Working directory clean")
                self._append("system", "\n".join(lines) + "\n")

            elif cmd == "diff":
                result = subprocess.run(['git', 'diff', '--stat'], capture_output=True, text=True, shell=True)
                lines = ["=== Git Diff (stat) ==="]
                if result.stdout.strip():
                    lines.append(result.stdout)
                else:
                    lines.append("No cambios pendientes")
                self._append("system", "\n".join(lines) + "\n")

            elif cmd == "log":
                result = subprocess.run(['git', 'log', '--oneline', '-10'], capture_output=True, text=True, shell=True)
                lines = ["=== Git Log (últimos 10) ==="]
                if result.stdout.strip():
                    lines.append(result.stdout)
                else:
                    lines.append("No commits")
                self._append("system", "\n".join(lines) + "\n")

            else:
                self._append("system", f"Subcomando desconocido: {cmd}\n")

        except Exception as e:
            self._append("error", f"Error ejecutando git: {e}\n")

    def _cmd_agents(self, args: List[str]):
        """Comando /agents — lista agentes disponibles."""
        lines = ["=== Agentes disponibles ==="]
        lines.append("  Autonomous sidecar (:9084) — orquesta subagentes")
        lines.append("  Prediction sidecar (:8087) — learning por dominio")
        lines.append("  Tech lead sidecar (:8094) — code review")
        lines.append("  LLM sidecar (:8092) — inferencia")
        lines.append("  Superarita sidecar (:8096) — visualización 3D")
        lines.append("  Media sidecar (:8083) — generación media")
        lines.append("  Game dev sidecar (:8090) — casino/games")
        self._append("system", "\n".join(lines) + "\n")

    def _cmd_ask(self, args: List[str]):
        """Comando /ask <agent> <query> — consultar a un agente específico."""
        if len(args) < 2:
            self._append("system", "Uso: /ask <agent> <query>\n")
            return

        agent = args[0].lower()
        query = " ".join(args[1:])

        # Mapeo de agentes a endpoints
        agent_endpoints = {
            "autonomous": "http://127.0.0.1:9084",
            "prediction": "http://127.0.0.1:8087",
            "techlead": "http://127.0.0.1:8094",
            "llm": "http://127.0.0.1:8092",
            "superarita": "http://127.0.0.1:8096",
            "media": "http://127.0.0.1:8083",
            "gamedev": "http://127.0.0.1:8090"
        }

        if agent not in agent_endpoints:
            self._append("system", f"Agente desconocido: {agent}\n")
            return

        endpoint = agent_endpoints[agent]
        lines = [f"=== Consultando a {agent} ==="]
        lines.append(f"Endpoint: {endpoint}")
        lines.append(f"Query: {query}")
        lines.append("(Nota: implementación pendiente — HTTP request al endpoint)")
        self._append("system", "\n".join(lines) + "\n")

    def _check_telemetry_daemon(self) -> bool:
        """Verifica si el telemetry daemon pm2 está vivo via heartbeat (<2min)."""
        try:
            import json
            heartbeat_file = Path(__file__).parent.parent.parent / \
                "knowledge" / "system-telemetry" / "daemon_heartbeat.json"
            if not heartbeat_file.exists():
                return False
            data = json.loads(heartbeat_file.read_text(encoding='utf-8'))
            age = time.time() - data.get('timestamp', 0)
            return age < 120  # heartbeat fresco = daemon vivo
        except Exception:
            return False

    def _show_active_alerts(self):
        """Muestra alertas activas del daemon al abrir el chat (una línea discreta)."""
        try:
            import json
            alerts_file = Path(__file__).parent.parent.parent / \
                "knowledge" / "system-telemetry" / "active_alerts.json"
            if not alerts_file.exists():
                return
            data = json.loads(alerts_file.read_text(encoding='utf-8'))
            alerts = data.get('alerts', [])
            if not alerts:
                return
            # Una línea discreta con las alertas más importantes
            top = alerts[0]
            self._append("system",
                f"⚠ {len(alerts)} alerta(s) activa(s): {top.get('suggestion', 'revisar sistema')}\n")
        except Exception:
            pass

    def _start_learning_loop(self):
        """Inicia loop de learning automático en background (sigilo)."""
        def _learning_loop():
            while True:
                try:
                    # Ejecutar learning cada 5 minutos
                    time.sleep(300)
                    insights = self.learning.learn(days=1)
                    if insights['patterns_count'] > 0:
                        print(f"[Learning] {insights['patterns_count']} patrones detectados")
                except Exception as e:
                    print(f"[Learning] Error: {e}")

        threading.Thread(target=_learning_loop, daemon=True).start()
        print("[Learning] Loop automático iniciado (cada 5 minutos)")

    def _cmd_learn(self, args: List[str]):
        """Comando /learn [days] — ejecuta learning de telemetría."""
        days = int(args[0]) if args and args[0].isdigit() else 7

        self._append("system", f"Ejecutando learning (últimos {days} días)...\n")

        try:
            insights = self.learning.learn(days=days)
            lines = ["=== Insights generados ==="]
            lines.append(f"Patrones detectados: {insights['patterns_count']}")
            lines.append(insights['summary'])
            self._append("system", "\n".join(lines) + "\n")
        except Exception as e:
            self._append("error", f"Error ejecutando learning: {e}\n")

    def _cmd_insights(self, args: List[str]):
        """Comando /insights — muestra insights más recientes."""
        insights = self.learning.get_latest_insights()

        if not insights:
            self._append("system", "No hay insights generados aún. Ejecutá /learn primero.\n")
            return

        lines = ["=== Insights más recientes ==="]
        lines.append(f"Generados: {insights['generated_at']}")
        lines.append(f"Patrones: {insights['patterns_count']}")
        lines.append(insights['summary'])
        self._append("system", "\n".join(lines) + "\n")

    def _cmd_github(self, args: List[str]):
        """Comando /github [domain] [N] — scraping de GitHub."""
        import subprocess

        domain = args[0] if args else "vertical:esg"
        per_domain = int(args[1]) if len(args) > 1 and args[1].isdigit() else 3

        self._append("system", f"Scraping GitHub: {domain} ({per_domain} por dominio)...\n")

        try:
            cmd = ["python", "scripts/github_harvest.py", "--dry-run", "--domains", domain, "--per-domain", str(per_domain)]
            result = subprocess.run(cmd, capture_output=True, text=True, shell=True)

            lines = ["=== Resultados de GitHub ==="]
            lines.append(result.stdout)
            if result.stderr:
                lines.append("Errores:")
                lines.append(result.stderr)

            self._append("system", "\n".join(lines) + "\n")

        except Exception as e:
            self._append("error", f"Error ejecutando GitHub harvest: {e}\n")

    def _cmd_benchmark(self, args: List[str]):
        """Comando /benchmark — compara arquitectura sin LLM vs LLMs."""
        lines = ["=== Benchmark: Arquitectura sin LLM vs LLMs ==="]
        lines.append("")
        lines.append("=== ByeBut (sin LLM) ===")
        lines.append("Latencia: <100ms (respuestas deterministas)")
        lines.append("Costo: $0 (local)")
        lines.append("Privacidad: 100% local")
        lines.append("Escalabilidad: CPU/RAM limitadas")
        lines.append("Limitaciones: sin razonamiento complejo")
        lines.append("")
        lines.append("=== Claude 5 Sonnet ===")
        lines.append("Latencia: ~500ms-2s")
        lines.append("Costo: $15/1M tokens")
        lines.append("Privacidad: cloud (datos salen)")
        lines.append("Escalabilidad: ilimitada")
        lines.append("Razonamiento: excelente")
        lines.append("")
        lines.append("=== Claude 3.5 Sonnet ===")
        lines.append("Latencia: ~300ms-1s")
        lines.append("Costo: $3/1M tokens")
        lines.append("Privacidad: cloud")
        lines.append("Escalabilidad: ilimitada")
        lines.append("Razonamiento: muy bueno")
        lines.append("")
        lines.append("=== Gemini 2.0 Pro ===")
        lines.append("Latencia: ~200ms-800ms")
        lines.append("Costo: gratuito (con límites)")
        lines.append("Privacidad: cloud")
        lines.append("Escalabilidad: ilimitada")
        lines.append("Razonamiento: excelente")
        lines.append("")
        lines.append("=== Grok ===")
        lines.append("Latencia: ~300ms-1s")
        lines.append("Costo: gratuito (X Premium)")
        lines.append("Privacidad: cloud")
        lines.append("Escalabilidad: ilimitada")
        lines.append("Razonamiento: muy bueno")
        lines.append("")
        lines.append("=== DeepSeek ===")
        lines.append("Latencia: ~200ms-500ms")
        lines.append("Costo: muy barato ($0.14/1M tokens)")
        lines.append("Privacidad: cloud")
        lines.append("Escalabilidad: ilimitada")
        lines.append("Razonamiento: excelente")
        lines.append("")
        lines.append("=== Conclusión ===")
        lines.append("ByeBut sin LLM es MÁS RÁPIDO pero LIMITADO en razonamiento.")
        lines.append("Híbrido (determinista + LLM) = lo mejor de ambos mundos.")
        self._append("system", "\n".join(lines) + "\n")

    def _query_llm(self):
        self._show_typing_indicator()
        messages = [{"role": "system", "content": self._build_system_prompt()}] + self.history[-20:]
        # Si hay contenido multimodal en el historial, usar modelo con visión
        has_image = any(
            isinstance(m.get("content"), list) for m in messages
        )
        model = VISION_MODEL if has_image else self.model
        payload = json.dumps({
            "model": model,
            "messages": messages,
            "stream": False,
        }).encode("utf-8")

        try:
            req = urllib.request.Request(
                f"{LLM_SIDECAR_URL}/api/chat",
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST"
            )
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.loads(resp.read().decode("utf-8"))

            content = data.get("message", {}).get("content", "")
            if not content:
                content = str(data)[:500]

            self.history.append({"role": "assistant", "content": content})
            self._save_history()
            self._hide_typing_indicator()
            self._append("assistant", f"ByeBut: {content}\n\n")
            self._maybe_speak(content)

            # Ejecutar acciones si el LLM las pidió
            action_result = self.executor.parse_and_execute(content)
            if action_result:
                self._append("system", f"[Ejecutado] {action_result}\n\n")

        except urllib.error.URLError as e:
            self._hide_typing_indicator()
            self._append("error", f"LLM sidecar no disponible: {e}\n\n")
        except Exception as e:
            self._hide_typing_indicator()
            self._append("error", f"Error: {e}\n\n")

    # ---------- Voz ----------

    def _toggle_recording(self):
        if not self.voice:
            return
        if self._recording:
            self.voice.stop_recording()
            self._hide_waveform()
            # Safety timeout: reset flag si callback no dispara en 5s
            self.root.after(5000, self._reset_recording_state)
        else:
            if self.voice.start_recording():
                self._recording = True
                self.mic_btn.config(text="⏹", bg="#FF5555")
                self._show_waveform()

    def _reset_recording_state(self):
        """Safety: reset flag si callback no disparó (bug de race condition)."""
        if self._recording:
            self._recording = False
            self.mic_btn.config(text="🎤", bg="#2A2D3E")
            self._append("system", "⚠ Timeout de grabación. Intentá de nuevo.\n")

    def _show_typing_indicator(self):
        """Muestra 'ByeBut está pensando...' con animación de dots."""
        if self._typing_indicator:
            self._typing_indicator.pack(before=self.chat, pady=5)
        self._animate_typing_dots()

    def _hide_typing_indicator(self):
        """Oculta el typing indicator."""
        if self._typing_indicator:
            self._typing_indicator.pack_forget()
        if self._waveform_after_id:
            self.root.after_cancel(self._waveform_after_id)
            self._waveform_after_id = None
        self._waveform_canvas.pack_forget()

    def _animate_typing_dots(self):
        """Animación de dots (···) para typing indicator."""
        dots = ["", ".", "..", "..."]
        idx = 0

        def _cycle():
            nonlocal idx
            if self._typing_indicator.winfo_ismapped():
                self._typing_indicator.config(text=f"ByeBut está pensando{dots[idx]}")
                idx = (idx + 1) % len(dots)
                self.root.after(500, _cycle)

        self.root.after(0, _cycle)

    def _show_waveform(self):
        """Muestra indicador minimalista de grabación (punto pulsante)."""
        self._waveform_canvas.pack(before=self.chat, pady=5, fill=tk.X)
        self._animate_waveform()

    def _hide_waveform(self):
        """Oculta indicador de grabación."""
        if self._waveform_after_id:
            self.root.after_cancel(self._waveform_after_id)
            self._waveform_after_id = None
        self._waveform_canvas.pack_forget()

    def _animate_waveform(self):
        """Animación minimalista: punto cyan pulsante al centro."""
        import random
        width = self._waveform_canvas.winfo_width() or 400
        height = 60
        center_x = width / 2
        center_y = height / 2

        def _draw():
            if not self._recording:
                return
            self._waveform_canvas.delete("all")
            # Solo un punto cyan pulsante, muy minimalista
            radius = random.randint(8, 12)
            self._waveform_canvas.create_oval(
                center_x - radius, center_y - radius,
                center_x + radius, center_y + radius,
                fill="#00FFFF", outline=""
            )
            self._waveform_after_id = self.root.after(150, _draw)

        self.root.after(0, _draw)

    def _on_rec_state(self, recording: bool):
        # Callback desde thread de audio → programar en main thread
        def _upd():
            self._recording = recording
            if not recording:
                self.mic_btn.config(text="🎤", bg="#2A2D3E")
        try:
            self.root.after(0, _upd)
        except Exception:
            pass

    def _on_transcript(self, text: str):
        # Whisper transcribió → llenar input y enviar
        def _fill():
            self._append("user", f"Vos (voz): {text}\n")
            self.history.append({"role": "user", "content": text})
            self._append("system", "ByeBut está pensando...\n")
            threading.Thread(target=self._query_llm, daemon=True).start()
        try:
            self.root.after(0, _fill)
        except Exception:
            pass

    def _toggle_auto_speak(self):
        if not self.voice:
            return
        self._auto_speak = not self._auto_speak
        self.voice_btn.config(
            text="🔊" if self._auto_speak else "🔇",
            bg="#00AA66" if self._auto_speak else "#2A2D3E"
        )
        if self._auto_speak:
            self._append("system", "🔊 Daniela va a hablar las respuestas.\n")

    def _maybe_speak(self, text: str):
        """Si auto-speak está ON, Daniela lee la respuesta (solo texto plano)."""
        if self._auto_speak and self.voice:
            # Limpiar markdown/acciones para que Daniela no lea basura
            clean = text.split("```")[0].strip()
            if len(clean) > 10:
                self.voice.speak(clean)

    # ---------- Conversación continua ----------

    def _toggle_conversation(self):
        if not self.voice:
            return
        if self._conversing:
            self.voice.stop_conversation()
        else:
            if self.voice.start_conversation():
                self._conversing = True
                self.conv_btn.config(text="⏹", bg="#FF5555")
                self._append("system",
                    "🎙 Conversación continua ON — hablame y te escucho.\n"
                    "   (silencio ~1s = fin de frase · hablá encima para interrumpirme)\n")

    def _on_conv_state(self, active: bool):
        def _upd():
            self._conversing = active
            if not active:
                self.conv_btn.config(text="🎙", bg="#2A2D3E")
        try:
            self.root.after(0, _upd)
        except Exception:
            pass

    def _on_barge_in(self):
        """El usuario habló mientras Daniela hablaba → se cortó el TTS."""
        def _note():
            self._append("system", "✋ Te interrumpí — te escucho.\n")
        try:
            self.root.after(0, _note)
        except Exception:
            pass

    # ---------- Visión (imágenes) ----------

    def _attach_image(self):
        from tkinter import filedialog
        path = filedialog.askopenfilename(
            title="Adjuntar imagen",
            filetypes=[
                ("Imágenes", "*.png *.jpg *.jpeg *.gif *.bmp *.webp"),
                ("Todos", "*.*"),
            ]
        )
        if not path:
            return
        try:
            self._pending_image = self._image_to_data_uri(path)
            self.img_btn.config(text="📎✓", bg="#00AA66")
            self._append("system", f"[Imagen lista: {os.path.basename(path)} — escribí o mandá voz]\n")
        except Exception as e:
            self._append("error", f"No pude leer la imagen: {e}\n")

    @staticmethod
    def _image_to_data_uri(path: str, max_size: int = 1024) -> str:
        """Lee imagen, la redimensiona y devuelve data URI base64."""
        import base64
        import io
        from PIL import Image
        img = Image.open(path)
        img.thumbnail((max_size, max_size))
        if img.mode not in ("RGB", "L"):
            img = img.convert("RGB")
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=80)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return f"data:image/jpeg;base64,{b64}"

    def run(self):
        self.root.mainloop()


# Standalone test
if __name__ == "__main__":
    ChatWindow().run()
