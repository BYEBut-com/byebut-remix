"""
Hybrid Reasoning Engine — clasificador de intención + caché + motor de reglas + LLM.
Aplicable a todos los sectores: git, archivos, logs, red, base de datos, configuración.
"""

import time
import hashlib
import subprocess
import os
import re
import json
import unicodedata
from typing import Dict, List, Any, Optional, Callable
from pathlib import Path
from collections import OrderedDict


def _normalize_query(text: str) -> str:
    """Normaliza query para caché y matching: sin tildes, lowercase, espacios colapsados."""
    nfd = unicodedata.normalize('NFD', text.lower().strip())
    no_accents = ''.join(ch for ch in nfd if unicodedata.category(ch) != 'Mn')
    no_punct = re.sub(r'[¿?¡!]+', ' ', no_accents)
    return re.sub(r'\s+', ' ', no_punct).strip()


class HybridReasoningEngine:
    """Engine de razonamiento híbrido (sigilo + caché + determinista vs LLM)."""

    def __init__(self):
        # Caché en memoria LRU (sigilo, sin logs, con límite)
        self._cache: "OrderedDict[str, tuple[Any, float]]" = OrderedDict()
        self._cache_ttl = 30  # segundos
        self._cache_max_entries = 256

        # Telemetría interna en memoria (para calibrar hit-rate determinista vs LLM)
        self._stats = {
            'total_queries': 0,
            'cache_hits': 0,
            'deterministic_cold': 0,
            'llm_calls': 0,
            'llm_fallbacks': 0,
            'by_domain': {},
        }

        # Motor de reglas por dominio
        self._rule_engines = {
            'git': self._rule_git,
            'files': self._rule_files,
            'logs': self._rule_logs,
            'network': self._rule_network,
            'system': self._rule_system,
            'windows': self._rule_windows,
            'database': self._rule_database,
            'time': self._rule_time,
            'supabase': self._rule_supabase,
            'github': self._rule_github,
            'telemetry': self._rule_telemetry,
            'stats': self._rule_stats
        }

    def _cache_get(self, key: str) -> Optional[Any]:
        """Lee del caché si existe y no expiró (actualiza orden LRU)."""
        if key in self._cache:
            cached, timestamp = self._cache[key]
            if time.time() - timestamp < self._cache_ttl:
                self._cache.move_to_end(key)
                return cached
            else:
                del self._cache[key]
        return None

    def _cache_set(self, key: str, value: Any):
        """Escribe al caché con evicción LRU al llegar al límite."""
        if key in self._cache:
            self._cache.move_to_end(key)
        self._cache[key] = (value, time.time())
        while len(self._cache) > self._cache_max_entries:
            self._cache.popitem(last=False)

    def classify_with_confidence(self, query: str) -> tuple[str, str, float, list[str]]:
        """
        Clasifica query devolviendo (dominio, tipo, confianza, keywords_matcheadas).
        Normaliza tildes y puntuación para no perder hits deterministas.
        """
        q = _normalize_query(query)

        # Stats del propio motor
        stats_kws = ["stats del motor", "metricas del motor", "hit rate", "ratio determinista", "estado del cache"]
        matched = [kw for kw in stats_kws if kw in q]
        if matched:
            return ('stats', 'determinista', 0.99, matched)

        # Database (prioridad alta porque contiene "log" que puede confundir)
        db_keywords = ["database", "base de datos", "sql", "query", "tabla", "postgres", "mysql", "sqlite", "db"]
        matched = [kw for kw in db_keywords if kw in q]
        if matched:
            return ('database', 'determinista', min(0.95, 0.75 + 0.1 * len(matched)), matched)

        # Logs (antes que git — exclusión por "git")
        logs_keywords = ["logs", " log", "error", "warning", "trace", "debug"]
        matched = [kw for kw in logs_keywords if kw in q]
        if matched and "git" not in q:
            return ('logs', 'determinista', min(0.92, 0.72 + 0.1 * len(matched)), matched)

        # Supabase
        supabase_keywords = ["supabase", "supabase db", "supabase auth", "supabase storage"]
        matched = [kw for kw in supabase_keywords if kw in q]
        if matched:
            return ('supabase', 'determinista', 0.95, matched)

        # GitHub harvester
        github_keywords = ["github harvest", "candidates", "repos harvest", "github candidates", "github"]
        matched = [kw for kw in github_keywords if kw in q]
        if matched:
            return ('github', 'determinista', 0.93, matched)

        # Telemetría / learning del sistema
        telemetry_keywords = ["telemetria", "telemetry", "insights", "aprendizaje", "patrones", "como estuvo", "resumen del dia"]
        matched = [kw for kw in telemetry_keywords if kw in q]
        if matched:
            return ('telemetry', 'determinista', 0.92, matched)

        # Git (word boundary)
        git_hits = re.findall(r'\b(git|commit|branch|merge|push|pull)\b', q)
        if git_hits:
            return ('git', 'determinista', min(0.96, 0.8 + 0.08 * len(set(git_hits))), list(set(git_hits)))

        # Files
        files_keywords = ["archivo", "file", "leer", "escribir", "crear", "borrar", "path", "directorio", "listar", "ls", "cat", "existe"]
        matched = [kw for kw in files_keywords if kw in q]
        if matched:
            return ('files', 'determinista', min(0.92, 0.75 + 0.08 * len(matched)), matched)

        # Network
        network_keywords = ["http", "request", "fetch", "api", "endpoint", "curl", "wget", "ping"]
        matched = [kw for kw in network_keywords if kw in q]
        if matched:
            return ('network', 'determinista', min(0.92, 0.75 + 0.08 * len(matched)), matched)

        # System (métricas genéricas + resumen)
        system_keywords = ["cpu", "ram", "memoria", "disco", "storage", "procesador", "recursos", "resumen del sistema", "estado del sistema"]
        matched = [kw for kw in system_keywords if kw in q]
        if matched:
            return ('system', 'determinista', min(0.96, 0.8 + 0.08 * len(matched)), matched)

        # Windows (procesos, servicios, performance)
        windows_keywords = ["proceso", "servicio", "taskmanager", "performance", "rendimiento", "sistema"]
        matched = [kw for kw in windows_keywords if kw in q]
        if matched:
            return ('windows', 'determinista', min(0.92, 0.75 + 0.08 * len(matched)), matched)

        # Hora / tiempo (determinista trivial)
        time_keywords = ["hora", "tiempo", "fecha", "que dia"]
        matched = [kw for kw in time_keywords if kw in q]
        if matched:
            return ('time', 'determinista', 0.98, matched)

        # Default: LLM
        return ('llm', 'llm', 0.5, [])

    def classify_intent(self, query: str) -> tuple[str, str]:
        """
        Clasifica query como (dominio, tipo).
        Wrapper compatible sobre classify_with_confidence().
        """
        domain, intent_type, _, _ = self.classify_with_confidence(query)
        return (domain, intent_type)

    def get_stats(self) -> Dict[str, Any]:
        """Devuelve métricas en memoria del motor (hit rate, ratio determinista vs LLM)."""
        total = self._stats['total_queries'] or 1
        det_total = self._stats['cache_hits'] + self._stats['deterministic_cold']
        return {
            **self._stats,
            'deterministic_ratio': round(det_total / total, 4),
            'cache_hit_ratio': round(self._stats['cache_hits'] / total, 4),
            'cache_size': len(self._cache),
        }

    def _call_llm(self, query: str) -> str:
        """Llama al LLM sidecar local (:8092)."""
        try:
            import requests
            llm_url = "http://127.0.0.1:8092/v1/chat/completions"
            payload = {
                "model": "gemini-3.1-flash-lite",
                "messages": [{"role": "user", "content": query}],
                "max_tokens": 500
            }
            resp = requests.post(llm_url, json=payload, timeout=30)
            resp.raise_for_status()
            data = resp.json()
            return data["choices"][0]["message"]["content"]
        except Exception as e:
            return f"Error LLM: {str(e)}"

    def execute(self, query: str) -> Dict[str, Any]:
        """
        Ejecuta query usando el engine híbrido.
        Returns: {response, source, latency_ms, cached}
        """
        t0 = time.perf_counter()
        self._stats['total_queries'] += 1

        domain, intent_type = self.classify_intent(query)
        self._stats['by_domain'][domain] = self._stats['by_domain'].get(domain, 0) + 1

        if intent_type == 'determinista' and domain in self._rule_engines:
            # Usar motor de reglas con caché normalizada (evita duplicados por tildes/signos)
            norm_key = _normalize_query(query)
            cache_key = f"{domain}:{hashlib.md5(norm_key.encode('utf-8')).hexdigest()}"
            cached = self._cache_get(cache_key)

            if cached:
                self._stats['cache_hits'] += 1
                t1 = time.perf_counter()
                return {
                    'response': cached,
                    'source': f'{domain}_cached',
                    'latency_ms': (t1 - t0) * 1000,
                    'cached': True
                }

            # Ejecutar regla
            response = self._rule_engines[domain](query)

            # Si la regla no reconoció la query → fallback a LLM real
            resp_lower = response.lower().strip()
            not_recognized = (
                resp_lower.startswith('comando') and 'no reconocido' in resp_lower
            ) or resp_lower in ('url no encontrada en la query', 'path no especificado')
            if not_recognized:
                self._stats['llm_fallbacks'] += 1
                llm_response = self._call_llm(query)
                t1 = time.perf_counter()
                return {
                    'response': llm_response,
                    'source': 'llm_fallback',
                    'latency_ms': (t1 - t0) * 1000,
                    'cached': False
                }

            self._stats['deterministic_cold'] += 1
            self._cache_set(cache_key, response)

            t1 = time.perf_counter()
            return {
                'response': response,
                'source': f'{domain}_cold',
                'latency_ms': (t1 - t0) * 1000,
                'cached': False
            }

        else:
            # Fallback a LLM real (llm sidecar :8092)
            self._stats['llm_calls'] += 1
            response = self._call_llm(query)
            t1 = time.perf_counter()
            return {
                'response': response,
                'source': 'llm',
                'latency_ms': (t1 - t0) * 1000,
                'cached': False
            }

    def _rule_git(self, query: str) -> str:
        """Reglas de git (determinista)."""
        query_lower = query.lower()

        if "status" in query_lower or "estado" in query_lower:
            result = subprocess.run(['git', 'status', '--short'], capture_output=True, text=True, shell=True)
            return f"Git status: {result.stdout.strip() or 'clean'}"

        elif "diff" in query_lower or "cambios" in query_lower:
            result = subprocess.run(['git', 'diff', '--stat'], capture_output=True, text=True, shell=True)
            return f"Git diff: {result.stdout.strip() or 'no cambios'}"

        elif "log" in query_lower or "commits" in query_lower or "historial" in query_lower:
            result = subprocess.run(['git', 'log', '--oneline', '-5'], capture_output=True, text=True, shell=True)
            return f"Git log:\n{result.stdout.strip() or 'no commits'}"

        elif "branch" in query_lower or "rama" in query_lower:
            result = subprocess.run(['git', 'branch'], capture_output=True, text=True, shell=True)
            return f"Git branches:\n{result.stdout.strip() or 'no branches'}"

        else:
            return "Comando git no reconocido (intentá: status, diff, log, branch)"

    def _rule_files(self, query: str) -> str:
        """Reglas de archivos (determinista)."""
        query_lower = query.lower()

        if "listar" in query_lower or "directorio" in query_lower or "ls" in query_lower:
            stopwords = {
                "actual", "directorio", "carpeta", "listar", "el", "la", "en",
                "del", "de", "los", "las", "que", "cuáles", "cuales", "archivo",
                "archivos", "file", "files", "ls", "hay", "mostrar", "ver",
                "este", "esta", "acá", "aca", "aquí", "aqui"
            }
            path = "."
            for word in reversed(query.split()):
                w = word.strip('.,;:')
                if w and w.lower() not in stopwords:
                    path = w
                    break
            if os.path.isdir(path):
                files = os.listdir(path)
                return f"Archivos en {path}:\n" + "\n".join(files[:20])
            return f"Directorio no encontrado: {path}"

        elif "leer" in query_lower or "cat" in query_lower:
            # Extraer path de la query (simple)
            words = query.split()
            for word in words:
                if '.' in word and not word.startswith('.'):
                    path = word.strip('.,;')
                    if os.path.exists(path):
                        with open(path, 'r', encoding='utf-8') as f:
                            return f"Contenido de {path}:\n{f.read()[:500]}..."
            return "Archivo no encontrado"

        elif "existe" in query_lower or "encontrar" in query_lower:
            words = query.split()
            for word in words:
                if '.' in word and not word.startswith('.'):
                    path = word.strip('.,;')
                    exists = os.path.exists(path)
                    return f"Archivo {path}: {'existe' if exists else 'no existe'}"
            return "Path no especificado"

        else:
            return "Comando de archivos no reconocido (intentá: listar, leer, existe)"

    def _rule_logs(self, query: str) -> str:
        """Reglas de logs (determinista)."""
        query_lower = query.lower()

        # Buscar archivos de log (limitado, sin entrar a target/)
        log_files = []
        skip_dirs = {'target', 'node_modules', '.git', '_attic', 'dist', 'build'}
        for root, dirs, files in os.walk('.'):
            dirs[:] = [d for d in dirs if d not in skip_dirs]
            for file in files:
                if file.endswith('.log') or file.endswith('.log.json'):
                    log_files.append(os.path.join(root, file))
            if len(log_files) >= 50:
                break

        if not log_files:
            return "No se encontraron archivos de log"

        # Parsear logs
        if "error" in query_lower:
            errors = []
            for log_file in log_files[:5]:  # Limitar a 5 archivos
                try:
                    with open(log_file, 'r', encoding='utf-8', errors='ignore') as f:
                        for line in f:
                            if 'error' in line.lower() or 'exception' in line.lower():
                                errors.append(line.strip())
                                if len(errors) >= 10:
                                    break
                except Exception:
                    pass

            if errors:
                return f"Errores encontrados:\n" + "\n".join(errors)
            return "No se encontraron errores"

        elif "warning" in query_lower:
            warnings = []
            for log_file in log_files[:5]:
                try:
                    with open(log_file, 'r', encoding='utf-8', errors='ignore') as f:
                        for line in f:
                            if 'warning' in line.lower() or 'warn' in line.lower():
                                warnings.append(line.strip())
                                if len(warnings) >= 10:
                                    break
                except Exception:
                    pass

            if warnings:
                return f"Warnings encontrados:\n" + "\n".join(warnings)
            return "No se encontraron warnings"

        else:
            return f"Archivos de log encontrados: {len(log_files)}\nUsá 'logs error' o 'logs warning' para filtrar"

    def _rule_network(self, query: str) -> str:
        """Reglas de red (determinista)."""
        query_lower = query.lower()

        if "http" in query_lower or "request" in query_lower or "api" in query_lower:
            # Extraer URL de la query (simple)
            words = query.split()
            for word in words:
                if word.startswith('http://') or word.startswith('https://'):
                    url = word.strip('.,;')
                    try:
                        import urllib.request
                        req = urllib.request.Request(url, headers={'User-Agent': 'byebut-hybrid-engine'})
                        with urllib.request.urlopen(req, timeout=5) as response:
                            return f"HTTP {response.status}: {response.read()[:500].decode('utf-8', errors='ignore')}..."
                    except Exception as e:
                        return f"Error HTTP: {e}"

            return "URL no encontrada en la query"

        elif "ping" in query_lower:
            # Ping simple (usando subprocess)
            target = query.split()[-1] if query.split() else "google.com"
            try:
                result = subprocess.run(['ping', '-n', '1', target], capture_output=True, text=True, shell=True)
                return f"Ping a {target}:\n{result.stdout.strip()}"
            except Exception as e:
                return f"Error ping: {e}"

        else:
            return "Comando de red no reconocido (intentá: http <url>, ping <host>)"

    def _rule_system(self, query: str) -> str:
        """Reglas de sistema (determinista)."""
        query_lower = _normalize_query(query)
        import psutil

        if "resumen" in query_lower or "estado del sistema" in query_lower or "recursos" in query_lower:
            cpu = psutil.cpu_percent(interval=0)
            mem = psutil.virtual_memory()
            disk = psutil.disk_usage('/')
            return (
                f"Sistema: CPU {cpu}% | "
                f"RAM {mem.percent}% ({mem.used / (1024**3):.1f}/{mem.total / (1024**3):.1f}GB) | "
                f"Disco {disk.percent}% ({disk.used / (1024**3):.1f}/{disk.total / (1024**3):.1f}GB)"
            )

        if "cpu" in query_lower or "procesador" in query_lower:
            # interval=0: no bloqueante, devuelve % desde última llamada
            return f"CPU: {psutil.cpu_percent(interval=0)}%"

        elif "ram" in query_lower or "memoria" in query_lower:
            mem = psutil.virtual_memory()
            return f"RAM: {mem.percent}% ({mem.used / (1024**3):.1f}GB / {mem.total / (1024**3):.1f}GB)"

        elif "disco" in query_lower or "storage" in query_lower:
            disk = psutil.disk_usage('/')
            return f"Disco: {disk.percent}% ({disk.used / (1024**3):.1f}GB / {disk.total / (1024**3):.1f}GB)"

        else:
            return "Comando de sistema no reconocido (intentá: cpu, ram, disco, resumen)"

    def _rule_stats(self, query: str) -> str:
        """Regla de introspección del propio motor (determinista)."""
        s = self.get_stats()
        return (
            f"Motor híbrido: {s['total_queries']} queries | "
            f"Determinista {s['deterministic_ratio'] * 100:.1f}% | "
            f"Cache hit {s['cache_hit_ratio'] * 100:.1f}% ({s['cache_size']}/{self._cache_max_entries}) | "
            f"LLM calls {s['llm_calls']} (fallbacks {s['llm_fallbacks']})"
        )

    def _rule_windows(self, query: str) -> str:
        """Reglas de Windows (determinista)."""
        # Reuse WindowsAdminTools si está disponible
        try:
            from windows_admin_tools import WindowsAdminTools
            tools = WindowsAdminTools()

            if "proceso" in query.lower() or "taskmanager" in query.lower():
                processes = tools.get_processes(top_by="cpu", limit=15)
                filtered = [
                    p for p in processes
                    if p.get('name') and p['name'] not in ('System Idle Process', 'System', '')
                ][:5]
                if not filtered:
                    filtered = processes[:5]
                return "Top 5 procesos:\n" + "\n".join([f"  {p['name']}: {p['cpu_percent']:.1f}% CPU" for p in filtered])

            elif "performance" in query.lower() or "rendimiento" in query.lower():
                perf = tools.get_performance()
                return f"Rendimiento: CPU {perf['cpu']['percent']}%, RAM {perf['memory']['percent']}%"

            else:
                return "Comando Windows no reconocido"

        except ImportError:
            return "WindowsAdminTools no disponible"

    def _rule_database(self, query: str) -> str:
        """Reglas de base de datos (determinista)."""
        query_lower = query.lower()

        # Buscar archivos SQLite (limitado, sin entrar a target/)
        sqlite_files = []
        skip_dirs = {'target', 'node_modules', '.git', '_attic', 'dist', 'build'}
        for root, dirs, files in os.walk('.'):
            dirs[:] = [d for d in dirs if d not in skip_dirs]
            for file in files:
                if file.endswith('.db') or file.endswith('.sqlite') or file.endswith('.sqlite3'):
                    sqlite_files.append(os.path.join(root, file))
            if len(sqlite_files) >= 30:
                break

        if "sqlite" in query_lower or "db" in query_lower:
            if sqlite_files:
                return f"Archivos SQLite encontrados: {len(sqlite_files)}\n" + "\n".join(sqlite_files[:10])
            return "No se encontraron archivos SQLite"

        elif "postgres" in query_lower or "postgresql" in query_lower:
            # Checkear si Postgres está corriendo
            try:
                result = subprocess.run(['pg_isready'], capture_output=True, text=True, shell=True)
                if result.returncode == 0:
                    return "Postgres está corriendo"
                else:
                    return "Postgres no está corriendo"
            except Exception:
                return "Postgres no detectado (pg_isready no disponible)"

        elif "mysql" in query_lower:
            # Checkear si MySQL está corriendo
            try:
                result = subprocess.run(['mysqladmin', 'ping'], capture_output=True, text=True, shell=True)
                if result.returncode == 0:
                    return "MySQL está corriendo"
                else:
                    return "MySQL no está corriendo"
            except Exception:
                return "MySQL no detectado (mysqladmin no disponible)"

        else:
            return "Comando de database no reconocido (intentá: sqlite, postgres, mysql)"

    def _rule_time(self, query: str) -> str:
        """Reglas de hora/fecha (determinista trivial)."""
        from datetime import datetime
        now = datetime.now()
        query_lower = query.lower()

        if "fecha" in query_lower or "día" in query_lower:
            return f"Fecha: {now.strftime('%A %d de %B de %Y')}"
        else:
            return f"Hora: {now.strftime('%H:%M:%S')} ({now.strftime('%A')})"

    def _rule_supabase(self, query: str) -> str:
        """Reglas de Supabase — status del proyecto local/remoto."""
        query_lower = query.lower()
        lines = ["=== Supabase ==="]

        # Check local supabase (puerto 54321 típico)
        try:
            import urllib.request
            req = urllib.request.Request("http://127.0.0.1:54321/rest/v1/", method="GET")
            with urllib.request.urlopen(req, timeout=3) as r:
                lines.append(f"Local API (:54321): UP (HTTP {r.status})")
        except Exception:
            lines.append("Local API (:54321): DOWN o no configurada")

        # Check postgres local (54322 según session-check)
        try:
            import socket
            s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            s.settimeout(2)
            s.connect(("127.0.0.1", 54322))
            s.close()
            lines.append("Postgres local (:54322): UP")
        except Exception:
            lines.append("Postgres local (:54322): DOWN")

        # Env vars presentes (sin valores — sigilo)
        env_file = Path(os.path.dirname(__file__)).parent.parent / ".env"
        has_url = False
        has_key = False
        if env_file.exists():
            for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
                if line.startswith("SUPABASE_URL=") or line.startswith("NEXT_PUBLIC_SUPABASE_URL="):
                    has_url = True
                if "SUPABASE" in line and ("KEY" in line or "ANON" in line or "SERVICE" in line):
                    has_key = True
        lines.append(f"Env SUPABASE_URL: {'configurada' if has_url else 'no encontrada'}")
        lines.append(f"Env SUPABASE_KEY: {'configurada' if has_key else 'no encontrada'}")

        if "auth" in query_lower:
            lines.append("Auth: Supabase Auth (gotrue) — verificar en dashboard")
        elif "storage" in query_lower:
            lines.append("Storage: Supabase Storage — buckets via API")
        elif "db" in query_lower or "tabla" in query_lower or "query" in query_lower:
            lines.append("DB: Postgres — usar MCP supabase o psql")

        return "\n".join(lines)

    def _rule_github(self, query: str) -> str:
        """Reglas de GitHub — lee candidates.jsonl ya harvestado (sin nueva request)."""
        candidates_file = Path(os.path.dirname(__file__)).parent.parent / \
            ".agents" / "data" / "public-research" / "candidates.jsonl"

        lines = ["=== GitHub candidates (harvest previo) ==="]

        if not candidates_file.exists():
            lines.append("No hay candidates.jsonl — correr: python scripts/github_harvest.py")
            return "\n".join(lines)

        candidates = []
        with open(candidates_file, 'r', encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if line:
                    try:
                        candidates.append(json.loads(line))
                    except json.JSONDecodeError:
                        pass

        lines.append(f"Total candidates: {len(candidates)}")

        # Filtrar por dominio si la query lo menciona
        query_lower = query.lower()
        filtered = candidates
        for c in candidates:
            domain = c.get('observation', {}).get('watchlist_domain', '')
            if domain and domain.replace(':', ' ') in query_lower.replace('-', ' '):
                filtered = [x for x in candidates if x.get('observation', {}).get('watchlist_domain') == domain]
                break

        # Top 10 por estrellas
        sorted_c = sorted(filtered, key=lambda x: x.get('observation', {}).get('stars') or 0, reverse=True)
        lines.append("Top repos por estrellas:")
        for c in sorted_c[:10]:
            obs = c.get('observation', {})
            lines.append(f"  {obs.get('repository', '?')} ★{obs.get('stars', '?')} [{obs.get('watchlist_domain', '?')}]")

        return "\n".join(lines)

    def _rule_telemetry(self, query: str) -> str:
        """Reglas de telemetría — lee insights generados por system_learning."""
        query_lower = query.lower()
        repo_root = Path(os.path.dirname(__file__)).parent.parent
        insights_dir = repo_root / "knowledge" / "system-telemetry" / "insights"

        lines = ["=== Telemetría del sistema ==="]

        if not insights_dir.exists():
            lines.append("Sin insights aún — el collector corre cada 30s en el chat")
            return "\n".join(lines)

        # Insights más recientes
        insight_files = sorted(insights_dir.glob("insights_*.json"), reverse=True)
        if not insight_files:
            lines.append("Sin insights generados — correr /learn desde el chat")
            return "\n".join(lines)

        latest = insight_files[0]
        try:
            data = json.loads(latest.read_text(encoding='utf-8'))
            lines.append(f"Último insight: {data.get('generated_at', '?')}")
            lines.append(f"Patrones detectados: {data.get('patterns_count', 0)}")
            lines.append(data.get('summary', 'sin resumen'))
        except Exception as e:
            lines.append(f"Error leyendo insights: {e}")

        # Snapshots de hoy
        today = __import__('datetime').datetime.utcnow().strftime("%Y-%m-%d")
        telemetry_file = repo_root / "knowledge" / "system-telemetry" / f"telemetry_{today}.jsonl"
        if telemetry_file.exists():
            count = sum(1 for _ in open(telemetry_file, 'r', encoding='utf-8'))
            lines.append(f"Snapshots hoy: {count}")
        else:
            lines.append("Sin snapshots hoy — el collector arranca con el chat")

        return "\n".join(lines)


if __name__ == "__main__":
    # Test del engine
    engine = HybridReasoningEngine()

    queries = [
        "qué procesos corren",
        "estado del git",
        "listar archivos del directorio actual",
        "por qué mi PC está lenta",
        "git log",
        "qué hora es"
    ]

    print("=== Hybrid Reasoning Engine ===\n")

    for query in queries:
        result = engine.execute(query)
        print(f"Query: {query}")
        print(f"  Source: {result['source']}")
        print(f"  Latency: {result['latency_ms']:.1f}ms")
        print(f"  Cached: {result['cached']}")
        print(f"  Response: {result['response'][:100]}...")
        print()
