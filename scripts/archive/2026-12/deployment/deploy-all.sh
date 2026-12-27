#!/bin/bash
# Remote deployment is disabled for the local-first workflow.
echo "Despliegue remoto deshabilitado. No se ejecutaron migraciones ni se enviaron archivos." >&2
exit 1

# Complete Deployment Script - Railway + Vercel + Supabase
# Automated deployment pipeline for entire ByeBut stack

set -e

echo "🚀 Starting Complete Deployment Pipeline..."

# Load environment variables
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
fi

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}$1${NC}"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

# Step 1: Run Supabase Migrations
print_status "Step 1: Running Supabase Migrations..."
if [ -f "server/scripts/executeMigrationsDirectly.ts" ]; then
    node --import tsx server/scripts/executeMigrationsDirectly.ts
    print_success "Supabase migrations completed"
else
    print_warning "Migration script not found, skipping migrations"
fi

# Step 2: Deploy Backend to Railway
print_status "Step 2: Deploying Backend to Railway..."
if command -v railway &> /dev/null; then
    railway up --service byebut-remix
    BACKEND_URL=$(railway domain --service byebut-remix)
    print_success "Backend deployed to: $BACKEND_URL"
else
    print_error "Railway CLI not found. Install with: npm install -g @railway/cli"
    exit 1
fi

# Step 3: Deploy Rust Sidecar to Railway
print_status "Step 3: Deploying Rust Sidecar to Railway..."
railway up --service rust-sidecar
RUST_URL=$(railway domain --service rust-sidecar)
print_success "Rust Sidecar deployed to: $RUST_URL"

# Step 4: Wait for services to be ready
print_status "Step 4: Waiting for services to be ready..."
sleep 30

# Step 5: Test Backend Health
print_status "Step 5: Testing Backend Health Check..."
if curl -f "$BACKEND_URL/health" > /dev/null 2>&1; then
    print_success "Backend health check passed"
else
    print_error "Backend health check failed"
    exit 1
fi

# Step 6: Test Rust Sidecar Health
print_status "Step 6: Testing Rust Sidecar Health Check..."
if curl -f "$RUST_URL/api/health" > /dev/null 2>&1; then
    print_success "Rust Sidecar health check passed"
else
    print_error "Rust Sidecar health check failed"
    exit 1
fi

# Step 7: Deploy Frontend to Vercel
print_status "Step 7: Deploying Frontend to Vercel..."
if command -v vercel &> /dev/null; then
    cd landing-next
    vercel --prod
    cd ..
    print_success "Frontend deployed to Vercel"
else
    print_error "Vercel CLI not found. Install with: npm install -g vercel"
    exit 1
fi

# Step 8: Update Frontend Environment Variables
print_status "Step 8: Updating Frontend Environment Variables..."
# This would typically be done via Vercel dashboard or API
print_warning "Manual update required: Set NEXT_PUBLIC_API_URL=$BACKEND_URL in Vercel"

# Step 9: Run E2E Tests
print_status "Step 9: Running E2E Tests..."
cd landing-next
if npm run test:e2e; then
    print_success "E2E tests passed"
else
    print_warning "E2E tests failed - check logs"
fi
cd ..

# Step 10: Final Verification
print_status "Step 10: Final Verification..."
echo "🌐 Service URLs:"
echo "Backend: $BACKEND_URL"
echo "Rust Sidecar: $RUST_URL"
echo "Frontend: https://www.byebut.com"

print_success "Complete deployment pipeline finished!"
echo ""
echo "📋 Next Steps:"
echo "1. Update Vercel environment variable: NEXT_PUBLIC_API_URL=$BACKEND_URL"
echo "2. Verify frontend integration in browser"
echo "3. Monitor Railway logs for 24 hours"
echo "4. Check Supabase dashboard for migration status"
