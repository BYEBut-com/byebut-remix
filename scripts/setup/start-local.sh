#!/bin/bash

# ByeBut Remix - Local Development Script (No Docker)
# Starts all services locally without Docker

set -e

echo "🚀 Starting ByeBut Local Development (No Docker)..."

# Check if PostgreSQL is running
echo "🔍 Checking PostgreSQL..."
if ! pg_isready -h localhost -p 5432 > /dev/null 2>&1; then
    echo "⚠️  PostgreSQL is not running. Please start PostgreSQL first."
    echo "   On macOS: brew services start postgresql@15"
    echo "   On Linux: sudo systemctl start postgresql"
    exit 1
fi

# Load environment variables
if [ -f .env ]; then
    echo "📝 Loading environment variables from .env..."
    export $(cat .env | grep -v '^#' | xargs)
else
    echo "⚠️  Warning: .env not found. Using default values."
fi

# Run database migrations if needed
echo "🗄️  Running database migrations..."
npm run migrate:db || echo "Migrations may already be applied"

# Start Rust sidecar in background
echo "🦀 Starting Rust sidecar..."
cd rust-sidecar
cargo run > ../rust-sidecar.log 2>&1 &
RUST_PID=$!
cd ..
echo "   Rust sidecar started with PID: $RUST_PID"

# Wait for Rust sidecar to be ready
echo "⏳ Waiting for Rust sidecar to be ready..."
sleep 5

# Start Node.js server in background
echo "🟢 Starting Node.js server..."
node --import tsx server/index.ts > server.log 2>&1 &
SERVER_PID=$!
echo "   Node.js server started with PID: $SERVER_PID"

# Wait for server to be ready
echo "⏳ Waiting for Node.js server to be ready..."
sleep 5

# Start Vite frontend
echo "🔵 Starting Vite frontend..."
npm run dev &
FRONTEND_PID=$!
echo "   Vite frontend started with PID: $FRONTEND_PID"

echo ""
echo "✅ All services started successfully!"
echo ""
echo "📍 Frontend: http://localhost:3000"
echo "📍 Backend API: http://localhost:3002"
echo "📍 Rust Sidecar: http://localhost:8080"
echo "📍 Database: localhost:5432"
echo ""
echo "📋 Logs:"
echo "   Rust sidecar: rust-sidecar.log"
echo "   Node.js server: server.log"
echo ""
echo "Press Ctrl+C to stop all services"

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "🛑 Stopping all services..."
    kill $RUST_PID 2>/dev/null || true
    kill $SERVER_PID 2>/dev/null || true
    kill $FRONTEND_PID 2>/dev/null || true
    echo "✅ All services stopped"
    exit 0
}

# Trap signals
trap cleanup SIGINT SIGTERM

# Wait for all background processes
wait
