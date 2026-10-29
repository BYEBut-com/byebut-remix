# Database Setup Guide

This guide explains how to set up and configure the PostgreSQL database for ByeBut Remix.

## Overview

ByeBut Remix uses PostgreSQL for data storage. You have two options:

1. **Supabase** (Recommended for cloud/production)
2. **Local PostgreSQL** (For development)

## Option 1: Supabase (Recommended)

### 1. Create a Supabase Project

1. Go to [https://supabase.com](<[https://supabase.com](https://supabase.com)>)
2. Sign up or log in
3. Click "New Project"
4. Configure your project:
   - Name: `byebut-remix`
   - Database Password: (generate a strong password)
   - Region: Choose closest to your users
5. Wait for the project to be created (2-3 minutes)

### 2. Get Database Credentials

1. Go to your project dashboard
2. Navigate to **Settings > Database**
3. Copy the **Connection String** (URI format)
4. Navigate to **Settings > API**
5. Copy the following:
   - **Project URL** (SUPABASE_URL)
   - **Secret Key** (SUPABASE_SECRET_KEY) - labeled as "service_role" or "secret"
   - **Publishable Key** (VITE_SUPABASE_PUBLISHABLE_KEY) - labeled as "anon" or "publishable"

### 3. Configure Environment Variables

Create or update your `.env` file in the project root:

````bash
# Supabase Configuration

DATABASE_URL="postgresql://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres"
SUPABASE_URL="[https://[PROJECT-REF].supabase.co"](https://[PROJECT-REF].supabase.co")
SUPABASE_SECRET_KEY="sb_secret_[YOUR-SECRET-KEY]"
VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_[YOUR-PUBLISHABLE-KEY]"

# Connection Pool Settings

DB_MAX_CONNECTIONS=10
DB_MIN_CONNECTIONS=2
DB_IDLE_TIMEOUT_MS=30000
DB_CONNECTION_TIMEOUT_MS=10000

# SSL Configuration (required for Supabase)

DB_SSL=true
DB_SSL_REJECT_UNAUTHORIZED=false

```text
### 4. Run Migrations

```bash
npm run migrate:db

```text
### 5. Seed Test Data (Optional)

```bash
npm run seed:db

```text
## Option 2: Local PostgreSQL

### 1. Install PostgreSQL

**Windows:**

- Download from [https://www.postgresql.org/download/windows/]([https://www.postgresql.org/download/windows/](https://www.postgresql.org/download/windows/))
- Run the installer with default settings
- Remember the password you set for the `postgres` user

**macOS:**

```bash
brew install postgresql@15
brew services start postgresql@15

```text
**Linux (Ubuntu/Debian):**

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql

```text
### 2. Create Database

```bash
# Connect to PostgreSQL

psql -U postgres

# Create database

CREATE DATABASE byebut_db;

# Exit

\q

```text

Create or update your `.env` file:

```bash
# Local PostgreSQL Configuration

DATABASE_URL="postgresql://postgres:postgres@localhost:5432/byebut_db"


DB_MAX_CONNECTIONS=10
DB_MIN_CONNECTIONS=2
DB_IDLE_TIMEOUT_MS=30000
DB_CONNECTION_TIMEOUT_MS=10000

# SSL Configuration (set to false for local PostgreSQL)

DB_SSL=false
DB_SSL_REJECT_UNAUTHORIZED=false

```text

```bash
npm run migrate:db

```text

```bash
npm run seed:db

```text
## Option 3: Docker (If Docker is Available)

If you have Docker installed, you can use the provided docker-compose.yml:

```bash
docker-compose up -d postgres

```text
Then configure your `.env` file:

```bash
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/byebut"

```text
## Migration Commands

### Run All Migrations

```bash
npm run migrate:db

```text
### Dry Run (See what would be executed)

```bash
npm run migrate:db -- --dry-run

```text
### Force Re-run All Migrations

```bash
npm run migrate:db -- --force

```text
## Seed Data Commands

### Seed Test Data

```bash
npm run seed:db

```text
## Verification

### Test Database Connection

Start the backend server:

```bash
npm run dev:server

```text
Check health endpoint:

```bash
curl [http://localhost:3002/api/health](http://localhost:3002/api/health)

```text
Expected response should include:

```json
{
  "status": "healthy",
  "services": {
    "database": {
      "status": "healthy"
    }
  }
}

```text
### Check Database Schema

Connect to your database and verify tables exist:

**Supabase:**

- Go to Dashboard > Database > Tables

**Local PostgreSQL:**

```bash
psql -U postgres -d byebut_db
\dt

```text
Expected tables:

- `users`
- `devices`
- `relay_sessions`
- `audit_log`
- `subscriptions`
- `schema_migrations` (migration tracking)

## Troubleshooting

### Connection Refused

**Error:** `ECONNREFUSED ::1:5432`

**Solution:**

- Ensure PostgreSQL is running
- Check DATABASE_URL in .env file
- For local PostgreSQL, verify the service is started

### SSL Errors

**Error:** `SSL connection required`

**Solution:**

- For Supabase: Set `DB_SSL=true` and `DB_SSL_REJECT_UNAUTHORIZED=false`
- For local PostgreSQL: Set `DB_SSL=false`

### Migration Already Applied

**Error:** Migration fails with "already exists"

**Solution:**

- Use `--force` flag to re-run: `npm run migrate:db -- --force`
- Or check which migrations are applied in the `schema_migrations` table

### Permission Denied

**Error:** `permission denied for table`

**Solution:**

- Verify database user has proper permissions
- For Supabase, ensure you're using the service_role/secret key
- For local PostgreSQL, grant permissions to the user

## Connection Pool Configuration

The connection pool is configured in `server/services/dbPool.ts`. Default settings:

- **Max Connections:** 10
- **Min Connections:** 2
- **Idle Timeout:** 30 seconds
- **Connection Timeout:** 10 seconds

Adjust these in your `.env` file based on your needs:

```bash
DB_MAX_CONNECTIONS=20
DB_MIN_CONNECTIONS=5

```text
## Next Steps

After database setup is complete:

1. Start the backend server: `npm run dev:server`
2. Start the frontend: `npm run dev`
3. Start the Rust sidecar (if needed)
4. Test the application

## Security Notes

- **Never commit** `.env` files to version control
- **Use strong passwords** for production databases
- **Rotate secrets** regularly in production
- **Use SSL** for all production database connections
- **Limit database user permissions** to only what's needed

## Support

If you encounter issues:

1. Check the logs in the terminal
2. Verify environment variables are set correctly
3. Test database connection with a tool like TablePlus or DBeaver
4. Review the migration files in `migrations/` directory
5. Check the [troubleshooting section](#troubleshooting) above
````
