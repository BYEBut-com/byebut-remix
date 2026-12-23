# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Auditor de Sistema de Archivos — detecta duplicados, carpetas vacías,
archivos sin uso, basura y ruido que genera incompatibilidad.

Todo corre 100% local. No borra nada automáticamente en MVP:
genera un reporte accionable y el usuario decide.
"""

import hashlib
import os
import time
from dataclasses import dataclass, field, asdict
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple


@dataclass
class DuplicateGroup:
    """Grupo de archivos duplicados por contenido."""
    size_bytes: int
    files: List[str] = field(default_factory=list)


@dataclass
class AuditReport:
    """Reporte completo de una auditoría."""
    timestamp: str
    root_path: str
    total_files: int
    total_dirs: int
    total_size_gb: float
    duplicate_groups: List[DuplicateGroup] = field(default_factory=list)
    empty_dirs: List[str] = field(default_factory=list)
    old_files: List[Dict] = field(default_factory=list)  # {path, size_mb, age_days}
    large_files: List[Dict] = field(default_factory=list)  # {path, size_mb}
    temp_files: List[str] = field(default_factory=list)
    potential_noise: List[Dict] = field(default_factory=list)  # {path, reason}
    scan_duration_s: float = 0.0
    errors: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict:
        return {
            "timestamp": self.timestamp,
            "root_path": self.root_path,
            "total_files": self.total_files,
            "total_dirs": self.total_dirs,
            "total_size_gb": round(self.total_size_gb, 2),
            "duplicates_wasted_gb": round(
                sum(g.size_bytes * (len(g.files) - 1) for g in self.duplicate_groups) / (1024**3), 2
            ),
            "duplicate_groups": len(self.duplicate_groups),
            "empty_dirs": len(self.empty_dirs),
            "old_files": len(self.old_files),
            "large_files": len(self.large_files),
            "temp_files": len(self.temp_files),
            "potential_noise": len(self.potential_noise),
            "scan_duration_s": round(self.scan_duration_s, 2),
        }


# Carpetas que siempre se ignoran (sistema/ruido conocido)
IGNORED_DIRS = {
    "windows", "program files", "program files (x86)", "programdata",
    "$recycle.bin", "system volume information", "node_modules", ".git",
    "__pycache__", ".next", "dist", "build", ".venv", "venv",
}

# Extensiones típicamente temporales/desechables
TEMP_EXTENSIONS = {".tmp", ".temp", ".bak", ".old", ".log", ".swp", ".swo",
                   ".dmp", ".crash", ".cache", ".pid", ".lock"}

# Archivos típicamente de instalación/actualización vieja
NOISE_PATTERNS = {
    "unins000.dat": "desinstalador viejo",
    "unins000.exe": "desinstalador viejo",
    ".ds_store": "metadatos de macOS",
    "thumbs.db": "caché de miniaturas de Windows",
    "desktop.ini": "metadatos de carpeta de Windows",
}


class FilesystemAuditor:
    """Audita un árbol de directorios y detecta ruido/desechos."""

    def __init__(self, ignore_dirs: Optional[Set[str]] = None,
                 large_file_threshold_mb: float = 100.0,
                 old_file_threshold_days: int = 365,
                 hash_min_size_kb: int = 1):
        self.ignore_dirs = {d.lower() for d in (ignore_dirs or IGNORED_DIRS)}
        self.large_threshold_mb = large_file_threshold_mb
        self.old_threshold_days = old_file_threshold_days
        self.hash_min_size = hash_min_size_kb * 1024

    def scan(self, root_path: str,
             max_files: int = 50000,
             follow_symlinks: bool = False) -> AuditReport:
        """Escanea root_path y devuelve el reporte de auditoría."""
        start = time.time()
        report = AuditReport(
            timestamp=datetime.utcnow().isoformat(),
            root_path=root_path,
            total_files=0,
            total_dirs=0,
            total_size_gb=0.0,
        )

        root = Path(root_path)
        if not root.exists() or not root.is_dir():
            report.errors.append(f"Ruta inválida: {root_path}")
            return report

        # Estructuras para duplicados: hash -> [(size, path)]
        size_map: Dict[int, List[str]] = {}
        hash_map: Dict[str, List[str]] = {}
        now = time.time()
        old_cutoff = now - self.old_threshold_days * 86400
        large_cutoff_bytes = self.large_threshold_mb * 1024 * 1024

        files_scanned = 0

        for dirpath, dirnames, filenames in os.walk(
            str(root), followlinks=follow_symlinks
        ):
            # Filtrar dirs ignorados in-place (evita descender)
            dirnames[:] = [
                d for d in dirnames
                if d.lower() not in self.ignore_dirs
            ]

            report.total_dirs += len(dirnames)

            for fname in filenames:
                if files_scanned >= max_files:
                    report.errors.append(f"Límite de archivos alcanzado ({max_files})")
                    break

                fpath = Path(dirpath) / fname
                try:
                    stat = fpath.stat()
                except (OSError, PermissionError):
                    continue

                files_scanned += 1
                report.total_files += 1
                report.total_size_gb += stat.st_size / (1024**3)

                # Duplicados: agrupar primero por tamaño (barato)
                if stat.st_size >= self.hash_min_size:
                    size_map.setdefault(stat.st_size, []).append(str(fpath))

                # Archivos viejos
                if stat.st_mtime < old_cutoff and stat.st_size > 1024 * 1024:
                    report.old_files.append({
                        "path": str(fpath),
                        "size_mb": round(stat.st_size / (1024**2), 2),
                        "age_days": int((now - stat.st_mtime) / 86400),
                    })

                # Archivos grandes
                if stat.st_size > large_cutoff_bytes:
                    report.large_files.append({
                        "path": str(fpath),
                        "size_mb": round(stat.st_size / (1024**2), 2),
                    })

                # Temporales / basurita
                ext = fpath.suffix.lower()
                if ext in TEMP_EXTENSIONS:
                    report.temp_files.append(str(fpath))

                lower_name = fname.lower()
                for pattern, reason in NOISE_PATTERNS.items():
                    if lower_name == pattern or lower_name.endswith("." + pattern):
                        report.potential_noise.append({
                            "path": str(fpath),
                            "reason": reason,
                        })
                        break

            if files_scanned >= max_files:
                break

        # Segunda pasada: hash solo de grupos por tamaño con >1 archivo
        for size, paths in size_map.items():
            if len(paths) < 2:
                continue
            for p in paths:
                try:
                    h = self._hash_file(p)
                    if h:
                        hash_map.setdefault(h, []).append(p)
                except OSError:
                    continue

        # Agrupar duplicados reales (mismo hash, >1 archivo)
        for h, paths in hash_map.items():
            if len(paths) > 1:
                # size desde el primer path
                try:
                    size = os.path.getsize(paths[0])
                except OSError:
                    size = 0
                report.duplicate_groups.append(
                    DuplicateGroup(size_bytes=size, files=paths)
                )

        # Ordenar: duplicados por desperdicio desc, grandes por tamaño desc
        report.duplicate_groups.sort(
            key=lambda g: g.size_bytes * (len(g.files) - 1), reverse=True
        )
        report.large_files.sort(key=lambda x: x["size_mb"], reverse=True)
        report.old_files.sort(key=lambda x: x["size_mb"], reverse=True)

        report.scan_duration_s = time.time() - start
        return report

    def _hash_file(self, path: str, chunk_size: int = 65536) -> Optional[str]:
        """Hash SHA-256 de un archivo (streaming, no carga en memoria)."""
        h = hashlib.sha256()
        try:
            with open(path, "rb") as f:
                while chunk := f.read(chunk_size):
                    h.update(chunk)
        except (OSError, PermissionError):
            return None
        return h.hexdigest()

    def find_empty_dirs(self, root_path: str,
                        max_depth: int = 8) -> List[str]:
        """Encuentra carpetas vacías en el árbol."""
        empty = []
        root = Path(root_path)
        if not root.exists():
            return empty

        def _walk(path: Path, depth: int):
            if depth > max_depth:
                return
            try:
                if not any(path.iterdir()):
                    empty.append(str(path))
                    return
            except (OSError, PermissionError):
                return
            try:
                for child in path.iterdir():
                    if child.is_dir() and child.name.lower() not in self.ignore_dirs:
                        _walk(child, depth + 1)
            except (OSError, PermissionError):
                pass

        _walk(root, 0)
        return empty

    def quick_stats(self, root_path: str) -> Dict:
        """Estadísticas rápidas sin hash (rápido, para uso frecuente)."""
        files = 0
        dirs = 0
        size = 0
        root = Path(root_path)
        if not root.exists():
            return {"error": "path not found"}

        for dirpath, dirnames, filenames in os.walk(str(root)):
            dirnames[:] = [d for d in dirnames if d.lower() not in self.ignore_dirs]
            dirs += len(dirnames)
            for f in filenames:
                files += 1
                try:
                    size += os.path.getsize(os.path.join(dirpath, f))
                except OSError:
                    pass

        return {
            "files": files,
            "dirs": dirs,
            "size_gb": round(size / (1024**3), 2),
        }


# Standalone test
if __name__ == "__main__":
    auditor = FilesystemAuditor()
    print("=== Filesystem Auditor Test ===")
    print("Escaneando C:\\Users\\byebu\\Desktop ...")
    report = auditor.scan("C:\\Users\\byebu\\Desktop", max_files=5000)
    print("\nReporte:")
    import json
    print(json.dumps(report.to_dict(), indent=2))
