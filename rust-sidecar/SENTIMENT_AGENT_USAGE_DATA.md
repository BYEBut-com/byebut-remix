# SentimentAgent con Datos Reales de Screen Time

## Resumen de Cambios

El `SentimentAgent` ha sido reescrito para calcular el índice de burnout basándose en datos reales de uso del dispositivo (screen time y app usage) en lugar de depender únicamente de valores externos/mock.

## Componentes Nuevos

### 1. UsageDataRepository (`src/swarm/usage_data_repository.rs`)

Módulo que consulta y cachea datos de uso del dispositivo:

- **Consulta a PostgreSQL**: Obtiene datos de `screen_time_sessions` de las últimas 2-4 horas
- **Cache inteligente**: TTL configurable (30-60s) para no golpear la DB en cada dispatch
- **Fallback controlado**: Si no hay datos, retorna datos de fallback con explicación clara
- **Categorización de apps**: Detecta social, gaming, entertainment, productivity

### 2. Tipos de Datos

```rust
pub struct UsageData {
    pub device_id: String,
    pub total_minutes: u32,
    pub consecutive_minutes: u32,
    pub session_count: u32,
    pub hour_of_day: u8,
    pub app_categories: Vec<String>,
    pub data_source: DataSource,
}
```

### 3. Fórmula de Cálculo de Burnout

El burnout score (0.0-1.0) se calcula con la siguiente fórmula ponderada:

- **40% peso**: Minutos consecutivos (60+ min = riesgo alto)
- **30% peso**: Hora del día (22:00-06:00 = mayor sensibilidad)
- **20% peso**: Categorías de apps (social/gaming = mayor riesgo)
- **10% peso**: Total de minutos (240+ min = riesgo alto)

### 4. Mensajes Actualizados

`SwarmMessagePayload::SentimentAlert` ahora incluye `device_id`:

```rust
SentimentAlert {
    user_id: String,
    device_id: String,  // NUEVO
    burnout_index: f64,  // Ahora ignorado (solo para compatibilidad)
    stress_level: String,
    trigger_context: String,
}
```

## DecisionExplanation de Alta Calidad

El agente genera explicaciones en español con:

1. **Summary**: Resumen claro de la decisión
2. **Reasoning steps numerados**:
   - Datos de uso analizados (minutos totales, sesiones)
   - Uso consecutivo máximo
   - Hora del día y sensibilidad
   - Categorías de apps detectadas
   - Índice de burnout calculado
   - Umbral activo
   - Resultado de comparación
   - Fuente de datos (real/caché/fallback)

### Ejemplo de DecisionExplanation

```
He recomendado una pausa obligatoria de 15 minutos para el usuario device-123 
porque el índice de burnout calculado alcanzó 82/100, superando el umbral default 
de 75/100 basado en datos reales de uso del dispositivo.

Reasoning steps:
1. Datos de uso analizados: 240 minutos totales en las últimas 4 horas (12 sesiones)
2. Uso consecutivo máximo: 90 minutos (peso alto en el cálculo)
3. Hora del día: 23:30 (noche: mayor sensibilidad)
4. Categorías de apps detectadas: social, gaming (peso moderado)
5. Índice de burnout calculado: 0.82 (82/100)
6. Umbral default activo: 0.75 (75/100)
7. Resultado: umbral superado → acción 'RECOMMEND_MANDATORY_OFFLINE_BREAK'
8. Fuente de datos: datos reales de uso del dispositivo
```

## Integración

### Inicialización del Agente

```rust
let usage_repo = Arc::new(
    UsageDataRepository::new(&database_url, 60)
        .await
        .expect("Failed to create UsageDataRepository")
);

let sentiment_agent = SentimentAgent::new(usage_repo);
orchestrator.register_agent(sentiment_agent).await;
```

### Dispatch de Mensajes

```rust
let payload = SwarmMessagePayload::SentimentAlert {
    user_id: "user-123".to_string(),
    device_id: "device-123".to_string(),  // Importante: incluir device_id
    burnout_index: 0.0,  // Ignorado
    stress_level: "medium".to_string(),
    trigger_context: "Periodic check".to_string(),
};

let msg = SwarmMessage::new(AgentRole::Orchestrator, payload);
let decisions = orchestrator.dispatch(msg).await;
```

## Tests

### Tests Nuevos (`tests/sentiment_agent_usage_tests.rs`)

1. **test_sentiment_agent_high_consecutive_usage**: Decision correcta con alto uso consecutivo
2. **test_sentiment_agent_low_usage**: Decision correcta con uso bajo
3. **test_sentiment_agent_fallback_no_data**: Fallback cuando no hay datos
4. **test_sentiment_agent_cache_effectiveness**: Verifica funcionamiento del cache
5. **test_sentiment_agent_night_time_sensitivity**: Sensibilidad a hora nocturna
6. **test_sentiment_agent_app_category_detection**: Detección de categorías de apps

### Ejecutar Tests

