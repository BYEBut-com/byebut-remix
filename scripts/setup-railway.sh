# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/bin/bash
# =========================================================================
# Railway Setup Script for ByeBut
# =========================================================================
# Este script configura Railway localmente y prepara el repo para deployment
# Uso: bash scripts/setup-railway.sh
# =========================================================================

set -e

echo "🚀 ByeBut Railway Setup"
echo "======================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if Railway CLI is installed
if ! command -v railway &> /dev/null; then
    echo -e "${YELLOW}Installing Railway CLI...${NC}"
    npm install -g @railway/cli
fi

# Step 1: Login to Railway
echo ""
echo -e "${YELLOW}Step 1: Logging into Railway${NC}"
echo "You'll need your API token from https://railway.app/account/tokens"
echo ""
read -p "Enter your Railway API token: " RAILWAY_TOKEN

if [ -z "$RAILWAY_TOKEN" ]; then
    echo -e "${RED}Error: Railway token is required${NC}"
    exit 1
fi

# Save token to .env (do NOT commit)
echo "RAILWAY_TOKEN=$RAILWAY_TOKEN" >> .env
echo -e "${GREEN}✓ Token saved to .env${NC}"

# Login
RAILWAY_TOKEN=$RAILWAY_TOKEN railway login

# Step 2: Get project and service IDs
echo ""
echo -e "${YELLOW}Step 2: Fetching Railway Project and Service IDs${NC}"
echo ""

# List projects
echo "Available projects:"
railway projects list

read -p "Enter your Railway Project ID (or name): " PROJECT_ID

if [ -z "$PROJECT_ID" ]; then
    echo -e "${RED}Error: Project ID is required${NC}"
    exit 1
fi

# Get service IDs
echo ""
echo "Services in project $PROJECT_ID:"
RAILWAY_PROJECT_ID=$PROJECT_ID railway services list

read -p "Enter Backend Service ID: " BACKEND_SERVICE_ID
read -p "Enter Rust Sidecar Service ID (optional): " RUST_SERVICE_ID

# Save to .env
echo "RAILWAY_PROJECT_ID=$PROJECT_ID" >> .env
if [ ! -z "$BACKEND_SERVICE_ID" ]; then
    echo "RAILWAY_BACKEND_SERVICE_ID=$BACKEND_SERVICE_ID" >> .env
fi
if [ ! -z "$RUST_SERVICE_ID" ]; then
    echo "RAILWAY_RUST_SIDECAR_SERVICE_ID=$RUST_SERVICE_ID" >> .env
fi

echo -e "${GREEN}✓ Project and service IDs saved${NC}"

# Step 3: Setup GitHub Secrets
echo ""
echo -e "${YELLOW}Step 3: GitHub Secrets${NC}"
echo ""
echo "To enable CI/CD, add these secrets to your GitHub repository:"
echo "  Settings → Secrets and variables → Actions"
echo ""
echo "Required secrets:"
echo "  RAILWAY_TOKEN = $RAILWAY_TOKEN"
echo ""
echo "Optional secrets:"
echo "  VERCEL_TOKEN (for frontend deploy)"
echo "  VERCEL_ORG_ID"
echo "  VERCEL_PROJECT_ID"
echo ""
read -p "Open GitHub repo? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "Opening GitHub repository settings..."
    # Try to open in browser (works on macOS, may need adjustment for other OS)
    open "https://github.com/$(git config --get remote.origin.url | sed 's/.*[:/]\([^/]*\)\/\([^/]*\).git/\1\/\2/')/settings/secrets/actions"
fi

# Step 4: Create environment files
echo ""
echo -e "${YELLOW}Step 4: Environment Configuration${NC}"

# Check if .env.production exists
if [ ! -f ".env.production" ]; then
    echo "Creating .env.production template..."
    cat > .env.production << EOF
# Production Environment Variables for Railway
NODE_ENV=production
PORT=3102

# Database (Railway managed PostgreSQL)
DATABASE_URL=\${{Postgres.INTERNAL_CONNECTION_STRING}}

# Cache (Railway managed Redis)
REDIS_URL=\${{Redis.INTERNAL_CONNECTION_STRING}}

# Supabase
SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Authentication
JWT_SECRET=
DEVICE_JWT_SECRET=

# Frontend
FRONTEND_URL=https://your-frontend.railway.app
NEXT_PUBLIC_API_URL=https://your-backend.railway.app

# Rust Sidecar
RUST_SIDECAR_URL=https://your-rust-sidecar.railway.app
NEXT_PUBLIC_RUST_SIDECAR_URL=https://your-rust-sidecar.railway.app

# Feature flags
ENABLE_ADMIN_DASHBOARD=false
BYEBUT_STORAGE_MODE=cloud
EOF
    echo -e "${GREEN}✓ .env.production created (fill in missing values)${NC}"
fi

# Step 5: Verify connection
echo ""
echo -e "${YELLOW}Step 5: Verifying Railway Connection${NC}"
RAILWAY_TOKEN=$RAILWAY_TOKEN railway projects list > /dev/null 2>&1
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Railway CLI connected successfully${NC}"
else
    echo -e "${RED}✗ Failed to connect to Railway${NC}"
    exit 1
fi

# Step 6: Summary
echo ""
echo -e "${GREEN}✅ Railway Setup Complete!${NC}"
echo ""
echo "Next steps:"
echo "  1. Fill in .env.production with your secrets"
echo "  2. Run 'railway up --service backend' to deploy"
echo "  3. Configure GitHub Secrets for CI/CD"
echo "  4. Create railway-vercel-integrated-deploy.yml workflow"
echo ""
echo "Documentation:"
echo "  .harness/steering/railway-integration.md"
echo ""
