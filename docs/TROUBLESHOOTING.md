# Troubleshooting Guide

> ByeBut Remix FASE 2 Production Verification  
> Last Updated: 2026-11-07

---

## Quick Diagnostics

### Health Check All Services

```bash
#!/bin/bash
echo "=== ByeBut Health Check ==="
for port in 3000 3002 8080 8083 8084 8087 8090 4040; do
  status=$(curl -s -w "%{http_code}" -o /dev/null http://localhost:$port/health 2>/dev/null || echo "000")
  service=$(echo "Landing Frontend|Express Backend|Sidecar Core|Media Sidecar|Autonomous Sidecar|Prediction Sidecar|Game Dev|Gateway" | cut -d'|' -f$((port/1000)))
  echo "Port $port ($service): HTTP $status"
done
```

Expected output:

```
Port 3000 (Landing Frontend): HTTP 200
Port 3002 (Express Backend): HTTP 200
Port 8080 (Sidecar Core): HTTP 200
Port 8083 (Media Sidecar): HTTP 200
Port 8084 (Autonomous Sidecar): HTTP 200
Port 8087 (Prediction Sidecar): HTTP 200
Port 8090 (Game Dev): HTTP 000
Port 4040 (Gateway): HTTP 200
```

---

## Common Issues & Solutions

### Issue: "Connection refused" on port 8080

**Symptom**: `curl: (7) Failed to connect to localhost port 8080`

**Causes**:

- Service not started
- Port already in use
- Firewall blocking

**Solutions**:

```bash
# 1. Check if service is running
ps aux | grep rust-sidecar-core

# 2. Check if port is in use
netstat -tuln | grep 8080

# 3. Kill process if stuck
pkill -f rust-sidecar-core

# 4. Restart service
cargo run -p rust-sidecar-core --release &

# 5. Verify
curl http://localhost:8080/ready
```

---

### Issue: "Database connection failed"

**Symptom**: `Error: connection failed to postgresql://`

**Causes**:

- PostgreSQL not running
- Invalid credentials
- Database doesn't exist

**Solutions**:

```bash
# 1. Check PostgreSQL status
psql -U postgres -c "SELECT 1;"

# 2. Create database
createdb byebut

# 3. Check connection string
echo $DATABASE_URL

# 4. Test connection
psql $DATABASE_URL -c "SELECT 1;"

# 5. Check migrations applied
psql $DATABASE_URL -c "\dt" | grep devices_unified
```

---

### Issue: QSP Optimization Times Out

**Symptom**: `POST /api/v1/fusion/qsp/optimize` takes >100ms

**Causes**:

- Too many iterations
- High temperature coefficient
- System under load

**Solutions**:

```bash
# 1. Check current request
curl -w "Time: %{time_total}s\n" -X POST http://localhost:8083/api/v1/fusion/qsp/optimize \
  -H "Content-Type: application/json" \
  -d '{"constraints":["x>=0"],"objective":"minimize x^2","max_iterations":100}'

# 2. Reduce iterations in request
# max_iterations: 50 (instead of 1000)

# 3. Check system load
top -bn1 | head -20

# 4. Profile if still slow
perf record -F 99 -p $(pgrep rust-media-sidecar) -- sleep 10
perf report
```

---

### Issue: Blockchain Validator Registration Fails

**Symptom**: `Error: VALIDATOR_REGISTRATION_ERROR`

**Causes**:

- Validator already registered
- Invalid address format
- Consensus engine not initialized

**Solutions**:

```bash
# 1. Check current validators
curl http://localhost:8080/api/v1/blockchain/validators | jq .

# 2. Check chain state
curl http://localhost:8080/api/v1/blockchain/chain | jq .

# 3. Register with unique address
curl -X POST http://localhost:8080/api/v1/blockchain/register-validator \
  -H "Content-Type: application/json" \
  -d '{"validator_address":"validator_'$(date +%s)'"}'

# 4. Verify registration
curl http://localhost:8080/api/v1/blockchain/validators | jq .
```

