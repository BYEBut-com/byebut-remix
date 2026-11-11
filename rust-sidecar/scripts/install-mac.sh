#!/bin/bash
# Agent CLI Installer for macOS
# Usage: curl -fsSL https://yourdomain.com/install-mac.sh | bash
# Or: bash install-mac.sh

set -e

echo "🤖 Installing Rust Agent CLI for macOS..."

# Configuration
INSTALL_DIR="$HOME/.agent-cli"
BINARY_NAME="agent-cli"
BINARY_URL="http://localhost:8080/downloads/$BINARY_NAME"
VERSION="1.0.0"

# Detect architecture
ARCH=$(uname -m)
case $ARCH in
    x86_64)
        BINARY_NAME="agent-cli-x86_64-apple-darwin"
        ;;
    arm64)
        BINARY_NAME="agent-cli-aarch64-apple-darwin"
        ;;
    *)
        echo "❌ Unsupported architecture: $ARCH"
        exit 1
        ;;
esac

# Create installation directory
echo "Creating installation directory..."
mkdir -p "$INSTALL_DIR"

# Download binary
echo "Downloading binary..."
if command -v curl &> /dev/null; then
    curl -fsSL "$BINARY_URL" -o "$INSTALL_DIR/agent-cli"
elif command -v wget &> /dev/null; then
    wget -q "$BINARY_URL" -O "$INSTALL_DIR/agent-cli"
else
    echo "❌ Neither curl nor wget found. Please install one of them."
    exit 1
fi

# Make binary executable
chmod +x "$INSTALL_DIR/agent-cli"

# Add to PATH
echo "Adding to PATH..."
SHELL_CONFIG=""
if [ -n "$ZSH_VERSION" ]; then
    SHELL_CONFIG="$HOME/.zshrc"
elif [ -n "$BASH_VERSION" ]; then
    SHELL_CONFIG="$HOME/.bash_profile"
else
    SHELL_CONFIG="$HOME/.profile"
fi

if ! grep -q "$INSTALL_DIR" "$SHELL_CONFIG" 2>/dev/null; then
    echo "export PATH=\"\$PATH:$INSTALL_DIR\"" >> "$SHELL_CONFIG"
    echo "✓ Added to PATH in $SHELL_CONFIG"
    echo "  Run 'source $SHELL_CONFIG' or restart your terminal to apply"
else
    echo "✓ Already in PATH"
fi

# Create config directory
CONFIG_DIR="$HOME/.agent"
mkdir -p "$CONFIG_DIR"

# Create config file
cat > "$CONFIG_DIR/config.json" <<EOF
{
  "user_id": "default_user",
  "version": "$VERSION",
  "installed_at": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
}
EOF

echo ""
echo "✓ Installation complete!"
echo ""
echo "To get started:"
echo "  agent-cli help"
echo "  agent-cli status"
echo ""
echo "Restart your terminal or run 'source $SHELL_CONFIG' to use the new PATH."
