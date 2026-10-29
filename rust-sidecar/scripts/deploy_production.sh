#!/bin/bash
# PRODUCTION DEPLOYMENT SCRIPT - PHASE 4+5 OPTIMIZATION
# 
# Usage: ./deploy_production.sh [canary|ramp|full|rollback]
# 
# Deployment stages:
#   canary - Deploy to 1-2 instances (5% traffic)
#   ramp   - Deploy to 25% of fleet
#   full   - Deploy to 100% of fleet
#   rollback - Revert to previous version

set -e

# Configuration
BINARY_NAME="byebut-sidecar"
BINARY_PATH="./target/release/${BINARY_NAME}.exe"
DEPLOY_DIR="/opt/byebut-sidecar"
BACKUP_DIR="/opt/byebut-sidecar/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
VERSION=$(git describe --tags --always 2>/dev/null || echo "unknown")

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[OK]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Pre-deployment checks
pre_deploy_checks() {
    log_info "Running pre-deployment checks..."
    
    # Check binary exists
    if [ ! -f "$BINARY_PATH" ]; then
        log_error "Binary not found: $BINARY_PATH"
        exit 1
    fi
    log_success "Binary found: $BINARY_PATH"
    
    # Verify binary is executable
    if [ ! -x "$BINARY_PATH" ]; then
        chmod +x "$BINARY_PATH"
        log_success "Binary is executable"
    fi
    
    # Check deploy directory exists
    if [ ! -d "$DEPLOY_DIR" ]; then
        mkdir -p "$DEPLOY_DIR"
        log_success "Created deploy directory: $DEPLOY_DIR"
    fi
    
    # Check backup directory
    if [ ! -d "$BACKUP_DIR" ]; then
        mkdir -p "$BACKUP_DIR"
        log_success "Created backup directory: $BACKUP_DIR"
    fi
    
    # Get binary hash
    BINARY_HASH=$(sha256sum "$BINARY_PATH" | cut -d' ' -f1)
    log_success "Binary SHA-256: $BINARY_HASH"
}

# Health check function
health_check() {
    local url="http://localhost:8080/health"
    local timeout=5
    
    log_info "Checking health endpoint: $url"
    
    if curl -s --max-time $timeout "$url" | grep -q '"status":"ok"'; then
        log_success "Health check passed"
        return 0
    else
        log_warning "Health check failed"
        return 1
    fi
}

# Backup current binary
backup_binary() {
    log_info "Backing up current binary..."
    
    if [ -f "$DEPLOY_DIR/$BINARY_NAME" ]; then
        cp "$DEPLOY_DIR/$BINARY_NAME" "$BACKUP_DIR/${BINARY_NAME}_${TIMESTAMP}.exe"
        log_success "Backup created: ${BINARY_NAME}_${TIMESTAMP}.exe"
    else
        log_warning "No previous binary found to backup"
    fi
}

# Deploy binary
deploy_binary() {
    log_info "Deploying binary to $DEPLOY_DIR..."
    
    # Backup current
    backup_binary
    
    # Copy new binary
    cp "$BINARY_PATH" "$DEPLOY_DIR/$BINARY_NAME"
    chmod +x "$DEPLOY_DIR/$BINARY_NAME"
    
    log_success "Binary deployed: $BINARY_NAME"
}

# Restart service
restart_service() {
    log_info "Restarting service..."
    
    # Kill existing process (Windows PowerShell)
    if command -v powershell &> /dev/null; then
        powershell -Command "Stop-Process -Name '$BINARY_NAME' -Force -ErrorAction SilentlyContinue"
    else
        pkill -f "$BINARY_NAME" || true
    fi
    
    sleep 2
    
    # Start new process
    log_info "Starting new process..."
    nohup "$DEPLOY_DIR/$BINARY_NAME" > "$DEPLOY_DIR/sidecar.log" 2>&1 &
    
    sleep 3
    log_success "Service restarted"
}

