#!/bin/bash
# GitHub Secrets Setup Script
# Configura automáticamente los secrets necesarios en GitHub Actions

set -e

echo "🔧 Setting up GitHub Secrets..."

# Check if GitHub CLI is installed
if ! command -v gh &> /dev/null; then
    echo "❌ GitHub CLI not found. Install with: brew install gh (macOS) or apt install gh (Linux)"
    exit 1
fi

# Check if logged in to GitHub
if ! gh auth status &> /dev/null; then
    echo "❌ Not logged in to GitHub. Run: gh auth login"
    exit 1
fi

echo "✅ GitHub authenticated"

# Get repository info
REPO_OWNER=$(gh repo view --json owner --jq '.owner.login')
REPO_NAME=$(gh repo view --json name --jq '.name')

echo "📦 Repository: $REPO_OWNER/$REPO_NAME"

# Function to set secret
set_secret() {
    local secret_name=$1
    local secret_value=$2

    echo "🔐 Setting secret: $secret_name"
    gh secret set "$secret_name" -b "$secret_value"
}

# Railway Secrets
echo "🚀 Setting Railway secrets..."
set_secret "RAILWAY_TOKEN" "<SET_IN_RAILWAY_SECRETS>"

# Supabase Secrets
echo "🗄️  Setting Supabase secrets..."
set_secret "SUPABASE_URL" "<SET_IN_RAILWAY_SECRETS>"
set_secret "SUPABASE_ANON_KEY" "<SET_IN_RAILWAY_SECRETS>"
set_secret "SUPABASE_SERVICE_ROLE_KEY" "<SET_IN_RAILWAY_SECRETS_CRITICAL>"
set_secret "SUPABASE_DB_PASSWORD" "YOUR_SUPABASE_DB_PASSWORD"
set_secret "DATABASE_URL" "postgresql://postgres.YOUR_PROJECT_ID:YOUR_PASSWORD@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require"

# Vercel Secrets (user needs to provide these)
echo "🌐 Setting Vercel secrets..."
echo "⚠️  You need to provide Vercel secrets manually:"
echo "   - VERCEL_TOKEN: Get from https://vercel.com/account/tokens"
echo "   - VERCEL_ORG_ID: Get from https://vercel.com/account/settings"
echo "   - VERCEL_PROJECT_ID: Get from Vercel project settings"

# Ask user for Vercel secrets
read -p "Enter VERCEL_TOKEN (or press Enter to skip): " VERCEL_TOKEN
if [ -n "$VERCEL_TOKEN" ]; then
    set_secret "VERCEL_TOKEN" "$VERCEL_TOKEN"
fi

read -p "Enter VERCEL_ORG_ID (or press Enter to skip): " VERCEL_ORG_ID
if [ -n "$VERCEL_ORG_ID" ]; then
    set_secret "VERCEL_ORG_ID" "$VERCEL_ORG_ID"
fi

read -p "Enter VERCEL_PROJECT_ID (or press Enter to skip): " VERCEL_PROJECT_ID
if [ -n "$VERCEL_PROJECT_ID" ]; then
    set_secret "VERCEL_PROJECT_ID" "$VERCEL_PROJECT_ID"
fi

echo "✅ GitHub secrets setup complete!"
echo ""
echo "🔍 Verify secrets:"
gh secret list