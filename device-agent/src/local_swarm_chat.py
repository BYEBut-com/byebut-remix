# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Local-First Swarm Chat Client

Permite chatear con el Swarm / LLM local (127.0.0.1:8092 y 127.0.0.1:8084)
sin enviar datos a servidores externos. Opcionalmente soporta modo Web.
"""

import json
import os
import urllib.request
import urllib.error
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


class LocalSwarmChatClient:
    """Cliente local-first para hablar con el Swarm o LLM local."""

    def __init__(self, history_path: Optional[str] = None) -> None:
        self._load_repo_env()
        self.llm_url = os.environ.get("BYEBUT_LOCAL_LLM_URL", "http://127.0.0.1:8092")
        self.swarm_url = os.environ.get("BYEBUT_LOCAL_SWARM_URL", "http://127.0.0.1:8084")
        self.web_url = os.environ.get("BYEBUT_API_URL", "http://127.0.0.1:3102")
        self.sidecar_key = os.environ.get("SIDECAR_API_KEY", "")
        self.agent_vc = os.environ.get("BYEBUT_AGENT_VC", "")

    @staticmethod
    def _load_repo_env() -> None:
        """Carga SIDECAR_API_KEY / BYEBUT_AGENT_VC desde .env si no están en el entorno."""
        env_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".env"))
        if not os.path.exists(env_path):
            return
        try:
            with open(env_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line or line.startswith("#") or "=" not in line:
                        continue
                    k, v = line.split("=", 1)
                    k, v = k.strip(), v.strip().strip('"').strip("'")
                    if k in ("SIDECAR_API_KEY", "BYEBUT_AGENT_VC", "BYEBUT_LOCAL_LLM_URL", "BYEBUT_LOCAL_SWARM_URL"):
                        os.environ.setdefault(k, v)
        except Exception:
            pass

        if history_path is None:
            base_dir = os.path.join(os.path.expanduser("~"), ".byebut")
            os.makedirs(base_dir, exist_ok=True)
            history_path = os.path.join(base_dir, "local_chat_history.jsonl")
        self.history_path = history_path

    def load_history(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Carga los últimos mensajes del historial local."""
        if not os.path.exists(self.history_path):
            return []
        items: List[Dict[str, Any]] = []
        try:
            with open(self.history_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line:
                        items.append(json.loads(line))
        except Exception:
            return []
        return items[-limit:]

    def append_history(self, role: str, text: str, mode: str) -> None:
        """Guarda un mensaje en el historial local (zero-egress)."""
        entry = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "role": role,
            "mode": mode,
            "text": text,
        }
        try:
            with open(self.history_path, "a", encoding="utf-8") as f:
                f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        except Exception:
            pass

    def _post_json(
        self, url: str, payload: Dict[str, Any], headers: Optional[Dict[str, str]] = None, timeout: int = 30
    ) -> Dict[str, Any]:
        req_headers = {"Content-Type": "application/json"}
        if headers:
            req_headers.update(headers)
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(url, data=data, headers=req_headers, method="POST")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw)

    def _get_json(
        self, url: str, headers: Optional[Dict[str, str]] = None, timeout: int = 15
    ) -> Dict[str, Any]:
        req_headers: Dict[str, str] = {}
        if headers:
            req_headers.update(headers)
        req = urllib.request.Request(url, headers=req_headers, method="GET")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw)

    def poll_goal(self, task_id: str) -> Dict[str, Any]:
        """Consulta el estado actual de un goal/task en el swarm local."""
        headers: Dict[str, str] = {}
        if self.sidecar_key:
            headers["x-sidecar-key"] = self.sidecar_key
        if self.agent_vc:
            headers["x-agent-vc"] = self.agent_vc
        return self._get_json(f"{self.swarm_url}/api/v1/autonomous/tasks/{task_id}", headers=headers)

    def send_message(
        self,
        prompt: str,
        mode: str = "local_llm",
        local_context: Optional[Dict[str, Any]] = None,
    ) -> str:
        """
        Envía un mensaje según el modo elegido:
        - 'local_llm': 127.0.0.1:8092/api/chat
        - 'local_swarm': 127.0.0.1:8084/api/v1/autonomous/execute
        - 'web': BYEBUT_API_URL/api/v1/subagents/execute
        """
        self.append_history("user", prompt, mode)

        enriched_prompt = prompt
        if local_context and mode in ("local_llm", "local_swarm", "local_goal"):
            ctx_str = (
                f"[Contexto local PC: CPU {local_context.get('cpu_percent', 0):.0f}%, "
                f"RAM {local_context.get('ram_percent', 0):.0f}%, "
                f"Disco {local_context.get('disk_percent', 0):.0f}%, "
                f"Procesos {local_context.get('active_processes', 0)}]"
            )
            enriched_prompt = f"{ctx_str}\n{prompt}"

        try:
            if mode == "local_llm":
                resp = self._post_json(
                    f"{self.llm_url}/api/chat",
                    {
                        "messages": [
                            {
                                "role": "system",
                                "content": "Sos el asistente local de ByeBut en Windows. Respondé en español rioplatense, directo y conciso.",
                            },
                            {"role": "user", "content": enriched_prompt},
                        ],
                        "max_tokens": 1024,
                        "temperature": 0.3,
                    },
                )
                reply = (
                    resp.get("message", {}).get("content")
                    or resp.get("response")
                    or resp.get("content")
                    or json.dumps(resp, ensure_ascii=False)
                )
            elif mode == "local_swarm":
                headers: Dict[str, str] = {}
                if self.sidecar_key:
                    headers["x-sidecar-key"] = self.sidecar_key
                if self.agent_vc:
                    headers["x-agent-vc"] = self.agent_vc
                resp = self._post_json(
                    f"{self.swarm_url}/api/v1/autonomous/execute",
                    {
                        "task_type": "general_analysis",
                        "prompt": enriched_prompt,
                        "parameters": {"source": "windows_local_chat", "local_only": True},
                    },
                    headers=headers,
                    timeout=60,
                )
                reply = (
                    resp.get("output")
                    or resp.get("result")
                    or resp.get("summary")
                    or json.dumps(resp, ensure_ascii=False)
                )
            elif mode == "local_goal":
                headers = {}
                if self.sidecar_key:
                    headers["x-sidecar-key"] = self.sidecar_key
                if self.agent_vc:
                    headers["x-agent-vc"] = self.agent_vc
                resp = self._post_json(
                    f"{self.swarm_url}/api/v1/subagents/goal",
                    {
                        "goal": enriched_prompt,
                        "parameters": {"source": "windows_local_chat", "local_only": True},
                    },
                    headers=headers,
                    timeout=60,
                )
                task_id = resp.get("task_id") or resp.get("id") or "enqueued"
                status = resp.get("status") or "RUNNING"
                reply = f"Goal lanzado [{status}] — ID: {task_id}\nPoll: GET {self.swarm_url}/api/v1/autonomous/tasks/{task_id}"
            else:
                resp = self._post_json(
                    f"{self.web_url}/api/v1/subagents/execute",
                    {"task_type": "general_analysis", "prompt": prompt},
                    timeout=60,
                )
                reply = resp.get("output") or resp.get("result") or json.dumps(resp, ensure_ascii=False)
        except urllib.error.HTTPError as e:
            reply = f"[Error HTTP {e.code}] No se pudo completar en modo {mode}."
        except Exception as e:
            reply = f"[Sin conexión en {mode}] {e}"

        self.append_history("assistant", str(reply), mode)
        return str(reply)
