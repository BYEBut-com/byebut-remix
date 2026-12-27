#!/bin/bash
# Remote deployment is disabled for the local-first workflow.
echo "Despliegue remoto deshabilitado. No se activaron workflows externos." >&2
exit 1

# Auto-Deploy Script - Trigger GitHub Actions workflows
# Automatiza el deployment usando GitHub Actions en lugar de CLI local

set -e

echo "🚀 Triggering Automated Deployment via GitHub Actions..."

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

# Trigger Railway deployment workflow
echo "🚀 Triggering Railway deployment workflow..."
gh workflow run railway-deploy.yml --repo "$REPO_OWNER/$REPO_NAME" \
  -f deploy_rust=true

echo "✅ Railway deployment workflow triggered"

# Trigger Vercel deployment workflow
echo "🌐 Triggering Vercel deployment workflow..."
gh workflow run vercel-deploy.yml --repo "$REPO_OWNER/$REPO_NAME" \
  -f environment=production

echo "✅ Vercel deployment workflow triggered"

# Trigger Supabase migrations workflow
echo "🗄️  Triggering Supabase migrations workflow..."
gh workflow run supabase-migrations.yml --repo "$REPO_OWNER/$REPO_NAME"

echo "✅ Supabase migrations workflow triggered"

echo ""
echo "🎯 All deployment workflows triggered!"
echo ""
echo "📊 Monitor workflows:"
echo "Railway: https://github.com/$REPO_OWNER/$REPO_NAME/actions/workflows/railway-deploy.yml"
echo "Vercel: https://github.com/$REPO_OWNER/$REPO_NAME/actions/workflows/vercel-deploy.yml"
echo "Supabase: https://github.com/$REPO_OWNER/$REPO_NAME/actions/workflows/supabase-migrations.yml"
echo ""
echo "📋 Next steps:"
echo "1. Monitor workflow runs in GitHub Actions tab"
echo "2. Verify Railway deployment logs"
echo "3. Check Vercel deployment status"
echo "4. Verify Supabase migrations completion"