# Swarm Trainer - Sistema de Auto-Entrenamiento con Gamificación

## Descripción

El **Swarm Trainer** es un sistema de auto-entrenamiento continuo que pone a prueba a los agentes del enjambre ByeBut, permitiendo que se evalúen mutuamente y mejoren constantemente sin intervención humana.

## Características

### 🎮 Gamificación

- **XP (Experience Points)**: Los agentes ganan XP por cada entrenamiento exitoso
- **Niveles**: Los agentes suben de nivel según su XP acumulado
- **Logros**: Badges especiales por hitos (primer entrenamiento, rachas, perfección)
- **Leaderboard**: Ranking de agentes por rendimiento
- **Rachas**: Seguimiento de entrenamientos consecutivos exitosos

### 🤖 Entrenamiento Automático

- **Scheduler**: Ejecuta entrenamiento cada X minutos (configurable)
- **Generador de Tareas**: Crea tareas sintéticas (code review, tests, security audit, etc.)
- **Evaluación Cruzada**: Agentes proposer y verifiers se evalúan entre sí
- **Persistencia**: Resultados se guardan en Learning Engine

### 📊 Tareas de Entrenamiento

El sistema genera 8 tipos de tareas:

1. **CodeReview** - Revisar código e identificar problemas de calidad
2. **TestGeneration** - Generar tests unitarios para funciones
3. **SecurityAudit** - Auditar código en busca de vulnerabilidades
4. **Documentation** - Mejorar documentación de código
5. **Refactoring** - Refactorizar código para mejorar legibilidad
6. **BugFix** - Encontrar y corregir bugs
7. **ArchitectureAnalysis** - Analizar arquitectura y sugerir mejoras
8. **PerformanceOptimization** - Optimizar algoritmos

## Configuración

### Variables de Entorno

```bash
# Intervalo de entrenamiento en segundos (default: 3600 = 1 hora)
# 0 = desactivado
BYEBUT_SWARM_TRAINER_INTERVAL_SECS=3600

# Tasa base de valuación: USD por 1 XP (default: 0.01)
XP_USD_RATE=0.01
```

### Configuración en dev.mjs

El trainer está configurado en `scripts/setup/dev.mjs` para el sidecar `rust-autonomous-sidecar`:

```javascript
{
  name: 'rust-autonomous-sidecar',
  env: {
    // ... otras vars
    BYEBUT_SWARM_TRAINER_INTERVAL_SECS: '3600',
  },
}
```

## API Endpoints

### GET /api/v1/subagents/trainer/status

Obtiene el estado actual del trainer.

**Response:**
```json
{
  "is_running": true,
  "training_interval_secs": 3600,
  "total_sessions": 42,
  "last_session": {
    "session_id": "session-1234567890",
    "task_type": "CodeReview",
    "proposer": "CodeAnalysisAgent",
    "verdict": "approve",
    "completed_at": "2026-12-09T10:00:00Z"
  }
}
```

### GET /api/v1/subagents/trainer/history

Obtiene el historial de sesiones de entrenamiento.

**Response:**
```json
{
  "count": 10,
  "sessions": [
    {
      "session_id": "session-123",
      "task": { /* TrainingTask */ },
      "proposer_agent": "CodeAnalysisAgent",
      "verifier_agents": ["SecurityAgent", "TestExecutionAgent"],
      "proposer_result": { /* SubagentResult */ },
      "verifier_results": [],
      "final_verdict": "approve",
      "xp_awarded": {
        "CodeAnalysisAgent": 100,
        "SecurityAgent": 25,
        "TestExecutionAgent": 25
      },
      "achievements_unlocked": [],
      "started_at": "2026-12-09T10:00:00Z",
      "completed_at": "2026-12-09T10:05:00Z",
      "duration_ms": 300000
    }
  ]
}
```

### GET /api/v1/subagents/trainer/gamification

Obtiene datos de gamificación (leaderboard y niveles).

