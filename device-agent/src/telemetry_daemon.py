"""
Telemetry Daemon — collector + learning persistente, independiente del chat.
Corre como servicio (pm2 o manual). Sigilo: snapshots cada 60s, learning cada 5min.

Uso:
    python telemetry_daemon.py              # corre forever
    python telemetry_daemon.py --once       # un ciclo y sale (test)
"""

import sys
import time
import argparse
import json
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from telemetry_collector import TelemetryCollector
from system_learning import SystemLearning

try:
    from hybrid_reasoning_engine import HybridReasoningEngine
    ENGINE_AVAILABLE = True
except ImportError:
    ENGINE_AVAILABLE = False


class TelemetryDaemon:
    """Daemon persistente de telemetría + learning."""

    def __init__(self, snapshot_interval: int = 60, learning_interval: int = 300):
        self.collector = TelemetryCollector()
        self.learning = SystemLearning()
        self.hybrid_engine = HybridReasoningEngine() if ENGINE_AVAILABLE else None
        self.snapshot_interval = snapshot_interval
        self.learning_interval = learning_interval
        self._running = False
        self._last_learning = 0

    def run_once(self) -> dict:
        """Un ciclo completo: snapshot + learning si toca."""
        result = {'snapshot': None, 'insights': None}

        # Snapshot
        try:
            snapshot = self.collector._collect_snapshot()
            self.collector._write_snapshot(snapshot)
            result['snapshot'] = {
                'cpu': snapshot['cpu']['percent'],
                'ram': snapshot['memory']['percent']
            }
        except Exception as e:
            result['snapshot_error'] = str(e)

        # Learning cada N segundos
        now = time.time()
        if now - self._last_learning >= self.learning_interval:
            try:
                insights = self.learning.learn(days=1)
                result['insights'] = {
                    'patterns': insights['patterns_count']
                }
                self._last_learning = now
                self._write_active_alerts(insights)
            except Exception as e:
                result['learning_error'] = str(e)

        self._write_heartbeat()
        return result

    def _write_active_alerts(self, insights: dict):
        """Escribe alertas activas para consumo proactivo del chat.
        Sigilo: solo patrones con severidad alta (RAM/CPU críticos)."""
        critical_keywords = ['RAM alta', 'CPU alta', 'crítico', 'critical']
        alerts = []

        for pattern in insights.get('patterns', []):
            suggestion = pattern.get('suggestion', '')
            if pattern.get('type') == 'system_load' or any(k in suggestion for k in critical_keywords):
                alerts.append({
                    'type': pattern.get('type'),
                    'metric': pattern.get('metric', pattern.get('process', '')),
                    'value': pattern.get('avg', pattern.get('avg_ram', pattern.get('avg_cpu', 0))),
                    'suggestion': suggestion,
                    'detected_at': insights.get('generated_at')
                })

        # Escribir siempre (vacío = sin alertas, también es información)
        alerts_file = Path(self.learning.insights_dir).parent / "active_alerts.json"
        import json
        with open(alerts_file, 'w', encoding='utf-8') as f:
            json.dump({
                'generated_at': insights.get('generated_at'),
                'alerts': alerts,
                'count': len(alerts)
            }, f, indent=2)

        if alerts:
            print(f"[TelemetryDaemon] {len(alerts)} alertas activas escritas", flush=True)

    def run_forever(self, http_port: int = None):
        """Loop principal del daemon. Si http_port, levanta la API en un thread."""
        self._running = True
        print(f"[TelemetryDaemon] Iniciado — snapshot cada {self.snapshot_interval}s, "
              f"learning cada {self.learning_interval}s", flush=True)

        if http_port:
            threading.Thread(target=serve_http, args=(http_port, self), daemon=True).start()
            print(f"[TelemetryDaemon] HTTP API en http://127.0.0.1:{http_port}", flush=True)

        while self._running:
            try:
                result = self.run_once()
                snap = result.get('snapshot')
                if snap:
                    print(f"[TelemetryDaemon] CPU {snap['cpu']}% RAM {snap['ram']}%", flush=True)
                ins = result.get('insights')
                if ins:
                    print(f"[TelemetryDaemon] Learning: {ins['patterns']} patrones", flush=True)
            except Exception as e:
                print(f"[TelemetryDaemon] Error en ciclo: {e}", flush=True)

            time.sleep(self.snapshot_interval)

    def _write_heartbeat(self):
        """Heartbeat para que otros procesos sepan que el daemon está vivo (sigilo)."""
        import json
        heartbeat_file = Path(self.learning.insights_dir).parent / "daemon_heartbeat.json"
        with open(heartbeat_file, 'w', encoding='utf-8') as f:
            json.dump({
                'pid': __import__('os').getpid(),
                'timestamp': time.time(),
                'iso': __import__('datetime').datetime.utcnow().isoformat() + "Z"
            }, f)

    def stop(self):
        self._running = False


