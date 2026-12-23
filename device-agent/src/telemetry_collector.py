"""
Telemetry Collector — captura datos de Windows periódicamente para aprendizaje.
Coherencia lógica: data estructurada → JSONL → knowledge base
Sigilo: background thread, sin bloquear UI, logs discretos.
"""

import json
import time
import threading
import os
from datetime import datetime
from typing import Dict, Any, Optional
from pathlib import Path

from windows_admin_tools import WindowsAdminTools


class TelemetryCollector:
    """Colector de telemetría para aprendizaje del sistema."""

    def __init__(self, output_dir: str = None):
        self.windows_tools = WindowsAdminTools()
        self.output_dir = Path(output_dir or os.path.join(
            os.path.dirname(__file__), "..", "..", "knowledge", "system-telemetry"
        ))
        self.output_dir.mkdir(parents=True, exist_ok=True)

        self._running = False
        self._thread: Optional[threading.Thread] = None
        self._interval = 60  # segundos entre capturas (1 minuto por defecto)

    def _collect_snapshot(self) -> Dict[str, Any]:
        """Captura un snapshot completo del sistema."""
        timestamp = datetime.utcnow().isoformat() + "Z"

        # Datos crudos de Windows
        performance = self.windows_tools.get_performance()
        processes = self.windows_tools.get_processes(top_by="cpu", limit=10)
        processes_mem = self.windows_tools.get_processes(top_by="memory", limit=10)
        system_metadata = self.windows_tools.get_system_metadata()

        # Snapshot estructurado (coherencia lógica)
        snapshot = {
            'timestamp': timestamp,
            'epoch': time.time(),
            'computer_name': system_metadata['computer_name'],
            'cpu': {
                'percent': performance['cpu']['percent'],
                'cores': performance['cpu']['cores'],
                'threads': performance['cpu']['threads']
            },
            'memory': {
                'used_gb': performance['memory']['used_gb'],
                'total_gb': performance['memory']['total_gb'],
                'percent': performance['memory']['percent']
            },
            'disk': {
                'used_gb': performance['disk']['used_gb'],
                'total_gb': performance['disk']['total_gb'],
                'percent': performance['disk']['percent']
            },
            'network': {
                'bytes_sent': performance['network']['bytes_sent'],
                'bytes_recv': performance['network']['bytes_recv']
            },
            'top_cpu': [
                {'name': p['name'], 'pid': p['pid'], 'cpu_percent': p['cpu_percent']}
                for p in processes
            ],
            'top_memory': [
                {'name': p['name'], 'pid': p['pid'], 'memory_percent': p['memory_percent']}
                for p in processes_mem
            ]
        }

        return snapshot

    def _write_snapshot(self, snapshot: Dict[str, Any]):
        """Escribe snapshot a JSONL (una línea por snapshot)."""
        date_str = datetime.utcnow().strftime("%Y-%m-%d")
        output_file = self.output_dir / f"telemetry_{date_str}.jsonl"

        with open(output_file, 'a', encoding='utf-8') as f:
            f.write(json.dumps(snapshot) + '\n')

    def _collect_loop(self):
        """Loop de colección en background (sigilo)."""
        while self._running:
            try:
                snapshot = self._collect_snapshot()
                self._write_snapshot(snapshot)
                # Log discreto (no spam)
                print(f"[Telemetry] Snapshot guardado: CPU {snapshot['cpu']['percent']}%, RAM {snapshot['memory']['percent']}%")
            except Exception as e:
                print(f"[Telemetry] Error: {e}")

            time.sleep(self._interval)

    def start(self, interval: int = 60):
        """Inicia el collector en background."""
        if self._running:
            return

        self._interval = interval
        self._running = True
        self._thread = threading.Thread(target=self._collect_loop, daemon=True)
        self._thread.start()
        print(f"[Telemetry] Collector iniciado (intervalo: {interval}s)")

    def stop(self):
        """Detiene el collector."""
        self._running = False
        if self._thread:
            self._thread.join(timeout=5)
        print("[Telemetry] Collector detenido")

    def get_recent_snapshots(self, limit: int = 10) -> list:
        """Lee los últimos N snapshots del día actual."""
        date_str = datetime.utcnow().strftime("%Y-%m-%d")
        output_file = self.output_dir / f"telemetry_{date_str}.jsonl"

        if not output_file.exists():
            return []

        snapshots = []
        with open(output_file, 'r', encoding='utf-8') as f:
            for line in f:
                snapshots.append(json.loads(line))

        return snapshots[-limit:]

    def get_summary_today(self) -> Dict[str, Any]:
        """Resumen agregado del día (para learning)."""
        snapshots = self.get_recent_snapshots(limit=1000)  # Últimas 1000

        if not snapshots:
            return {'error': 'No snapshots hoy'}

        # Agregados
        cpu_avg = sum(s['cpu']['percent'] for s in snapshots) / len(snapshots)
        ram_avg = sum(s['memory']['percent'] for s in snapshots) / len(snapshots)
        cpu_max = max(s['cpu']['percent'] for s in snapshots)
        ram_max = max(s['memory']['percent'] for s in snapshots)

        # Top procesos más frecuentes
        process_counts = {}
        for s in snapshots:
            for proc in s['top_cpu']:
                name = proc['name']
                process_counts[name] = process_counts.get(name, 0) + 1

        top_processes = sorted(process_counts.items(), key=lambda x: x[1], reverse=True)[:5]

        return {
            'date': datetime.utcnow().strftime("%Y-%m-%d"),
            'snapshot_count': len(snapshots),
            'cpu_avg': cpu_avg,
            'ram_avg': ram_avg,
            'cpu_max': cpu_max,
            'ram_max': ram_max,
            'top_processes': top_processes
        }


if __name__ == "__main__":
    # Test manual
    collector = TelemetryCollector()
    print("Iniciando collector (10 segundos de test)...")
    collector.start(interval=10)
    time.sleep(30)
    collector.stop()

    print("\nResumen del día:")
    print(json.dumps(collector.get_summary_today(), indent=2))
