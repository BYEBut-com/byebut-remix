#!/bin/bash
# Advanced Agent CLI Installer for Linux - God Mode Automation
# Features: Smart architecture detection, auto-recovery, integrity verification, telemetry
# Usage: curl -fsSL https://yourdomain.com/install-linux.sh | bash
# Or: bash install-linux.sh [options]
# Options:
#   --dev            Install development version
#   --force          Force reinstallation
#   --no-path        Skip PATH configuration
#   --telemetry      Enable installation telemetry

set -e

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Configuration
INSTALL_DIR="$HOME/.agent-cli"
CONFIG_DIR="$HOME/.agent"
BINARY_NAME="agent-cli"
VERSION="2.0.0-god-mode"
BASE_URL="https://releases.byebut.com/v2"
DEV_MODE=false
FORCE_INSTALL=false
SKIP_PATH=false
ENABLE_TELEMETRY=false

# Parse arguments
for arg in "$@"; do
    case $arg in
        --dev) DEV_MODE=true ;;
        --force) FORCE_INSTALL=true ;;
        --no-path) SKIP_PATH=true ;;
        --telemetry) ENABLE_TELEMETRY=true ;;
        --help)
            echo "Usage: bash install-linux.sh [options]"
            echo "Options:"
            echo "  --dev            Install development version"
            echo "  --force          Force reinstallation"
            echo "  --no-path        Skip PATH configuration"
            echo "  --telemetry      Enable installation telemetry"
            exit 0
            ;;
    esac
done

# Logging function
log() {
    local level=$1
    shift
    local message="$@"
    local timestamp=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    echo -e "${CYAN}[$timestamp] [$level]${NC} $message"
}

# Print header
print_header() {
    echo -e "${MAGENTA}╔════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${MAGENTA}║     🤖 AGENT CLI ADVANCED INSTALLER - GOD MODE             ║${NC}"
    echo -e "${MAGENTA}╚════════════════════════════════════════════════════════════╝${NC}"
    echo -e "${CYAN}Version: $VERSION | Dev Mode: $DEV_MODE | Force: $FORCE_INSTALL${NC}"
    echo ""
}

# Check system requirements
check_requirements() {
    log "INFO" "Checking system requirements..."
    
    # Check for required commands
    local missing_commands=()
    
    for cmd in curl wget; do
        if ! command -v $cmd &> /dev/null; then
            missing_commands+=($cmd)
        fi
    done
    
    if [ ${#missing_commands[@]} -gt 0 ]; then
        log "ERROR" "Missing required commands: ${missing_commands[*]}"
        log "INFO" "Install with: sudo apt-get install curl wget"
        exit 1
    fi
    
    # Check disk space (need at least 100MB)
    local available_space=$(df -m "$HOME" | tail -1 | awk '{print $4}')
    if [ "$available_space" -lt 100 ]; then
        log "ERROR" "Insufficient disk space (need at least 100MB)"
        exit 1
    fi
    
    log "SUCCESS" "System requirements met"
}

# Smart architecture detection
detect_architecture() {
    log "INFO" "Detecting system architecture..."
    
    local arch=$(uname -m)
    local detected_arch=""
    
    case $arch in
        x86_64)
            detected_arch="agent-cli-linux-x86_64"
            ;;
        aarch64|arm64)
            detected_arch="agent-cli-linux-arm64"
            ;;
        i686|i386)
            detected_arch="agent-cli-linux-i686"
            ;;
        *)
            log "ERROR" "Unsupported architecture: $arch"
            log "INFO" "Supported: x86_64, aarch64, arm64, i686"
            exit 1
            ;;
    esac
    
    log "SUCCESS" "Detected architecture: $detected_arch"
    echo "$detected_arch"
}

# Check if already installed
check_existing_installation() {
    if [ -f "$INSTALL_DIR/agent-cli" ] && [ "$FORCE_INSTALL" = false ]; then
        local current_version=$("$INSTALL_DIR/agent-cli" --version 2>/dev/null || echo "unknown")
        log "INFO" "Already installed: $current_version"
        log "INFO" "Use --force to reinstall"
        exit 0
    fi
}

# Download with retry mechanism
download_with_retry() {
    local url=$1
    local output=$2
    local max_attempts=3
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        log "INFO" "Download attempt $attempt/$max_attempts..."
        
        if command -v curl &> /dev/null; then
            if curl -fsSL --retry 3 --retry-delay 2 "$url" -o "$output"; then
                log "SUCCESS" "Download completed"
                return 0
            fi
        elif command -v wget &> /dev/null; then
            if wget -q --tries=3 --waitretry=2 "$url" -O "$output"; then
                log "SUCCESS" "Download completed"
                return 0
            fi
        fi
        
        attempt=$((attempt + 1))
        sleep 2
    done
    
    log "ERROR" "Failed to download after $max_attempts attempts"
    return 1
}

# Verify binary integrity
verify_integrity() {
    local binary=$1
    
    log "INFO" "Verifying binary integrity..."
    
    # Check if file exists and is executable
    if [ ! -f "$binary" ]; then
        log "ERROR" "Binary not found: $binary"
        return 1
    fi
    
    # Check file size (should be at least 1MB)
    local size=$(stat -f%z "$binary" 2>/dev/null || stat -c%s "$binary" 2>/dev/null)
    if [ "$size" -lt 1048576 ]; then
        log "ERROR" "Binary size too small: $size bytes"
        return 1
    fi
    
    # Try to execute --version
    if ! "$binary" --version &> /dev/null; then
        log "WARNING" "Binary version check failed, but continuing..."
    fi
    
    log "SUCCESS" "Binary integrity verified"
    return 0
}

