# Troubleshooting Guide - New Services Implementation

## 🚨 Common Issues and Solutions

### FASE 1: Dunning Management

#### Issue: Dunning states not being created

**Symptoms:**

- No records in `dunning_states` table
- Failed payments not being tracked
- No retry attempts being made

**Solutions:**

1. Check if the table exists:

   ```bash
   node --import tsx server/scripts/verifyMigrations.ts
   ```

2. Verify Mercado Pago webhooks are being received:

   ```bash
   # Check server logs for webhook events
   ```

3. Test the dunning service directly:

   ```typescript
   // In server/services/dunningService.ts
   // Test with a known subscription ID
   ```

4. Check if cron job is running:
   ```bash
   npm run dunning:cron
   ```

#### Issue: Retry emails not being sent

**Symptoms:**

- Dunning states are created but no emails sent
- SendGrid dashboard shows no activity

**Solutions:**

1. Verify SendGrid configuration:

   ```bash
   # Check .env for SENDGRID_API_KEY
   npm run validate:config
   ```

2. Test email service independently:

   ```typescript
   // Test email sending functionality
   ```

3. Check email templates exist in `server/services/emailService.ts`

4. Verify email addresses are valid in user records

---

### FASE 3: Upsell Prompts

#### Issue: Upsell prompts not showing

**Symptoms:**

- Users not seeing upsell modals
- No records in `upsell_interactions` table
- Usage limits not being enforced

**Solutions:**

1. Check if tables exist:

   ```bash
   node --import tsx server/scripts/verifyMigrations.ts
   ```

2. Verify middleware is applied:

   ```typescript
   // Check server/middleware/usageLimits.ts
   // Ensure it's imported in relevant routes
   ```

3. Test upsell service:

   ```typescript
   // Test with different usage scenarios
   ```

4. Check frontend integration:
   ```typescript
   // Verify UpsellProvider is in layout
   // Check useUpsell hook is being used
   ```

#### Issue: Usage limits not working

**Symptoms:**

- Users exceeding limits without prompts
- No `screen_time_logs` or `feature_usage_logs` records

**Solutions:**

1. Verify logging is happening:

   ```sql
   -- Check for recent logs
   SELECT * FROM screen_time_logs ORDER BY created_at DESC LIMIT 10;
   SELECT * FROM feature_usage_logs ORDER BY created_at DESC LIMIT 10;
   ```

2. Check trigger conditions in `server/services/upsellService.ts`

3. Test middleware functionality:
   ```typescript
   // Test usage limits with various scenarios
   ```

---

### FASE 4: Retention Campaigns

#### Issue: Churn risk not being calculated

**Symptoms:**

- No records in `churn_risk_profiles` table
- Risk scores not being updated
- No retention emails being sent

**Solutions:**

1. Check if tables exist:

   ```bash
   node --import tsx server/scripts/verifyMigrations.ts
   ```

2. Run retention cron job manually:

   ```bash
   npm run retention:cron
   ```

3. Verify engagement data:

   ```sql
   -- Check for engagement logs
   SELECT * FROM engagement_logs ORDER BY created_at DESC LIMIT 10;
   ```

4. Test retention service:
   ```typescript
   // Test churn calculation logic
   ```

#### Issue: Retention emails not being sent

**Symptoms:**

- Churn risks calculated but no emails
- No records in `retention_campaign_events` table

**Solutions:**

1. Verify SendGrid configuration (same as dunning)

2. Check email sequences in `server/services/retentionService.ts`

3. Test email campaign logic:

   ```typescript
   // Test campaign sending
   ```

4. Verify user email addresses are valid

#### Issue: Support tickets not being tracked

**Symptoms:**

- No records in `support_tickets` table
- Sentiment analysis not working

**Solutions:**

1. Check if table exists and has proper indexes

2. Verify ticket creation endpoints are being called

3. Test sentiment analysis logic

---

### FASE 5: A/B Testing

#### Issue: Users not being assigned to experiments

**Symptoms:**

- No records in `experiment_assignments` table
- All users seeing same variant

**Solutions:**

1. Check if tables exist:

   ```bash
   node --import tsx server/scripts/verifyMigrations.ts
   ```

2. Verify ABTestingProvider is in frontend layout

3. Test experiment assignment:

   ```typescript
   // Test assignment logic
   ```

4. Check experiment configuration in `server/services/abTestingService.ts`

#### Issue: Experiment events not being tracked

**Symptoms:**

- No records in `experiment_events` table
- Analytics not showing experiment data

**Solutions:**

1. Verify event tracking is implemented:

   ```typescript
   // Check useAbTest hook usage
   ```

