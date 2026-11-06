# BICC CI/CD and Monitoring Guide

This guide covers the CI/CD pipeline and monitoring setup for BICC (ByeBut Intelligent Compression Cache).

## Table of Contents

- [CI/CD Pipeline](#cicd-pipeline)
- [Monitoring](#monitoring)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)

## CI/CD Pipeline

### GitHub Actions Workflow

The BICC CI/CD pipeline is defined in `.github/workflows/bicc-ci.yml`.

#### Triggers

- Push to `main` or `develop` branches
- Pull requests to `main` or `develop`
- Manual workflow dispatch

#### Jobs

1. **Rust Tests**
   - Compiles BICC binaries
   - Runs `cargo fmt` and `cargo clippy`
   - Executes unit tests

2. **Next.js Tests**
   - Tests the BICC cache handler
   - Validates Next.js integration

3. **Integration Tests**
   - Starts BICC HTTP service
   - Tests cache operations
   - Validates endpoints

4. **Benchmark**
   - Runs production benchmarks
   - Uploads results as artifacts

5. **Docker Build**
   - Builds Docker image
   - Pushes to Docker Hub
   - Only on `main` branch

6. **Deploy to Staging**
   - Deploys to staging environment
   - Verifies deployment health

7. **Deploy to Production**
   - Deploys to production environment
   - Sends Slack notification

### Running Locally

```bash
# Run Rust tests
cd rust-shared-modules
cargo test --lib bicc

# Run benchmarks
cargo run --release --bin bicc-production-bench -- --scenario all

# Build Docker image
docker build -f docker/bicc-http-service.Dockerfile -t bicc-http-service .
```

## Monitoring

### Prometheus Metrics

BICC exposes Prometheus metrics on `/metrics` endpoint.

#### Available Metrics

- `bicc_cache_hits_total` - Total cache hits
- `bicc_cache_misses_total` - Total cache misses
- `bicc_cache_operations_total` - Total cache operations
- `bicc_cache_operation_duration_seconds` - Cache operation duration (histogram)
- `bicc_compression_ratio` - Current compression ratio
- `bicc_deduplication_ratio` - Current deduplication ratio
- `bicc_storage_hot_bytes` - Hot tier storage in bytes
- `bicc_storage_warm_bytes` - Warm tier storage in bytes
- `bicc_storage_cold_bytes` - Cold tier storage in bytes
- `bicc_webpack_assets_total` - Total Webpack assets stored
- `bicc_webpack_size_bytes` - Total Webpack assets size
- `bicc_node_packages_total` - Total Node packages deduplicated
- `bicc_node_size_bytes` - Total Node packages size

### Grafana Dashboard

Import the dashboard from `monitoring/grafana-bicc-dashboard.json`.

#### Dashboard Panels

1. **Cache Hit Rate** - Percentage of cache hits
2. **Cache Operations** - Operations per second
3. **Cache Operation Duration** - Latency percentiles (p50, p95, p99)
4. **Compression Ratio** - Current compression ratio
5. **Deduplication Ratio** - Current deduplication ratio
6. **Storage Usage by Tier** - Storage per tier
7. **Webpack Assets** - Total assets count
8. **Webpack Assets Size** - Total assets size
9. **Node Packages Deduplicated** - Total packages count
10. **Node Packages Size** - Total packages size
11. **Total Storage Savings** - Overall storage used

### Prometheus Configuration

Add to your `prometheus.yml`:

```yaml
scrape_configs:
  - job_name: 'bicc-http-service'
    static_configs:
      - targets: ['bicc-http-service:8080']
    scrape_interval: 30s
    metrics_path: /metrics
```

## Deployment

### Prerequisites

- Kubernetes cluster (v1.24+)
- Helm 3.x
- kubectl configured
- Docker Hub credentials (for image pull)

### Deploy with Helm

```bash
# Add Helm repository (if using one)
# helm repo add byebut https://charts.byebut.com

# Install/upgrade
helm upgrade --install bicc-http-service ./helm/bicc-http-service \
  --namespace bicc \
  --create-namespace \
  --set image.tag=latest \
  --set replicaCount=3

# Check deployment
kubectl get pods -n bicc
kubectl get svc -n bicc

# View logs
kubectl logs -f deployment/bicc-http-service -n bicc
```

### Deploy with Script

```bash
# Using deployment script
./scripts/deploy-bicc.sh latest 3
```

### Environment Variables

- `BICC_CACHE_DIR` - Cache directory path (default: `/app/.bicc_cache`)
- `BICC_PORT` - HTTP port (default: `8080`)
- `RUST_LOG` - Log level (default: `info`)

### Scaling

The Helm chart includes Horizontal Pod Autoscaler (HPA):

```yaml
autoscaling:
  enabled: true
  minReplicas: 2
  maxReplicas: 10
  targetCPUUtilizationPercentage: 80
  targetMemoryUtilizationPercentage: 80
```

### Storage

Persistent storage is configured for the cache:

```yaml
persistence:
  enabled: true
  size: 100Gi
  storageClass: 'fast-ssd'
```

## Troubleshooting

### High Cache Miss Rate

- Check if cache keys are consistent
- Verify cache expiration settings
- Review predictive LRU accuracy

### Slow Operations

- Check `bicc_cache_operation_duration_seconds` metrics
- Verify tiered storage configuration
- Check disk I/O performance

### Storage Full

- Review `bicc_storage_*_bytes` metrics
- Adjust tier sizes in configuration
- Consider increasing total cache size

### Deployment Issues

```bash
# Check pod status
kubectl describe pod <pod-name> -n bicc

# View logs
kubectl logs <pod-name> -n bicc

# Check events
kubectl get events -n bicc --sort-by='.lastTimestamp'
```

### Health Check Failures

```bash
# Manual health check
curl http://bicc-http-service.bicc.svc.cluster.local:8080/health

# Check metrics
curl http://bicc-http-service.bicc.svc.cluster.local:8080/metrics
```

## Performance Tuning

### Compression Level

Adjust compression level in BICC configuration:

```rust
compression_level: 19  // Range: 1-21, higher = more compression
```

### Tier Sizes

Adjust tier sizes for optimal performance:

```rust
hot_tier_size: 5 * 1024 * 1024 * 1024,   // 5GB (SSD)
warm_tier_size: 15 * 1024 * 1024 * 1024, // 15GB (SSD)
cold_tier_size: 30 * 1024 * 1024 * 1024, // 30GB (HDD)
```

### Predictive LRU

Enable/disable predictive prefetching:

```rust
enable_predictive_lru: true
prediction_accuracy_threshold: 0.7  // 0.0-1.0
```

## Security

### RBAC

The Helm chart creates a ServiceAccount with minimal permissions.

### Network Policies

Consider adding network policies to restrict access:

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
              name: <allowed-namespace>
      ports:
        - protocol: TCP
          port: 8080
```

### Secrets

Store sensitive data in Kubernetes secrets:

```bash
kubectl create secret generic bicc-secrets \
  --from-literal=cache-token=<token> \
  -n bicc
```

## Support

For issues or questions:

- Check [AGENTS.md](../AGENTS.md) for project status
- Review GitHub issues
- Contact the ByeBut team
