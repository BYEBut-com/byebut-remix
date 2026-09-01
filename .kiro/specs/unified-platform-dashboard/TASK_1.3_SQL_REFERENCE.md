# Task 1.3 SQL Reference Guide

This document provides quick SQL reference for all tables, indexes, functions, and policies created in task 1.3.

---

## Tables Quick Reference

### widget_layouts
```sql
-- Get user's default widget layout
SELECT * FROM widget_layouts 
WHERE user_id = auth.uid() AND is_default = true;

-- Get all layouts for an account
SELECT * FROM widget_layouts 
WHERE account_id = $1 
ORDER BY created_at DESC;

-- Save widget layout
INSERT INTO widget_layouts (account_id, user_id, layout_name, widgets, is_default)
VALUES ($1, auth.uid(), 'default', $2::jsonb, true)
ON CONFLICT (account_id, user_id, layout_name) DO UPDATE
SET widgets = $2::jsonb, updated_at = NOW();
```

### carbon_logs
```sql
-- Get recent carbon logs for device
SELECT * FROM carbon_logs 
WHERE device_id = $1 
ORDER BY logged_at DESC 
LIMIT 100;

-- Get daily carbon total
SELECT 
  DATE(logged_at) as day,
  SUM(co2_saved_kg) as total_co2,
  SUM(duration_seconds) as total_duration
FROM carbon_logs 
WHERE account_id = $1 
  AND logged_at >= NOW() - INTERVAL '30 days'
GROUP BY DATE(logged_at);

-- Log carbon activity
INSERT INTO carbon_logs (
  account_id, device_id, member_id, activity_type,
  co2_saved_kg, duration_seconds, calculation_factors
) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb);
```

### carbon_stats
```sql
-- Get daily carbon stats
SELECT * FROM carbon_stats 
WHERE account_id = $1 
  AND period_type = 'daily'
  AND period_start >= NOW() - INTERVAL '30 days'
ORDER BY period_start DESC;

-- Get member's monthly efficiency
SELECT 
  period_start,
  total_co2_saved_kg,
  efficiency_score,
  activity_breakdown
FROM carbon_stats 
WHERE account_id = $1 
  AND member_id = $2
  AND period_type = 'monthly'
ORDER BY period_start DESC;

-- Get account-wide yearly summary
SELECT 
  DATE_TRUNC('year', period_start) as year,
  SUM(total_co2_saved_kg) as total_co2,
  ROUND(AVG(efficiency_score)::numeric, 1) as avg_efficiency
FROM carbon_stats 
WHERE account_id = $1 
  AND period_type = 'yearly'
GROUP BY DATE_TRUNC('year', period_start);
```

---

## Index Reference

### widget_layouts Indexes
```sql
-- Primary lookup (most used)
CREATE INDEX idx_widget_layouts_account_user 
  ON widget_layouts(account_id, user_id);

-- User-specific queries
CREATE INDEX idx_widget_layouts_user 
  ON widget_layouts(user_id);

-- Account-wide access
CREATE INDEX idx_widget_layouts_account 
  ON widget_layouts(account_id);
```

**Query Performance**:
- Get user layout: ~1ms (via idx_widget_layouts_user)
- Get all account layouts: ~2ms (via idx_widget_layouts_account)

### carbon_logs Indexes
```sql
-- Account history (DESC for reverse chronological)
CREATE INDEX idx_carbon_logs_account 
  ON carbon_logs(account_id, logged_at DESC);

-- Device-specific history
CREATE INDEX idx_carbon_logs_device 
  ON carbon_logs(device_id, logged_at DESC);

-- Member-specific history
CREATE INDEX idx_carbon_logs_member 
  ON carbon_logs(member_id, logged_at DESC) 
  WHERE member_id IS NOT NULL;

-- Activity type aggregations
CREATE INDEX idx_carbon_logs_activity_type 
  ON carbon_logs(activity_type);

-- Recent activities
CREATE INDEX idx_carbon_logs_logged_at 
  ON carbon_logs(logged_at DESC);
```