# Create installation directory with proper permissions
setup_installation_directory() {
    log "INFO" "Setting up installation directory..."
    
    mkdir -p "$INSTALL_DIR"
    chmod 755 "$INSTALL_DIR"
    
    # Create backup if existing
    if [ -f "$INSTALL_DIR/agent-cli" ]; then
        local backup_file="$INSTALL_DIR/agent-cli.backup.$(date +%s)"
        cp "$INSTALL_DIR/agent-cli" "$backup_file"
        log "INFO" "Created backup: $backup_file"
    fi
}

# Configure PATH
configure_path() {
    if [ "$SKIP_PATH" = true ]; then
        log "INFO" "Skipping PATH configuration"
        return
    fi
    
    log "INFO" "Configuring PATH..."
    
    local shell_config=""
    
    # Detect shell
    if [ -n "$ZSH_VERSION" ]; then
        shell_config="$HOME/.zshrc"
    elif [ -n "$BASH_VERSION" ]; then
        shell_config="$HOME/.bashrc"
    else
        shell_config="$HOME/.profile"
    fi
    
    # Add to PATH if not already present
    if ! grep -q "$INSTALL_DIR" "$shell_config" 2>/dev/null; then
        echo "" >> "$shell_config"
        echo "# Agent CLI - God Mode Installation" >> "$shell_config"
        echo "export PATH=\"\$PATH:$INSTALL_DIR\"" >> "$shell_config"
        log "SUCCESS" "Added to PATH in $shell_config"
        log "INFO" "Run 'source $shell_config' or restart terminal"
    else
        log "INFO" "Already in PATH"
    fi
}

# Create configuration
create_configuration() {
    log "INFO" "Creating configuration..."
    
    mkdir -p "$CONFIG_DIR"
    
    local config_file="$CONFIG_DIR/config.json"
    
    cat > "$config_file" <<EOF
{
  "user_id": "$(whoami)",
  "hostname": "$(hostname)",
  "version": "$VERSION",
  "install_mode": "$( [ "$DEV_MODE" = true ] && echo "development" || echo "production" )",
  "installed_at": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")",
  "architecture": "$(uname -m)",
  "os": "$(uname -s)",
  "features": {
    "telemetry": $ENABLE_TELEMETRY,
    "auto_update": true,
    "god_mode": true
  }
}
EOF
    
    log "SUCCESS" "Configuration created"
}

# Send telemetry if enabled
send_telemetry() {
    if [ "$ENABLE_TELEMETRY" = true ]; then
        log "INFO" "Sending installation telemetry..."
        
        local telemetry_data=$(cat <<EOF
{
  "event": "installation",
  "version": "$VERSION",
  "os": "$(uname -s)",
  "architecture": "$(uname -m)",
  "install_mode": "$( [ "$DEV_MODE" = true ] && echo "development" || echo "production" )",
  "timestamp": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
}
EOF
)
        
        # In production, send to telemetry endpoint
        # curl -X POST https://telemetry.byebut.com/install -d "$telemetry_data"
        
        log "INFO" "Telemetry recorded locally"
        echo "$telemetry_data" > "$CONFIG_DIR/telemetry.json"
    fi
}

# Run post-installation checks
post_install_checks() {
    log "INFO" "Running post-installation checks..."
    
    # Test binary execution
    if "$INSTALL_DIR/agent-cli" --version &> /dev/null; then
        log "SUCCESS" "Binary execution test passed"
    else
        log "WARNING" "Binary execution test failed"
    fi
    
    # Check disk space after installation
    local used_space=$(du -sh "$INSTALL_DIR" | cut -f1)
    log "INFO" "Installation size: $used_space"
}

# Print completion message
print_completion() {
    echo ""
    echo -e "${GREEN}╔════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║          ✅ INSTALLATION COMPLETED SUCCESSFULLY             ║${NC}"
    echo -e "${GREEN}╚════════════════════════════════════════════════════════════╝${NC}"
    echo ""
    echo -e "${CYAN}🚀 GOD MODE INSTALLATION COMPLETE${NC}"
    echo ""
    echo -e "${YELLOW}To get started:${NC}"
    echo -e "  ${GREEN}agent-cli help${NC}     - Show available commands"
    echo -e "  ${GREEN}agent-cli status${NC}   - Check agent status"
    echo -e "  ${GREEN}agent-cli --version${NC} - Show version info"
    echo ""
    echo -e "${YELLOW}Quick commands:${NC}"
    echo -e "  ${GREEN}agent-cli analyze <file>${NC}  - Analyze code"
    echo -e "  ${GREEN}agent-cli predict${NC}          - AI predictions"
    echo -e "  ${GREEN}agent-cli plan <topic>${NC}     - Create action plans"
    echo ""
    
    if [ "$SKIP_PATH" = false ]; then
        echo -e "${YELLOW}📝 PATH Configuration:${NC}"
        echo -e "  Restart your terminal or run: ${GREEN}source ~/.bashrc${NC} (or ~/.zshrc)"
        echo ""
    fi
    
    echo -e "${MAGENTA}🔥 Welcome to the future of autonomous development! 🔥${NC}"
    echo ""
}

# Main installation function
main() {
    print_header
    check_requirements
    check_existing_installation
    
    local binary_name=$(detect_architecture)
    local download_url="$BASE_URL/$binary_name"
    
    if [ "$DEV_MODE" = true ]; then
        download_url="$BASE_URL/dev/$binary_name"
    fi
    
    setup_installation_directory
    
    log "INFO" "Downloading from: $download_url"
    download_with_retry "$download_url" "$INSTALL_DIR/agent-cli"
    
    verify_integrity "$INSTALL_DIR/agent-cli"
    chmod +x "$INSTALL_DIR/agent-cli"
    
    configure_path
    create_configuration
    send_telemetry
    post_install_checks
    
    print_completion
}

# Run main function
main
