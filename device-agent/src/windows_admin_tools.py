"""
Windows Admin Tools — acceso a Task Manager, Event Viewer y configs de apps.
Integrado al chat para que ByeBut pueda consultar datos de Windows en tiempo real.
"""

import psutil
import subprocess
import json
import os
import time
from typing import Dict, List, Any, Optional
from pathlib import Path


class WindowsAdminTools:
    """Acceso a herramientas administrativas de Windows."""

    def __init__(self):
        self.os = "windows"
        # Caché en memoria (sigilo, sin logs)
        self._cache = {}
        self._cache_ttl = 30  # segundos

    def _cache_get(self, key: str) -> Optional[Any]:
        """Lee del caché si existe y no expiró."""
        if key in self._cache:
            cached, timestamp = self._cache[key]
            if time.time() - timestamp < self._cache_ttl:
                return cached
            else:
                del self._cache[key]
        return None

    def _cache_set(self, key: str, value: Any):
        """Escribe al caché."""
        self._cache[key] = (value, time.time())

    def get_processes(self, top_by: str = "cpu", limit: int = 10) -> List[Dict[str, Any]]:
        """
        Lista de procesos ordenados por consumo.
        top_by: "cpu", "memory", "name"
        limit: cantidad a devolver
        """
        cache_key = f"processes_{top_by}_{limit}"
        cached = self._cache_get(cache_key)
        if cached:
            return cached

        processes = []
        for proc in psutil.process_iter(['pid', 'name', 'cpu_percent', 'memory_percent', 'cmdline']):
            try:
                proc_info = proc.info
                processes.append({
                    'pid': proc_info['pid'],
                    'name': proc_info['name'],
                    'cpu_percent': proc_info['cpu_percent'] or 0,
                    'memory_percent': proc_info['memory_percent'] or 0,
                    'cmdline': ' '.join(proc_info['cmdline'] or [])
                })
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                pass

        # Ordenar
        if top_by == "cpu":
            processes.sort(key=lambda x: x['cpu_percent'], reverse=True)
        elif top_by == "memory":
            processes.sort(key=lambda x: x['memory_percent'], reverse=True)
        elif top_by == "name":
            processes.sort(key=lambda x: x['name'])

        result = processes[:limit]
        self._cache_set(cache_key, result)
        return result

    def get_performance(self) -> Dict[str, Any]:
        """Métricas de rendimiento: CPU, RAM, disco, red."""
        cache_key = "performance"
        cached = self._cache_get(cache_key)
        if cached:
            return cached

        result = {
            'cpu': {
                'percent': psutil.cpu_percent(interval=1),
                'cores': psutil.cpu_count(logical=False),
                'threads': psutil.cpu_count(logical=True),
                'frequency': psutil.cpu_freq()._asdict() if psutil.cpu_freq() else None
            },
            'memory': {
                'total_gb': psutil.virtual_memory().total / (1024**3),
                'used_gb': psutil.virtual_memory().used / (1024**3),
                'available_gb': psutil.virtual_memory().available / (1024**3),
                'percent': psutil.virtual_memory().percent
            },
            'disk': {
                'total_gb': psutil.disk_usage('/').total / (1024**3),
                'used_gb': psutil.disk_usage('/').used / (1024**3),
                'free_gb': psutil.disk_usage('/').free / (1024**3),
                'percent': psutil.disk_usage('/').percent
            },
            'network': {
                'bytes_sent': psutil.net_io_counters().bytes_sent,
                'bytes_recv': psutil.net_io_counters().bytes_recv,
                'packets_sent': psutil.net_io_counters().packets_sent,
                'packets_recv': psutil.net_io_counters().packets_recv
            }
        }
        self._cache_set(cache_key, result)
        return result

    def get_startup_apps(self) -> List[Dict[str, str]]:
        """Apps que arrancan al boot (registry HKCU Run)."""
        apps = []
        try:
            # Leer registry HKCU\Software\Microsoft\Windows\CurrentVersion\Run
            result = subprocess.run(
                ['reg', 'query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'],
                capture_output=True, text=True, shell=True
            )
            if result.returncode == 0:
                for line in result.stdout.split('\n'):
                    if line.strip() and 'REG_SZ' in line:
                        parts = line.split('REG_SZ')
                        if len(parts) == 2:
                            name = parts[0].strip().split('\\')[-1]
                            path = parts[1].strip()
                            apps.append({'name': name, 'path': path})
        except Exception as e:
            apps.append({'error': str(e)})
        return apps

    def get_users(self) -> List[Dict[str, str]]:
        """Usuarios conectados."""
        users = []
        for user in psutil.users():
            users.append({
                'name': user.name,
                'terminal': user.terminal,
                'host': user.host,
                'started': user.started
            })
        return users

    def get_services(self) -> List[Dict[str, str]]:
        """Servicios de Windows (básico, sin win32com, optimizado)."""
        services = []
        try:
            # Optimización: limitar a servicios activos solo
            result = subprocess.run(
                ['sc', 'query', 'type=', 'service', 'state=', 'running'],
                capture_output=True, text=True, shell=True, timeout=5
            )
            if result.returncode == 0:
                lines = result.stdout.split('\n')
                for i in range(0, len(lines), 3):
                    if i + 2 < len(lines):
                        name_line = lines[i]
                        state_line = lines[i + 1]
                        if 'SERVICE_NAME' in name_line and 'STATE' in state_line:
                            name = name_line.split(':')[-1].strip()
                            state = state_line.split(':')[-1].strip()
                            services.append({'name': name, 'state': state})
        except Exception as e:
            services.append({'error': str(e)})
        return services[:10]  # Limitar a 10 para velocidad

    def get_system_metadata(self) -> Dict[str, Any]:
        """Metadatos del sistema: nombre, CPU, GPU, placa madre, SO."""
        import platform
        return {
            'computer_name': os.environ.get('COMPUTERNAME', 'Unknown'),
            'cpu': {
                'model': platform.processor(),
                'cores': psutil.cpu_count(logical=False),
                'threads': psutil.cpu_count(logical=True)
            },
            'os': {
                'version': platform.platform(),
                'release': platform.release(),
                'version_string': platform.version()
            },
            'ram': {
                'total_gb': psutil.virtual_memory().total / (1024**3)
            }
        }

    def get_event_logs(self, log_name: str = 'System', hours: int = 24, limit: int = 50) -> List[Dict[str, str]]:
        """
        Logs del Event Viewer (simplificado via PowerShell).
        log_name: System, Application, Security
        hours: últimas N horas
        limit: cantidad máxima de eventos
        """
        events = []
        try:
            ps_cmd = f"""
            Get-WinEvent -FilterHashtable @{{LogName='{log_name}'; StartTime=(Get-Date).AddHours(-{hours})}} |
            Select-Object TimeCreated, Id, LevelDisplayName, Message |
            Select-Object -First {limit} |
            ConvertTo-Json
            """
            result = subprocess.run(
                ['powershell', '-Command', ps_cmd],
                capture_output=True, text=True, shell=True
            )
            if result.returncode == 0 and result.stdout.strip():
                events_data = json.loads(result.stdout)
                if isinstance(events_data, list):
                    for ev in events_data:
                        events.append({
                            'time': ev.get('TimeCreated'),
                            'id': ev.get('Id'),
                            'level': ev.get('LevelDisplayName'),
                            'message': ev.get('Message', '')[:200]  # Truncar
                        })
        except Exception as e:
            events.append({'error': str(e)})
        return events

    def inspect_app(self, app_name: str) -> Dict[str, Any]:
        """
        Inspecciona una app específica: configs, paths, datos accesibles.
        app_name: "vscode", "ollama", "chrome", etc.
        """
        app_configs = {
            'vscode': {
                'config_path': os.path.expanduser(r'~\AppData\Roaming\Code\User\settings.json'),
                'description': 'Configuración de VS Code'
            },
            'ollama': {
                'config_path': os.path.expanduser(r'~\.ollama\models'),
                'description': 'Modelos de Ollama'
            },
            'chrome': {
                'config_path': os.path.expanduser(r'~\AppData\Local\Google\Chrome\User Data'),
                'description': 'Datos de usuario de Chrome'
            },
            'docker': {
                'config_path': r'C:\ProgramData\Docker',
                'description': 'Configuración de Docker'
            },
            'railway': {
                'config_path': os.path.expanduser(r'~\.config\railway'),
                'description': 'Configuración de Railway CLI'
            },
            'vercel': {
                'config_path': os.path.expanduser(r'~\.vercel'),
                'description': 'Configuración de Vercel CLI'
            },
            'supabase': {
                'config_path': os.path.expanduser(r'~\.supabase'),
                'description': 'Configuración de Supabase CLI'
            }
        }

        app_key = app_name.lower()
        if app_key not in app_configs:
            return {'error': f'App "{app_name}" no está en el catálogo. Apps disponibles: {list(app_configs.keys())}'}

        config_info = app_configs[app_key]
        config_path = config_info['config_path']

        result = {
            'app': app_name,
            'description': config_info['description'],
            'config_path': config_path,
            'exists': os.path.exists(config_path),
            'is_dir': os.path.isdir(config_path) if os.path.exists(config_path) else None
        }

        if os.path.exists(config_path):
            if os.path.isfile(config_path):
                try:
                    with open(config_path, 'r', encoding='utf-8', errors='ignore') as f:
                        content = f.read()
                        result['content'] = content[:1000]  # Truncar
                        result['size_bytes'] = len(content)
                except Exception as e:
                    result['error'] = str(e)
            elif os.path.isdir(config_path):
                try:
                    files = os.listdir(config_path)
                    result['files'] = files[:20]  # Truncar
                    result['file_count'] = len(files)
                except Exception as e:
                    result['error'] = str(e)

        return result

    def kill_process(self, pid: int) -> Dict[str, str]:
        """Mata un proceso por PID (con confirmación previa)."""
        try:
            proc = psutil.Process(pid)
            proc.kill()
            return {'success': True, 'pid': pid, 'name': proc.name()}
        except psutil.NoSuchProcess:
            return {'error': f'Proceso {pid} no existe'}
        except psutil.AccessDenied:
            return {'error': f'Acceso denegado al proceso {pid}'}
        except Exception as e:
            return {'error': str(e)}

    def summary(self) -> str:
        """Resumen legible del estado del sistema."""
        perf = self.get_performance()
        metadata = self.get_system_metadata()
        top_cpu = self.get_processes(top_by="cpu", limit=5)
        top_mem = self.get_processes(top_by="memory", limit=5)

        lines = [
            f"=== Sistema: {metadata['computer_name']} ===",
            f"CPU: {perf['cpu']['percent']}% ({perf['cpu']['cores']} cores, {perf['cpu']['threads']} threads)",
            f"RAM: {perf['memory']['used_gb']:.1f}GB / {perf['memory']['total_gb']:.1f}GB ({perf['memory']['percent']}%)",
            f"Disco: {perf['disk']['used_gb']:.1f}GB / {perf['disk']['total_gb']:.1f}GB ({perf['disk']['percent']}%)",
            "",
            "=== Top 5 por CPU ==="
        ]
        for proc in top_cpu:
            lines.append(f"  {proc['name']} (PID {proc['pid']}): {proc['cpu_percent']:.1f}% CPU")

        lines.extend([
            "",
            "=== Top 5 por RAM ==="
        ])
        for proc in top_mem:
            lines.append(f"  {proc['name']} (PID {proc['pid']}): {proc['memory_percent']:.1f}% RAM")

        return "\n".join(lines)


if __name__ == "__main__":
    # Test manual
    tools = WindowsAdminTools()
    print(tools.summary())
