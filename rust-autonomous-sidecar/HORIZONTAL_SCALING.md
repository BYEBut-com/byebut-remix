# Horizontal Scaling - Rust Autonomous Sidecar

## Fase 2: Scalability - Configuración de Múltiples Instancias

Este documento describe cómo configurar horizontal scaling del rust-autonomous-sidecar para alta disponibilidad y throughput.

## Arquitectura

```
┌─────────────┐
│  Express    │
│  Backend    │
│  (3002)     │
└──────┬──────┘
       │
       ├────── Load Balancer (Health-aware Round-Robin)
       │
       ├──────────┬──────────┬──────────┐
       │          │          │          │
  ┌────▼────┐ ┌──▼─────┐ ┌──▼─────┐ ┌──▼─────┐
  │ Sidecar │ │Sidecar │ │Sidecar │ │Sidecar │
  │  (8084) │ │ (8085) │ │ (8086) │ │ (8087) │
  └─────────┘ └────────┘ └────────┘ └────────┘
       │          │          │          │
       └──────────┴──────────┴──────────┘
                      │
              ┌───────▼────────┐
              │  Redis Cache   │
              │  (Opcional)    │
              └────────────────┘
```

## Configuración de Múltiples Instancias

### Opción 1: Múltiples Puertos (Development)

Para ejecutar múltiples instancias en desarrollo con diferentes puertos:

```bash
# Instancia 1 (default)
cd rust-autonomous-sidecar
RUST_AUTONOMOUS_SIDECAR_PORT=8084 cargo run

# Instancia 2
cd rust-autonomous-sidecar
RUST_AUTONOMOUS_SIDECAR_PORT=8085 cargo run

# Instancia 3
cd rust-autonomous-sidecar
RUST_AUTONOMOUS_SIDECAR_PORT=8086 cargo run
```

Configurar Express backend para usar todas las instancias:

```bash
# server/.env
RUST_AUTONOMOUS_SIDECAR_URL=http://127.0.0.1:8084
RUST_AUTONOMOUS_SIDECAR_URL_2=http://127.0.0.1:8085
RUST_AUTONOMOUS_SIDECAR_URL_3=http://127.0.0.1:8086
```

### Opción 2: Docker Compose (Production)

Crear `docker-compose.yml`:

```yaml
version: '3.8'

services:
  rust-autonomous-sidecar-1:
    build: ./rust-autonomous-sidecar
    ports:
      - '8084:8084'
    environment:
      - RUST_AUTONOMOUS_SIDECAR_PORT=8084
      - REDIS_URL=redis://redis:6379
    depends_on:
      - redis

  rust-autonomous-sidecar-2:
    build: ./rust-autonomous-sidecar
    ports:
      - '8085:8084'
    environment:
      - RUST_AUTONOMOUS_SIDECAR_PORT=8084
      - REDIS_URL=redis://redis:6379
    depends_on:
      - redis

  rust-autonomous-sidecar-3:
    build: ./rust-autonomous-sidecar
    ports:
      - '8086:8084'
    environment:
      - RUST_AUTONOMOUS_SIDECAR_PORT=8084
      - REDIS_URL=redis://redis:6379
    depends_on:
      - redis

  redis:
    image: redis:7-alpine
    ports:
      - '6379:6379'

  express-backend:
    build: ./server
    ports:
      - '3002:3002'
    environment:
      - RUST_AUTONOMOUS_SIDECAR_URL=http://rust-autonomous-sidecar-1:8084
      - RUST_AUTONOMOUS_SIDECAR_URL_2=http://rust-autonomous-sidecar-2:8084
      - RUST_AUTONOMOUS_SIDECAR_URL_3=http://rust-autonomous-sidecar-3:8084
      - REDIS_URL=redis://redis:6379
    depends_on:
      - rust-autonomous-sidecar-1
      - rust-autonomous-sidecar-2
      - rust-autonomous-sidecar-3
      - redis
```

Ejecutar con:

```bash
docker-compose up -d
```

### Opción 3: Kubernetes (Production)

