#!/bin/bash
# Remote deployment is disabled for the local-first workflow.
echo "Despliegue remoto deshabilitado. No se modifico ningun servicio remoto." >&2
exit 1

# Railway Deployment Script
# Automatiza el despliegue completo en Railway CLI

set -e

echo "🚀 Starting Railway deployment for ByeBut byebut-remix backend..."

# Check if Railway CLI is installed
if ! command -v railway &> /dev/null; then
    echo "❌ Railway CLI not found. Run setup first:"
    echo "bash scripts/railway-cli-setup.sh"
    exit 1
fi

# Check if logged in
echo "🔐 Checking Railway authentication..."
if ! railway whoami &> /dev/null; then
    echo "❌ Not logged in to Railway. Please login first:"
    echo "railway login --token YOUR_TOKEN"
    exit 1
fi

echo "✅ Railway authenticated"

# Check if we're in a git repository
if ! git rev-parse --git-dir > /dev/null 2>&1; then
    echo "❌ Not in a git repository"
    exit 1
fi

# Check if there are uncommitted changes
if ! git diff-index --quiet HEAD --; then
    echo "⚠️  Uncommitted changes detected"
    echo "Committing changes before deployment..."
    git add .
    git commit -m "Auto-commit before Railway deployment - $(date)"
    git push
fi

# Link project if not already linked
echo "🔗 Checking if project is linked to Railway..."
if ! railway status &> /dev/null; then
    echo "📦 Creating new Railway project..."
    railway init
    railway link
fi

echo "✅ Project linked to Railway"

# Deploy both services
echo "🚀 Deploying services to Railway..."

# Deploy backend
echo "📦 Deploying Node.js backend (byebut-remix)..."
railway up --service byebut-remix

# Deploy rust sidecar
echo "🦀 Deploying Rust sidecar..."
railway up --service rust-sidecar

echo "✅ Deployment complete!"
echo ""
echo "🌐 Service URLs:"
echo "Backend: $(railway domain --service byebut-remix)"
echo "Rust Sidecar: $(railway domain --service rust-sidecar)"
echo ""
echo "🧪 Next steps:"
echo "1. Test health check: curl $(railway domain --service byebut-remix)/health"
echo "2. Test rust sidecar: curl $(railway domain --service rust-sidecar)/api/health"
echo "3. Update Vercel with new backend URL"
echo "4. Run: bash scripts/railway-test.sh"