---

### Issue: Memory Usage Growing

**Symptom**: Services consume >1GB RAM

**Causes**:

- Memory leak in prediction engine
- Unbounded cache growth
- Connection pool leak

**Solutions**:

```bash
# 1. Monitor memory
docker stats --no-stream | grep rust

# 2. Check caches
curl http://localhost:8080/metrics | grep cache

# 3. Clear caches
curl -X POST http://localhost:8083/api/v1/media/clear-cache

# 4. Restart problematic service
docker restart rust-prediction-sidecar

# 5. Check memory profiling
valgrind --leak-check=full cargo run -p rust-sidecar-core --release
```

---

### Issue: DQG Query Generation Produces Invalid SQL

**Symptom**: Generated query has syntax errors

**Causes**:

- Schema not properly defined
- Natural language ambiguous
- Template mismatch

**Solutions**:

```bash
# 1. Test with simple query
curl -X POST http://localhost:8083/api/v1/fusion/dqg/generate \
  -H "Content-Type: application/json" \
  -d '{
    "natural_language_query": "show all users",
    "schema": {
      "tables": [{"name":"users","columns":[{"name":"id","column_type":"INT","nullable":false}]}],
      "relationships": []
    }
  }'

# 2. Validate generated SQL
psql $DATABASE_URL -c "EXPLAIN <generated_query>;"

# 3. Check logs
grep "dqg_generate" logs/media-sidecar.log

# 4. Try more specific query
curl -X POST http://localhost:8083/api/v1/fusion/dqg/generate \
  -H "Content-Type: application/json" \
  -d '{
    "natural_language_query": "SELECT id, name FROM users WHERE age > 18",
    "schema": {...},
    "query_type": "SQL"
  }'
```

---

### Issue: Prediction Accuracy Below Threshold

**Symptom**: `/api/v1/predictions/metrics` shows accuracy < 70%

**Causes**:

- Insufficient training data
- Model drift
- Poor hyperparameters

**Solutions**:

```bash
# 1. Check current metrics
curl http://localhost:8087/api/v1/predictions/metrics | jq .

# 2. Check by domain
curl http://localhost:8087/api/v1/predictions/metrics/domain/technology | jq .

# 3. Retrain model
curl -X POST http://localhost:8087/api/v1/predictions/train \
  -H "Content-Type: application/json" \
  -d '{
    "dataset": "canonical",
    "epochs": 100,
    "batch_size": 32
  }'

# 4. Monitor retraining
watch -n 5 'curl -s http://localhost:8087/api/v1/predictions/metrics | jq .accuracy'

# 5. Check training logs
tail -f logs/prediction-sidecar.log | grep "accuracy"
```

---

### Issue: Autonomous Agent Hangs

**Symptom**: Agent doesn't respond for >30s

**Causes**:

- Deadlock in swarm
- Infinite loop
- External service timeout

**Solutions**:

```bash
# 1. Check agent status
curl http://localhost:8084/api/v1/autonomous/status | jq .

# 2. List running agents
curl http://localhost:8084/api/v1/autonomous/agents | jq .

# 3. Get stack trace
curl http://localhost:8084/api/v1/debug/stack-trace | jq .

# 4. Timeout detection
curl -m 5 http://localhost:8084/api/v1/autonomous/execute \
  -H "Content-Type: application/json" \
  -d '{"agent_name":"TestAgent"}'

# 5. Kill stuck agent
pkill -f "autonomous.*TestAgent"

# 6. Restart sidecar
docker restart rust-autonomous-sidecar
```

---

### Issue: High Latency in E2E Flow

**Symptom**: `POST /api/v1/autonomous/execute` takes >5s

**Root Causes**:

- Database queries slow
- Network latency between sidecars
- Fusion engine bottleneck

**Solutions**:

```bash
# 1. Trace request timing
curl -w "@curl-format.txt" -X POST http://localhost:8084/api/v1/autonomous/execute \
  -H "Content-Type: application/json" \
  -d '{"target_path":"/workspace"}'

# Create curl-format.txt:
# time_namelookup:  %{time_namelookup}\n
# time_connect:     %{time_connect}\n
# time_appconnect:  %{time_appconnect}\n
# time_pretransfer: %{time_pretransfer}\n
# time_starttransfer: %{time_starttransfer}\n
# time_total:       %{time_total}\n

# 2. Enable query logging
curl -X POST http://localhost:8080/api/v1/debug/query-logging \
  -d '{"enabled":true}'

# 3. Check Prometheus metrics
curl http://localhost:8080/metrics | grep duration_seconds

# 4. Profile hot path
flamegraph --record-freq 99 -p $(pgrep rust-autonomous-sidecar) -- sleep 10

# 5. Optimize database queries
EXPLAIN ANALYZE <slow_query>;
CREATE INDEX idx_... ON ...;
```

---

## Performance Benchmarks

### Expected SLAs (FASE 2 Verification)

| Component  | Operation            | Expected | Actual |
| ---------- | -------------------- | -------- | ------ |
| QSP        | Optimize (100 iters) | <100ms   | TBD    |
| DQG        | Generate query       | <50ms    | TBD    |
| BNF        | Sample (100 MCMC)    | <150ms   | TBD    |
| Blockchain | Validate block       | <20ms    | TBD    |
| Blockchain | Register validator   | <30ms    | TBD    |
| E2E        | Full workflow        | <5s      | TBD    |
| Express    | API request          | <50ms    | TBD    |
| Prediction | Inference            | <200ms   | TBD    |

### Benchmarking Commands

```bash
# Run full benchmark suite
cargo bench --workspace

# Profile specific component
time curl -X POST http://localhost:8083/api/v1/fusion/qsp/optimize \
  -H "Content-Type: application/json" \
  -d '{"constraints":["x>=0"],"objective":"minimize x^2","max_iterations":100}'

# Load test
ab -n 1000 -c 10 http://localhost:8080/api/v1/blockchain/chain

# Extended load test (30 seconds)
wrk -t12 -c400 -d30s http://localhost:8080/api/v1/blockchain/chain
```

---

## Debug Logging

### Enable Debug Logs

```bash
# All services
export RUST_LOG=debug
cargo run -p rust-sidecar-core --release

# Specific module
export RUST_LOG=rust_sidecar_core::modules::blockchain_consensus=debug
cargo run -p rust-sidecar-core --release

# Expression
export RUST_LOG="debug,hyper=info,tokio=warn"
cargo run -p rust-media-sidecar --release
```

### Viewing Logs

```bash
# Docker logs
docker logs rust-sidecar-core

# Follow logs
docker logs -f rust-media-sidecar

# Search logs
grep "QSP" logs/media-sidecar.log
grep "ERROR" logs/*.log
```

---

## Emergency Recovery

### Full System Reset

```bash
#!/bin/bash
echo "=== EMERGENCY RESET ==="

# 1. Stop all services
docker-compose down

# 2. Remove volumes
docker volume prune -f

# 3. Clear caches
rm -rf ~/.cargo/target

# 4. Rebuild
cargo clean
cargo build --workspace --release

# 5. Restart
docker-compose up -d

# 6. Verify
sleep 10
curl http://localhost:8080/ready
```

### Data Recovery

```bash
# Restore from S3 backup
aws s3 cp s3://byebut-backups/latest.sql.gz - | gunzip | psql $DATABASE_URL

# Verify restore
psql $DATABASE_URL -c "SELECT COUNT(*) FROM devices_unified;"
```

---

## Contacting Support

- GitHub Issues: `byebut-remix/issues`
- Email: support@byebut.com
- Slack: `#byebut-ops`

Include:

- Error message (full stack trace)
- Steps to reproduce
- Service logs
- System info (`uname -a`, `docker version`)

Generated: FASE 2 Production Guide  
Last Review: 2026-11-07
