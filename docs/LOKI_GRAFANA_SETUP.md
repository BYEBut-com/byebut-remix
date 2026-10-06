# Loki & Grafana Log Aggregation Setup

## Overview

ByeBut uses Grafana Loki for centralized log aggregation and Grafana for visualization. This setup provides:

- **Centralized logging**: All application logs in one place
- **Structured logging**: Logs with labels for filtering and querying
- **Real-time dashboards**: Visual monitoring of application health
- **LogQL queries**: Powerful query language for log analysis

## Quick Start

### 1. Start Logging Stack

```bash
docker-compose -f docker-compose.logging.yml up -d
```

This starts:

- **Loki** (port 3100): Log aggregation server
- **Promtail** (port 9080): Log collector
- **Grafana** (port 3001): Visualization dashboard

### 2. Access Grafana

- URL: http://localhost:3001
- Default credentials: `admin` / `admin`
- Change password on first login

### 3. Configure Loki Data Source

1. Go to Configuration → Data Sources
2. Loki should be auto-configured via provisioning
3. Test connection to verify

### 4. Import Dashboards

Create a new dashboard with the following panels:

#### Panel 1: Error Rate

```logql
sum(rate({level="error"}[5m])) by (service)
```

#### Panel 2: Request Rate

```logql
sum(rate({job="byebut-remix"}[5m])) by (service)
```

#### Panel 3: Circuit Breaker Status

```logql
{level="warn"} |= "Circuit breaker"
```

#### Panel 4: Redis Health

```logql
{level="info"} |= "Redis"
```

#### Panel 5: Authentication Events

```logql
{job="byebut-remix"} |= "auth"
```

## Integration with Application

### Using Loki Logger in Backend

```typescript
import { log } from '../utils/lokiLogger.js';

// Log with context
log.info('User logged in', { userId: '123', ip: '1.2.3.4' });
log.error('Payment failed', { userId: '123', amount: 99.99, error: 'Insufficient funds' });
log.warn('Rate limit exceeded', { ip: '1.2.3.4', endpoint: '/api/auth/login' });
```

### Environment Variables

Add to `.env`:

```bash
# Loki Configuration
LOKI_URL=http://localhost:3100/loki/api/v1/push
LOKI_USERNAME=loki
LOKI_PASSWORD=loki_password
LOKI_BATCH_SIZE=10
LOKI_BATCH_INTERVAL_MS=5000
```

## LogQL Query Examples

### Filter by Level

```
{level="error"}
```

### Filter by Service

```
{service="byebut-remix"}
```

### Filter by Multiple Labels

```
{level="error", service="byebut-remix"}
```

### Search for Text

```
{service="byebut-remix"} |= "Circuit breaker"
```

### Regex Search

```
{service="byebut-remix"} |=~ `error.*payment`
```

### Rate Calculation

```
rate({level="error"}[5m])
```

### Aggregation

```
sum(rate({level="error"}[5m])) by (service)
```

## Monitoring Circuit Breakers

### View Circuit Breaker Status

```
{level="info"} |= "CircuitBreaker"
```

### View Circuit Breaker Failures

```
{level="warn"} |= "Circuit breaker opened"
```

### View Circuit Breaker Recovery

```
{level="info"} |= "Circuit closed"
```

## Monitoring Redis

### View Redis Connection Events

```
{level="info"} |= "Redis"
```

### View Redis Errors

```
{level="error"} |= "Redis"
```

### View Rate Limiting Events

```
{level="warn"} |= "RateLimit"
```

## Monitoring MFA

### View MFA Events

```
{level="info"} |= "MFA"
```

### View TOTP Verification

```
{level="info"} |= "TOTP verified"
```

### View SMS 2FA Events

```
{level="info"} |= "SMS code"
```

## Troubleshooting

### Loki Not Receiving Logs

1. Check Loki logs:

```bash
docker logs byebut-loki
```

2. Check Promtail logs:

```bash
docker logs byebut-promtail
```

3. Verify Loki is ready:

```bash
curl http://localhost:3100/ready
```

### Grafana Not Showing Logs

1. Verify Loki data source is configured
2. Test connection in Grafana UI
3. Check Grafana logs:

```bash
docker logs byebut-grafana
```

### High Memory Usage

1. Adjust retention limits in `loki-config.yml`
2. Reduce log volume by adjusting log levels
3. Increase `LOKI_BATCH_SIZE` to reduce API calls

## Production Deployment

### Railway Deployment

For Railway deployment, use external Loki service:

1. **Grafana Cloud**: https://grafana.com/products/cloud/
2. **Self-hosted**: Deploy Loki on separate server
3. **LogDNA**: Alternative log aggregation service

Update environment variables:

```bash
LOKI_URL=https://your-loki-instance.com/loki/api/v1/push
LOKI_USERNAME=your-username
LOKI_PASSWORD=your-password
```

### Security

- Use HTTPS in production
- Set strong passwords for Loki and Grafana
- Restrict network access to Loki endpoint
- Enable authentication in Loki config

## Cost Estimation

### Self-hosted (Free)

- **Infrastructure**: Your server costs
- **Storage**: Depends on log volume
- **Maintenance**: Your time

### Grafana Cloud

- **Free tier**: 50GB logs/month
- **Pro tier**: $50/month for 500GB logs/month
- **Enterprise**: Custom pricing

## Related Files

- `docker-compose.logging.yml` - Docker Compose configuration
- `loki-config.yml` - Loki server configuration
- `promtail-config.yml` - Promtail log collector configuration
- `grafana-datasources.yml` - Grafana data source provisioning
- `grafana-dashboards.yml` - Grafana dashboard provisioning
- `server/utils/lokiLogger.ts` - Loki logger implementation
