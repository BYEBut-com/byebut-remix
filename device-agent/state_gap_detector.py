# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env python3
"""
State Gap Detector - Capa 1 del Cerebro (Arquitectura de 5 Capas)

Este módulo implementa el detector de gaps de estado que transforma el loop
de polling time-based a un loop state-driven según la arquitectura de 5 capas:

CAPA 1 — EL CEREBRO:
- El loop pregunta a Heavy solo lo que necesita, nunca en vacío
- La pregunta nace de un estado: qué falta, qué falló, qué hipótesis probar
- No es polling periódico, es state-driven

Este módulo:
- Detecta gaps en el estado del sistema
- Prioriza hipótesis a probar
- Genera preguntas específicas basadas en el estado actual
- Implementa la regla de oro: "el loop nunca pregunta por preguntar"
"""

import logging
import time
from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass, field
from enum import Enum
import json

logger = logging.getLogger(__name__)


class GapType(Enum):
    """Tipos de gaps de estado"""
    MISSING_INFO = "missing_info"  # Falta información crítica
    FAILURE_DETECTED = "failure_detected"  # Se detectó un fallo
    HYPOTHESIS_TO_TEST = "hypothesis_to_test"  # Hipótesis pendiente de probar
    ANOMALY = "anomaly"  # Comportamiento anómalo detectado
    TIMEOUT = "timeout"  # Operación timeout


class GapPriority(Enum):
    """Prioridad de los gaps"""
    CRITICAL = 0  # Requiere atención inmediata
    HIGH = 1  # Alta prioridad
    MEDIUM = 2  # Prioridad media
    LOW = 3  # Baja prioridad


@dataclass
class StateGap:
    """Un gap en el estado del sistema"""
    gap_id: str
    gap_type: GapType
    priority: GapPriority
    description: str
    context: Dict[str, Any]
    hypothesis: Optional[str] = None
    created_at: float = field(default_factory=time.time)
    retry_count: int = 0
    max_retries: int = 3
    resolved: bool = False


@dataclass
class StateSnapshot:
    """Instantánea del estado actual del sistema"""
    timestamp: float
    heartbeat_success: bool
    heartbeat_failures: int
    enforcement_status: str
    network_blocked: bool
    last_rules_check: float
    last_update_check: float
    screen_time_tracking: bool
    cpu_usage: Optional[float] = None
    memory_usage: Optional[float] = None
    metadata: Dict[str, Any] = field(default_factory=dict)