```bash
# Todos los tests de SentimentAgent
cargo test test_sentiment_agent

# Test específico
cargo test test_sentiment_agent_high_consecutive_usage

# Tests con base de datos real
TEST_DATABASE_URL="postgres://user:pass@localhost:5432/test" cargo test test_sentiment_agent
```

## Simulación de Datos de Screen Time

### Script SQL de Simulación

El archivo `tests/simulate_screen_time.sql` contiene:

- Escenarios de prueba (alto uso, bajo uso, gaming, productividad)
- Inserción de datos de test en `screen_time_sessions`
- Queries de verificación
- Instrucciones de limpieza

### Uso del Script

```bash
# 1. Conecta a tu base de datos de test
psql -U postgres -d byebut_test

# 2. Ejecuta el script (edita el device_id primero)
\i tests/simulate_screen_time.sql

# 3. Corre los tests de Rust
cargo test test_sentiment_agent
```

### Pasos para Simular Datos

1. **Obtener device_id de test**:
   ```sql
   SELECT id, device_name FROM child_devices LIMIT 1;
   ```

2. **Insertar datos de escenario**:
   ```sql
   -- Reemplaza el UUID con tu device_id real
   INSERT INTO screen_time_sessions (child_device_id, start_time, end_time, duration_minutes, active_window, app_name)
   VALUES ('tu-device-id'::UUID, NOW() - INTERVAL '90 minutes', NOW(), 90, 'Instagram', 'Instagram');
   ```

3. **Verificar datos**:
   ```sql
   SELECT COUNT(*), SUM(duration_minutes) 
   FROM screen_time_sessions 
   WHERE child_device_id = 'tu-device-id'::UUID;
   ```

4. **Limpiar datos de test**:
   ```sql
   DELETE FROM screen_time_sessions WHERE child_device_id = 'tu-device-id'::UUID;
   ```

## Compatibilidad

### Cambios No Rompedores

- **AutonomyLevel granular**: Mantenido sin cambios
- **LearningAgent**: Sigue recibiendo feedback normalmente
- **CurfewAgent**: No afectado por estos cambios

### Cambios Requeridos en Código Existente

- **Dispatch de SentimentAlert**: Agregar `device_id` al payload
- **Inicialización de SentimentAgent**: Proveer `UsageDataRepository`
- **Tests**: Actualizar tests que usan `SentimentAgent::new()`

## Configuración

### Variables de Entorno

```bash
# URL de base de datos para tests
TEST_DATABASE_URL="postgres://postgres:postgres@localhost:5432/byebut_test"

# Cache TTL en segundos (por defecto: 60)
USAGE_CACHE_TTL_SECONDS=60
```

### Tiempo de Lookback

Configurado en `USAGE_LOOKBACK_HOURS` (por defecto: 4 horas):

```rust
const USAGE_LOOKBACK_HOURS: u32 = 4;
```

## Troubleshooting

### Error: "SentimentAgent::default() is not supported"

**Causa**: Intentar usar `SentimentAgent::default()` en código existente.

**Solución**: Usar `SentimentAgent::new(usage_repo)` con un repository real.

### Error: "TEST_DATABASE_URL not set"

**Causa**: Intentar correr tests sin configurar base de datos.

**Solución**: Setear la variable de entorno o usar mocks apropiados.

### Error: "No usage data found"

**Causa**: El device_id no tiene datos en `screen_time_sessions`.

**Solución**: Usar el script de simulación o verificar que el device tiene datos.

### Cache no funcionando

**Causa**: TTL muy corto o limpiezas frecuentes.

**Solución**: Aumentar TTL o verificar que no se está llamando `clear_cache()`.

## Métricas y Monitoreo

### Cache Stats

```rust
let (total, expired) = usage_repo.cache_stats().await;
info!("Cache: {} entries, {} expired", total, expired);
```

### Performance

- Latencia con cache: < 10ms
- Latencia sin cache: 50-200ms (depende de DB)
- Hit ratio esperado: > 80% en producción

## Próximos Pasos

1. **ML más sofisticado**: Reemplazar fórmula simple con modelo ML entrenado
2. **Features adicionales**: Patrones de uso, detección de anomalías
3. **Personalización**: Ajustar pesos por usuario
4. **Dashboards**: Visualización de métricas de burnout en tiempo real

## Archivos Modificados

- `src/swarm/agents/sentiment_agent.rs`: Lógica principal del agente
- `src/swarm/usage_data_repository.rs`: Nuevo módulo de consulta de datos
- `src/swarm/mod.rs`: Exportación del nuevo módulo
- `src/swarm/types.rs`: Actualización de `SentimentAlert` payload
- `tests/swarm_tests.rs`: Actualización de tests existentes
- `tests/sentiment_agent_usage_tests.rs`: Nuevos tests específicos

## Archivos Nuevos

- `tests/simulate_screen_time.sql`: Script de simulación de datos
- `SENTIMENT_AGENT_USAGE_DATA.md`: Esta documentación
