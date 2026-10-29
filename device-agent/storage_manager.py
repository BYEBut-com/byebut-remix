# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Storage Manager - Device Agent storage modes (local/cloud/hybrid)

Implementa el almacenamiento de telemetría según storage_mode:
- local: SQLite local, NO envía a server
- cloud: POST directo a server (comportamiento actual)
- hybrid: SQLite local + cola de sync

Created: 2026-08-31
"""

import sqlite3
import json
import os
import time
import logging
from typing import Callable, Dict, List, Optional, Any
from pathlib import Path
from threading import Thread, Event
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)


class StorageManager:
    """Gestor de storage modes para device agent"""

    def __init__(
        self,
        mode: str,
        device_id: str,
        db_path: Optional[str] = None,
        sync_interval_seconds: int = 900,  # 15 min default
        sync_callback: Optional[Callable[[List[Dict[str, Any]]], bool]] = None,
    ):
        """
        Args:
            mode: 'local', 'cloud', o 'hybrid'
            device_id: Identificador del dispositivo
            db_path: Path al archivo SQLite (default: ./agent_data.db)
            sync_interval_seconds: Intervalo de sync para hybrid mode
        """
        self.mode = mode
        self.device_id = device_id
        self.sync_interval = sync_interval_seconds
        self.sync_callback = sync_callback
        self.db_path = db_path or f"./agent_data_{device_id}.db"

        # Crear DB si mode es local o hybrid
        if self.mode in ["local", "hybrid"]:
            self._init_db()

        # Thread de sync para hybrid mode
        self.sync_thread: Optional[Thread] = None
        self.sync_stop_event = Event()

        if self.mode == "hybrid":
            self._start_sync_thread()

    def _init_db(self) -> None:
        """Inicializa SQLite database"""
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS telemetry (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    device_id TEXT NOT NULL,
                    cpu_usage REAL,
                    memory_usage REAL,
                    network_status TEXT,
                    metadata TEXT,
                    timestamp TEXT NOT NULL,
                    synced INTEGER DEFAULT 0
                )
                """
            )

            # Index para queries
            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_device_timestamp 
                ON telemetry(device_id, timestamp DESC)
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_synced 
                ON telemetry(synced, timestamp)
                """
            )

            conn.commit()
            conn.close()

            logger.info(f"SQLite database initialized: {self.db_path}")

        except Exception as e:
            logger.error(f"Failed to initialize SQLite: {e}")
            raise

    def save_telemetry(self, data: Dict[str, Any]) -> bool:
        """
        Guarda telemetría según storage mode

        Args:
            data: Dict con cpu_usage, memory_usage, network_status, etc.

        Returns:
            True si se guardó correctamente
        """
        try:
            if self.mode == "local":
                return self._save_to_local(data)
            elif self.mode == "cloud":
                # Cloud mode se maneja en el agent principal (POST directo)
                return True
            elif self.mode == "hybrid":
                return self._save_to_local(data)
            else:
                logger.error(f"Unknown storage mode: {self.mode}")
                return False

        except Exception as e:
            logger.error(f"save_telemetry error: {e}")
            return False

    def _save_to_local(self, data: Dict[str, Any]) -> bool:
        """Guarda en SQLite local"""
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()

            cursor.execute(
                """
                INSERT INTO telemetry 
                (device_id, cpu_usage, memory_usage, network_status, metadata, timestamp, synced)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    self.device_id,
                    data.get("cpu_usage"),
                    data.get("memory_usage"),
                    data.get("network_status"),
                    json.dumps(data.get("metadata", {})),
                    datetime.utcnow().isoformat(),
                    0,  # No synced yet
                ),
            )

            conn.commit()
            conn.close()

            return True

        except Exception as e:
            logger.error(f"_save_to_local error: {e}")
            return False

    def get_telemetry(self, limit: int = 100) -> List[Dict[str, Any]]:
        """
        Recupera telemetría local

        Args:
            limit: Máximo de registros a retornar

        Returns:
            Lista de dicts con telemetría
        """
        if self.mode == "cloud":
            logger.warning("get_telemetry called in cloud mode (local DB not available)")
            return []

        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()

            cursor.execute(
                """
                SELECT device_id, cpu_usage, memory_usage, network_status, 
                       metadata, timestamp, synced
                FROM telemetry
                WHERE device_id = ?
                ORDER BY timestamp DESC
                LIMIT ?
                """,
                (self.device_id, limit),
            )

            rows = cursor.fetchall()
            conn.close()

            return [
                {
                    "device_id": row[0],
                    "cpu_usage": row[1],
                    "memory_usage": row[2],
                    "network_status": row[3],
                    "metadata": json.loads(row[4]) if row[4] else {},
                    "timestamp": row[5],
                    "synced": bool(row[6]),
                }
                for row in rows
            ]

        except Exception as e:
            logger.error(f"get_telemetry error: {e}")
            return []

    def get_unsynced_telemetry(self, limit: int = 100) -> List[Dict[str, Any]]:
        """
        Recupera telemetría no sincronizada (para hybrid mode)

        Args:
            limit: Máximo de registros a retornar

        Returns:
            Lista de dicts con telemetría no synced
        """
        if self.mode != "hybrid":
            return []

        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()

            cursor.execute(
                """
                SELECT id, device_id, cpu_usage, memory_usage, network_status, 
                       metadata, timestamp
                FROM telemetry
                WHERE device_id = ? AND synced = 0
                ORDER BY timestamp ASC
                LIMIT ?
                """,
                (self.device_id, limit),
            )

            rows = cursor.fetchall()
            conn.close()

            return [
                {
                    "id": row[0],
                    "device_id": row[1],
                    "cpu_usage": row[2],
                    "memory_usage": row[3],
                    "network_status": row[4],
                    "metadata": json.loads(row[5]) if row[5] else {},
                    "timestamp": row[6],
                }
                for row in rows
            ]

        except Exception as e:
            logger.error(f"get_unsynced_telemetry error: {e}")
            return []

    def mark_as_synced(self, record_ids: List[int]) -> bool:
        """
        Marca registros como sincronizados

        Args:
            record_ids: Lista de IDs de telemetry a marcar

        Returns:
            True si se marcó correctamente
        """
        if not record_ids:
            return True

        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()

            placeholders = ",".join("?" * len(record_ids))
            cursor.execute(
                f"""
                UPDATE telemetry
                SET synced = 1
                WHERE id IN ({placeholders})
                """,
                record_ids,
            )

            conn.commit()
            conn.close()

            logger.info(f"Marked {len(record_ids)} records as synced")
            return True

        except Exception as e:
            logger.error(f"mark_as_synced error: {e}")
            return False

    def cleanup_old_data(self, days_to_keep: int = 30) -> int:
        """
        Limpia datos antiguos de SQLite

        Args:
            days_to_keep: Días de data a retener

        Returns:
            Número de registros eliminados
        """
        if self.mode == "cloud":
            return 0

        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()

            cutoff = (datetime.utcnow() - timedelta(days=days_to_keep)).isoformat()

            cursor.execute(
                """
                DELETE FROM telemetry
                WHERE timestamp < ? AND synced = 1
                """,
                (cutoff,),
            )

            deleted_count = cursor.rowcount
            conn.commit()
            conn.close()

            logger.info(f"Cleaned up {deleted_count} old records (older than {days_to_keep} days)")
            return deleted_count

        except Exception as e:
            logger.error(f"cleanup_old_data error: {e}")
            return 0

    def _start_sync_thread(self) -> None:
        """Inicia thread de sync para hybrid mode"""

        def sync_loop():
            logger.info(f"Hybrid sync thread started (interval: {self.sync_interval}s)")

            while not self.sync_stop_event.is_set():
                try:
                    # Obtener data no synced
                    unsynced = self.get_unsynced_telemetry(limit=100)

                    if unsynced:
                        if self.sync_callback and self.sync_callback(unsynced):
                            self.mark_as_synced([record["id"] for record in unsynced])
                            logger.info(f"Synced {len(unsynced)} hybrid telemetry records")
                        else:
                            logger.warning("Hybrid telemetry sync failed; records remain queued locally")

                    # Cleanup periódico
                    self.cleanup_old_data(days_to_keep=30)

                except Exception as e:
                    logger.error(f"Sync loop error: {e}")

                # Esperar intervalo o hasta stop event
                self.sync_stop_event.wait(self.sync_interval)

            logger.info("Hybrid sync thread stopped")

        self.sync_thread = Thread(target=sync_loop, daemon=True, name="StorageSyncThread")
        self.sync_thread.start()

    def stop(self) -> None:
        """Detiene el storage manager (limpia threads)"""
        if self.sync_thread and self.sync_thread.is_alive():
            logger.info("Stopping hybrid sync thread...")
            self.sync_stop_event.set()
            self.sync_thread.join(timeout=5)

        logger.info("StorageManager stopped")

    def get_stats(self) -> Dict[str, Any]:
        """
        Retorna estadísticas del storage

        Returns:
            Dict con total_records, unsynced_records, db_size_mb
        """
        if self.mode == "cloud":
            return {
                "mode": "cloud",
                "note": "Cloud mode has no local stats",
            }

        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()

            # Total records
            cursor.execute("SELECT COUNT(*) FROM telemetry WHERE device_id = ?", (self.device_id,))
            total = cursor.fetchone()[0]

            # Unsynced records
            cursor.execute(
                "SELECT COUNT(*) FROM telemetry WHERE device_id = ? AND synced = 0",
                (self.device_id,),
            )
            unsynced = cursor.fetchone()[0]

            conn.close()

            # DB file size
            db_size_mb = os.path.getsize(self.db_path) / (1024 * 1024) if os.path.exists(self.db_path) else 0

            return {
                "mode": self.mode,
                "total_records": total,
                "unsynced_records": unsynced,
                "db_size_mb": round(db_size_mb, 2),
                "db_path": self.db_path,
            }

        except Exception as e:
            logger.error(f"get_stats error: {e}")
            return {"error": str(e)}