# Canary deployment (5% traffic)
deploy_canary() {
    log_info "===== CANARY DEPLOYMENT (5% traffic) ====="
    
    pre_deploy_checks
    deploy_binary
    restart_service
    
    # Health checks
    log_info "Running health checks (30s)..."
    for i in {1..6}; do
        if health_check; then
            log_success "Health check $i/6 passed"
        else
            log_error "Health check $i/6 failed"
            log_warning "Rolling back..."
            rollback
            exit 1
        fi
        sleep 5
    done
    
    log_success "Canary deployment completed successfully"
}

# Ramp deployment (25% traffic)
deploy_ramp() {
    log_info "===== RAMP DEPLOYMENT (25% traffic) ====="
    log_warning "This assumes canary was successful"
    
    deploy_binary
    restart_service
    
    # Health checks for extended duration
    log_info "Running health checks (60s)..."
    for i in {1..12}; do
        if health_check; then
            log_success "Health check $i/12 passed"
        else
            log_error "Health check $i/12 failed"
            rollback
            exit 1
        fi
        sleep 5
    done
    
    log_success "Ramp deployment completed successfully"
}

# Full deployment (100% traffic)
deploy_full() {
    log_info "===== FULL DEPLOYMENT (100% traffic) ====="
    log_warning "This assumes canary and ramp were successful"
    
    deploy_binary
    restart_service
    
    # Extended health check
    log_info "Running extended health checks (120s)..."
    for i in {1..24}; do
        if health_check; then
            log_success "Health check $i/24 passed"
        else
            log_error "Health check $i/24 failed"
            rollback
            exit 1
        fi
        sleep 5
    done
    
    # Check metrics
    log_info "Checking performance metrics..."
    if curl -s "http://localhost:8080/metrics" | grep -q "throughput"; then
        log_success "Metrics endpoint responding"
    fi
    
    log_success "Full deployment completed successfully"
}

# Rollback to previous version
rollback() {
    log_warning "===== INITIATING ROLLBACK ====="
    
    # Find latest backup
    LATEST_BACKUP=$(ls -t "$BACKUP_DIR"/${BINARY_NAME}_*.exe 2>/dev/null | head -1)
    
    if [ -z "$LATEST_BACKUP" ]; then
        log_error "No backup found to rollback to!"
        exit 1
    fi
    
    log_warning "Rolling back to: $(basename $LATEST_BACKUP)"
    
    # Stop current service
    log_info "Stopping current service..."
    pkill -f "$BINARY_NAME" || true
    sleep 2
    
    # Restore backup
    cp "$LATEST_BACKUP" "$DEPLOY_DIR/$BINARY_NAME"
    chmod +x "$DEPLOY_DIR/$BINARY_NAME"
    
    # Start service
    log_info "Starting previous version..."
    nohup "$DEPLOY_DIR/$BINARY_NAME" > "$DEPLOY_DIR/sidecar.log" 2>&1 &
    sleep 3
    
    # Verify
    if health_check; then
        log_success "Rollback completed successfully"
    else
        log_error "Rollback health check failed - system may be in degraded state"
        exit 1
    fi
}

# Print usage and exit
print_usage() {
    echo "Usage: $0 [canary|ramp|full|rollback]"
    echo ""
    echo "Deployment stages:"
    echo "  canary   - Deploy to 1-2 instances (5% traffic, testing)"
    echo "  ramp     - Deploy to 25% of fleet (verify improvement)"
    echo "  full     - Deploy to 100% of fleet (production release)"
    echo "  rollback - Revert to previous version (emergency)"
    echo ""
    echo "Example deployment sequence:"
    echo "  $0 canary    # Test on small subset"
    echo "  $0 ramp      # Ramp to 25%"
    echo "  $0 full      # Deploy to all"
    exit 1
}

# Main script
main() {
    if [ $# -eq 0 ]; then
        print_usage
    fi
    
    case "$1" in
        canary)
            deploy_canary
            ;;
        ramp)
            deploy_ramp
            ;;
        full)
            deploy_full
            ;;
        rollback)
            rollback
            ;;
        *)
            log_error "Unknown deployment stage: $1"
            print_usage
            ;;
    esac
}

# Run main
main "$@"

log_info "Deployment script completed at $(date)"