class StateGapDetector:
    """
    Detector de gaps de estado
    
    Implementa la lógica para detectar qué falta, qué falló, y qué hipótesis probar.
    Transforma el loop de polling time-based a state-driven.
    """
    
    def __init__(self):
        self.current_state: Optional[StateSnapshot] = None
        self.previous_state: Optional[StateSnapshot] = None
        self.pending_gaps: List[StateGap] = []
        self.resolved_gaps: List[StateGap] = []
        self.hypothesis_queue: List[StateGap] = []
        
        # Umbrales para detección de anomalías
        self.heartbeat_failure_threshold = 3
        self.cpu_usage_threshold = 90.0  # %
        self.memory_usage_threshold = 90.0  # %
        
        logger.info("[StateGapDetector] Initialized state gap detector")
    
    def update_state(self, snapshot: StateSnapshot) -> None:
        """
        Actualizar el estado actual del sistema
        
        Args:
            snapshot: Nueva instantánea del estado
        """
        self.previous_state = self.current_state
        self.current_state = snapshot
        
        # Detectar gaps basados en el cambio de estado
        self._detect_state_changes()
        
        logger.debug(f"[StateGapDetector] State updated at {snapshot.timestamp}")
    
    def _detect_state_changes(self) -> None:
        """Detectar cambios en el estado que generan gaps"""
        if not self.current_state:
            return
        
        # Detectar fallos de heartbeat
        if self.current_state.heartbeat_failures >= self.heartbeat_failure_threshold:
            self._add_gap(StateGap(
                gap_id=f"heartbeat_failure_{int(time.time())}",
                gap_type=GapType.FAILURE_DETECTED,
                priority=GapPriority.CRITICAL,
                description=f"Heartbeat failures exceeded threshold: {self.current_state.heartbeat_failures}",
                context={
                    "failures": self.current_state.heartbeat_failures,
                    "threshold": self.heartbeat_failure_threshold
                },
                hypothesis="Network connectivity issue or backend unavailability"
            ))
        
        # Detectar anomalías de CPU
        if self.current_state.cpu_usage and self.current_state.cpu_usage > self.cpu_usage_threshold:
            self._add_gap(StateGap(
                gap_id=f"cpu_anomaly_{int(time.time())}",
                gap_type=GapType.ANOMALY,
                priority=GapPriority.HIGH,
                description=f"CPU usage anomaly: {self.current_state.cpu_usage:.1f}%",
                context={
                    "cpu_usage": self.current_state.cpu_usage,
                    "threshold": self.cpu_usage_threshold
                },
                hypothesis="System overload or runaway process"
            ))
        
        # Detectar anomalías de memoria
        if self.current_state.memory_usage and self.current_state.memory_usage > self.memory_usage_threshold:
            self._add_gap(StateGap(
                gap_id=f"memory_anomaly_{int(time.time())}",
                gap_type=GapType.ANOMALY,
                priority=GapPriority.HIGH,
                description=f"Memory usage anomaly: {self.current_state.memory_usage:.1f}%",
                context={
                    "memory_usage": self.current_state.memory_usage,
                    "threshold": self.memory_usage_threshold
                },
                hypothesis="Memory leak or excessive memory consumption"
            ))
        
        # Detectar cambios de estado de red
        if self.previous_state and self.previous_state.network_blocked != self.current_state.network_blocked:
            self._add_gap(StateGap(
                gap_id=f"network_state_change_{int(time.time())}",
                gap_type=GapType.ANOMALY,
                priority=GapPriority.MEDIUM,
                description=f"Network state changed: blocked={self.current_state.network_blocked}",
                context={
                    "previous_blocked": self.previous_state.network_blocked,
                    "current_blocked": self.current_state.network_blocked
                },
                hypothesis="Enforcement rules changed or manual intervention"
            ))
        
        # Detectar cambios de estado de enforcement
        if self.previous_state and self.previous_state.enforcement_status != self.current_state.enforcement_status:
            self._add_gap(StateGap(
                gap_id=f"enforcement_change_{int(time.time())}",
                gap_type=GapType.ANOMALY,
                priority=GapPriority.MEDIUM,
                description=f"Enforcement status changed: {self.previous_state.enforcement_status} -> {self.current_state.enforcement_status}",
                context={
                    "previous_status": self.previous_state.enforcement_status,
                    "current_status": self.current_state.enforcement_status
                },
                hypothesis="Parent updated enforcement rules or schedule"
            ))
    
    def _add_gap(self, gap: StateGap) -> None:
        """Agregar un gap a la cola de gaps pendientes"""
        # Evitar duplicados
        for existing_gap in self.pending_gaps:
            if existing_gap.gap_id == gap.gap_id:
                logger.debug(f"[StateGapDetector] Gap already exists: {gap.gap_id}")
                return
        
        self.pending_gaps.append(gap)
        logger.info(f"[StateGapDetector] Gap detected: {gap.gap_type.value} - {gap.description}")
    
    def get_next_action(self) -> Optional[Tuple[str, Dict[str, Any]]]:
        """
        Obtener la siguiente acción basada en el estado actual
        
        Esta es la función clave que implementa la regla de oro:
        "el loop nunca pregunta por preguntar. Pregunta porque hay un hueco en el estado"
        
        Returns:
            Tuple[action_type, context] o None si no hay acción necesaria
        """
        # 1. Procesar gaps críticos primero
        critical_gaps = [g for g in self.pending_gaps if g.priority == GapPriority.CRITICAL and not g.resolved]
        if critical_gaps:
            gap = critical_gaps[0]
            return self._generate_action_for_gap(gap)
        
        # 2. Procesar hipótesis pendientes
        if self.hypothesis_queue:
            hypothesis = self.hypothesis_queue[0]
            return self._generate_action_for_hypothesis(hypothesis)
        
        # 3. Procesar gaps de alta prioridad
        high_priority_gaps = [g for g in self.pending_gaps if g.priority == GapPriority.HIGH and not g.resolved]
        if high_priority_gaps:
            gap = high_priority_gaps[0]
            return self._generate_action_for_gap(gap)
        
        # 4. Si no hay gaps críticos, verificar si falta información
        if self._is_missing_critical_info():
            return ("fetch_missing_info", {"info_type": "enforcement_rules"})
        
        # 5. Si no hay nada que hacer, retornar None (no preguntar por preguntar)
        return None
    
    def _generate_action_for_gap(self, gap: StateGap) -> Tuple[str, Dict[str, Any]]:
        """Generar una acción para resolver un gap específico"""
        if gap.gap_type == GapType.FAILURE_DETECTED:
            if "heartbeat" in gap.description.lower():
                return ("retry_heartbeat", {
                    "gap_id": gap.gap_id,
                    "context": gap.context
                })
            else:
                return ("investigate_failure", {
                    "gap_id": gap.gap_id,
                    "context": gap.context
                })
        
        elif gap.gap_type == GapType.ANOMALY:
            if "cpu" in gap.description.lower():
                return ("investigate_cpu_anomaly", {
                    "gap_id": gap.gap_id,
                    "context": gap.context
                })
            elif "memory" in gap.description.lower():
                return ("investigate_memory_anomaly", {
                    "gap_id": gap.gap_id,
                    "context": gap.context
                })
            else:
                return ("investigate_anomaly", {
                    "gap_id": gap.gap_id,
                    "context": gap.context
                })
        
        elif gap.gap_type == GapType.MISSING_INFO:
            return ("fetch_missing_info", {
                "gap_id": gap.gap_id,
                "context": gap.context
            })
        
        else:
            return ("resolve_gap", {
                "gap_id": gap.gap_id,
                "context": gap.context
            })
    
    def _generate_action_for_hypothesis(self, hypothesis: StateGap) -> Tuple[str, Dict[str, Any]]:
        """Generar una acción para probar una hipótesis"""
        return ("test_hypothesis", {
            "gap_id": hypothesis.gap_id,
            "hypothesis": hypothesis.hypothesis,
            "context": hypothesis.context
        })
    
    def _is_missing_critical_info(self) -> bool:
        """Verificar si falta información crítica"""
        if not self.current_state:
            return True
        
        # Verificar si hace mucho tiempo que no se verifican las reglas
        time_since_rules_check = time.time() - self.current_state.last_rules_check
        if time_since_rules_check > 300:  # 5 minutos
            return True
        
        # Verificar si hace mucho tiempo que no se verifican actualizaciones
        time_since_update_check = time.time() - self.current_state.last_update_check
        if time_since_update_check > 3600:  # 1 hora
            return True
        
        return False
    
    def mark_gap_resolved(self, gap_id: str, resolution_info: Dict[str, Any]) -> None:
        """
        Marcar un gap como resuelto
        
        Args:
            gap_id: ID del gap a resolver
            resolution_info: Información sobre cómo se resolvió
        """
        for gap in self.pending_gaps:
            if gap.gap_id == gap_id:
                gap.resolved = True
                gap.metadata = resolution_info
                self.resolved_gaps.append(gap)
                self.pending_gaps.remove(gap)
                logger.info(f"[StateGapDetector] Gap resolved: {gap_id}")
                return
        
        # Buscar en hipótesis
        for hypothesis in self.hypothesis_queue:
            if hypothesis.gap_id == gap_id:
                hypothesis.resolved = True
                hypothesis.metadata = resolution_info
                self.resolved_gaps.append(hypothesis)
                self.hypothesis_queue.remove(hypothesis)
                logger.info(f"[StateGapDetector] Hypothesis resolved: {gap_id}")
                return
        
        logger.warning(f"[StateGapDetector] Gap not found: {gap_id}")
    
    def add_hypothesis(self, hypothesis: str, context: Dict[str, Any], priority: GapPriority = GapPriority.MEDIUM) -> None:
        """
        Agregar una hipótesis a probar
        
        Args:
            hypothesis: Hipótesis a probar
            context: Contexto de la hipótesis
            priority: Prioridad de la hipótesis
        """
        gap = StateGap(
            gap_id=f"hypothesis_{int(time.time())}",
            gap_type=GapType.HYPOTHESIS_TO_TEST,
            priority=priority,
            description=f"Hypothesis to test: {hypothesis}",
            context=context,
            hypothesis=hypothesis
        )
        
        self.hypothesis_queue.append(gap)
        logger.info(f"[StateGapDetector] Hypothesis added: {hypothesis}")
    
    def get_status(self) -> Dict[str, Any]:
        """Obtener el estado actual del detector"""
        return {
            "pending_gaps": len(self.pending_gaps),
            "resolved_gaps": len(self.resolved_gaps),
            "hypothesis_queue": len(self.hypothesis_queue),
            "current_state": self.current_state.__dict__ if self.current_state else None,
            "pending_gap_ids": [g.gap_id for g in self.pending_gaps if not g.resolved],
            "hypothesis_ids": [h.gap_id for h in self.hypothesis_queue]
        }
    
    def export_state(self) -> str:
        """Exportar el estado del detector a JSON"""
        def serialize_gap(gap):
            return {
                "gap_id": gap.gap_id,
                "gap_type": gap.gap_type.value if isinstance(gap.gap_type, GapType) else str(gap.gap_type),
                "priority": gap.priority.value if isinstance(gap.priority, GapPriority) else str(gap.priority),
                "description": gap.description,
                "context": gap.context,
                "hypothesis": gap.hypothesis,
                "created_at": gap.created_at,
                "retry_count": gap.retry_count,
                "max_retries": gap.max_retries,
                "resolved": gap.resolved,
                "metadata": getattr(gap, 'metadata', {})
            }
        
        return json.dumps({
            "pending_gaps": [serialize_gap(g) for g in self.pending_gaps],
            "resolved_gaps": [serialize_gap(g) for g in self.resolved_gaps],
            "hypothesis_queue": [serialize_gap(h) for h in self.hypothesis_queue],
            "current_state": self.current_state.__dict__ if self.current_state else None
        }, indent=2)
    
    def import_state(self, state_json: str) -> None:
        """Importar el estado del detector desde JSON"""
        try:
            data = json.loads(state_json)
            
            def deserialize_gap(gap_data):
                # Convert string values back to enums
                gap_type_str = gap_data.get("gap_type")
                gap_type = GapType(gap_type_str) if gap_type_str else GapType.MISSING_INFO
                
                priority_str = gap_data.get("priority")
                priority = GapPriority(priority_str) if priority_str else GapPriority.MEDIUM
                
                return StateGap(
                    gap_id=gap_data["gap_id"],
                    gap_type=gap_type,
                    priority=priority,
                    description=gap_data["description"],
                    context=gap_data.get("context", {}),
                    hypothesis=gap_data.get("hypothesis"),
                    created_at=gap_data.get("created_at", time.time()),
                    retry_count=gap_data.get("retry_count", 0),
                    max_retries=gap_data.get("max_retries", 3),
                    resolved=gap_data.get("resolved", False)
                )
            
            self.pending_gaps = [deserialize_gap(g) for g in data.get("pending_gaps", [])]
            self.resolved_gaps = [deserialize_gap(g) for g in data.get("resolved_gaps", [])]
            self.hypothesis_queue = [deserialize_gap(h) for h in data.get("hypothesis_queue", [])]
            
            if data.get("current_state"):
                self.current_state = StateSnapshot(**data["current_state"])
            
            logger.info("[StateGapDetector] State imported successfully")
        except Exception as e:
            logger.error(f"[StateGapDetector] Failed to import state: {e}")
