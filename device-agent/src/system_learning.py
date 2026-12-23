"""
System Learning — telemetría → insights → repo aprende.
Lee JSONL de telemetría, genera patrones, alimenta knowledge base.
"""

import json
import os
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Any, Optional
from collections import defaultdict


class SystemLearning:
    """Learning engine para telemetría del sistema."""

    def __init__(self, telemetry_dir: str = None):
        self.telemetry_dir = Path(telemetry_dir or os.path.join(
            os.path.dirname(__file__), "..", "..", "knowledge", "system-telemetry"
        ))
        self.insights_dir = self.telemetry_dir / "insights"
        self.insights_dir.mkdir(exist_ok=True)

    def _load_snapshots(self, days: int = 7) -> List[Dict[str, Any]]:
        """Carga snapshots de los últimos N días."""
        snapshots = []
        today = datetime.utcnow()

        for i in range(days):
            date = today - timedelta(days=i)
            date_str = date.strftime("%Y-%m-%d")
            file_path = self.telemetry_dir / f"telemetry_{date_str}.jsonl"

            if file_path.exists():
                with open(file_path, 'r', encoding='utf-8') as f:
                    for line in f:
                        snapshots.append(json.loads(line))

        return snapshots

    def _detect_patterns(self, snapshots: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Detecta patrones en los snapshots."""
        patterns = []

        if not snapshots:
            return patterns

        # Patrón 1: CPU alta por proceso específico
        process_cpu = defaultdict(list)
        for s in snapshots:
            for proc in s['top_cpu']:
                process_cpu[proc['name']].append(proc['cpu_percent'])

        for proc_name, cpu_values in process_cpu.items():
            avg_cpu = sum(cpu_values) / len(cpu_values)
            max_cpu = max(cpu_values)
            if avg_cpu > 10:  # >10% promedio
                patterns.append({
                    'type': 'high_cpu',
                    'process': proc_name,
                    'avg_cpu': avg_cpu,
                    'max_cpu': max_cpu,
                    'suggestion': f"{proc_name} consume mucho CPU ({avg_cpu:.1f}% promedio). Considerar optimizar o limitar."
                })

        # Patrón 2: RAM alta por proceso específico
        process_ram = defaultdict(list)
        for s in snapshots:
            for proc in s['top_memory']:
                process_ram[proc['name']].append(proc['memory_percent'])

        for proc_name, ram_values in process_ram.items():
            avg_ram = sum(ram_values) / len(ram_values)
            max_ram = max(ram_values)
            if avg_ram > 5:  # >5% promedio
                patterns.append({
                    'type': 'high_ram',
                    'process': proc_name,
                    'avg_ram': avg_ram,
                    'max_ram': max_ram,
                    'suggestion': f"{proc_name} consume mucha RAM ({avg_ram:.1f}% promedio). Considerar cerrar o reducir."
                })

        # Patrón 3: Sistema siempre bajo carga
        cpu_avg = sum(s['cpu']['percent'] for s in snapshots) / len(snapshots)
        ram_avg = sum(s['memory']['percent'] for s in snapshots) / len(snapshots)

        if cpu_avg > 50:
            patterns.append({
                'type': 'system_load',
                'metric': 'cpu',
                'avg': cpu_avg,
                'suggestion': f"CPU promedio {cpu_avg:.1f}% — sistema sobrecargado. Revisar procesos corriendo."
            })

        if ram_avg > 80:
            patterns.append({
                'type': 'system_load',
                'metric': 'ram',
                'avg': ram_avg,
                'suggestion': f"RAM promedio {ram_avg:.1f}% — memoria crítica. Considerar upgrade o limpieza."
            })

        return patterns

    def _generate_insights(self, patterns: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Genera insights estructurados para el repo."""
        return {
            'generated_at': datetime.utcnow().isoformat() + "Z",
            'patterns_count': len(patterns),
            'patterns': patterns,
            'summary': self._summarize_patterns(patterns)
        }

    def _summarize_patterns(self, patterns: List[Dict[str, Any]]) -> str:
        """Resumen legible de patrones."""
        if not patterns:
            return "No se detectaron patrones significativos."

        lines = ["=== Insights del sistema ==="]
        for p in patterns:
            if p['type'] == 'high_cpu':
                lines.append(f"⚠ {p['process']}: CPU alta ({p['avg_cpu']:.1f}% promedio)")
            elif p['type'] == 'high_ram':
                lines.append(f"⚠ {p['process']}: RAM alta ({p['avg_ram']:.1f}% promedio)")
            elif p['type'] == 'system_load':
                lines.append(f"⚠ Sistema: {p['metric'].upper()} alta ({p['avg']:.1f}% promedio)")

        return "\n".join(lines)

    def learn(self, days: int = 7) -> Dict[str, Any]:
        """Ejecuta ciclo de aprendizaje: cargar → detectar → generar insights."""
        snapshots = self._load_snapshots(days)
        patterns = self._detect_patterns(snapshots)
        insights = self._generate_insights(patterns)

        # Guardar insights en JSON
        date_str = datetime.utcnow().strftime("%Y-%m-%d")
        insights_file = self.insights_dir / f"insights_{date_str}.json"

        with open(insights_file, 'w', encoding='utf-8') as f:
            json.dump(insights, f, indent=2)

        return insights

    def get_latest_insights(self) -> Optional[Dict[str, Any]]:
        """Lee los insights más recientes."""
        date_str = datetime.utcnow().strftime("%Y-%m-%d")
        insights_file = self.insights_dir / f"insights_{date_str}.json"

        if not insights_file.exists():
            return None

        with open(insights_file, 'r', encoding='utf-8') as f:
            return json.load(f)


if __name__ == "__main__":
    # Test manual
    learning = SystemLearning()
    print("Ejecutando learning (últimos 7 días)...")
    insights = learning.learn(days=7)
    print("\nInsights generados:")
    print(json.dumps(insights, indent=2))
