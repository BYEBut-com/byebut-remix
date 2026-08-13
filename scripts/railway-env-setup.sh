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
    local service=${3:-backend}

    echo "📝 Setting $var_name for service: $service"
    railway variables set "$var_name"="$var_value" --service "$service"
}

# Backend variables
echo "📦 Setting backend variables..."

set_var "NODE_ENV" "production" "backend"
set_var "PORT" "3002" "backend"
set_var "FRONTEND_URL" "https://www.byebut.com" "backend"
set_var "VITE_API_URL" "https://byebut-backend-production.railway.app" "backend"
set_var "VITE_LANDING_URL" "https://byebut.com" "backend"

# Supabase variables
echo "🗄️  Setting Supabase variables..."
set_var "SUPABASE_URL" "https://mkshoaosrtjhsxvwskxe.supabase.co" "backend"
set_var "SUPABASE_PUBLISHABLE_KEY" "sb_publishable_amQYTSgUy2v5ANhpGRsoKA_7l0ah-Ds" "backend"
set_var "SUPABASE_SECRET_KEY" "sb_secret_JkRuglcip9nxbR78SiOfDw_rkX2BNWH" "backend"
set_var "SUPABASE_JWKS_URL" "https://mkshoaosrtjhsxvwskxe.supabase.co/auth/v1/.well-known/jwks.json" "backend"
set_var "SUPABASE_SERVICE_ROLE_KEY" "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDY4OTA4NSwiZXhwIjoyMTAwMjY1MDg1fQ.SDHo14GRiDBiSqsg_6VuIkccE9nZY2TT4ig3Xc_QF0A" "backend"
set_var "SUPABASE_ANON_KEY" "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2ODkwODUsImV4cCI6MjEwMDI2NTA4NX0.i4qrHpZOLailDlOT94dgSSXct2HRQ5JNlqy8Ar-7UKQ" "backend"
set_var "SUPABASE_PROJECT_REF" "mkshoaosrtjhsxvwskxe" "backend"
set_var "SUPABASE_DB_PASSWORD" "5HmpA2HNxtVQb" "backend"
set_var "SUPABASE_DB_HOST" "aws-0-sa-east-1.pooler.supabase.com:5432" "backend"

# Database
echo "🗄️  Setting database variables..."
set_var "DATABASE_URL" "postgresql://postgres.mkshoaosrtjhsxvwskxe:5HmpA2HNxtVQb@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require" "backend"

# Rust Sidecar communication
echo "🦀 Setting Rust Sidecar communication variables..."
set_var "RUST_SIDECAR_URL" "http://rust-sidecar:8080" "backend"
set_var "SWARM_DATA_DIR" "/var/lib/byebut/swarm" "backend"

# Mercado Pago
echo "💰 Setting Mercado Pago variables..."
set_var "MERCADOPAGO_PUBLIC_KEY" "APP_USR-b3d88898-e44b-43ed-bfe3-3ff327ee46c8" "backend"
set_var "MERCADOPAGO_ACCESS_TOKEN" "APP_USR-5967945047782307-060915-7a5c1c35020a7a9508d4bede49b50335-3427916460" "backend"
set_var "VITE_MERCADOPAGO_PUBLIC_KEY" "APP_USR-b3d88898-e44b-43ed-bfe3-3ff327ee46c8" "backend"
set_var "MERCADOPAGO_TEST_USER" "TESTUSER4986800368371944152" "backend"
set_var "MERCADOPAGO_TEST_USER_PASSWORD" "diYBZkvryp" "backend"
set_var "MERCADOPAGO_APP_ID" "5967945047782307" "backend"
set_var "MERCADOPAGO_USER_ID" "3427916460" "backend"

# Cloudflare R2
echo "☁️  Setting Cloudflare R2 variables..."
set_var "R2_ACCOUNT_ID" "3855e5c720be5faa832a4e663172a56e" "backend"
set_var "R2_ACCESS_KEY_ID" "12dd9295fe6f637d9bb19b9cdeeca51c" "backend"
set_var "R2_SECRET_ACCESS_KEY" "600ec662a11fc399853ff3e7613fa1435c82443f2c423d432bbb37d22bc740ad" "backend"
set_var "R2_BUCKET" "byebut-com" "backend"
set_var "R2_ENDPOINT" "https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com" "backend"
set_var "R2_PUBLIC_BASE_URL" "https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com/byebut" "backend"
set_var "CLOUDFLARE_API_TOKEN" "cfat_SzDyxTDESUq87HP1ULlYNV7dpAy3hU9GFRokCxFUe33d2dd9" "backend"

# SendGrid (placeholder - needs user input)
echo "📧 Setting SendGrid variables (placeholder)..."
set_var "SENDGRID_FROM_EMAIL" "noreply@byebut.com" "backend"
set_var "SENDGRID_FROM_NAME" "ByeBut" "backend"

# Twilio
echo "📱 Setting Twilio variables..."
set_var "TWILIO_ACCOUNT_SID" "AC7a2b8202a4f7c3a4991757f834475819" "backend"
set_var "TWILIO_AUTH_TOKEN" "2adf0a565fed7ea0811aa497d73a7b9d" "backend"
set_var "TWILIO_API_KEY" "SK2d95260b6b552c54432db0eb96740807" "backend"
set_var "TWILIO_FROM_NUMBER" "+17372508034" "backend"
set_var "TWILIO_TEST_PHONE_NUMBER" "+59899402936" "backend"

# CORS
echo "🌐 Setting CORS variables..."
set_var "ALLOWED_ORIGINS" "https://www.byebut.com,https://byebut.com,https://byebut-backend-production.railway.app" "backend"

# Rust Sidecar specific variables
echo "🦀 Setting Rust Sidecar variables..."
set_var "HOST" "0.0.0.0" "rust-sidecar"
set_var "PORT" "8080" "rust-sidecar"
set_var "RUST_LOG" "info" "rust-sidecar"
set_var "DATABASE_URL" "postgresql://postgres.mkshoaosrtjhsxvwskxe:5HmpA2HNxtVQb@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require" "rust-sidecar"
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