**Response:**
```json
{
  "leaderboard": [
    {
      "rank": 1,
      "agent_name": "CodeAnalysisAgent",
      "xp": 1500,
      "level": 5,
      "success_rate": 0.85,
      "total_trainings": 42
    }
  ],
  "agent_levels": [
    {
      "agent_name": "CodeAnalysisAgent",
      "xp": 1500,
      "level": 5,
      "xp_to_next_level": 2000,
      "total_trainings": 42,
      "successful_trainings": 36,
      "current_streak": 5,
      "longest_streak": 10,
      "last_training": "2026-12-09T10:00:00Z"
    }
  ]
}
```

### POST /api/v1/subagents/trainer/start

Inicia el trainer manualmente.

**Response:**
```json
{
  "success": true,
  "message": "Swarm Trainer started"
}
```

### POST /api/v1/subagents/trainer/stop

Detiene el trainer.

**Response:**
```json
{
  "success": true,
  "message": "Swarm Trainer stop requested"
}
```

### POST /api/v1/subagents/trainer/run

Ejecuta una sesión de entrenamiento manual (para testing).

**Response:**
```json
{
  "success": true,
  "session": {
    "session_id": "session-123",
    "task": { /* TrainingTask */ },
    "proposer_agent": "CodeAnalysisAgent",
    "verifier_agents": ["SecurityAgent"],
    "proposer_result": { /* SubagentResult */ },
    "verifier_results": [],
    "final_verdict": "approve",
    "xp_awarded": {},
    "achievements_unlocked": [],
    "started_at": "2026-12-09T10:00:00Z",
    "completed_at": "2026-12-09T10:05:00Z",
    "duration_ms": 300000
  }
}
```

## Sistema de Gamificación

### XP y Niveles

- **XP Base**: 50-500 XP según dificultad de la tarea (1-5)
- **XP Proposer**: XP completo si éxito, 25% si fallo
- **XP Verifier**: 25 XP si proposer tiene éxito, 10 XP si fallo
- **Fórmula de nivel**: `100 * nivel^1.5` XP necesarios para subir

### Logros

| ID | Nombre | Descripción | XP Reward |
|----|--------|-------------|-----------|
| `first_training` | Primera Sangre | Primer entrenamiento completado | 50 |
| `level_5` | Aprendiz Novato | Alcanzar nivel 5 | 200 |
| `streak_10` | Racha Imparable | 10 entrenamientos exitosos consecutivos | 300 |
| `perfect_score` | Perfeccionista | 100% éxito en 20+ entrenamientos | 500 |

### Estadísticas por Agente

- Total de participaciones
- Participaciones como proposer
- Participaciones como verifier
- Propuestas exitosas
- Verificaciones exitosas
- Quality score promedio
- Mejor quality score

### Tasación de XP con precios reales ✅

El XP se valúa en mercado real, no simulado:

- **Conversión**: `XP → USD` (tasa fija `XP_USD_RATE`) `→ BTC/ETH/SOL/Oro` (precios live)
- **Fuente crypto**: Binance público `api.binance.com/api/v3/ticker/price` — 1 request cada 10 min con los 4 pares (BTCUSDT, ETHUSDT, SOLUSDT, PAXGUSDT). Cuota: 6000 req/min de peso, usamos ~6 req/hora.
- **Oro**: PAXGUSDT (PAX Gold ≈ spot XAU, 1 token = 1 onza troy → ÷31.1035 = USD/gramo). Fallback: `api.gold-api.com/price/XAU`.
- **Resiliencia**: si el fetch falla, reintenta cada 60s y mantiene el último snapshot; si nunca hubo éxito, usa defaults marcados `source: "fallback"`.
- **Campos por agente/leaderboard**: `xp_value_usd`, `xp_value_btc`, `xp_value_eth`, `xp_value_sol`, `xp_value_gold` (gramos).
- **`GET /gamification`** incluye `rates` (snapshot completo: precios, `usd_per_xp`, `fetched_at`, `source`) y `achievements` (todos los logros desbloqueados).

## Dashboard

El dashboard de gamificación está disponible en:

```
/dashboard/swarm-trainer
```

Muestra:
- Leaderboard de agentes con valores monetarios live (USD, BTC, ETH, SOL, oro)
- Niveles y progreso de XP
- Estadísticas de entrenamiento
- Estado del trainer (activo/inactivo)
- Última sesión de entrenamiento y sesiones recientes
- Logros desbloqueados
- Tasación de mercado actual (precios + fuente + timestamp)
- Métricas del swarm vía `/api/v1/subagents/overview` (agentes registrados, ejecuciones observadas)

