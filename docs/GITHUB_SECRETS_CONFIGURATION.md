# GitHub Secrets Configuration Guide

## Overview
This document lists all GitHub Secrets required for the ByeBut CI/CD pipelines to function properly.

## 🔑 Required Secrets (Critical)

### Platform Deployment
- **`VERCEL_TOKEN`** - Vercel authentication token
  - Get from: https://vercel.com/account/tokens
  - Create token with "Full Account" scope
  
- **`VERCEL_ORG_ID`** - Vercel organization ID
  - Get from: Vercel dashboard → Settings → General
  
- **`VERCEL_PROJECT_ID`** - Vercel project ID
  - Get from: Vercel dashboard → Settings → General

- **`RAILWAY_TOKEN`** - Railway authentication token
  - Get from: https://railway.app/account/tokens
  - Create token with "Read & Write" scope

### Database & Supabase
- **`SUPABASE_URL`** - Supabase project URL
  - Format: `https://your-project.supabase.co`
  - Current: `https://mkshoaosrtjhsxvwskxe.supabase.co`

- **`SUPABASE_ANON_KEY`** - Supabase anonymous key
  - Get from: Supabase dashboard → Settings → API
  - Current: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`

- **`SUPABASE_SERVICE_ROLE_KEY`** - Supabase service role key
  - Get from: Supabase dashboard → Settings → API
  - **WARNING**: This key bypasses RLS - keep secret!

- **`DATABASE_URL`** - PostgreSQL connection string
  - Format: `postgresql://user:password@host:port/database`
  - Current: `postgresql://postgres:5HmpA2HNxtVQb@db.mkshoaosrtjhsxvwskxe.supabase.co:5432/postgres`

- **`SUPABASE_DB_PASSWORD`** - Database password
  - Current: `5HmpA2HNxtVQb`

### Authentication
- **`JWT_SECRET`** - Secret for JWT token signing
  - Should be: 32+ character random string
  - Current: `dev-secret-key-change-in-production-at-least-32-chars-long` (⚠️ CHANGE THIS!)

### Testing
- **`E2E_TEST_EMAIL`** - Email for E2E tests
  - Example: `e2e-test-user@byebut-test.com`

- **`E2E_TEST_PASSWORD`** - Password for E2E tests
  - Example: `TestPassword123!`

## 🔧 Optional Secrets (Services)

### Security Scanning
- **`SNYK_TOKEN`** - Snyk API token
  - Get from: https://snyk.io/account
  - Required for: Security scanning with Snyk

- **`SONAR_TOKEN`** - SonarQube authentication token
  - Get from: SonarQube server → My Account → Security
  - Required for: SonarQube code analysis

- **`SONAR_HOST_URL`** - SonarQube server URL
  - Example: `https://sonarqube.example.com`

### Code Coverage
- **`CODECOV_TOKEN`** - Codecov upload token
  - Get from: https://codecov.io/gh/[username]/[repo]/settings
  - Required for: Uploading coverage reports

### Server Deployment (SSH)
- **`SERVER_HOST`** - Backend server hostname
  - Example: `server.example.com`

- **`SERVER_USER`** - SSH username for server
  - Example: `deploy`

- **`SSH_PRIVATE_KEY`** - SSH private key for server access
  - Format: PEM format private key

### Rust Sidecar Deployment
- **`RUST_SERVER_HOST`** - Rust sidecar server hostname
  - Example: `rust-sidecar.example.com`

- **`RUST_SERVER_USER`** - SSH username for Rust server
  - Example: `rust-deploy`

- **`RUST_SSH_PRIVATE_KEY`** - SSH private key for Rust server
  - Format: PEM format private key

## 🚀 Quick Setup

### Step 1: Add Critical Secrets
```bash
# Navigate to GitHub repository
# Settings → Secrets and variables → Actions → New repository secret

# Add these first (required for basic CI/CD):
VERCEL_TOKEN=your_vercel_token
VERCEL_ORG_ID=your_vercel_org_id
VERCEL_PROJECT_ID=your_vercel_project_id
RAILWAY_TOKEN=your_railway_token
SUPABASE_URL=https://mkshoaosrtjhsxvwskxe.supabase.co
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
DATABASE_URL=postgresql://postgres:5HmpA2HNxtVQb@db.mkshoaosrtjhsxvwskxe.supabase.co:5432/postgres
JWT_SECRET=your_secure_32_char_random_string
E2E_TEST_EMAIL=e2e-test-user@byebut-test.com
E2E_TEST_PASSWORD=TestPassword123!
```

### Step 2: Add Service Secrets (Optional)
```bash
# Add these if you want security scanning:
SNYK_TOKEN=your_snyk_token
SONAR_TOKEN=your_sonar_token
SONAR_HOST_URL=https://your-sonarqube-server.com
CODECOV_TOKEN=your_codecov_token
```

### Step 3: Add SSH Secrets (Optional)
```bash
# Add these only if you use SSH deployment:
SERVER_HOST=your_server_host
SERVER_USER=your_ssh_user
SSH_PRIVATE_KEY=your_ssh_private_key
RUST_SERVER_HOST=your_rust_server_host
RUST_SERVER_USER=your_rust_ssh_user
RUST_SSH_PRIVATE_KEY=your_rust_ssh_private_key
```

## 🔒 Security Best Practices

1. **Never commit secrets to git** - Always use GitHub Secrets
2. **Rotate secrets regularly** - Every 90 days for production
3. **Use different secrets per environment** - Development vs Production
4. **Limit secret scope** - Give minimum required permissions
5. **Monitor secret usage** - Check GitHub audit logs regularly
6. **Use strong secrets** - Minimum 32 characters, mix of alphanumeric and symbols

## 🧪 Testing Secrets Configuration

After adding secrets, test if CI/CD works:

```bash
# Make a small change to trigger CI/CD
echo "# test" >> README.md
git add README.md
git commit -m "test: trigger CI/CD pipeline"
git push
```

Check GitHub Actions tab to see if workflows pass.

## 📋 Current Status

### ✅ Already Configured (in Railway)
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL`
- Mercado Pago credentials
- Redis Upstash credentials

### ❌ Need to Add to GitHub
- `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`
- `RAILWAY_TOKEN`
- `JWT_SECRET` (production grade)
- `E2E_TEST_EMAIL`, `E2E_TEST_PASSWORD`
- Service tokens (optional)

## 🆘 Troubleshooting

### CI/CD Fails with "Secret not found"
- Check that secret name matches exactly (case-sensitive)
- Verify secret is in correct repository (not organization)
- Ensure secret is not empty

### Deployment Fails with Authentication Error
- Verify token has correct permissions
- Check if token has expired
- Ensure organization/project IDs are correct

### Tests Fail with Database Connection Error
- Verify `DATABASE_URL` format is correct
- Check if database allows external connections
- Ensure SSL settings match database requirements

## 📚 Related Documentation

- [GitHub Actions Secrets Documentation](https://docs.github.com/en/actions/security-guides/encrypted-secrets)
- [Vercel Token Documentation](https://vercel.com/docs/concepts/projects/env-variables)
- [Railway CLI Documentation](https://docs.railway.app/reference/cli)
- [Supabase API Documentation](https://supabase.com/docs/guides/platform/api-keys)

---

**Last Updated:** August 21, 2026  
**Maintained by:** ByeBut DevOps Team