2. Test event tracking:

   ```typescript
   // Test event logging
   ```

3. Check PostHog configuration if using external analytics

#### Issue: Admin endpoints not accessible

**Symptoms:**

- 401 errors on admin endpoints
- Cannot manage experiments

**Solutions:**

1. Verify JWT token is valid
2. Check admin permissions
3. Test authentication flow
4. Verify middleware is correctly applied

---

## 🔍 General Debugging Steps

### 1. Check Database Connection

```bash
npm run health:check
```

### 2. Verify All Tables Exist

```bash
node --import tsx server/scripts/verifyMigrations.ts
```

### 3. Validate Configuration

```bash
npm run validate:config
```

### 4. Check Server Logs

```bash
# Start server and watch for errors
npm run dev:server
```

### 5. Test Individual Services

```typescript
// Create test files for each service
// Test functionality independently
```

### 6. Verify Frontend Integration

```typescript
// Check providers are in layout
// Verify hooks are being used
// Test component rendering
```

---

## 🛠️ Manual Database Checks

### Check Migration Tables

```sql
-- All new tables
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
  'dunning_states', 'admin_audit_log',
  'upsell_interactions', 'screen_time_logs', 'feature_usage_logs',
  'churn_risk_profiles', 'retention_campaign_events', 'engagement_logs', 'support_tickets',
  'experiment_assignments', 'experiment_events'
)
ORDER BY table_name;
```

### Check Record Counts

```sql
-- Dunning
SELECT COUNT(*) FROM dunning_states;
SELECT COUNT(*) FROM admin_audit_log;

-- Upsell
SELECT COUNT(*) FROM upsell_interactions;
SELECT COUNT(*) FROM screen_time_logs;
SELECT COUNT(*) FROM feature_usage_logs;

-- Retention
SELECT COUNT(*) FROM churn_risk_profiles;
SELECT COUNT(*) FROM retention_campaign_events;
SELECT COUNT(*) FROM engagement_logs;
SELECT COUNT(*) FROM support_tickets;

-- A/B Testing
SELECT COUNT(*) FROM experiment_assignments;
SELECT COUNT(*) FROM experiment_events;
```

### Check Recent Activity

```sql
-- Recent dunning activity
SELECT * FROM dunning_states
ORDER BY created_at DESC
LIMIT 10;

-- Recent upsell interactions
SELECT * FROM upsell_interactions
ORDER BY created_at DESC
LIMIT 10;

-- Recent retention campaigns
SELECT * FROM retention_campaign_events
ORDER BY sent_at DESC
LIMIT 10;

-- Recent experiment assignments
SELECT * FROM experiment_assignments
ORDER BY assigned_at DESC
LIMIT 10;
```

---

## 📊 Performance Monitoring

### Monitor Query Performance

```sql
-- Enable query logging if needed
-- Check slow queries in Supabase dashboard
```

### Check API Response Times

```typescript
// Built-in performance monitor
// Check server/services/performanceMonitor.ts
```

### Monitor Database Size

```sql
-- Check table sizes
SELECT
  schemaname,
  tablename,
  pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
```

---

## 🚀 Recovery Procedures

### If Migrations Need to be Re-run

```bash
# 1. Backup existing data
# 2. Drop tables if needed
# 3. Re-run migrations
node --import tsx server/scripts/executeMigrationsDirectly.ts
```

### If Service Configuration is Corrupted

```bash
# 1. Stop server
# 2. Check .env file
# 3. Validate configuration
npm run validate:config
# 4. Restart server
```

### If Database Connection Fails

```bash
# 1. Check credentials in .env
# 2. Verify Supabase project status
# 3. Test connection manually
# 4. Check network/firewall settings
```

---

## 📞 Getting Help

### Check Documentation

- `AGENTS.md` - General development guide
- `GUIA_MIGRACIONES_SUPABASE.md` - Migration guide
- `RESUMEN_FINAL_COMPLETO.md` - Implementation summary

### Run Diagnostics

```bash
npm run health:check
npm run validate:config
npm run validate:security
```

### Log Analysis

- Check server logs for error patterns
- Look for timeout issues
- Monitor memory usage
- Track API error rates

---

## 🔄 Regular Maintenance

### Weekly Tasks

- Run health checks
- Review error logs
- Check database sizes
- Monitor API performance

### Monthly Tasks

- Review and update dependencies
- Check for security vulnerabilities
- Analyze usage patterns
- Optimize slow queries

### Quarterly Tasks

- Review and update A/B tests
- Analyze retention metrics
- Evaluate upsell performance
- Update campaign strategies
