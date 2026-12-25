> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Loki & Grafana Log Aggregation Setup

## Overview

ByeBut uses Grafana Loki for centralized log aggregation and Grafana for visualization. This setup provides:

- **Centralized logging**: All application logs in one place
- **Structured logging**: Logs with labels for filtering and querying
- **Real-time dashboards**: Visual monitoring of application health
- **LogQL queries**: Powerful query language for log analysis

## Quick Start

### 1. Start Logging Stack

````bash
docker-compose -f docker-compose.logging.yml up -d

```text
This starts:

- **Loki** (port 3100): Log aggregation server
- **Promtail** (port 9080): Log collector
- **Grafana** (port 3001): Visualization dashboard

### 2. Access Grafana

- URL: [http://localhost:3001](http://localhost:3001)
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

```text
#### Panel 2: Request Rate

```logql
sum(rate({job="byebut-remix"}[5m])) by (service)

```text
#### Panel 3: Circuit Breaker Status

```logql
{level="warn"} | = "Circuit breaker"

```text
#### Panel 4: Redis Health

```logql
{level="info"} | = "Redis"

```text
#### Panel 5: Authentication Events

```logql
{job="byebut-remix"} | = "auth"

```text
## Integration with Application

### Using Loki Logger in Backend

```typescript
import { log } from '../utils/lokiLogger.js';

// Log with context
log.info('User logged in', { userId: '123', ip: '1.2.3.4' });
log.error('Payment failed', { userId: '123', amount: 99.99, error: 'Insufficient funds' });
log.warn('Rate limit exceeded', { ip: '1.2.3.4', endpoint: '/api/auth/login' });

```text
### Environment Variables

Add to `.env`:

```bash
# Loki Configuration

LOKI_URL=[http://localhost:3100/loki/api/v1/push](http://localhost:3100/loki/api/v1/push)
LOKI_USERNAME=loki
LOKI_PASSWORD=loki_password
LOKI_BATCH_SIZE=10
LOKI_BATCH_INTERVAL_MS=5000

```text
## LogQL Query Examples

### Filter by Level

```{level="error"}

```text
### Filter by Service

```{service="byebut-remix"}

```text
### Filter by Multiple Labels

```{level="error", service="byebut-remix"}

```text
### Search for Text

```{service="byebut-remix"} | = "Circuit breaker"

```text
### Regex Search

```{service="byebut-remix"} | =~ `error.*payment`

```text
### Rate Calculation

```rate({level="error"}[5m])

```text
### Aggregation

```sum(rate({level="error"}[5m])) by (service)

```text
## Monitoring Circuit Breakers

### View Circuit Breaker Status

```{level="info"} | = "CircuitBreaker"

```text
### View Circuit Breaker Failures

```{level="warn"} | = "Circuit breaker opened"

```text
### View Circuit Breaker Recovery

```{level="info"} | = "Circuit closed"

```text
## Monitoring Redis

### View Redis Connection Events

```{level="info"} | = "Redis"

```text
### View Redis Errors

```{level="error"} | = "Redis"

```text
### View Rate Limiting Events

```{level="warn"} | = "RateLimit"

```text
## Monitoring MFA

### View MFA Events

```{level="info"} | = "MFA"

```text
### View TOTP Verification

```{level="info"} | = "TOTP verified"

```text
### View SMS 2FA Events

```{level="info"} | = "SMS code"

```text
## Troubleshooting

### Loki Not Receiving Logs

1. Check Loki logs:

```bash
docker logs byebut-loki

```text
1. Check Promtail logs:

```bash
docker logs byebut-promtail

```text
1. Verify Loki is ready:

```bash
curl [http://localhost:3100/ready](http://localhost:3100/ready)

```text
### Grafana Not Showing Logs

1. Verify Loki data source is configured
2. Test connection in Grafana UI
3. Check Grafana logs:

```bash
docker logs byebut-grafana

```text
### High Memory Usage

1. Adjust retention limits in `loki-config.yml`
2. Reduce log volume by adjusting log levels
3. Increase `LOKI_BATCH_SIZE` to reduce API calls

## Production Deployment

### Railway Deployment

For Railway deployment, use external Loki service:

1. **Grafana Cloud**: [https://grafana.com/products/cloud/](https://grafana.com/products/cloud/)
2. **Self-hosted**: Deploy Loki on separate server
3. **LogDNA**: Alternative log aggregation service

Update environment variables:

```bash
LOKI_URL=[https://your-loki-instance.com/loki/api/v1/push](https://your-loki-instance.com/loki/api/v1/push)
LOKI_USERNAME=your-username
LOKI_PASSWORD=your-password

```text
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
````
