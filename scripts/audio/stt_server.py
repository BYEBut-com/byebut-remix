#!/usr/bin/env python3
"""
stt_server.py — Real-time-ish STT microservice for the audio pipeline.

POST /transcribe  { "audio_b64": <wav bytes b64> }  →  { "text": "...", "language": "es" }
GET  /health      →  { "status": "ok", "model": "tiny" }

Designed to be called by rust-media-sidecar (or any client) with short
rolling windows (3-10s) of 16kHz mono PCM WAV. The WhisperModel stays
loaded in memory — each request is just inference.

Run:  python scripts/audio/stt_server.py [--port 8095] [--model tiny]
"""
import argparse
import base64
import io
import json
import sys
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np

MODEL = None
MODEL_NAME = "tiny"
SR = 16000


def load_wav_bytes(raw: bytes) -> np.ndarray:
    """WAV bytes -> mono float32 @16kHz (stdlib wave module, no av needed)."""
    with wave.open(io.BytesIO(raw), "rb") as w:
        channels = w.getnchannels()
        sw = w.getsampwidth()
        src_rate = w.getframerate()
        data = w.readframes(w.getnframes())
    if sw == 2:
        arr = np.frombuffer(data, dtype=np.int16).astype(np.float32) / 32768.0
    elif sw == 4:
        arr = np.frombuffer(data, dtype=np.int32).astype(np.float32) / 2147483648.0
    elif sw == 1:
        arr = (np.frombuffer(data, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
    else:
        raise ValueError(f"unsupported sample width {sw}")
    if channels > 1:
        arr = arr.reshape(-1, channels).mean(axis=1)
    if src_rate != SR:
        ratio = src_rate / SR
        out_len = int(len(arr) / ratio)
        idx = np.arange(out_len) * ratio
        i0 = np.floor(idx).astype(int)
        frac = (idx - i0).astype(np.float32)
        i1 = np.minimum(i0 + 1, len(arr) - 1)
        arr = arr[i0] * (1 - frac) + arr[i1] * frac
    return arr.astype(np.float32)


class Handler(BaseHTTPRequestHandler):
    def _json(self, code: int, obj: dict):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):  # quieter logs
        sys.stderr.write("[stt] " + fmt % args + "\n")

    def do_GET(self):
        if self.path == "/health":
            self._json(200, {"status": "ok", "model": MODEL_NAME, "loaded": MODEL is not None})
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/transcribe":
            self._json(404, {"error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", 0))
            payload = json.loads(self.rfile.read(length) or b"{}")
            audio_b64 = payload.get("audio_b64") or payload.get("wav_b64")
            if not audio_b64:
                self._json(400, {"error": "missing audio_b64"})
                return
            wav_bytes = base64.b64decode(audio_b64)
            audio = load_wav_bytes(wav_bytes)
            if len(audio) < SR // 4:  # <250ms — nothing to transcribe
                self._json(200, {"text": "", "language": None, "duration_s": round(len(audio) / SR, 2)})
                return
            t0 = time.time()
            segments, info = MODEL.transcribe(
                audio,
                beam_size=1,
                vad_filter=True,
                condition_on_previous_text=False,
            )
            text = " ".join(s.text.strip() for s in segments).strip()
            self._json(200, {
                "text": " ".join(text.split()),
                "language": info.language,
                "language_probability": round(info.language_probability, 3),
                "duration_s": round(len(audio) / SR, 2),
                "infer_ms": round((time.time() - t0) * 1000),
            })
        except Exception as e:  # noqa: BLE001 — surface errors to caller
            self._json(500, {"error": str(e)})


def main():
    global MODEL, MODEL_NAME
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8095)
    ap.add_argument("--model", default="tiny", choices=["tiny", "base", "small"])
    ap.add_argument("--host", default="127.0.0.1")
    args = ap.parse_args()
    MODEL_NAME = args.model

    from faster_whisper import WhisperModel
    t0 = time.time()
    MODEL = WhisperModel(args.model, device="cpu", compute_type="int8")
    print(f"[stt] model '{args.model}' loaded in {time.time() - t0:.1f}s", flush=True)

    srv = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"[stt] listening on http://{args.host}:{args.port}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
