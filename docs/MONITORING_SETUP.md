# ByeBut - Monitoring Setup for Staging

**Date**: 2026-08-27
**Environment**: Staging
**Status**: Implementation Guide

---

## 📊 Monitoring Architecture

````┌─────────────────────────────────────────────────────┐
│          Prometheus (Metrics Collection)             │
│  - scrape interval: 15s                              │
│  - retention: 15 days                                │
└─────────────────────────────────────────────────────┘
           │                          │
           ├─► Express Backend    ├─► Rust Sidecar
           │    :3002/metrics         :8080/metrics
           └─► Go Backend
                :8081/metrics

┌─────────────────────────────────────────────────────┐
│         Grafana (Visualization & Dashboards)         │
│  - datasource: Prometheus                            │
│  - port: 3000 (staging)                              │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│      AlertManager (Alert Routing & Notifications)    │
│  - heartbeat_timeout alerts → Slack                  │
│  - auth_failure_rate → Email                         │
│  - redis_down → PagerDuty                            │
└─────────────────────────────────────────────────────┘

```text
---

## 🚀 Quick Start

### Option 1: Docker Compose with Prometheus + Grafana

Add to `docker-compose.yml`:

```yaml
prometheus:
  image: prom/prometheus:latest
  container_name: byebut-prometheus
  volumes:

    - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml
    - prometheus_data:/prometheus
  command:

    - '--config.file=/etc/prometheus/prometheus.yml'
    - '--storage.tsdb.path=/prometheus'
    - '--storage.tsdb.retention.time=15d'
  ports:

    - '9090:9090'
  networks:

    - byebut-network
  restart: unless-stopped

grafana:
  image: grafana/grafana:latest
  container_name: byebut-grafana
  environment:
    GF_SECURITY_ADMIN_PASSWORD: admin
    GF_INSTALL_PLUGINS: grafana-piechart-panel
  volumes:

    - grafana_data:/var/lib/grafana
    - ./monitoring/grafana-dashboards:/etc/grafana/provisioning/dashboards
    - ./monitoring/grafana-datasources.yml:/etc/grafana/provisioning/datasources/datasources.yml
  ports:

    - '3001:3000'
  depends_on:

    - prometheus
  networks:

    - byebut-network
  restart: unless-stopped