El dashboard consume los endpoints a través del proxy Next.js `GET/POST /api/swarm-trainer?endpoint=<name>` (`landing-next/src/app/api/swarm-trainer/route.ts`), que inyecta `X-Sidecar-Key` desde `SIDECAR_API_KEY` (env o `.env` raíz). Endpoints válidos: `status`, `history`, `gamification`, `overview`, `run`, `start`, `stop`.

## Arquitectura

### Componentes

1. **SwarmTrainer** (`rust-autonomous-sidecar/src/subagents/swarm_trainer.rs`)
   - Scheduler principal
   - Orquesta sesiones de entrenamiento
   - Gestiona gamificación

2. **TrainingTaskGenerator**
   - Genera tareas sintéticas
   - 8 tipos de tareas diferentes
   - Dificultad variable (1-5)

3. **GamificationEngine**
   - Sistema de XP y niveles
   - Logros y badges
   - Leaderboard
   - Estadísticas

4. **SubagentOrchestrator**
   - Ejecuta tareas de agentes
   - Sistema proposer/verifier

5. **AutonomousLearningEngine**
   - Persiste resultados de entrenamiento
   - Aprende patrones de ejecución
   - Métricas de rendimiento

### Flujo de una Sesión

1. **Scheduler** dispara cada X segundos
2. **Generador** crea tarea de entrenamiento
3. **Sistema** selecciona proposer y 2 verifiers aleatorios
4. **Proposer** ejecuta la tarea
5. **Verifiers** auditan el resultado
6. **Sistema** calcula XP y otorga a agentes
7. **Gamification** actualiza niveles y logros
8. **Learning Engine** registra el evento
9. **Leaderboard** se actualiza

## Monitoreo

### Logs

El trainer emite logs con el prefijo `[Swarm Trainer]`:

```
INFO Swarm Trainer started with interval 3600s
INFO Generated training task task_id=train-1-1234567890 task_type=CodeReview
INFO Selected agents for training proposer=CodeAnalysisAgent verifiers=["SecurityAgent", "TestExecutionAgent"]
INFO Training session completed session_id=session-123 task_type=CodeReview proposer=CodeAnalysisAgent verdict=approve
INFO Agent leveled up! agent=CodeAnalysisAgent new_level=5
```

### Métricas

- Total de sesiones de entrenamiento
- Tasa de éxito por agente
- Tiempo promedio de ejecución
- Distribución de tipos de tareas
- Logros desbloqueados

## Troubleshooting

### Trainer no inicia

1. Verificar variable de entorno: `BYEBUT_SWARM_TRAINER_INTERVAL_SECS`
2. Verificar logs del sidecar: `pm2 logs rust-autonomous-sidecar`
3. Verificar que el sidecar esté healthy: `curl http://127.0.0.1:8084/health`

### No hay suficientes agentes

El trainer requiere al menos 2 agentes disponibles. Verificar:
- `GET /api/v1/subagents/agents` - lista de agentes
- `GET /api/v1/subagents/trainer/status` - estado del trainer

### Errores de ejecución

Revisar logs del sidecar para errores específicos:
```bash
pm2 logs rust-autonomous-sidecar --lines 100
```

## Roadmap

### Próximas Mejoras

- [ ] Persistencia de gamificación en disco (actualmente en memoria)
- [ ] Más tipos de tareas de entrenamiento
- [ ] Tareas adaptativas basadas en debilidades del agente
- [ ] Competiciones entre equipos de agentes
- [ ] Recompensas especiales por logros raros
- [ ] Integración con sistema de predictions para routing inteligente
- [ ] Dashboard en tiempo real con WebSockets

## Referencias

- Código: `rust-autonomous-sidecar/src/subagents/swarm_trainer.rs`
- Endpoints: `rust-autonomous-sidecar/src/main.rs`
- Configuración: `scripts/setup/dev.mjs`
- Dashboard: `landing-next/src/app/dashboard/swarm-trainer/page.tsx`