def serve_http(port: int = 8097, daemon_instance=None):
    """Mini HTTP server para que la PWA/web consuma el engine híbrido.
    Endpoints:
      GET  /health           → estado del daemon
      POST /query            → {"text": "..."} → resultado hybrid engine
      GET  /alerts           → active_alerts.json
      GET  /telemetry/summary→ resumen del día
      GET  /insights         → último insights.json
    """
    from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

    class Handler(BaseHTTPRequestHandler):
        daemon_ref = daemon_instance

        def _json(self, code: int, data):
            body = json.dumps(data, ensure_ascii=False).encode('utf-8')
            self.send_response(code)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self):
            self.send_response(204)
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.end_headers()

        def do_GET(self):
            if self.path == '/health':
                self._json(200, {'status': 'ok', 'engine': ENGINE_AVAILABLE})
            elif self.path == '/stats':
                if not self.daemon_ref.hybrid_engine:
                    self._json(503, {'error': 'engine no disponible'})
                    return
                self._json(200, self.daemon_ref.hybrid_engine.get_stats())
            elif self.path == '/domains':
                if not self.daemon_ref.hybrid_engine:
                    self._json(503, {'error': 'engine no disponible'})
                    return
                eng = self.daemon_ref.hybrid_engine
                self._json(200, {
                    'domains': list(eng._rule_engines.keys()),
                    'cache_ttl': eng._cache_ttl,
                    'cache_max_entries': eng._cache_max_entries,
                })
            elif self.path == '/alerts':
                alerts_file = Path(self.daemon_ref.learning.insights_dir).parent / "active_alerts.json"
                if alerts_file.exists():
                    self._json(200, json.loads(alerts_file.read_text(encoding='utf-8')))
                else:
                    self._json(200, {'alerts': [], 'count': 0})
            elif self.path == '/telemetry/summary':
                self._json(200, self.daemon_ref.collector.get_summary_today())
            elif self.path == '/insights':
                latest = self.daemon_ref.learning.get_latest_insights()
                self._json(200, latest or {'error': 'no insights yet'})
            else:
                self._json(404, {'error': 'not found'})

        def do_POST(self):
            if self.path == '/query':
                length = int(self.headers.get('Content-Length', 0))
                raw = self.rfile.read(length)
                # UTF-8 primero; fallback cp1252 (curl/Windows manda texto local en cp1252)
                try:
                    body = raw.decode('utf-8')
                except UnicodeDecodeError:
                    body = raw.decode('cp1252', errors='replace')
                try:
                    data = json.loads(body)
                    text = data.get('text', '')
                except json.JSONDecodeError:
                    self._json(400, {'error': 'invalid json'})
                    return

                if not self.daemon_ref.hybrid_engine:
                    self._json(503, {'error': 'engine no disponible'})
                    return

                try:
                    result = self.daemon_ref.hybrid_engine.execute(text)
                    self._json(200, result)
                except Exception as e:
                    import traceback
                    traceback.print_exc()
                    self._json(500, {'error': str(e)})
            else:
                self._json(404, {'error': 'not found'})

        def log_message(self, fmt, *args):
            pass  # sigilo: sin access logs

    if daemon_instance is None:
        daemon_instance = TelemetryDaemon()
    Handler.daemon_ref = daemon_instance

    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    print(f"[TelemetryDaemon] HTTP API en http://127.0.0.1:{port}", flush=True)
    print(f"  POST /query  GET /stats  GET /domains  GET /alerts  GET /telemetry/summary  GET /insights  GET /health", flush=True)
    server.serve_forever()


def main():
    parser = argparse.ArgumentParser(description="Telemetry daemon persistente")
    parser.add_argument("--once", action="store_true", help="un ciclo y sale")
    parser.add_argument("--serve", action="store_true", help="solo HTTP API (sin loop de snapshots)")
    parser.add_argument("--port", type=int, default=8097)
    parser.add_argument("--snapshot-interval", type=int, default=60)
    parser.add_argument("--learning-interval", type=int, default=300)
    args = parser.parse_args()

    if args.serve:
        serve_http(port=args.port)
        return

    daemon = TelemetryDaemon(
        snapshot_interval=args.snapshot_interval,
        learning_interval=args.learning_interval
    )

    if args.once:
        result = daemon.run_once()
        print(json.dumps(result, indent=2, default=str))
    else:
        try:
            # http_port=0 desactiva HTTP; --port > 0 lo activa
            daemon.run_forever(http_port=args.port if args.port > 0 else None)
        except KeyboardInterrupt:
            daemon.stop()
            print("\n[TelemetryDaemon] Detenido")


if __name__ == "__main__":
    main()
