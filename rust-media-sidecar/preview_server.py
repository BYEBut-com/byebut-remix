#!/usr/bin/env python3
"""Laboratorio 3D interactivo — sirve outputs/byebut_sculpt y proxea al motor.

- Archivos estáticos: todo el directorio outputs/byebut_sculpt (GLB, PNG, .vzs).
- POST /api/eval   {code, unit?, strict?}          -> JSON report del engine
- POST /api/gen    {code, unit?, fmt: glb|png}     -> bytes del modelo/preview
- POST /api/save   ?name=foo                        -> guarda GLB/PNG en disco
                    body: bytes crudos + header X-Kind: glb|png

Upstream del motor: BYEBUT_ENGINE_URL (default http://127.0.0.1:8099).
"""

import http.server
import json
import os
import re
import socketserver
import urllib.request
import urllib.error
from urllib.parse import urlparse, parse_qs

PORT = int(os.environ.get("PORT", "8888"))
DIRECTORY = os.path.join(os.path.dirname(os.path.abspath(__file__)), "outputs", "byebut_sculpt")
ENGINE = os.environ.get("BYEBUT_ENGINE_URL", "http://127.0.0.1:8099").rstrip("/")
MAX_SAVE_BYTES = 64 * 1024 * 1024
SAFE_NAME = re.compile(r"^[A-Za-z0-9_.-]{1,80}$")


def engine_call(path: str, payload: dict, timeout: float = 30.0):
    req = urllib.request.Request(
        ENGINE + path,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read(), r.headers.get("Content-Type", "")
    except urllib.error.HTTPError as e:
        return e.code, e.read(), "application/json"
    except Exception as e:
        return 502, json.dumps({"ok": False, "error": f"engine unreachable: {e}"}).encode(), "application/json"


class Handler(http.server.BaseHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

    def end_headers(self):
        # CORS abierto: el lab es una herramienta local de una sola máquina.
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Kind")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def _read_body(self) -> bytes:
        length = int(self.headers.get("Content-Length") or 0)
        return self.rfile.read(min(length, MAX_SAVE_BYTES)) if length else b""

    def _json(self, status: int, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _proxy_engine(self, path: str):
        body = self._read_body()
        try:
            payload = json.loads(body or b"{}")
        except Exception as e:
            return self._json(400, {"ok": False, "error": f"invalid JSON: {e}"})
        status, data, ctype = engine_call(path, payload)
        self.send_response(status)
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _list_models(self):
        """Lista archivos .glb en outputs/byebut_sculpt para la UI de recursos."""
        models = []
        try:
            for fname in os.listdir(DIRECTORY):
                if fname.lower().endswith(".glb"):
                    models.append({"name": fname, "url": fname})
        except OSError:
            pass
        self._json(200, models)

    def _serve_static(self, rel_path: str):
        """Sirve archivos estáticos de DIRECTORY."""
        full_path = os.path.join(DIRECTORY, rel_path.lstrip("/"))
        if not os.path.exists(full_path) or os.path.isdir(full_path):
            # Si es directorio, servir index.html si existe
            if os.path.isdir(full_path):
                index_path = os.path.join(full_path, "index.html")
                if os.path.exists(index_path):
                    full_path = index_path
                else:
                    return self._json(404, {"ok": False, "error": "not found"})
            else:
                return self._json(404, {"ok": False, "error": "not found"})
        ctype = "application/octet-stream"
        if full_path.endswith(".html"):
            ctype = "text/html; charset=utf-8"
        elif full_path.endswith(".css"):
            ctype = "text/css; charset=utf-8"
        elif full_path.endswith(".js"):
            ctype = "application/javascript; charset=utf-8"
        elif full_path.endswith(".png"):
            ctype = "image/png"
        elif full_path.endswith(".jpg") or full_path.endswith(".jpeg"):
            ctype = "image/jpeg"
        elif full_path.endswith(".glb"):
            ctype = "model/gltf-binary"
        elif full_path.endswith(".vzs"):
            ctype = "text/plain; charset=utf-8"
        try:
            with open(full_path, "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except OSError:
            self._json(500, {"ok": False, "error": "read error"})

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/models":
            return self._list_models()
        # Archivos estáticos
        self._serve_static(path)

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/api/eval":
            return self._proxy_engine("/v1/eval")
        if path == "/api/gen":
            body = self._read_body()
            try:
                payload = json.loads(body or b"{}")
            except Exception as e:
                return self._json(400, {"ok": False, "error": f"invalid JSON: {e}"})
            # Contrato del lab: {code, unit?, fmt: glb|png|json} -> engine /v1/eval
            fmt = str(payload.pop("fmt", "glb")).lower()
            payload["format"] = {"jpg": "png"}.get(fmt, fmt)
            if "unit" not in payload:
                payload["unit"] = "mm"
            status, data, ctype = engine_call("/v1/eval", payload, timeout=60.0)
            self.send_response(status)
            self.send_header("Content-Type", ctype or "application/octet-stream")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if path == "/api/save":
            return self._save()
        self._json(404, {"ok": False, "error": f"unknown POST {path}"})

    def _save(self):
        qs = parse_qs(urlparse(self.path).query)
        name = (qs.get("name") or [""])[0]
        kind = (self.headers.get("X-Kind") or "glb").lower()
        if not SAFE_NAME.match(name):
            return self._json(400, {"ok": False, "error": "invalid name"})
        if kind not in ("glb", "png"):
            return self._json(400, {"ok": False, "error": "kind must be glb|png"})
        data = self._read_body()
        if not data:
            return self._json(400, {"ok": False, "error": "empty body"})
        fname = f"gen_{name}.{kind}"
        try:
            with open(os.path.join(DIRECTORY, fname), "wb") as f:
                f.write(data)
        except OSError as e:
            return self._json(500, {"ok": False, "error": str(e)})
        self._json(200, {"ok": True, "file": fname, "bytes": len(data)})

    def log_message(self, fmt, *args):
        # Log compacto a stderr
        super().log_message(fmt, *args)


class ThreadingServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    os.makedirs(DIRECTORY, exist_ok=True)
    with ThreadingServer(("", PORT), Handler) as httpd:
        print(f"Lab 3D en http://localhost:{PORT}  (engine: {ENGINE})")
        httpd.serve_forever()