```text
### Option 2: External SaaS

- **Datadog**: `[https://app.datadoghq.com`](https://app.datadoghq.com`)
- **New Relic**: `[https://one.newrelic.com`](https://one.newrelic.com`)
- **CloudWatch**: AWS CloudWatch for Railway deployments

---

## 📋 Setup Steps

### 1. Create Prometheus Config

File: `monitoring/prometheus.yml`

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s
  external_labels:
    environment: 'staging'
    team: 'byebut'

# Alert rules (optional)

rule_files:

  - 'alert-rules.yml'

# Alert manager (optional)

alerting:
  alertmanagers:

    - static_configs:
        - targets: ['localhost:9093']

scrape_configs:
  # Express Backend

  - job_name: 'byebut-backend'
    static_configs:

      - targets: ['localhost:3102']
    metrics_path: '/api/monitoring/metrics'
    scrape_interval: 15s
    scrape_timeout: 5s

  # Rust Sidecar

  - job_name: 'byebut-rust-sidecar'
    static_configs:

      - targets: ['localhost:8080']
    metrics_path: '/metrics'
    scrape_interval: 15s
    scrape_timeout: 5s

  # Go Backend

  - job_name: 'byebut-go-backend'
    static_configs:

      - targets: ['localhost:8081']
    metrics_path: '/metrics'
    scrape_interval: 30s
    scrape_timeout: 10s

  # Prometheus itself

  - job_name: 'prometheus'
    static_configs:

      - targets: ['localhost:9090']

```text
### 2. Create Grafana Datasource

File: `monitoring/grafana-datasources.yml`

```yaml
apiVersion: 1

datasources:

  - name: Prometheus
    type: prometheus
    url: [http://prometheus:9090](http://prometheus:9090)
    access: proxy
    isDefault: true
    jsonData:
      timeInterval: 15s

```text
### 3. Create Alert Rules

File: `monitoring/alert-rules.yml`

```yaml
groups:

  - name: byebut_alerts
    interval: 1m
    rules:
      # Heartbeat timeout alerts

      - alert: HeartbeatTimeouts
        expr: increase(heartbeat_timeout_total[5m]) > 10
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: 'High heartbeat timeout rate'
          description: '{{ $value }} heartbeat timeouts in last 5 minutes'

      # Authentication failures

      - alert: AuthFailureRate
        expr: rate(auth_failure_total[5m]) > 0.1
        for: 3m
        labels:
          severity: warning
        annotations:
          summary: 'High auth failure rate'
          description: 'Auth failure rate: {{ $value | humanizePercentage }}'

      # Device JWT errors

      - alert: DeviceJWTErrors
        expr: increase(device_jwt_error_total[5m]) > 5
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: 'Device JWT validation errors'
          description: '{{ $value }} JWT errors in last 5 minutes'

      # RLS evaluation slow

      - alert: RLSEvaluationSlow
        expr: histogram_quantile(0.95, rls_evaluation_duration_seconds_bucket) > 0.1
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: 'RLS policy evaluation slow (p95 > 100ms)'
          description: 'p95 RLS time: {{ $value }}s'

      # Redis down

      - alert: RedisDown
        expr: up{job="redis-exporter"} == 0
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: 'Redis is down'
          description: 'Redis instance is unavailable'

      # Database connection pool exhausted

      - alert: DBConnectionPoolExhausted
        expr: db_connection_pool_used / db_connection_pool_total > 0.9
        for: 2m
        labels:
          severity: critical
        annotations:
          summary: 'Database connection pool nearly exhausted'
          description: 'Pool usage: {{ $value | humanizePercentage }}'

      # High API latency

      - alert: HighAPILatency
        expr: histogram_quantile(0.95, http_request_duration_seconds_bucket) > 1
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: 'High API latency (p95 > 1s)'
          description: 'p95 latency: {{ $value }}s'

```text
---

## 📊 Key Metrics to Track

### Heartbeat Metrics

```promql
# Heartbeat success rate

rate(heartbeat_success_total[5m])

# Heartbeat latency (p95)

histogram_quantile(0.95, heartbeat_duration_seconds_bucket)

# Heartbeat timeout count

increase(heartbeat_timeout_total[5m])

# Heartbeat by device type

rate(heartbeat_success_total[5m]) by (device_type)

# Heartbeat by storage mode

rate(heartbeat_success_total[5m]) by (storage_mode)

```text
### Auth Metrics

```promql
# JWT validation success rate

rate(jwt_validation_success_total[5m]) / rate(jwt_validation_total[5m])

# Device JWT errors

increase(device_jwt_error_total[5m])

# Auth endpoint latency (p95)

histogram_quantile(0.95, auth_request_duration_seconds_bucket)

```text
### RLS Metrics

```promql
# RLS policy evaluation time (p95)

histogram_quantile(0.95, rls_evaluation_duration_seconds_bucket)

# RLS policy hits/misses

rate(rls_policy_hits_total[5m]) vs rate(rls_policy_misses_total[5m])

# Devices per user (for RLS context)

devices_per_user

```text
### Infrastructure Metrics

```promql
# Redis memory usage

redis_memory_used_bytes / redis_memory_max_bytes

# Database connection pool

db_connection_pool_used / db_connection_pool_total

# Request latency percentiles

histogram_quantile(0.5, http_request_duration_seconds_bucket)   # p50
histogram_quantile(0.95, http_request_duration_seconds_bucket)  # p95
histogram_quantile(0.99, http_request_duration_seconds_bucket)  # p99

```text
---

## 🎯 Grafana Dashboards

### Dashboard 1: Heartbeat Overview

**Purpose**: Real-time heartbeat health
**Refresh**: 5s

Panels:

1. **Heartbeat Success Rate** (graph)

   ```promql
   rate(heartbeat_success_total[5m])
````

1. **Heartbeat Latency** (heatmap)

   ```promql
   histogram_quantile(0.95, heartbeat_duration_seconds_bucket)
   ```

1. **Heartbeat Count by Status** (pie chart)

   ```promql
   increase(heartbeat_total{status=~"online | offline | locked"}[5m]) by (status)
   ```

1. **Recent Failures** (table)
   ```promql
   topk(10, increase(heartbeat_timeout_total[5m]) by (device_id))
   ```

### Dashboard 2: Auth & Security

**Purpose**: Monitor auth flows and RLS
**Refresh**: 30s

Panels:

1. **JWT Validation Success Rate** (gauge)

   ```promql
   rate(jwt_validation_success_total[5m]) / rate(jwt_validation_total[5m])
   ```

1. **Device JWT Errors** (graph)

   ```promql
   rate(device_jwt_error_total[5m])
   ```

1. **RLS Evaluation Time** (heatmap)

   ```promql
   rls_evaluation_duration_seconds_bucket
   ```

1. **Auth Failure Rate by Endpoint** (graph)
   ```promql
   rate(auth_failure_total[5m]) by (endpoint)
   ```

### Dashboard 3: Infrastructure Health

**Purpose**: System resource monitoring
**Refresh**: 30s

Panels:

1. **Redis Memory Usage** (gauge)

   ```promql
   redis_memory_used_bytes / redis_memory_max_bytes
   ```

1. **DB Connection Pool** (gauge)

   ```promql
   db_connection_pool_used / db_connection_pool_total
   ```

1. **API Latency Percentiles** (graph)

   ```promql
   histogram_quantile(0.95, http_request_duration_seconds_bucket)
   ```

1. **Service Uptime** (stat)
   ```promql
   up{job=~"byebut.*"}
   ```

---

## 🔔 Alert Configuration

### Slack Integration

In AlertManager config:

````yaml
route:
  group_by: ['alertname', 'cluster']
  group_wait: 10s
  group_interval: 10s
  repeat_interval: 12h
  receiver: 'slack-critical'
  routes:

    - match:
        severity: critical
      receiver: 'slack-critical'

    - match:
        severity: warning
      receiver: 'slack-warning'

receivers:

  - name: 'slack-critical'
    slack_configs:

      - api_url: '[https://hooks.slack.com/services/YOUR/WEBHOOK/URL'](https://hooks.slack.com/services/YOUR/WEBHOOK/URL')
        channel: '#byebut-alerts-critical'
        title: '🚨 Critical Alert'
        text: '{{ range .Alerts }}{{ .Annotations.summary }}\n{{ end }}'

  - name: 'slack-warning'
    slack_configs:

      - api_url: '[https://hooks.slack.com/services/YOUR/WEBHOOK/URL'](https://hooks.slack.com/services/YOUR/WEBHOOK/URL')
        channel: '#byebut-alerts'
        title: '⚠️ Warning'
        text: '{{ range .Alerts }}{{ .Annotations.summary }}\n{{ end }}'

```text
### Email Integration

```yaml
receivers:

  - name: 'email-ops'
    email_configs:

      - to: 'ops@byebut.com'
        from: 'alerts@byebut.com'
        smarthost: 'smtp.gmail.com:587'
        auth_username: 'alerts@byebut.com'
        auth_password: 'password'
        headers:
          Subject: 'ByeBut Alert: {{ .GroupLabels.alertname }}'

```text
---

## 📐 Performance Targets

| Metric                  | Target  | Current | Status |
| ----------------------- | ------- | ------- | ------ |
| Heartbeat Latency (p95) | < 500ms | ?       | ❓     |
| Heartbeat Success Rate  | > 99%   | ?       | ❓     |
| JWT Validation Time     | < 10ms  | ?       | ❓     |
| RLS Evaluation (p95)    | < 50ms  | ?       | ❓     |
| Auth Failure Rate       | < 0.1%  | ?       | ❓     |
| Redis Response Time     | < 10ms  | ?       | ❓     |
| Overall Availability    | > 99.5% | ?       | ❓     |

---

## 🔍 Troubleshooting

### Prometheus not scraping metrics

```bash
# Check Prometheus targets

curl [http://localhost:9090/api/v1/targets](http://localhost:9090/api/v1/targets)

# Check service health

curl [http://localhost:3102/api/health](http://localhost:3102/api/health)
curl [http://localhost:8080/health](http://localhost:8080/health)

```text
### Grafana not showing data

1. Verify datasource connection: Grafana UI → Data Sources → Prometheus → Test
2. Check Prometheus retention: `curl [http://localhost:9090/api/v1/status/runtimeinfo`](http://localhost:9090/api/v1/status/runtimeinfo`)
3. Verify metrics exist: `curl [http://localhost:9090/api/v1/query?query=up`](http://localhost:9090/api/v1/query?query=up`)

### Alerts not firing

1. Check AlertManager: `curl [http://localhost:9093/`](http://localhost:9093/`)
2. Verify rules loaded: `curl [http://localhost:9090/api/v1/rules`](http://localhost:9090/api/v1/rules`)
3. Test rule: `curl '[http://localhost:9090/api/v1/query?query=HeartbeatTimeouts'`](http://localhost:9090/api/v1/query?query=HeartbeatTimeouts'`)

---

## 📚 Reference

- [Prometheus Documentation]([https://prometheus.io/docs](https://prometheus.io/docs))
- [Grafana Dashboard Guide]([https://grafana.com/docs/grafana/latest/dashboards/](https://grafana.com/docs/grafana/latest/dashboards/))
- [AlertManager]([https://prometheus.io/docs/alerting/latest/overview/](https://prometheus.io/docs/alerting/latest/overview/))
- [PromQL Query Guide]([https://prometheus.io/docs/prometheus/latest/querying/basics/](https://prometheus.io/docs/prometheus/latest/querying/basics/))
````
