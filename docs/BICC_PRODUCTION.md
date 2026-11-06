# BICC Production Configuration Guide

This guide covers advanced production configurations for BICC including monitoring, tuning, multi-region deployment, and disaster recovery.

## Table of Contents

- [Advanced Monitoring](#advanced-monitoring)
- [Dynamic Tuning](#dynamic-tuning)
- [Distributed Tracing](#distributed-tracing)
- [Multi-Region Deployment](#multi-region-deployment)
- [Disaster Recovery](#disaster-recovery)
- [Performance Optimization](#performance-optimization)

## Advanced Monitoring

### Prometheus Alert Rules

Configure Prometheus alert rules in `monitoring/prometheus-alerts-bicc.yml`:

```yaml
# Add to prometheus.yml
rule_files:
  - 'monitoring/prometheus-alerts-bicc.yml'
```

#### Alert Severity Levels

- **Critical**: Immediate action required (service down, storage full)
- **Warning**: Investigate within 1 hour (elevated latency, low hit rate)
- **Info**: FYI (growing assets, rate spikes)

#### Key Alerts

1. **BICCHighCacheMissRate** (> 50% for 5 minutes)
2. **BICCLowCompressionRatio** (< 2x for 10 minutes)
3. **BICCHighOperationLatency** (P99 > 1s for 5 minutes)
4. **BICCStorageFull** (> 95% usage)
5. **BICCServiceDown** (service unavailable)

### Anomaly Detection

Anomaly detection rules identify unusual patterns:

- **Cache hit rate drop**: < 50% of 1h average
- **Latency spike**: > 3x 1h average
- **Operation rate spike**: > 5x 1h average

These help identify:

- Sudden traffic changes
- DDoS attacks
- Configuration errors
- Infrastructure issues

### Alert Routing

Configure Alertmanager to route alerts:

```yaml
receivers:
  - name: 'pagerduty'
    pagerduty_configs:
      - service_key: '<PD_KEY>'
        severity: 'critical'

  - name: 'slack'
    slack_configs:
      - api_url: '<SLACK_WEBHOOK>'
        channel: '#bicc-alerts'
        severity: 'warning'
```

## Dynamic Tuning

### Automatic Performance Tuning

BICC includes a dynamic tuning engine that automatically adjusts:

- Compression level (10-21)
- Tier sizes (hot/warm/cold)
- Prediction accuracy threshold
- Based on real-time metrics

### Tuning Configuration

Enable in `BICCConfig`:

```rust
use rust_shared_modules::bicc::dynamic_tuning::{DynamicTuningEngine, TuningConfig};

let tuning_config = TuningConfig {
    enabled: true,
    interval_seconds: 300,  // 5 minutes
    target_hit_rate: 0.8,
    target_p95_latency: 0.5,
    max_compression_level: 21,
    min_compression_level: 10,
    hot_tier_multiplier: 2.0,
};

let mut tuning_engine = DynamicTuningEngine::new(tuning_config);
```

### Tuning Logic

The engine analyzes metrics and generates recommendations:

1. **Low hit rate (< 80%)**: Increase hot tier, decrease compression
2. **High latency (> 0.5s)**: Decrease compression, increase hot tier
3. **Storage full (> 90%)**: Increase compression, reduce cold tier
4. **High ops rate (> 1000/s)**: Increase all tier sizes

### Applying Recommendations

Integrate with your deployment pipeline:

```bash
# Get current recommendations
curl http://bicc-http-service:8080/tuning/recommendation

# Apply recommendation (requires admin API)
curl -X POST http://bicc-http-service:8080/tuning/apply \
  -H "Content-Type: application/json" \
  -d '{"compression_level": 15, "hot_tier_size": 10737418240}'
```

## Distributed Tracing

### OpenTelemetry Integration

BICC supports OpenTelemetry distributed tracing with Jaeger.

### Configuration

Set environment variables:

```bash
export JAEGER_ENDPOINT=http://jaeger-collector:4318
# OR
export OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4317
```

### Jaeger Deployment

Deploy Jaeger:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: jaeger
  namespace: observability
spec:
  replicas: 1
  selector:
    matchLabels:
      app: jaeger
  template:
    metadata:
      labels:
        app: jaeger
    spec:
      containers:
        - name: jaeger
          image: jaegertracing/all-in-one:latest
          ports:
            - containerPort: 16686
            - containerPort: 4318
          env:
            - name: COLLECTOR_OTLP_ENABLED
              value: 'true'
---
apiVersion: v1
kind: Service
metadata:
  name: jaeger
  namespace: observability
spec:
  ports:
    - port: 16686
      name: ui
    - port: 4318
      name: otlp
  selector:
    app: jaeger
```

### Viewing Traces

Access Jaeger UI: `http://jaeger:16686`

Search for:

- Service: `bicc-http-service`
- Operation: `cache_get`, `cache_put`, `compression`, `storage`

### Span Attributes

Traces include:

- `cache.key` - Cache key being accessed
- `compression.level` - Compression level used
- `storage.tier` - Storage tier (hot/warm/cold)
- `operation.type` - Operation type

## Multi-Region Deployment

### Architecture

Deploy BICC across multiple regions for high availability:

- **Primary**: US-East (main traffic)
- **Secondary**: EU-West (European traffic)
- **Tertiary**: AP-South (Asian traffic)

### Deployment

Apply multi-region configuration:

```bash
kubectl apply -f k8s/bicc-multi-region.yaml
```

### Traffic Routing

Use DNS-based routing:

```yaml
# Route53 example
{
  'Comment': 'BICC multi-region routing',
  'Changes':
    [
      {
        'Action': 'CREATE',
        'ResourceRecordSet':
          {
            'Name': 'bicc.byebut.com',
            'Type': 'A',
            'AliasTarget':
              {
                'DNSName': 'bicc-http-service-global.bicc-prod.svc.cluster.local',
                'EvaluateTargetHealth': true,
              },
          },
      },
    ],
}
```

### Region-Specific Configurations

Each region can have different settings:

```yaml
env:
  - name: REGION
    value: 'us-east'
  - name: ROLE
    value: 'primary'
  - name: BICC_HOT_TIER_SIZE
    value: '5368709120' # 5GB for primary
```

### Cross-Region Replication

For cache consistency, configure replication:

```bash
# Using Velero for backup/restore
velero backup create bicc-us-east --selector region=us-east
velero restore create bicc-eu-west --from-backup bicc-us-east
```

## Disaster Recovery

### Backup Strategy

Automated backups to S3:

- **Frequency**: Every 6 hours
- **Retention**: 30 days
- **Location**: Multi-region S3 bucket

### Running Backups

```bash
# Backup specific region
./scripts/bicc-disaster-recovery.sh backup us-east

# Backup all regions
./scripts/bicc-disaster-recovery.sh backup us-east
./scripts/bicc-disaster-recovery.sh backup eu-west
./scripts/bicc-disaster-recovery.sh backup ap-south
```

### Restore Procedure

1. Identify backup:

   ```bash
   ./scripts/bicc-disaster-recovery.sh list
   ```

2. Verify backup integrity:

   ```bash
   ./scripts/bicc-disaster-recovery.sh verify bicc-backup-us-east-20261102_120000
   ```

3. Restore to region:

   ```bash
   ./scripts/bicc-disaster-recovery.sh restore bicc-backup-us-east-20261102_120000 us-east
   ```

4. Health check:
   ```bash
   ./scripts/bicc-disaster-recovery.sh health-check us-east
   ```

### Disaster Recovery Plan

#### Scenario 1: Single Region Failure

1. Traffic automatically routes to healthy regions
2. Failed region scaled to 0 replicas
3. New region spun up from backup
4. Traffic gradually restored

#### Scenario 2: Database Failure

1. Cache continues serving (read-only mode)
2. Failover to standby database
3. No data loss (cache acts as buffer)

#### Scenario 3: Network Partition

1. Regions operate independently
2. Cache remains consistent per region
3. Merge on reconnection using Merkle DAG

### Backup Verification

Automated verification runs daily:

```yaml
# CronJob for backup verification
apiVersion: batch/v1
kind: CronJob
metadata:
  name: bicc-backup-verify
spec:
  schedule: '0 2 * * *' # Daily at 2 AM
  jobTemplate:
    spec:
      template:
        spec:
          containers:
            - name: verify
              image: byebut/bicc-disaster-recovery:latest
              command: ['/scripts/bicc-disaster-recovery.sh', 'verify', 'latest']
```

## Performance Optimization

### Compression Tuning

Based on workload:

```rust
// CPU-bound workload (compilation cache)
compression_level: 15  // Faster compression

// I/O-bound workload (large files)
compression_level: 21  // Maximum compression
```

### Tier Sizing

Optimize based on access patterns:

```rust
// Hot tier (frequently accessed)
hot_tier_size: 10 * 1024 * 1024 * 1024  // 10GB

// Warm tier (occasionally accessed)
warm_tier_size: 20 * 1024 * 1024 * 1024  // 20GB

// Cold tier (rarely accessed)
cold_tier_size: 70 * 1024 * 1024 * 1024  // 70GB
```

### Predictive LRU Tuning

Adjust based on prediction accuracy:

```rust
// High accuracy workload
prediction_accuracy_threshold: 0.9  // Only prefetch confident predictions

// General workload
prediction_accuracy_threshold: 0.7  // Standard threshold
```

### Storage Performance

Use fast storage for hot/warm tiers:

```yaml
storageClassName: 'fast-ssd' # NVMe SSD for hot/warm
# cold tier can use standard SSD
```

### Network Optimization

- Enable HTTP/2 for internal communication
- Use gRPC for high-throughput scenarios
- Configure TCP keepalive

## Security

### Network Policies

Restrict BICC access:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: bicc-network-policy
spec:
  podSelector:
    matchLabels:
      app: bicc-http-service
  policyTypes:
    - Ingress
    - Egress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              name: production
      ports:
        - protocol: TCP
          port: 8080
```

### RBAC

Minimal permissions:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  namespace: bicc-prod
rules:
  - apiGroups: ['']
    resources: ['configmaps', 'secrets']
    verbs: ['get', 'list']
  - apiGroups: ['']
    resources: ['persistentvolumeclaims']
    verbs: ['get']
```

### Secrets Management

Use Kubernetes secrets or external secret manager:

```bash
# Using AWS Secrets Manager
kubectl create secret generic bicc-secrets \
  --from-literal=cache-token=$(aws secretsmanager get-secret-value --secret-id bicc-token --query SecretString --output text)
```

## Troubleshooting

### High Cache Miss Rate

1. Check workload patterns
2. Review key distribution
3. Adjust tier sizes
4. Verify predictive LRU accuracy

### Latency Spikes

1. Check disk I/O
2. Review compression level
3. Monitor network latency
4. Check resource limits

### Storage Full

1. Review retention policy
2. Increase cold tier
3. Implement tier eviction
4. Check for deduplication issues

### Multi-Region Issues

1. Verify DNS routing
2. Check cross-region latency
3. Review replication lag
4. Monitor regional metrics

## Support

For production issues:

- Check Prometheus alerts
- Review Jaeger traces
- Check disaster recovery logs
- Contact: team@byebut.com
