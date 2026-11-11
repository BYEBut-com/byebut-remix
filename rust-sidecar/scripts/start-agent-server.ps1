# Start Agent Server Script
# This script starts the Rust agent server with file watching and compilation monitoring

$ErrorActionPreference = "Stop"

# Set the script directory
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectDir = Split-Path -Parent $ScriptDir

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "ByeBut Rust Agent Server" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if Rust is installed
Write-Host "Checking Rust installation..." -ForegroundColor Yellow
try {
    $rustVersion = rustc --version
    Write-Host "✓ Rust found: $rustVersion" -ForegroundColor Green
} catch {
    Write-Host "✗ Rust not found. Please install Rust from https://rustup.rs/" -ForegroundColor Red
    exit 1
}

# Check if PostgreSQL is running (optional but recommended)
Write-Host "Checking PostgreSQL connection..." -ForegroundColor Yellow
try {
    $env:DATABASE_URL = "postgres://postgres:postgres@localhost:5432/byebut"
    # Simple connection test would go here
    Write-Host "✓ PostgreSQL configuration set" -ForegroundColor Green
} catch {
    Write-Host "⚠ PostgreSQL may not be running. The server will start but database features may be limited." -ForegroundColor Yellow
}

# Set environment variables
Write-Host "Setting environment variables..." -ForegroundColor Yellow
$env:HOST = "127.0.0.1"
$env:PORT = "8080"
$env:RUST_LOG = "info"

# JWT_SECRET must be set in your environment before running this script.
# Example: $env:JWT_SECRET = "<your-secret>" (do NOT hardcode it here)
if (-not $env:JWT_SECRET) {
    Write-Host "✗ JWT_SECRET environment variable is not set. Please set it before running this script." -ForegroundColor Red
    exit 1
}

Write-Host "✓ Environment variables set" -ForegroundColor Green
Write-Host ""

# Build the project
Write-Host "Building the project..." -ForegroundColor Yellow
Set-Location $ProjectDir
cargo build

if ($LASTEXITCODE -ne 0) {
    Write-Host "✗ Build failed. Please fix the errors above." -ForegroundColor Red
    exit 1
}

Write-Host "✓ Build successful" -ForegroundColor Green
Write-Host ""

# Start the server
Write-Host "Starting the agent server..." -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Server will be available at: http://127.0.0.1:8080" -ForegroundColor Green
Write-Host "Agent Learning API: http://127.0.0.1:8080/api/agent/learning/status" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Press Ctrl+C to stop the server" -ForegroundColor Yellow
Write-Host ""

# Run the server
cargo run

# Cleanup on exit
Write-Host ""
Write-Host "Server stopped." -ForegroundColor Yellow
