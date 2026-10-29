# Redis Upstash Setup Guide

## Overview

ByeBut uses Redis for distributed rate limiting across multiple server instances. For production and staging environments, we use **Upstash** - a serverless Redis platform with a free tier.

## Why Upstash?

- **Free tier**: $0/month for development and testing
- **Serverless**: No infrastructure management
- **Global edge network**: Low latency access from anywhere
- **Built-in monitoring**: Web dashboard for monitoring
- **High availability**: Automatic backups and replication
- **REST API**: Fallback option if direct Redis connection fails

## Step 1: Create Upstash Account

1. Go to [upstash.com](<[https://upstash.com](https://upstash.com)>)
2. Sign up with email or GitHub
3. Create a new organization
4. Select a region closest to your users

## Step 2: Create Redis Database

1. In the Upstash dashboard, click **Create Database**
2. Select **Redis** (not Kafka or QStash)
3. Choose region (e.g., `us-east-1` for North America)
4. Select **Free** tier
5. Click **Create**

## Step 3: Get Connection URL

1. Open your created database
2. Copy the **Redis URL** (format: `redis://default:password@host:port`)
3. This URL contains both username and password - keep it secret

## Step 4: Configure Environment Variable

### Development (Local)

Leave `REDIS_URL` empty in `.env.local`:

````bash
REDIS_URL=""

```text
The rate limiter will fall back to in-memory store.

### Staging/Production

Set `REDIS_URL` in your environment (use Docker secrets, .env file, or CI/CD):

```bash
REDIS_URL="redis://default:your-token@your-host.upstash.io:your-port"

```text
**Never commit real Redis URLs to version control.**

## Step 5: Test Connection

1. Start the server:

   ```bash
   npm run dev:server
````

1. Check server logs for:

   ```[RateLimit] Initializing Redis connection from REDIS_URL...
   [RateLimit] ✅ Redis connected successfully
   [RateLimit] ✅ RedisStore initialized successfully
   ```

1. If Redis fails to connect, you'll see:
   ```[RateLimit] REDIS_URL not configured. Using in-memory store.

   ```

## How It Works

### Local Development

- Uses in-memory rate limiting store
- Each server instance maintains its own rate limit state
- Fine for single-server dev

- Uses Upstash Redis for distributed rate limiting
- All server instances share the same rate limit state
- Prevents rate limit bypassing by using multiple servers

### Rate Limit Configurations

````javascript
// 5 attempts / 15 minutes per IP for authentication
authRateLimiter: 5 per 15 minutes

// 100 requests / minute per IP for general API
generalRateLimiter: 100 per minute

// 60 requests / minute per IP for webhooks
webhookRateLimiter: 60 per minute

```text
## Monitoring

### Upstash Dashboard

1. Go to [upstash.com/console]([https://upstash.com/console](https://upstash.com/console))
2. Select your database
3. View real-time metrics:
   - Commands per second
   - Memory usage
   - Connection count
   - Evicted keys

### Application Logs

Check server logs for rate limit events:

```[RateLimit] Auth limit exceeded: { ip: '1.2.3.4', path: '/api/auth/login' }

```text
## Troubleshooting

### Connection Failed

**Error**: `Failed to initialize Redis: ECONNREFUSED`

**Solutions**:

1. Verify `REDIS_URL` format is correct
2. Check Upstash dashboard - database might be paused
3. Verify your network can reach Upstash (some corporate networks block port 6379)
4. In development, it's fine to leave `REDIS_URL` empty

### High Latency

- Select an Upstash region closer to your users
- Consider upgrading from free tier if load increases

### Memory Exceeded

- Check if legitimate traffic is being rate limited
- Adjust rate limit thresholds in `server/middleware/rateLimiter.ts`
- Upstash free tier has limited memory - upgrade if needed

## Security Best Practices

1. **Never commit Redis URLs** - use environment variables
2. **Use strong passwords** - Upstash generates secure tokens
3. **Rotate credentials** - regenerate access tokens monthly
4. **Monitor access logs** - check Upstash dashboard for suspicious activity
5. **Restrict network access** - if using private endpoints

## Cost Estimation

### Free Tier (Upstash)

- **Price**: $0/month
- **Connections**: Up to 10
- **Commands**: 1 million commands/month
- **Capacity**: 256 MB
- **Perfect for**: Development, staging, low-traffic production

### Paid Tiers

If you need more:

- **Starter**: $0.2/day (~$6/month)
- **Pro**: $0.6/day (~$18/month)
- **Enterprise**: Custom pricing

## Fallback Behavior

If Redis connection fails:

1. Server logs warning: `Failed to initialize Redis`
2. Rate limiter switches to in-memory store
3. Each server instance has independent rate limit state
4. **Important**: If you scale to multiple servers, rate limits won't be shared
   - Users could bypass limits by hitting different servers
   - Fix by restoring Redis connection

## Related Files

- `server/middleware/rateLimiter.ts` - Rate limiter implementation
- `server/index.ts` - Redis connection lifecycle
- `.env.example` - Configuration template

## Next Steps

1. Create free Upstash account
2. Create Redis database
3. Set `REDIS_URL` in staging environment
4. Test rate limiting behavior
5. Monitor Upstash dashboard for metrics
````
