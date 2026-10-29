# Diseño del Sistema de Monitoring y Observabilidad - ByeBut MVP

## Estado Actual

El proyecto ya tiene algunos componentes de monitoring básicos:

1. **Health Check Endpoint**: `/api/health`
   - Verifica estado del backend Node.js
   - Verifica conexión a base de datos
   - Verifica conexión al Rust sidecar
   - Retorna status: healthy/degraded

1. **Metrics Endpoint**: `/api/metrics`
   - Métricas del Rust sidecar
   - Métricas de Node.js (memory, uptime)
   - Métricas de database pool

1. **Logging**
   - Logger centralizado en `server/services/logger.ts`
   - Logs estructurados con niveles (info, warn, error)
   - Logs de auditoría en `audit_log` table

## Objetivos del MVP de Monitoring

1. **Health Checks**: Asegurar que todos los servicios críticos están operativos
2. **Logging**: Capturar errores y eventos importantes para debugging
3. **Metrics Básicos**: Monitorear uso de recursos y latencia
4. **Alerting**: Notificar cuando servicios críticos fallan

## Componentes a Implementar

### 1. Health Checks Mejorados

**Estado**: Ya existe `/api/health`, pero se puede mejorar

**Mejoras**:

- Agregar check de Supabase Auth
- Agregar check de cola de comandos Swarm
- Agregar check de device agents conectados
- Agregar check de migraciones pendientes

````typescript
// server/routes/monitoring.ts (ya existe)
// Mejorar el endpoint existente

```text
### 2. Structured Logging

**Estado**: Ya existe `logger.ts`, pero se puede mejorar

**Mejoras**:

- Agregar correlation IDs para rastrear requests
- Agregar context metadata (user_id, device_id, tenant_id)
- Agregar logs de performance (slow queries)
- Configurar log levels por entorno

### 3. Metrics Collection

**Estado**: Ya existe `/api/metrics`, pero se puede expandir

**Métricas a agregar**:

- Request rate por endpoint
- Response time percentiles (p50, p95, p99)
- Error rate por endpoint
- Active device agents count
- Screen time sessions per day
- Enforcement actions (pause/resume count)

### 4. Error Tracking

**Nuevo**: Implementar error tracking básico

**Implementación**:

- Middleware de error logging
- Capturar stack traces
- Agregar context metadata
- Exportar a archivo o servicio externo (opcional)

### 5. Performance Monitoring

**Nuevo**: Monitoreo de performance básico

**Implementación**:

- Middleware de timing para requests
- Identificar endpoints lentos
- Alertar si response time > threshold

## Implementación

### 1. Middleware de Request Logging

```typescript
// server/middleware/requestLogger.ts
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const startTime = Date.now();
  const correlationId = (req.headers['x-correlation-id'] as string) || uuidv4();

  req.headers['x-correlation-id'] = correlationId;

  res.on('finish', () => {
    const duration = Date.now() - startTime;
    logger.info('Request completed', {
      correlationId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration,
      userId: req.user?.id,
      deviceId: req.device?.device_id,
    });
  });

  next();
}

```text
### 2. Middleware de Error Tracking

```typescript
// server/middleware/errorTracker.ts
export function errorTracker(err: Error, req: Request, res: Response, next: NextFunction) {
  logger.error('Unhandled error', {
    correlationId: req.headers['x-correlation-id'],
    error: err.message,
    stack: err.stack,
    method: req.method,
    path: req.path,
    userId: req.user?.id,
    deviceId: req.device?.device_id,
  });

  next(err);
}

```text
### 3. Metrics Middleware

```typescript
// server/middleware/metrics.ts
const requestMetrics = {
  counts: new Map<string, number>(),
  durations: new Map<string, number[]>(),
};

export function metricsCollector(req: Request, res: Response, next: NextFunction) {
  const startTime = Date.now();
  const key = `${req.method}:${req.path}`;

  res.on('finish', () => {
    const duration = Date.now() - startTime;

    requestMetrics.counts.set(key, (requestMetrics.counts.get(key) || 0) + 1);
    const durations = requestMetrics.durations.get(key) || [];
    durations.push(duration);
    requestMetrics.durations.set(key, durations);

    // Keep only last 100 durations per endpoint
    if (durations.length > 100) durations.shift();
  });

  next();
}

export function getMetrics() {
  return {
    requests: Object.fromEntries(requestMetrics.counts),
    p95: Object.fromEntries(
      Array.from(requestMetrics.durations.entries()).map(([key, durations]) => [
        key,
        durations.sort((a, b) => a - b)[Math.floor(durations.length * 0.95)],
      ])
    ),
  };
}

```text
### 4. Enhanced Health Check

```typescript
// server/routes/monitoring.ts
router.get('/health', async (req, res) => {
  const checks = {
    node: { status: 'up', uptime: process.uptime() },
    database: await checkDatabaseHealth(),
    supabaseAuth: await checkSupabaseAuth(),
    rustSidecar: await checkRustSidecar(),
    deviceAgents: await checkDeviceAgents(),
  };

  const isHealthy = Object.values(checks).every((c) => c.status === 'up');

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'healthy' : 'degraded',
    checks,
    timestamp: new Date().toISOString(),
  });
});

```text
## Integración

### 1. Agregar middlewares a server/index.ts

```typescript
import { requestLogger } from './middleware/requestLogger.js';
import { errorTracker } from './middleware/errorTracker.js';
import { metricsCollector } from './middleware/metrics.js';

app.use(requestLogger);
app.use(metricsCollector);
app.use(errorTracker);

```text
### 2. Agregar endpoint de metrics

```typescript
router.get('/metrics', (req, res) => {
  res.json({
    timestamp: new Date().toISOString(),
    metrics: getMetrics(),
    rust: rustBridge.getMetrics(),
    node: {
      memory: process.memoryUsage(),
      uptime: process.uptime(),
    },
  });
});

```text
## Testing

### 1. Test de Health Check

```typescript
// e2e/monitoring.spec.ts
test('health check returns healthy status', async ({ request }) => {
  const response = await request.get(`${API_BASE_URL}/api/health`);
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  expect(data.status).toBe('healthy');
});

```text
### 2. Test de Metrics

```typescript
test('metrics endpoint returns metrics', async ({ request }) => {
  const response = await request.get(`${API_BASE_URL}/api/metrics`);
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  expect(data).toHaveProperty('metrics');
  expect(data).toHaveProperty('node');
});

```text
## Dashboard de Monitoring (Opcional)

Para MVP, usar logs y métricas existentes. Futuro:

- Grafana para visualización
- Prometheus para métricas
- Loki para logs

## Resumen de MVP

**Implementar**:

- ✅ Request logging middleware
- ✅ Error tracking middleware
- ✅ Metrics collection middleware
- ✅ Enhanced health check
- ✅ Metrics endpoint mejorado
- ✅ E2E tests para health check y metrics

**No implementar en MVP**:

- Dashboard de visualización (usar logs existentes)
- Alerting externo (usar logs existentes)
- Distributed tracing (complejo para MVP)
- APM tools (complejo para MVP)
````