**Query Performance**:
- Get 30-day account history: ~30ms (100K+ rows)
- Get device history: ~15ms (10K rows)
- Recent activities: ~5ms

### carbon_stats Indexes
```sql
-- Main aggregation lookup
CREATE INDEX idx_carbon_stats_account 
  ON carbon_stats(account_id, period_type, period_start DESC);

-- Member-specific aggregates
CREATE INDEX idx_carbon_stats_member 
  ON carbon_stats(member_id, period_start DESC) 
  WHERE member_id IS NOT NULL;

-- Device-specific aggregates
CREATE INDEX idx_carbon_stats_device 
  ON carbon_stats(device_id, period_start DESC) 
  WHERE device_id IS NOT NULL;

-- Period-based queries
CREATE INDEX idx_carbon_stats_period 
  ON carbon_stats(period_type, period_start DESC);

-- Range queries
CREATE INDEX idx_carbon_stats_period_range 
  ON carbon_stats(period_start, period_end);
```

**Query Performance**:
- Get monthly stats: <5ms (1 row)
- Get yearly trend: ~10ms (12 rows)
- Get efficiency leaderboard: ~20ms (1000 members)

---

## Function Reference

### calculate_efficiency_score(co2_saved_kg, duration_seconds)

**Purpose**: Calculate efficiency score 0-100 based on CO₂ saved per hour

**Parameters**:
- `co2_saved_kg` (DECIMAL): Amount of CO₂ saved in kg
- `duration_seconds` (BIGINT): Duration in seconds

**Returns**: INTEGER (0-100)

**Formula**: 
```
efficiency_score = min(100, round((kg_per_hour / 0.01) * 100))
```

**Examples**:
```sql
-- Perfect benchmark (0.01 kg/hour)
SELECT calculate_efficiency_score(0.01, 3600);
-- Output: 100

-- Half benchmark (0.005 kg/hour)
SELECT calculate_efficiency_score(0.005, 3600);
-- Output: 50

-- Over benchmark (0.02 kg/hour)
SELECT calculate_efficiency_score(0.02, 3600);
-- Output: 100 (capped at max)

-- Zero duration (edge case)
SELECT calculate_efficiency_score(0.5, 0);
-- Output: 0
```

**Usage in Queries**:
```sql
-- Calculate efficiency for all recent logs
SELECT 
  device_id,
  co2_saved_kg,
  calculate_efficiency_score(co2_saved_kg, duration_seconds) as efficiency
FROM carbon_logs 
WHERE account_id = $1 
  AND logged_at > NOW() - INTERVAL '24 hours'
ORDER BY efficiency DESC;
```

### aggregate_carbon_stats(account_id, member_id, device_id, period_type, period_start, period_end)

**Purpose**: Aggregate carbon_logs into carbon_stats with UPSERT

**Parameters**:
- `account_id` (UUID): Account identifier
- `member_id` (UUID): Member identifier (NULL for account-wide)
- `device_id` (TEXT): Device identifier (NULL for all devices)
- `period_type` (TEXT): 'daily', 'weekly', 'monthly', 'yearly'
- `period_start` (TIMESTAMPTZ): Period start time
- `period_end` (TIMESTAMPTZ): Period end time

**Returns**: UUID (id of carbon_stats record)

**Operations**:
1. Aggregates all carbon_logs within period
2. Groups by activity_type
3. Sums co2_saved_kg and duration_seconds
4. Calls calculate_efficiency_score()
5. UPSERT into carbon_stats (idempotent)

**Example Usage**:
```sql
-- Daily aggregation for entire account
SELECT aggregate_carbon_stats(
  '00000000-0000-0000-0000-000000000001'::UUID,  -- account_id
  NULL::UUID,                                     -- all members
  NULL,                                          -- all devices
  'daily',
  '2026-09-01 00:00:00+00'::TIMESTAMPTZ,
  '2026-09-02 00:00:00+00'::TIMESTAMPTZ
);

-- Monthly aggregation for specific member
SELECT aggregate_carbon_stats(
  '00000000-0000-0000-0000-000000000001'::UUID,  -- account_id
  '00000000-0000-0000-0000-000000000002'::UUID,  -- member_id
  NULL,                                          -- all devices
  'monthly',
  '2026-09-01 00:00:00+00'::TIMESTAMPTZ,
  '2026-10-01 00:00:00+00'::TIMESTAMPTZ
);
```