Crear `deployment.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: rust-autonomous-sidecar
spec:
  replicas: 3
  selector:
    matchLabels:
      app: rust-autonomous-sidecar
  template:
    metadata:
      labels:
        app: rust-autonomous-sidecar
    spec:
      containers:
        - name: sidecar
          image: rust-autonomous-sidecar:latest
          ports:
            - containerPort: 8084
          env:
            - name: RUST_AUTONOMOUS_SIDECAR_PORT
              value: '8084'
            - name: REDIS_URL
              value: 'redis://redis-service:6379'
            - name: TOKIO_WORKER_THREADS
              value: '4'
          resources:
            requests:
              memory: '256Mi'
              cpu: '500m'
            limits:
              memory: '512Mi'
              cpu: '1000m'
---
apiVersion: v1
kind: Service
metadata:
  name: rust-autonomous-sidecar-service
spec:
  selector:
    app: rust-autonomous-sidecar
  ports:
    - protocol: TCP
      port: 8084
      targetPort: 8084
  type: ClusterIP
```

## Variables de Entorno

### Rust Autonomous Sidecar

| Variable                       | Default                | Descripción             |
| ------------------------------ | ---------------------- | ----------------------- |
| `RUST_AUTONOMOUS_SIDECAR_PORT` | 8084                   | Puerto del sidecar      |
| `REDIS_URL`                    | redis://127.0.0.1:6379 | URL de Redis para caché |
| `TOKIO_WORKER_THREADS`         | num_cpus::get()        | Número de workers Tokio |
| `HOST`                         | 127.0.0.1              | Host de bind            |

### Express Backend

| Variable                        | Default               | Descripción                |
| ------------------------------- | --------------------- | -------------------------- |
| `RUST_AUTONOMOUS_SIDECAR_URL`   | http://127.0.0.1:8084 | URL primaria del sidecar   |
| `RUST_AUTONOMOUS_SIDECAR_URL_2` | -                     | URL secundaria del sidecar |
| `RUST_AUTONOMOUS_SIDECAR_URL_3` | -                     | URL terciaria del sidecar  |

## Health Checks

El Express backend verifica el estado de los sidecars cada 30 segundos. Un sidecar se marca como unhealthy después de 3 fallos consecutivos.

Ver el estado del load balancer:

```bash
curl http://localhost:3102/api/v1/subagents/load-balancer/status
```

Respuesta:

```json
{
  "totalSidecars": 3,
  "healthySidecars": 3,
  "sidecars": [
    {
      "url": "http://127.0.0.1:8084",
      "healthy": true,
      "consecutiveFailures": 0,
      "lastCheck": "2026-11-02T11:00:00.000Z"
    },
    {
      "url": "http://127.0.0.1:8085",
      "healthy": true,
      "consecutiveFailures": 0,
      "lastCheck": "2026-11-02T11:00:00.000Z"
    },
    {
      "url": "http://127.0.0.1:8086",
      "healthy": true,
      "consecutiveFailures": 0,
      "lastCheck": "2026-11-02T11:00:00.000Z"
    }
  ]
}
```

## Performance Benchmarking

Para probar el rendimiento con carga concurrente:

```bash
# Instalar Apache Bench
ab -n 1000 -c 50 http://localhost:3102/api/v1/subagents/execute
```

Resultados esperados (3 instancias):

- **Sin Redis**: ~500 req/s
- **Con Redis**: ~2000 req/s (cache hits)
- **Latencia promedio**: 50-100ms
- **Latencia p99**: 200-300ms

## Troubleshooting

### Sidecar no responde

```bash
# Verificar health check
curl http://localhost:8084/health

# Ver logs del sidecar
cargo run

# Ver logs del Express backend
cd server
npm run dev
```

### Redis connection error

```bash
# Verificar Redis está corriendo
redis-cli ping

# Verificar URL correcta
echo $REDIS_URL
```

### Load balancer no distribuye tráfico

```bash
# Verificar estado del load balancer
curl http://localhost:3102/api/v1/subagents/load-balancer/status

# Verificar todas las instancias están healthy
# Todas deben tener "healthy": true
```

## Próximos Pasos

1. Implementar rate limiting por sidecar
2. Agregar métricas de Prometheus
3. Implementar auto-scaling basado en CPU/memory
4. Agregar circuit breaker para sidecars fallidos
