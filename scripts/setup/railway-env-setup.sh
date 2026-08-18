#!/bin/bash
# Railway Environment Variables Setup Script
# Configura automáticamente las variables de entorno en Railway

set -e

echo "🔧 Setting up Railway environment variables..."

# Check if Railway CLI is installed
if ! command -v railway &> /dev/null; then
    echo "❌ Railway CLI not found"
    exit 1
fi

# Check if logged in
if ! railway whoami &> /dev/null; then
    echo "❌ Not logged in to Railway"
    exit 1
fi

echo "✅ Railway authenticated"

# Function to set variable
set_var() {
    local var_name=$1
    local var_value=$2
    local service=${3:-byebut-remix}

    echo "📝 Setting $var_name for service: $service"
    railway variables set "$var_name"="$var_value" --service "$service"
}

# Backend variables
echo "📦 Setting byebut-remix variables..."

set_var "NODE_ENV" "production" "byebut-remix"
set_var "PORT" "3002" "byebut-remix"
set_var "FRONTEND_URL" "https://www.byebut.com" "byebut-remix"
set_var "VITE_API_URL" "https://byebut-remix-production.up.railway.app" "byebut-remix"
set_var "VITE_LANDING_URL" "https://byebut.com" "byebut-remix"

# Supabase variables
echo "🗄️  Setting Supabase variables..."
set_var "SUPABASE_URL" "https://mkshoaosrtjhsxvwskxe.supabase.co" "byebut-remix"
set_var "SUPABASE_PUBLISHABLE_KEY" "<SET_IN_RAILWAY_SECRETS>" "byebut-remix"
set_var "SUPABASE_SECRET_KEY" "<SET_IN_RAILWAY_SECRETS>" "byebut-remix"
set_var "SUPABASE_JWKS_URL" "<SET_IN_RAILWAY_SECRETS>" "byebut-remix"
set_var "SUPABASE_SERVICE_ROLE_KEY" "<SET_IN_RAILWAY_SECRETS_CRITICAL>" "byebut-remix"
set_var "SUPABASE_ANON_KEY" "<SET_IN_RAILWAY_SECRETS>" "byebut-remix"
set_var "SUPABASE_PROJECT_REF" "YOUR_PROJECT_REF" "byebut-remix"
set_var "SUPABASE_DB_PASSWORD" "YOUR_SUPABASE_DB_PASSWORD" "byebut-remix"
set_var "SUPABASE_DB_HOST" "aws-0-sa-east-1.pooler.supabase.com:5432" "byebut-remix"

# Database
echo "🗄️  Setting database variables..."
set_var "DATABASE_URL" "postgresql://postgres.YOUR_PROJECT_ID:YOUR_PASSWORD@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require" "byebut-remix"

# Rust Sidecar communication
echo "🦀 Setting Rust Sidecar communication variables..."
set_var "RUST_SIDECAR_URL" "http://rust-sidecar:8080" "byebut-remix"
set_var "SWARM_DATA_DIR" "/var/lib/byebut/swarm" "byebut-remix"

# Mercado Pago
echo "💰 Setting Mercado Pago variables..."
set_var "MERCADOPAGO_PUBLIC_KEY" "<SET_IN_RAILWAY_SECRETS_PRODUCTION>" "byebut-remix"
set_var "MERCADOPAGO_ACCESS_TOKEN" "<SET_IN_RAILWAY_SECRETS_PRODUCTION>" "byebut-remix"
set_var "VITE_MERCADOPAGO_PUBLIC_KEY" "<SET_IN_RAILWAY_SECRETS_PRODUCTION>" "byebut-remix"
set_var "MERCADOPAGO_TEST_USER" "<SET_IN_RAILWAY_SECRETS>" "byebut-remix"
set_var "MERCADOPAGO_TEST_USER_PASSWORD" "<SET_IN_RAILWAY_SECRETS>" "byebut-remix"
set_var "MERCADOPAGO_APP_ID" "<SET_IN_RAILWAY_SECRETS>" "byebut-remix"
set_var "MERCADOPAGO_USER_ID" "<SET_IN_RAILWAY_SECRETS>" "byebut-remix"

# Cloudflare R2
echo "☁️  Setting Cloudflare R2 variables..."
set_var "R2_ACCOUNT_ID" "3855e5c720be5faa832a4e663172a56e" "byebut-remix"
set_var "R2_ACCESS_KEY_ID" "12dd9295fe6f637d9bb19b9cdeeca51c" "byebut-remix"
set_var "R2_SECRET_ACCESS_KEY" "600ec662a11fc399853ff3e7613fa1435c82443f2c423d432bbb37d22bc740ad" "byebut-remix"
set_var "R2_BUCKET" "byebut-com" "byebut-remix"
set_var "R2_ENDPOINT" "https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com" "byebut-remix"
set_var "R2_PUBLIC_BASE_URL" "https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com/byebut" "byebut-remix"
set_var "CLOUDFLARE_API_TOKEN" "cfat_SzDyxTDESUq87HP1ULlYNV7dpAy3hU9GFRokCxFUe33d2dd9" "byebut-remix"

# SendGrid (placeholder - needs user input)
echo "📧 Setting SendGrid variables (placeholder)..."
set_var "SENDGRID_FROM_EMAIL" "noreply@byebut.com" "byebut-remix"
set_var "SENDGRID_FROM_NAME" "ByeBut" "byebut-remix"

# Twilio
echo "📱 Setting Twilio variables..."
set_var "TWILIO_ACCOUNT_SID" "AC7a2b8202a4f7c3a4991757f834475819" "byebut-remix"
set_var "TWILIO_AUTH_TOKEN" "2adf0a565fed7ea0811aa497d73a7b9d" "byebut-remix"
set_var "TWILIO_API_KEY" "SK2d95260b6b552c54432db0eb96740807" "byebut-remix"
set_var "TWILIO_FROM_NUMBER" "+17372508034" "byebut-remix"
set_var "TWILIO_TEST_PHONE_NUMBER" "+59899402936" "byebut-remix"

# CORS
echo "🌐 Setting CORS variables..."
set_var "ALLOWED_ORIGINS" "https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app" "byebut-remix"

# Rust Sidecar specific variables
echo "🦀 Setting Rust Sidecar variables..."
set_var "HOST" "0.0.0.0" "rust-sidecar"
set_var "PORT" "8080" "rust-sidecar"
set_var "RUST_LOG" "info" "rust-sidecar"
set_var "DATABASE_URL" "postgresql://postgres.YOUR_PROJECT_ID:YOUR_PASSWORD@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require" "rust-sidecar"
set_var "JWT_SECRET" "CHANGE_THIS_TO_RANDOM_32_CHAR_SECRET_IN_RAILWAY" "rust-sidecar"
set_var "SWARM_ENCRYPTION_KEY" "CHANGE_THIS_TO_RANDOM_32_CHAR_KEY_IN_RAILWAY" "rust-sidecar"

echo "✅ Environment variables configured!"
echo ""
echo "⚠️  IMPORTANT:"
echo "1. Manually update these secrets in Railway dashboard:"
echo "   - JWT_SECRET (generate with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\")"
echo "   - SESSION_SECRET (generate with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\")"
echo "   - ENCRYPTION_KEY (generate with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\")"
echo "   - SWARM_ENCRYPTION_KEY (generate with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\")"
echo "   - SENDGRID_API_KEY (get from SendGrid dashboard)"
echo "   - POSTHOG_API_KEY (get from PostHog dashboard)"
echo "   - SENTRY_DSN (get from Sentry dashboard)"
echo ""
echo "2. Deploy services: bash scripts/railway-deploy.sh"
