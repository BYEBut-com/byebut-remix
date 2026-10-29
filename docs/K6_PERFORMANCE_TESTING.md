# K6 Performance Testing Guide

## Overview

ByeBut uses k6 for performance testing, load testing, and stress testing. This ensures the application can handle expected traffic and identify performance bottlenecks.

## Test Types

### 1. Load Test (`load-test.js`)

**Purpose**: Test normal traffic patterns

- Ramp up to 100 users
- Simulates realistic user behavior
- Duration: ~23 minutes
- Thresholds: 95% of requests < 500ms

**Run**:

````bash
npm run test:load
# Or with custom URL

BASE_URL=[http://localhost:3002](http://localhost:3002) npm run test:load

```text
### 2. Stress Test (`stress-test.js`)

**Purpose**: Test system under extreme load

- Ramp up to 1000 users
- Identifies breaking points
- Duration: ~18 minutes
- Thresholds: 95% of requests < 2000ms (more lenient)

**Run**:

```bash
npm run test:stress

```text
### 3. Spike Test (`spike-test.js`)

**Purpose**: Test sudden traffic spikes

- Normal load (10 users) → Spike (500 users) → Normal
- Tests circuit breaker behavior
- Duration: ~6 minutes
- Thresholds: 95% of requests < 3000ms

**Run**:

```bash
npm run test:spike

```text
### 4. Soak Test (`soak-test.js`)

**Purpose**: Test system stability over long duration

- 50 users for 2 hours
- Identifies memory leaks and resource exhaustion
- Duration: ~2h 10m
- Thresholds: 95% of requests < 1000ms

**Run**:

```bash
npm run test:soak

```text
## Configuration

### Environment Variables

- `BASE_URL`: Target URL for testing (default: [http://localhost:3002](http://localhost:3002))
- `K6_OUT`: Output format (default: stdout)

### Customizing Tests

Edit the test files in `k6/` directory:

- `load-test.js`: Normal traffic patterns
- `stress-test.js`: Extreme load scenarios
- `spike-test.js`: Sudden traffic spikes
- `soak-test.js`: Long-duration stability

## Thresholds

### Load Test

- Response time: p(95) < 500ms, p(99) < 1000ms
- Error rate: < 1%

### Stress Test

- Response time: p(95) < 2000ms, p(99) < 5000ms
- Error rate: < 5%

### Spike Test

- Response time: p(95) < 3000ms
- Error rate: < 10%

### Soak Test

- Response time: p(95) < 1000ms, p(99) < 2000ms
- Error rate: < 1%

## Interpreting Results

### Key Metrics

- **http_req_duration**: Request response time
- **http_req_failed**: Failed request rate
- **vus**: Virtual users (concurrent users)
- **iterations**: Total iterations completed

### Success Criteria

A test passes if:

- All thresholds are met
- Error rate stays below threshold
- Response times stay within limits
- No memory leaks detected

### Common Issues

**High Error Rate**:

- Check server logs for errors
- Verify circuit breakers aren't triggering
- Check Redis/Database connectivity

**Slow Response Times**:

- Check database query performance
- Verify Redis is working
- Check for network latency

**Memory Leaks**:

- Monitor memory usage during soak test
- Check for unclosed connections
- Verify cleanup functions work

## CI/CD Integration

Add to GitHub Actions:

```yaml

- name: Run Load Test
  run: npm run test:load
  env:
    BASE_URL: ${{ secrets.STAGING_URL }}

- name: Run Stress Test
  run: npm run test:stress
  env:
    BASE_URL: ${{ secrets.STAGING_URL }}

```text
## Best Practices

1. **Test against staging**: Don't test against production
2. **Monitor resources**: Watch CPU, memory, and database during tests
3. **Test regularly**: Run tests after major changes
4. **Baseline first**: Establish performance baselines before optimization
5. **Isolate tests**: Don't run multiple tests simultaneously

## Troubleshooting

### k6 not found

```bash
npm install --save-dev k6

```text
### Connection refused

- Ensure server is running
- Check BASE_URL is correct
- Verify firewall settings

### High memory usage

- Reduce virtual user count
- Increase duration between requests
- Check for memory leaks in code

## Related Files

- `k6/load-test.js` - Load test script
- `k6/stress-test.js` - Stress test script
- `k6/spike-test.js` - Spike test script
- `k6/soak-test.js` - Soak test script
````
