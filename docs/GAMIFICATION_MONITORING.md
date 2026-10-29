# Gamification Monitoring Guide

## Overview

This document describes the monitoring and observability setup for the gamification system implemented in Plan P2.

## Sentry Integration

### Breadcrumbs Tracking

The gamification system tracks the following events as breadcrumbs in Sentry:

1. **Event Received**: When a gamification event is received from the Device Agent
   - Category: `gamification`
   - Message: `Event received: {event_type}`
   - Data: `device_id`, `event_type`, `timestamp`

1. **Cooldown Active**: When an event is skipped due to cooldown
   - Category: `gamification`
   - Message: `Event in cooldown: {event_type}`
   - Data: `device_id`, `event_type`

1. **Reward Applied**: When a reward is successfully applied
   - Category: `gamification`
   - Message: `Reward applied: {event_type}`
   - Data: `device_id`, `event_type`, `xp_reward`, `coins_reward`

1. **Rules Accessed**: When the rules endpoint is called
   - Category: `gamification`
   - Message: `Rules endpoint accessed`

1. **Leaderboard Accessed**: When the leaderboard endpoint is called
   - Category: `gamification`
   - Message: `Leaderboard endpoint accessed`

### Custom Metrics

The following custom metrics are tracked in Sentry:

1. **gamification.reward_applied**
   - Type: Counter
   - Tags: `event_type`, `device_id` (anonymized)
   - Description: Count of rewards successfully applied

1. **gamification.rules_accessed**
   - Type: Counter
   - Description: Count of rules endpoint accesses

1. **gamification.leaderboard_accessed**
   - Type: Counter
   - Description: Count of leaderboard endpoint accesses

### Error Tracking

Errors in the gamification system are captured with:

- **Tags**: `feature: gamification`, `event_type`, `device_id` (anonymized)
- **Extra**: `userId`, `event_type`, `rule`

## Dashboard Alerts

### Recommended Sentry Alerts

1. **High Error Rate on Gamification Events**
   - Condition: Error rate > 5% over 5 minutes
   - Severity: Critical
   - Action: Investigate device agent integration

1. **Zero Rewards Applied**
   - Condition: `gamification.reward_applied` = 0 over 1 hour
   - Severity: Warning
   - Action: Check if device agents are sending events

1. **High Cooldown Rate**
   - Condition: Cooldown events > 80% of total events
   - Severity: Info
   - Action: Review cooldown configuration

1. **Leaderboard Access Spike**
   - Condition: `gamification.leaderboard_accessed` > 1000 over 5 minutes
   - Severity: Warning
   - Action: Check for potential abuse

## Database Monitoring

### Key Tables to Monitor

1. **xp_transactions**
   - Monitor rate of new transactions
   - Check for duplicate entries
   - Verify balance consistency

1. **family_state**
   - Monitor XP/coins balance updates
   - Check for negative balances
   - Verify aggregation accuracy

1. **family_challenges, kid_habits, reward_requests**
   - Monitor creation rate
   - Check for orphaned records
   - Verify foreign key integrity

### SQL Queries for Monitoring

````sql
-- Recent gamification activity
SELECT
  category,
  COUNT(*) as event_count,
  SUM(amount) as total_reward,
  AVG(amount) as avg_reward
FROM xp_transactions
WHERE reference_type = 'gamification_event'
  AND created_at > NOW() - INTERVAL '24 hours'
GROUP BY category;

-- Users with highest XP gain (24h)
SELECT
  user_id,
  SUM(amount) as total_xp,
  COUNT(*) as transaction_count
FROM xp_transactions
WHERE reference_type = 'gamification_event'
  AND created_at > NOW() - INTERVAL '24 hours'
GROUP BY user_id
ORDER BY total_xp DESC
LIMIT 10;

-- Cooldown hit rate
SELECT
  COUNT(CASE WHEN category = 'cooldown' THEN 1 END) as cooldown_events,
  COUNT(*) as total_events,
  ROUND(
    COUNT(CASE WHEN category = 'cooldown' THEN 1 END)::numeric /
    NULLIF(COUNT(*), 0) * 100,
    2
  ) as cooldown_percentage
FROM xp_transactions
WHERE created_at > NOW() - INTERVAL '24 hours';

```text
## Device Agent Monitoring

### Health Checks

The Device Agent should report:

- Last successful gamification event sent
- Number of events in retry queue
- Connection status to backend

### Integration Health

Monitor:

- Event submission success rate
- Average response time from `/api/gamification/events`
- Authentication token refresh rate

## Performance Metrics

### Target SLAs

- **Event Processing**: < 500ms p95
- **Rules Endpoint**: < 100ms p95
- **Leaderboard Endpoint**: < 200ms p95
- **Database Operations**: < 50ms p95

### Alert Thresholds

- **Event Processing**: > 1s p95 for 5 minutes
- **Database Operations**: > 100ms p95 for 5 minutes
- **Error Rate**: > 1% for 10 minutes

## Security Monitoring

### Anomaly Detection

Monitor for:

- Unusual spike in events from single device
- Attempts to bypass cooldown
- Manipulation of XP/coins values
- Unauthorized access to gamification endpoints

### Rate Limiting

Current rate limits:

- Events per device: 10/minute
- Rules endpoint: 100/minute per user
- Leaderboard endpoint: 60/minute per user

## Troubleshooting

### Common Issues

1. **Events not receiving rewards**
   - Check cooldown status
   - Verify device-user linkage
   - Check database connectivity

1. **High error rate**
   - Review Sentry error logs
   - Check database connection pool
   - Verify Supabase RLS policies

1. **Leaderboard not updating**
   - Check family_state table updates
   - Verify aggregation logic
   - Review cache invalidation

## Future Enhancements

### Planned Monitoring Features

1. **Real-time Analytics Dashboard**
   - Live event stream
   - Reward distribution charts
   - Leaderboard trends

1. **Predictive Analytics**
   - User engagement prediction
   - Reward optimization
   - Churn risk analysis

1. **Advanced Alerts**
   - User-level anomaly detection
   - Reward pattern analysis
   - Gamification health scoring
````
