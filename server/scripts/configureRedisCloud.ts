/**
 * Configure Redis Cloud for ByeBut Project
 *
 * This script configures Redis Cloud using the API keys from the Redis Cloud console.
 * Redis Cloud is used for:
 * - Distributed rate limiting
 * - Caching (webhook nonces, checksums, DPA status, public keys)
 * - Session management
 *
 * Usage:
 *   npm run configure:redis-cloud
 *
 * Environment Variables Required:
 *   REDIS_CLOUD_API_KEY - Your Redis Cloud API account key
 *   REDIS_CLOUD_API_USER_KEY - Your Redis Cloud API user key (optional for some operations)
 */

interface RedisCloudConfig {
  apiKey: string;
  apiUserKey?: string;
  subscriptionId?: string;
  databaseId?: string;
}

export async function configureRedisCloud(config: RedisCloudConfig) {
  const logger = {
    info: (msg: string) => console.log(`[RedisCloud] ℹ️  ${msg}`),
    error: (msg: string) => console.error(`[RedisCloud] ❌ ${msg}`),
    success: (msg: string) => console.log(`[RedisCloud] ✅ ${msg}`),
  };

  try {
    logger.info('Configuring Redis Cloud for ByeBut project...');

    // Validate API key
    if (!config.apiKey) {
      throw new Error(
        'REDIS_CLOUD_API_KEY is required. Get it from Redis Cloud console > Team & API > API account key'
      );
    }

    // Redis Cloud API endpoints
    const API_BASE = 'https://api.redislabs.com/v1';

    // Get account info
    logger.info('Fetching account information...');
    const accountResponse = await fetch(`${API_BASE}/account`, {
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
    });

    if (!accountResponse.ok) {
      throw new Error(`Failed to fetch account info: ${accountResponse.statusText}`);
    }

    const account = (await accountResponse.json()) as { name?: string; id?: string };
    logger.success(`Connected to account: ${account.name || account.id}`);

    // Get subscriptions
    logger.info('Fetching subscriptions...');
    const subscriptionsResponse = await fetch(`${API_BASE}/subscriptions`, {
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
    });

    if (!subscriptionsResponse.ok) {
      throw new Error(`Failed to fetch subscriptions: ${subscriptionsResponse.statusText}`);
    }

    const subscriptions = (await subscriptionsResponse.json()) as Array<{
      name?: string;
      id?: string;
    }>;

    if (!subscriptions || subscriptions.length === 0) {
      logger.info('No subscriptions found. Creating a new subscription...');

      // Create a new subscription (Free tier)
      const createSubscriptionResponse = await fetch(`${API_BASE}/subscriptions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'ByeBut Production',
          cloudAccountId: account.id || '',
          regions: [
            {
              region: 'us-east-1',
              networking: {
                deploymentCIDR: '192.168.0.0/24',
              },
            },
          ],
          plan: 'Free',
        }),
      });

      if (!createSubscriptionResponse.ok) {
        throw new Error(`Failed to create subscription: ${createSubscriptionResponse.statusText}`);
      }

      const newSubscription = (await createSubscriptionResponse.json()) as {
        name?: string;
        id?: string;
      };
      logger.success(`Created subscription: ${newSubscription.name} (ID: ${newSubscription.id})`);
      config.subscriptionId = newSubscription.id;
    } else {
      const subscription = subscriptions[0];
      if (!subscription) {
        throw new Error('Redis Cloud returned an empty subscription list');
      }
      logger.success(`Using existing subscription: ${subscription.name} (ID: ${subscription.id})`);
      config.subscriptionId = subscription.id;
    }

    // Get databases in subscription
    logger.info('Fetching databases...');
    const databasesResponse = await fetch(
      `${API_BASE}/subscriptions/${config.subscriptionId}/databases`,
      {
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!databasesResponse.ok) {
      throw new Error(`Failed to fetch databases: ${databasesResponse.statusText}`);
    }

    const databases = (await databasesResponse.json()) as Array<{
      name?: string;
      id?: string;
      connectionString?: string;
      uri?: string;
      status?: string;
    }>;

    if (!databases || databases.length === 0) {
      logger.info('No databases found. Creating a new database...');

      // Create a new database
      const createDatabaseResponse = await fetch(
        `${API_BASE}/subscriptions/${config.subscriptionId}/databases`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: 'ByeBut Cache',
            protocol: 'redis',
            modules: [{ name: 'RedisJSON' }, { name: 'RedisSearch' }],
            datasetSizeInGb: 0.1, // 100MB for free tier
            throughputMeasurement: {
              by: 'operations-per-second',
              value: 10000,
            },
            replication: true,
            tls: true,
          }),
        }
      );

      if (!createDatabaseResponse.ok) {
        throw new Error(`Failed to create database: ${createDatabaseResponse.statusText}`);
      }

      const newDatabase = (await createDatabaseResponse.json()) as { name?: string; id?: string };
      logger.success(`Created database: ${newDatabase.name} (ID: ${newDatabase.id})`);

      // Wait for database to be ready
      logger.info('Waiting for database to be ready (this may take a few minutes)...');
      if (newDatabase.id && config.subscriptionId) {
        await waitForDatabaseReady(config.apiKey, config.subscriptionId, newDatabase.id);
      }

      config.databaseId = newDatabase.id;
    } else {
      const database = databases[0];
      if (!database) {
        throw new Error('Redis Cloud returned an empty database list');
      }
      logger.success(`Using existing database: ${database.name} (ID: ${database.id})`);
      config.databaseId = database.id;
    }

    // Get database connection string
    logger.info('Getting database connection string...');
    const databaseResponse = await fetch(
      `${API_BASE}/subscriptions/${config.subscriptionId}/databases/${config.databaseId}`,
      {
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!databaseResponse.ok) {
      throw new Error(`Failed to fetch database details: ${databaseResponse.statusText}`);
    }

    const database = (await databaseResponse.json()) as { connectionString?: string; uri?: string };
    const connectionString = database.connectionString || database.uri;

    if (!connectionString) {
      throw new Error('Database connection string not found in response');
    }

    logger.success('Redis Cloud configured successfully!');
    logger.info('========================================');
    logger.info(`Connection String: ${connectionString}`);
    logger.info('========================================');
    logger.info('');
    logger.info('Next steps:');
    logger.info('1. Add this to your environment variables:');
    logger.info(`   REDIS_URL="${connectionString}"`);
    logger.info('   REDIS_TLS=true');
    logger.info('');
    logger.info('2. For Railway, add these variables in Railway dashboard:');
    logger.info('   - Settings > Variables > New Variable');
    logger.info('   - Name: REDIS_URL');
    logger.info(`   - Value: ${connectionString}`);
    logger.info('   - Name: REDIS_TLS');
    logger.info('   - Value: true');
    logger.info('');
    logger.info('3. Restart your server to apply changes');

    return connectionString;
  } catch (error: any) {
    logger.error(`Configuration failed: ${error.message}`);
    throw error;
  }
}

async function waitForDatabaseReady(
  apiKey: string,
  subscriptionId: string,
  databaseId: string
): Promise<void> {
  const API_BASE = 'https://api.redislabs.com/v1';
  const maxAttempts = 30; // 5 minutes with 10-second intervals
  const interval = 10000; // 10 seconds

  for (let i = 0; i < maxAttempts; i++) {
    const response = await fetch(
      `${API_BASE}/subscriptions/${subscriptionId}/databases/${databaseId}`,
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (response.ok) {
      const database = (await response.json()) as { status?: string };
      if (database.status === 'active' || database.status === 'available') {
        console.log(`[RedisCloud] ✅ Database is ready`);
        return;
      }
      console.log(
        `[RedisCloud] ⏳ Database status: ${database.status || 'unknown'} (attempt ${i + 1}/${maxAttempts})`
      );
    }

    await new Promise((resolve) => setTimeout(resolve, interval));
  }

  throw new Error('Database did not become ready in time');
}

/**
 * Configure Redis Cloud for Railway deployment
 * This function sets up the environment variables for Railway
 */
export async function configureRedisCloudForRailway(config: RedisCloudConfig) {
  const logger = {
    info: (msg: string) => console.log(`[Railway] ℹ️  ${msg}`),
    error: (msg: string) => console.error(`[Railway] ❌ ${msg}`),
    success: (msg: string) => console.log(`[Railway] ✅ ${msg}`),
  };

  try {
    logger.info('Configuring Redis Cloud for Railway deployment...');

    // First, get the Redis Cloud connection string
    const connectionString = await configureRedisCloud(config);

    // Check if Railway CLI is installed
    const { execSync } = await import('child_process');
    try {
      execSync('railway --version', { stdio: 'inherit' });
    } catch {
      logger.error('Railway CLI not found. Install it with: npm install -g @railway/cli');
      logger.info('Alternatively, add these variables manually in Railway dashboard:');
      logger.info(`  REDIS_URL="${connectionString}"`);
      logger.info('  REDIS_TLS=true');
      return;
    }

    // Get current project
    const projectId = execSync('railway project', { encoding: 'utf-8' }).trim();
    logger.info(`Current Railway project: ${projectId}`);

    // Set REDIS_URL variable
    logger.info('Setting REDIS_URL in Railway...');
    execSync(`railway variables set REDIS_URL "${connectionString}"`, { stdio: 'inherit' });

    // Set REDIS_TLS variable
    logger.info('Setting REDIS_TLS in Railway...');
    execSync('railway variables set REDIS_TLS "true"', { stdio: 'inherit' });

    logger.success('Redis Cloud configured for Railway successfully!');
    logger.info('Your Railway services will now use Redis Cloud for caching and rate limiting');
  } catch (error: any) {
    logger.error(`Railway configuration failed: ${error.message}`);
    throw error;
  }
}

async function main() {
  const apiKey = process.env.REDIS_CLOUD_API_KEY;
  const apiUserKey = process.env.REDIS_CLOUD_API_USER_KEY;
  const target = process.argv[2] || 'standalone'; // 'standalone' or 'railway'

  if (!apiKey) {
    console.error('❌ REDIS_CLOUD_API_KEY environment variable is required');
    console.error('');
    console.error('Get your API key from:');
    console.error('  Redis Cloud Console > Team & API > API account key');
    console.error('');
    console.error('Usage:');
    console.error('  REDIS_CLOUD_API_KEY=your_key npm run configure:redis-cloud');
    console.error('  REDIS_CLOUD_API_KEY=your_key npm run configure:redis-cloud railway');
    process.exit(1);
  }

  const config: RedisCloudConfig = {
    apiKey,
    apiUserKey,
  };

  try {
    if (target === 'railway') {
      await configureRedisCloudForRailway(config);
    } else {
      await configureRedisCloud(config);
    }
    process.exit(0);
  } catch (error) {
    process.exit(1);
  }
}

// Check if this file is being run directly
if (process.argv[1] === new URL(import.meta.url).pathname) {
  main();
}