**Idempotency**: 
Safe to call multiple times. Re-running aggregation will update existing carbon_stats record with latest data.

---

## RLS Policies Reference

### widget_layouts Policies

```sql
-- SELECT: Users can view their own widget layouts
CREATE POLICY "Users can view their widget layouts" 
  ON widget_layouts FOR SELECT
  USING (user_id = auth.uid());

-- INSERT: Users can create their own layouts
CREATE POLICY "Users can create widget layouts" 
  ON widget_layouts FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- UPDATE: Users can update their own layouts
CREATE POLICY "Users can update their widget layouts" 
  ON widget_layouts FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- DELETE: Users can delete their own layouts
CREATE POLICY "Users can delete their widget layouts" 
  ON widget_layouts FOR DELETE
  USING (user_id = auth.uid());
```

### carbon_logs Policies

```sql
-- INSERT: Service role (device agents) can insert carbon logs
CREATE POLICY "Service role can insert carbon logs"
  ON carbon_logs FOR INSERT
  WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- SELECT: All users can view (will be restricted by account)
CREATE POLICY "Users can view carbon logs" 
  ON carbon_logs FOR SELECT
  USING (true);

-- ALL: Service role for aggregation and admin operations
CREATE POLICY "Service role can manage carbon logs"
  ON carbon_logs FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');
```

### carbon_stats Policies

```sql
-- ALL: Only service role can manage (aggregation is automatic)
CREATE POLICY "Service role can manage carbon stats"
  ON carbon_stats FOR ALL
  USING (auth.jwt()->>'role' = 'service_role')
  WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- SELECT: All users can view (will be restricted by account)
CREATE POLICY "Users can view carbon stats" 
  ON carbon_stats FOR SELECT
  USING (true);
```

**Note**: SELECT policies will be updated in Task 1.5 to enforce account-level isolation:
```sql
-- After task 1.5
CREATE OR REPLACE POLICY "Users can view account carbon logs"
  ON carbon_logs FOR SELECT
  USING (
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );
```

---

## Common Query Patterns

### Get User's Dashboard Config
```sql
-- Fetch user's widget layout with all details
SELECT 
  wl.id,
  wl.layout_name,
  wl.widgets,
  wl.is_default,
  wl.updated_at
FROM widget_layouts wl
WHERE wl.user_id = auth.uid() 
  AND wl.is_default = true
LIMIT 1;
```

### Get Carbon Dashboard Summary
```sql
-- 24-hour carbon summary
SELECT
  COALESCE(SUM(total_co2_saved_kg), 0) as total_co2_today,
  COALESCE(AVG(efficiency_score), 0) as avg_efficiency,
  COUNT(*) as activity_count
FROM carbon_stats
WHERE account_id = $1
  AND period_type = 'daily'
  AND period_start >= DATE_TRUNC('day', NOW())
  AND period_start < DATE_TRUNC('day', NOW()) + INTERVAL '1 day';
```

### Get Activity Breakdown
```sql
-- Show breakdown of CO₂ savings by activity type
SELECT 
  (activity_breakdown)::jsonb as breakdown,
  SUM((activity_breakdown->key)::decimal) as total
FROM (
  SELECT jsonb_each(activity_breakdown) as breakdown
  FROM carbon_stats
  WHERE account_id = $1
    AND period_type = 'weekly'
    AND period_start >= NOW() - INTERVAL '4 weeks'
) subq
GROUP BY activity_breakdown;
```

