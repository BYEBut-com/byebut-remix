# Sistema de Monitorización del Swarm

## Overview

El sistema de monitorización del swarm se basa en el **ObservabilityAgent** (Atlas) que consume alertas de Prometheus/Alertmanager y las convierte en trabajo para los demás agentes.

## Componentes

### 1. ObservabilityAgent (Atlas)

**Archivo**: `rust-autonomous-sidecar/src/subagents/observability_agent.rs`

**Función**: Consume alertas de Prometheus/Alertmanager y las convierte en tareas para los agentes.

**Características**:
- Lee alertas de `GET {ALERTMANAGER_URL}/api/v2/alerts`
- Clasifica alertas por severidad
- Mapea alertas a agentes específicos del registry
- Soporta auto-dispatch (nivel 1: solo diagnósticos read-only)
- Cooldown por fingerprint de alerta para evitar loops

**Configuración**:
- `ALERTMANAGER_URL` (default: http://127.0.0.1:9093)
- `SELF_URL` (default: http://127.0.0.1:8084)
- `BYEBUT_OBSERVABILITY_AUTODISPATCH` - Habilita auto-dispatch

**Niveles de autonomía**:
- **Nivel 1** (actual): Solo auto-ejecuta diagnósticos READ-ONLY
- **Nivel 2** (futuro): Remediaciones reversibles con allowlist

### 2. Swarm Trainer

**Archivo**: `rust-autonomous-sidecar/src/subagents/swarm_trainer.rs`

**Función**: Auto-entrenamiento continuo con gamificación.

**Características**:
- Scheduler automático cada X segundos
- Generador de tareas sintéticas
- Evaluación cruzada (proposer ↔ verifier)
- Gamificación: XP, niveles, logros, leaderboard
- Valores monetarios para XP (USD, BTC, oro)

**Configuración**:
- `BYEBUT_SWARM_TRAINER_INTERVAL_SECS` (default: 3600 = 1 hora)

**Endpoints**:
- `GET /api/v1/subagents/trainer/status`
- `GET /api/v1/subagents/trainer/history`
- `GET /api/v1/subagents/trainer/gamification`
- `POST /api/v1/subagents/trainer/start`
- `POST /api/v1/subagents/trainer/stop`
- `POST /api/v1/subagents/trainer/run`

### 3. PlanningAgent (Atenea)

**Archivo**: `rust-autonomous-sidecar/src/subagents/planning_agent.rs`

**Función**: Generación automática de planes estratégicos.

**Características**:
- Análisis de metas de alto nivel
- Descomposición de tareas
- Asignación de agentes
- Generación de planes estructurados
- Integración con Prediction Engine

### 4. Learning Engine

**Archivo**: `rust-autonomous-sidecar/src/learning/autonomous_learning_engine.rs`

**Función**: Registra eventos de aprendizaje y aprende patrones.

**Características**:
- Registra eventos de ejecución
- Aprende patrones por dominio
- Métricas por agente
- Historial de eventos (max 5000)

## Flujo de Monitorización

1. **Prometheus** evalúa reglas y genera alertas
2. **Alertmanager** agrupa y envía alertas
3. **ObservabilityAgent** consume alertas
4. **ObservabilityAgent** clasifica y mapea a agentes
5. **ObservabilityAgent** dispara tareas (si auto-dispatch habilitado)
6. **Agentes** ejecutan tareas de diagnóstico/remediación
7. **Learning Engine** registra resultados
8. **Swarm Trainer** evalúa rendimiento y otorga XP

## Gamificación

### XP System

- **XP base**: 50-500 XP por tarea según dificultad
- **Niveles**: Fórmula `100 * nivel^1.5` XP
- **Logros**: Primera Sangre, Aprendiz Novato, Racha Imparable, Perfeccionista
- **Rachas**: Seguimiento de éxitos consecutivos

### Valores Monetarios

Los XP se convierten a valores monetarios (simulación):

- **USD**: $0.01 por XP
- **BTC**: 0.0000001 BTC por XP
- **Oro**: 0.0001 gramos por XP

**Nota**: En producción, estas tasas deberían obtenerse de APIs reales (Binance, CoinMarketCap, etc.)

## Dashboard

**URL**: http://localhost:3100/dashboard/swarm-trainer

**Características**:
- Leaderboard de agentes por XP
- Niveles y progreso
- Valores monetarios (USD, BTC, oro)
- Estadísticas de entrenamiento
- Estado del trainer (activo/inactivo)
- Microinteracciones y efectos visuales

## Configuración

### Variables de Entorno

```bash
# Swarm Trainer
BYEBUT_SWARM_TRAINER_INTERVAL_SECS=3600  # Intervalo en segundos (0=off)

# Observability Agent
ALERTMANAGER_URL=http://127.0.0.1:9093
SELF_URL=http://127.0.0.1:8084
BYEBUT_OBSERVABILITY_AUTODISPATCH=on  # Habilita auto-dispatch

# Autenticación
SIDECAR_API_KEY=<tu-api-key>
```

## Uso

### Ver estado del trainer
```bash
curl -H "X-Sidecar-Key: <key>" http://127.0.0.1:8084/api/v1/subagents/trainer/status
```

### Ver leaderboard
```bash
curl -H "X-Sidecar-Key: <key>" http://127.0.0.1:8084/api/v1/subagents/trainer/gamification
```

### Ejecutar entrenamiento manual
```bash
curl -X POST -H "X-Sidecar-Key: <key>" http://127.0.0.1:8084/api/v1/subagents/trainer/run
```

### Ver dashboard
```
http://localhost:3100/dashboard/swarm-trainer
```

## Troubleshooting

### Trainer no se inicia
- Verificar `BYEBUT_SWARM_TRAINER_INTERVAL_SECS` > 0
- Revisar logs: `pm2 logs byebut-autonomous-sidecar`
- Verificar que el puerto 8084 esté disponible

### Dashboard no muestra datos
- Verificar que el sidecar esté corriendo
- Verificar autenticación (X-Sidecar-Key)
- Revisar consola del navegador para errores

### Valores monetarios incorrectos
- Las tasas son simuladas, ajustar en `swarm_trainer.rs`
- En producción, implementar integración con APIs reales

## Futuro

- **Persistencia**: Guardar resultados en base de datos
- **APIs reales**: Integración con Binance, CoinMarketCap para tasas reales
- **Nivel 2 observability**: Remediaciones automáticas reversibles
- **Gamificación avanzada**: Más tipos de juegos, misiones, eventos
