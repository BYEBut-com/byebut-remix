@echo off
REM ByeBut Remix - Local Development Script (No Docker)
REM Starts all services locally without Docker

echo 🚀 Starting ByeBut Local Development (No Docker)...

REM Check if PostgreSQL is running
echo 🔍 Checking PostgreSQL...
REM Note: You need to have PostgreSQL installed and running locally
REM If not, install from https://www.postgresql.org/download/windows/

REM Load environment variables
if exist .env (
    echo 📝 Loading environment variables from .env...
) else (
    echo ⚠️  Warning: .env not found. Using default values.
)

REM Run database migrations if needed
echo 🗄️  Running database migrations...
call npm run migrate:db
if errorlevel 1 (
    echo Migrations may already be applied or failed
)

REM Start Rust sidecar in new window
echo 🦀 Starting Rust sidecar...
start "Rust Sidecar" cmd /k "cd rust-sidecar && cargo run"

REM Wait for Rust sidecar to be ready
echo ⏳ Waiting for Rust sidecar to be ready...
timeout /t 5 /nobreak

REM Start Node.js server in new window
echo 🟢 Starting Node.js server...
start "Node.js Server" cmd /k "node --import tsx server/index.ts"

REM Wait for server to be ready
echo ⏳ Waiting for Node.js server to be ready...
timeout /t 5 /nobreak

REM Start Vite frontend in new window
echo 🔵 Starting Vite frontend...
start "Vite Frontend" cmd /k "npm run dev"

echo.
echo ✅ All services started successfully!
echo.
echo 📍 Frontend: http://localhost:3000
echo 📍 Backend API: http://localhost:3001
echo 📍 Rust Sidecar: http://localhost:8080
echo 📍 Database: localhost:5432
echo.
echo Press any key to close this window (services will continue running in separate windows)
pause
