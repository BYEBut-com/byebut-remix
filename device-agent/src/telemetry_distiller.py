# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Destilador de telemetría — el equivalente del device-agent a la battery RAG.

Lee los JSONL crudos de data/telemetry/, produce INSIGHTS destilados
(no datos crudos): top apps, horas de foco estimadas, huella de carbono,
anomalías, patrones horarios. Escribe:

- data/distilled/YYYY-MM-DD.json  → resumen del día (compacto)
- data/knowledge.jsonl           → hechos canónicos destilados (dedup)

Y postea el resumen al backend (loopback) para que el prediction-sidecar
y los dashboards lo consuman. Los datos crudos se comprimen: el destilado
es lo que persiste; el JSONL crudo es corto plazo.
"""

import json
import os
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

try:
    import requests
except ImportError:
    requests = None


class TelemetryDistiller:
    """Destila telemetría cruda en insights accionables."""

    def __init__(self, data_dir: str, backend_url: str = "http://localhost:3102"):
        self.data_dir = data_dir
        self.telemetry_dir = os.path.join(data_dir, "telemetry")
        self.distilled_dir = os.path.join(data_dir, "distilled")
        self.knowledge_file = os.path.join(data_dir, "knowledge.jsonl")
        self.backend_url = backend_url.rstrip("/")
        os.makedirs(self.distilled_dir, exist_ok=True)

    # ---------- Lectura de JSONL ----------

    def _read_jsonl(self, module: str, since: Optional[datetime] = None,
                    max_lines: int = 100000) -> List[Dict]:
        path = os.path.join(self.telemetry_dir, f"{module}.jsonl")
        if not os.path.exists(path):
            return []
        events = []
        try:
            with open(path, "r", encoding="utf-8", errors="ignore") as f:
                for i, line in enumerate(f):
                    if i >= max_lines:
                        break
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        ev = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    if since:
                        try:
                            ts = datetime.fromisoformat(ev.get("ts", ""))
                            if ts < since:
                                continue
                        except ValueError:
                            pass
                    events.append(ev)
        except OSError:
            pass
        return events

    # ---------- Destilado por módulo ----------

    def _distill_usage(self, events: List[Dict]) -> Dict:
        app_time = defaultdict(float)
        app_cpu = defaultdict(float)
        app_mem = defaultdict(float)
        count = 0
        for ev in events:
            app = ev.get("app_name", "unknown")
            app_time[app] += ev.get("duration_seconds", 0)
            app_cpu[app] += ev.get("cpu_usage", 0)
            app_mem[app] = max(app_mem[app], ev.get("memory_usage_mb", 0))
            count += 1
        top = sorted(app_time.items(), key=lambda x: x[1], reverse=True)[:10]
        return {
            "samples": count,
            "top_apps": [
                {"app": a, "seconds": round(s, 1),
                 "avg_cpu": round(app_cpu[a] / max(app_time[a] / 30, 1), 1),
                 "peak_mem_mb": round(app_mem[a], 1)}
                for a, s in top
            ],
            "total_hours": round(sum(app_time.values()) / 3600, 2),
        }

    def _distill_performance(self, events: List[Dict]) -> Dict:
        if not events:
            return {}
        cpus = [e.get("cpu_percent", 0) for e in events]
        rams = [e.get("ram_percent", 0) for e in events]
        disks = [e.get("disk_percent", 0) for e in events]
        temps = [e.get("temperature_celsius") for e in events
                 if e.get("temperature_celsius")]
        return {
            "samples": len(events),
            "cpu_avg": round(sum(cpus) / len(cpus), 1),
            "cpu_max": round(max(cpus), 1),
            "ram_avg": round(sum(rams) / len(rams), 1),
            "disk_avg": round(sum(disks) / len(disks), 1),
            "disk_max": round(max(disks), 1),
            "temp_max": round(max(temps), 1) if temps else None,
            "hours_covered": round(len(events) * 30 / 3600, 2),
        }

    def _distill_mouse(self, events: List[Dict]) -> Dict:
        clicks = sum(1 for e in events if e.get("action") == "click")
        scrolls = sum(1 for e in events if e.get("action") == "scroll")
        summaries = [e for e in events if e.get("action") == "moves_summary"]
        total_moves = sum(e.get("count", 0) for e in summaries)
        return {
            "clicks": clicks,
            "scrolls": scrolls,
            "moves": total_moves,
            "clicks_per_hour": round(clicks / max(len(events) * 30 / 3600, 0.01), 1),
        }

    def _distill_keyboard(self, events: List[Dict]) -> Dict:
        keys = defaultdict(int)
        for ev in events:
            keys[ev.get("key", "?")] += 1
        top = sorted(keys.items(), key=lambda x: x[1], reverse=True)[:15]
        return {
            "keystrokes": len(events),
            "top_keys": [{"key": k, "count": c} for k, c in top],
        }

    def _distill_ui(self, events: List[Dict]) -> Dict:
        apps = defaultdict(int)
        elements = 0
        for ev in events:
            apps[ev.get("process", "?")] += 1
            elements += ev.get("element_count", 0)
        top = sorted(apps.items(), key=lambda x: x[1], reverse=True)[:10]
        return {
            "snapshots": len(events),
            "elements_seen": elements,
            "top_apps_observed": [
                {"app": a, "observations": c} for a, c in top
            ],
        }

    def _distill_screen(self, events: List[Dict]) -> Dict:
        return {
            "captures": len(events),
            "unique_scenes": len({e.get("thumbnail_hash") for e in events}),
        }

    def _distill_clipboard(self, events: List[Dict]) -> Dict:
        return {
            "copies": len(events),
            "unique_contents": len({e.get("content_hash") for e in events}),
            "avg_size_chars": round(
                sum(e.get("content_length", 0) for e in events) / max(len(events), 1), 1
            ),
        }

    def _distill_cleanup(self, events: List[Dict]) -> Dict:
        total = sum(e.get("total_freed_mb", 0) for e in events)
        return {
            "runs": len(events),
            "total_freed_mb": round(total, 2),
        }

    def _distill_filesystem(self, events: List[Dict]) -> Dict:
        if not events:
            return {}
        latest = events[-1]
        return {
            "files": latest.get("total_files"),
            "dirs": latest.get("total_dirs"),
            "size_gb": latest.get("total_size_gb"),
            "duplicates_wasted_gb": latest.get("duplicates_wasted_gb"),
            "duplicate_groups": latest.get("duplicate_groups"),
            "empty_dirs": latest.get("empty_dirs"),
            "large_files": latest.get("large_files"),
            "temp_files": latest.get("temp_files"),
        }

    # ---------- Destilado principal ----------

    def distill(self, hours: int = 24) -> Dict[str, Any]:
        """Produce el insight destilado de las últimas N horas."""
        since = datetime.utcnow() - timedelta(hours=hours)

        insights = {
            "generated_at": datetime.utcnow().isoformat(),
            "window_hours": hours,
            "modules": {},
        }

        distillers = {
            "usage": self._distill_usage,
            "performance": self._distill_performance,
            "mouse": self._distill_mouse,
            "keyboard": self._distill_keyboard,
            "ui_observer": self._distill_ui,
            "screen": self._distill_screen,
            "clipboard": self._distill_clipboard,
            "cleanup": self._distill_cleanup,
            "filesystem": self._distill_filesystem,
        }

        for module, fn in distillers.items():
            events = self._read_jsonl(module, since=since)
            result = fn(events)
            if result:
                insights["modules"][module] = result

        # Heurísticas de nivel superior
        insights["derived"] = self._derive(insights["modules"])
        return insights

    def _derive(self, modules: Dict) -> Dict[str, Any]:
        """Heurísticas: foco estimado, productividad, alertas."""
        derived = {}

        # Foco estimado: apps de productividad vs distracción
        usage = modules.get("usage", {})
        if usage.get("top_apps"):
            productive = {"code", "cursor", "devin", "windsurf", "idea",
                          "vscode", "chrome"}  # chrome ambiguo
            distracting = {"facebook", "youtube", "tiktok", "instagram",
                           "twitter", "netflix", "spotify"}
            prod_time = sum(a["seconds"] for a in usage["top_apps"]
                            if any(p in a["app"].lower() for p in productive))
            dist_time = sum(a["seconds"] for a in usage["top_apps"]
                            if any(d in a["app"].lower() for d in distracting))
            total = prod_time + dist_time
            if total > 0:
                derived["focus_ratio"] = round(prod_time / total, 2)
                derived["focus_label"] = (
                    "alto" if derived["focus_ratio"] > 0.7 else
                    "medio" if derived["focus_ratio"] > 0.4 else "bajo"
                )

        # Alertas de performance
        perf = modules.get("performance", {})
        if perf.get("cpu_max", 0) > 90:
            derived["alert_cpu_saturation"] = True
        if perf.get("disk_max", 0) > 90:
            derived["alert_disk_critical"] = True
        if perf.get("temp_max") and perf["temp_max"] > 80:
            derived["alert_overheat"] = True

        # Actividad de teclado como proxy de trabajo activo
        kb = modules.get("keyboard", {})
        if kb.get("keystrokes"):
            derived["typing_active"] = kb["keystrokes"] > 100

        return derived

    # ---------- Persistencia del conocimiento ----------

    def save_daily(self, insights: Dict) -> str:
        """Guarda el destilado del día y lo canoniza en knowledge.jsonl."""
        day = datetime.utcnow().strftime("%Y-%m-%d")
        path = os.path.join(self.distilled_dir, f"{day}.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(insights, f, indent=2, ensure_ascii=False)

        # Canonizar: hechos atómicos con dedup simple
        facts = self._facts_from_insights(insights)
        existing = set()
        if os.path.exists(self.knowledge_file):
            try:
                with open(self.knowledge_file, "r", encoding="utf-8") as f:
                    for line in f:
                        try:
                            existing.add(json.loads(line).get("fact", ""))
                        except json.JSONDecodeError:
                            continue
            except OSError:
                pass

        new_facts = [f for f in facts if f not in existing]
        if new_facts:
            with open(self.knowledge_file, "a", encoding="utf-8") as f:
                for fact in new_facts:
                    f.write(json.dumps({
                        "ts": insights["generated_at"],
                        "fact": fact,
                        "source": "telemetry_distiller",
                    }, ensure_ascii=False) + "\n")

        return path

    def _facts_from_insights(self, insights: Dict) -> List[str]:
        """Convierte insights en hechos canonizables (estilo battery)."""
        facts = []
        mods = insights.get("modules", {})
        derived = insights.get("derived", {})

        if "focus_ratio" in derived:
            facts.append(
                f"focus_ratio_24h={derived['focus_ratio']} "
                f"({derived.get('focus_label', '?')})"
            )
        if "alert_overheat" in derived:
            facts.append("alerta_sobrecalentamiento_detectada")
        if "alert_disk_critical" in derived:
            facts.append("alerta_disco_critico")

        usage = mods.get("usage", {})
        if usage.get("top_apps"):
            top1 = usage["top_apps"][0]
            facts.append(
                f"app_top_24h={top1['app']}({top1['seconds']:.0f}s)"
            )

        perf = mods.get("performance", {})
        if perf.get("cpu_avg") is not None:
            facts.append(
                f"cpu_avg_24h={perf['cpu_avg']}% ram_avg={perf.get('ram_avg', '?')}%"
            )

        fs = mods.get("filesystem", {})
        if fs.get("duplicates_wasted_gb"):
            facts.append(
                f"duplicados_disco={fs['duplicates_wasted_gb']}GB"
            )

        return facts

    # ---------- Envío al backend ----------

    def post_to_backend(self, insights: Dict) -> bool:
        """POST del insight destilado a Express (loopback only)."""
        if requests is None:
            return False
        try:
            resp = requests.post(
                f"{self.backend_url}/api/v1/device-agent/personal/telemetry/insights",
                json={"insights": insights},
                timeout=10,
            )
            return resp.status_code in (200, 201, 202)
        except Exception:
            return False

    def run(self, hours: int = 24, post: bool = True) -> Dict:
        """Pipeline completo: destilar → guardar → canonizar → postear."""
        insights = self.distill(hours=hours)
        path = self.save_daily(insights)
        posted = self.post_to_backend(insights) if post else False
        insights["_saved_to"] = path
        insights["_posted"] = posted
        return insights


# Standalone test
if __name__ == "__main__":
    import sys
    data_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
    d = TelemetryDistiller(data_dir)
    result = d.run(hours=24, post=False)
    print(json.dumps({k: v for k, v in result.items() if not k.startswith("_")},
                     indent=2, ensure_ascii=False)[:3000])
    print("\nSaved:", result.get("_saved_to"))