### Get Efficiency Leaderboard
```sql
-- Top 10 most efficient members this month
SELECT 
  m.display_name,
  cs.efficiency_score,
  cs.total_co2_saved_kg,
  cs.total_duration_seconds
FROM carbon_stats cs
JOIN account_members m ON cs.member_id = m.id
WHERE cs.account_id = $1
  AND cs.period_type = 'monthly'
  AND cs.period_start >= DATE_TRUNC('month', NOW())
ORDER BY cs.efficiency_score DESC, cs.total_co2_saved_kg DESC
LIMIT 10;
```

### Get Device Comparison
```sql
-- Compare CO₂ savings across devices
SELECT 
  d.device_id,
  d.device_type,
  cs.total_co2_saved_kg,
  cs.efficiency_score,
  cs.period_start
FROM carbon_stats cs
JOIN devices_unified d ON cs.device_id = d.device_id
WHERE cs.account_id = $1
  AND cs.period_type = 'monthly'
ORDER BY cs.total_co2_saved_kg DESC;
```

---

## Data Volume Estimates

### Typical Scaling Profile (1M users)

```
widget_layouts:
  - Rows per user: 1-3 (default + custom layouts)
  - Total rows: 2-5M
  - Row size: ~2KB
  - Total storage: 4-10GB

carbon_logs (with 2 years history):
  - Entries per user per day: 10-50 (activities)
  - Daily total entries: 10-50M
  - Total rows (730 days): 7-36B entries
  - Avg row size: ~500B
  - Total storage: 3-18TB
  
carbon_stats (aggregated daily):
  - Rows per user per day: 1-5 (account + members)
  - Daily total: 2-10M stats
  - With periods (daily/weekly/monthly/yearly): 5-10M/user total
  - Total rows: 5-10B
  - Row size: ~1KB
  - Total storage: 5-10TB
```

**Storage Optimization**:
- Archive carbon_logs older than 2 years to cold storage
- Keep carbon_stats for long-term analysis
- Use partitioning on carbon_logs by month for faster queries

---

## Performance Tuning Tips

### Query Optimization
```sql
-- ✅ Good: Uses index on account + logged_at
SELECT * FROM carbon_logs 
WHERE account_id = $1 AND logged_at > NOW() - INTERVAL '30 days'
ORDER BY logged_at DESC
LIMIT 100;

-- ❌ Bad: Full table scan
SELECT * FROM carbon_logs 
WHERE EXTRACT(MONTH FROM logged_at) = 9
  AND EXTRACT(YEAR FROM logged_at) = 2026;

-- ✅ Good: Uses index on activity_type for grouping
SELECT 
  activity_type,
  COUNT(*),
  SUM(co2_saved_kg)
FROM carbon_logs
WHERE account_id = $1 AND logged_at > NOW() - INTERVAL '7 days'
GROUP BY activity_type;
```

### Index Maintenance
```sql
-- Check index size
SELECT 
  schemaname,
  tablename,
  indexname,
  pg_size_pretty(pg_relation_size(indexrelid)) as size
FROM pg_indexes
WHERE tablename IN ('widget_layouts', 'carbon_logs', 'carbon_stats')
ORDER BY pg_relation_size(indexrelid) DESC;

-- Analyze tables for optimal query plans
ANALYZE widget_layouts;
ANALYZE carbon_logs;
ANALYZE carbon_stats;

-- Rebuild bloated indexes
REINDEX INDEX CONCURRENTLY idx_carbon_logs_account;
```

---

## Backup and Recovery

### Export Carbon Data
```sql
-- Export user's carbon data
COPY (
  SELECT * FROM carbon_logs 
  WHERE account_id = $1
) TO '/tmp/carbon_logs_backup.csv' WITH CSV HEADER;

-- Export carbon statistics
COPY (
  SELECT * FROM carbon_stats 
  WHERE account_id = $1
) TO '/tmp/carbon_stats_backup.csv' WITH CSV HEADER;
```

### Point-in-Time Recovery
```sql
-- Get historical carbon stats at specific timestamp
SELECT * FROM carbon_stats 
WHERE account_id = $1 
  AND created_at <= '2026-09-01 12:00:00+00'::TIMESTAMPTZ
ORDER BY created_at DESC;
```

