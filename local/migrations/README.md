# ByeBut Local-First Migrations

This directory contains PostgreSQL migrations for **local-first deployment** using Docker Compose.

## 📋 Migrations Overview

| Migration                         | Description                                                                           | Dependencies |
| --------------------------------- | ------------------------------------------------------------------------------------- | ------------ |
| `001_initial_schema.sql`          | Base schema (users, devices, relay_sessions, audit_log, subscriptions, organizations) | None         |
| `002_indexes_and_constraints.sql` | Performance indexes and foreign key constraints                                       | 001          |
| `003_seed_data.sql`               | Test data for development (users, organizations, devices)                             | 001, 002     |

## 🚀 Automatic Execution (Docker Compose)

Migrations run **automatically** when you start PostgreSQL for the first time:

```bash
docker-compose up -d
```

PostgreSQL executes files in `/docker-entrypoint-initdb.d` in alphabetical order on first startup only.

## 🔧 Manual Execution

If you need to run migrations manually (e.g., for an existing database):

### Prerequisites

- PostgreSQL 13+ installed locally
- Database `byebut_staging` created
- Environment variables loaded from `.env.staging`

### Method 1: Using psql (direct)

```bash
# Set environment variables
export DATABASE_URL="postgresql://postgres:7745ef2368d80357e5e724a47087f745f4aac03f17a95162c71e73e6b46d8dad@localhost:5432/byebut_staging"

# Run migrations in order
psql $DATABASE_URL -f local/migrations/001_initial_schema.sql
psql $DATABASE_URL -f local/migrations/002_indexes_and_constraints.sql
psql $DATABASE_URL -f local/migrations/003_seed_data.sql
```

### Method 2: Using Docker exec (if container is running)

```bash
# Execute migration 001
docker exec -i byebut-postgres psql -U postgres -d byebut_staging < local/migrations/001_initial_schema.sql

# Execute migration 002
docker exec -i byebut-postgres psql -U postgres -d byebut_staging < local/migrations/002_indexes_and_constraints.sql

# Execute migration 003
docker exec -i byebut-postgres psql -U postgres -d byebut_staging < local/migrations/003_seed_data.sql
```

### Method 3: Using pg_dump/psql for existing databases

If you have an existing database and want to reset it:

```bash
# Drop and recreate database
docker exec -i byebut-postgres psql -U postgres -d postgres <<EOF
DROP DATABASE IF EXISTS byebut_staging;
CREATE DATABASE byebut_staging;
EOF

# Run migrations (see Method 2 above)
```

## 🔄 Resetting Database

To completely reset the local database:

```bash
# Stop containers
docker-compose down

# Remove PostgreSQL volume (deletes all data)
docker volume rm byebut-remix_postgres_data

# Start fresh (migrations will run automatically)
docker-compose up -d
```

## 🧪 Verifying Migrations

Check if migrations were applied successfully:

```bash
# Connect to database
docker exec -it byebut-postgres psql -U postgres -d byebut_staging

# List tables
\dt

# Check specific table structure
\d users

# Check indexes
\di

# Exit
\q
```

## 📝 Seed Data Credentials

The seed migration (`003_seed_data.sql`) creates test users:

| Email                 | Password           | Role        |
| --------------------- | ------------------ | ----------- |
| `parent@byebut.local` | `TestPassword123!` | Parent user |
| `admin@byebut.local`  | `TestPassword123!` | Admin user  |

⚠️ **IMPORTANT**: Remove seed data in production environments!

## 🌐 Cloud vs Local Migrations

- **Local migrations** (`local/migrations/`): For PostgreSQL local (Docker Compose)
- **Cloud migrations** (`supabase/migrations/`): For Supabase cloud deployment

Local migrations:

- No Supabase-specific features (no `auth.users`, no RLS policies)
- Use native PostgreSQL features (`gen_random_uuid()`)
- Optimized for local development

Cloud migrations:

- Include Supabase auth integration
- Row Level Security (RLS) policies
- Supabase-specific triggers and functions

## 🐛 Troubleshooting

### Migration fails on second startup

PostgreSQL only runs init scripts on **first startup**. To re-run:

```bash
# Reset database (see "Resetting Database" above)
```

### Permission errors

Ensure the user has proper permissions:

```bash
docker exec -it byebut-postgres psql -U postgres -d byebut_staging -c "GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres;"
```

### Migration order issues

Always run migrations in numerical order (001 → 002 → 003) to satisfy dependencies.

## 📚 Additional Resources

- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [Docker Compose Reference](https://docs.docker.com/compose/)
- [ByeBut Main Documentation](../../README.md)
