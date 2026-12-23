# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Ejecutor local seguro para el chat del widget.

El LLM puede pedir acciones con el formato:
```action
{"type": "open_url", "url": "https://..."}
```

Solo se ejecutan acciones de una allowlist estricta. Todo lo demás se rechaza.
Nunca ejecuta shell arbitrario.
"""

import json
import os
import re
import subprocess
import webbrowser
from typing import Any, Dict, Optional

REPO_ROOT = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..")
)


class LocalExecutor:
    """Ejecuta acciones locales permitidas pedidas por el chat."""

    # PM2 processes permitidos para restart/stop (nunca start arbitrario)
    PM2_ALLOWED = {
        "byebut-api", "byebut-landing", "byebut-sidecar",
        "byebut-autonomous-sidecar", "byebut-superarita",
        "rust-llm-sidecar", "rust-prediction-sidecar",
    }

    ACTION_TYPES = {
        "open_url", "open_path", "pm2", "say",
        "read_file", "list_dir", "git", "search_code", "system_info",
    }

    # Directorios donde read_file/search_code pueden leer (repo + home docs)
    READ_ROOTS = [
        REPO_ROOT,
        os.path.expanduser("~/Desktop"),
        os.path.expanduser("~/Documents"),
    ]

    GIT_OPS = {"status", "diff", "log", "branch"}

    def _safe_repo_path(self, path: str) -> Optional[str]:
        """Resuelve path dentro de READ_ROOTS. None si está fuera."""
        expanded = os.path.expanduser(path or "")
        if not expanded:
            return None
        if not os.path.isabs(expanded):
            expanded = os.path.join(REPO_ROOT, expanded)
        resolved = os.path.realpath(expanded)
        for root in self.READ_ROOTS:
            if resolved == os.path.realpath(root) or resolved.startswith(
                os.path.realpath(root) + os.sep
            ):
                return resolved
        return None

    def execute(self, action: Dict[str, Any]) -> str:
        """Ejecuta una acción. Devuelve string con el resultado."""
        atype = action.get("type", "")
        if atype not in self.ACTION_TYPES:
            return f"Acción no permitida: {atype}"

        try:
            if atype == "open_url":
                return self._open_url(action.get("url", ""))
            elif atype == "open_path":
                return self._open_path(action.get("path", ""))
            elif atype == "pm2":
                return self._pm2(action.get("op", ""), action.get("name", ""))
            elif atype == "say":
                return f"OK: {action.get('text', '')}"
            elif atype == "read_file":
                return self._read_file(action.get("path", ""),
                                       int(action.get("max_chars", 4000)))
            elif atype == "list_dir":
                return self._list_dir(action.get("path", "."))
            elif atype == "git":
                return self._git(action.get("op", "status"))
            elif atype == "search_code":
                return self._search_code(
                    action.get("pattern", ""),
                    action.get("path", "."),
                    int(action.get("max_results", 20)),
                )
            elif atype == "system_info":
                return self._system_info()
        except Exception as e:
            return f"Error ejecutando {atype}: {e}"
        return "Acción desconocida"

    def parse_and_execute(self, text: str) -> Optional[str]:
        """Busca bloques ```action ... ``` en la respuesta del LLM."""
        pattern = r"```action\s*\n(.*?)```"
        matches = re.findall(pattern, text, re.DOTALL)
        results = []
        for m in matches:
            try:
                action = json.loads(m.strip())
                results.append(self.execute(action))
            except json.JSONDecodeError:
                results.append(f"Action JSON inválido: {m[:80]}")
        return " | ".join(results) if results else None

    def _open_url(self, url: str) -> str:
        if not url or not url.startswith(("http://", "https://")):
            return "URL inválida"
        webbrowser.open(url)
        return f"Abriendo {url}"

    def _open_path(self, path: str) -> str:
        # Solo paths dentro del workspace o del usuario — nunca system32 etc
        expanded = os.path.expanduser(path)
        if not os.path.exists(expanded):
            return f"Path no existe: {path}"
        # Allowlist de directorios seguros
        safe_roots = [
            os.path.expanduser("~/Desktop"),
            os.path.expanduser("~/Documents"),
            os.path.expanduser("~/Downloads"),
            os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")),
        ]
        resolved = os.path.realpath(expanded)
        if not any(resolved.startswith(os.path.realpath(r)) for r in safe_roots):
            return "Path fuera de las rutas permitidas"
        os.startfile(expanded)
        return f"Abriendo {expanded}"

    def _pm2(self, op: str, name: str) -> str:
        if name not in self.PM2_ALLOWED:
            return f"PM2 process no permitido: {name}"
        if op not in ("restart", "stop", "status", "logs"):
            return f"Operación PM2 no permitida: {op}"
        try:
            result = subprocess.run(
                ["pm2", op, name] if op != "status" else ["pm2", "describe", name],
                capture_output=True, text=True, timeout=15
            )
            return f"pm2 {op} {name}: {result.stdout[:200] or result.stderr[:200]}"
        except FileNotFoundError:
            return "pm2 no encontrado en PATH"
        except subprocess.TimeoutExpired:
            return "pm2 timeout"

    # ---------- Acciones de lectura del repo ----------

    def _read_file(self, path: str, max_chars: int = 4000) -> str:
        resolved = self._safe_repo_path(path)
        if not resolved or not os.path.isfile(resolved):
            return f"Archivo no permitido o inexistente: {path}"
        max_chars = min(max_chars, 12000)
        try:
            with open(resolved, "r", encoding="utf-8", errors="replace") as f:
                content = f.read(max_chars)
            return f"--- {resolved} ---\n{content}"
        except Exception as e:
            return f"Error leyendo archivo: {e}"

    def _list_dir(self, path: str) -> str:
        resolved = self._safe_repo_path(path)
        if not resolved or not os.path.isdir(resolved):
            return f"Directorio no permitido o inexistente: {path}"
        try:
            entries = sorted(os.listdir(resolved))[:100]
            dirs = [e for e in entries if os.path.isdir(os.path.join(resolved, e))]
            files = [e for e in entries if os.path.isfile(os.path.join(resolved, e))]
            out = [f"--- {resolved} ---", f"Dirs ({len(dirs)}): {', '.join(dirs[:40])}"]
            out.append(f"Files ({len(files)}): {', '.join(files[:40])}")
            return "\n".join(out)
        except Exception as e:
            return f"Error listando directorio: {e}"

    def _git(self, op: str) -> str:
        if op not in self.GIT_OPS:
            return f"Git op no permitida: {op} (solo {sorted(self.GIT_OPS)})"
        cmd_map = {
            "status": ["git", "status", "--short"],
            "diff": ["git", "diff", "--stat"],
            "log": ["git", "log", "--oneline", "-10"],
            "branch": ["git", "branch", "--show-current"],
        }
        try:
            result = subprocess.run(
                cmd_map[op], capture_output=True, text=True,
                timeout=15, cwd=REPO_ROOT
            )
            out = (result.stdout or result.stderr).strip()
            return f"git {op}:\n{out[:3000] or '(vacío)'}"
        except Exception as e:
            return f"Error git {op}: {e}"

    def _search_code(self, pattern: str, path: str, max_results: int = 20) -> str:
        """Búsqueda simple de texto en archivos del repo (sin regex compleja)."""
        if not pattern or len(pattern) < 2:
            return "Pattern muy corto"
        resolved = self._safe_repo_path(path)
        if not resolved:
            return f"Path no permitido: {path}"
        max_results = min(max_results, 50)
        skip_dirs = {"node_modules", ".git", "_attic", "dist", "build",
                     ".next", "target", "__pycache__"}
        exts = {".py", ".ts", ".tsx", ".js", ".jsx", ".rs", ".md", ".json",
                ".sql", ".toml", ".yaml", ".yml", ".css", ".html"}
        hits = []
        try:
            for root, dirs, files in os.walk(resolved):
                dirs[:] = [d for d in dirs if d not in skip_dirs]
                for fn in files:
                    if os.path.splitext(fn)[1].lower() not in exts:
                        continue
                    fp = os.path.join(root, fn)
                    try:
                        if os.path.getsize(fp) > 500_000:
                            continue
                        with open(fp, "r", encoding="utf-8", errors="ignore") as f:
                            for i, line in enumerate(f, 1):
                                if pattern.lower() in line.lower():
                                    rel = os.path.relpath(fp, REPO_ROOT)
                                    hits.append(f"{rel}:{i}: {line.strip()[:120]}")
                                    if len(hits) >= max_results:
                                        return "\n".join(
                                            [f"Búsqueda '{pattern}' ({len(hits)} hits):"]
                                            + hits
                                        )
                    except Exception:
                        continue
        except Exception as e:
            return f"Error buscando: {e}"
        return "\n".join(
            [f"Búsqueda '{pattern}' ({len(hits)} hits):"] + hits
        ) if hits else f"Sin resultados para '{pattern}'"

    def _system_info(self) -> str:
        try:
            import psutil
            return (
                f"CPU: {psutil.cpu_percent(interval=0.5)}% | "
                f"RAM: {psutil.virtual_memory().percent}% | "
                f"Disco: {psutil.disk_usage('C:/').percent}%"
            )
        except Exception as e:
            return f"system_info error: {e}"


# Standalone test
if __name__ == "__main__":
    ex = LocalExecutor()
    print(ex.execute({"type": "say", "text": "hola"}))
    print(ex.execute({"type": "pm2", "op": "status", "name": "byebut-api"}))
    print(ex.execute({"type": "pm2", "op": "restart", "name": "proceso-falso"}))
    print(ex.execute({"type": "open_url", "url": "notaurl"}))
