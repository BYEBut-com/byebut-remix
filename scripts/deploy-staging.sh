#!/bin/bash

# ByeBut Remix - Staging Deployment Script
# Deploys the application to staging environment using Docker Compose

set -e

echo "🚀 Starting ByeBut Staging Deployment..."

# Load staging environment variables
if [ -f .env.staging ]; then
  echo "📝 Loading staging environment variables..."
  export $(cat .env.staging | grep -v '^#' | xargs)
else
  echo "⚠️  Warning: .env.staging not found. Using default values."
fi

# Build and start staging services
echo "🏗️  Building Docker images for staging..."
docker-compose -f docker-compose.staging.yml build

echo "🚢 Starting staging services..."
docker-compose -f docker-compose.staging.yml up -d

# Wait for services to be healthy
echo "⏳ Waiting for services to be healthy..."
sleep 30

# Check service health
echo "🔍 Checking service health..."
docker-compose -f docker-compose.staging.yml ps

# Run database migrations if needed
echo "🗄️  Running database migrations..."
if [ -d migrations ]; then
  docker-compose -f docker-compose.staging.yml exec -T postgres psql -U postgres -d byebut_staging -f /docker-entrypoint-initdb.d/*.sql || echo "Migrations already applied or not needed"
fi

echo "✅ Staging deployment completed successfully!"
echo "📍 Frontend: http://localhost:3000"
echo "📍 Backend API: http://localhost:3001"
echo "📍 Rust Sidecar: http://localhost:8080"
echo "📍 Database: localhost:5432"

# Display logs
echo "📋 Displaying recent logs (Ctrl+C to exit)..."
docker-compose -f docker-compose.staging.yml logs -f --tail=50