#!/bin/bash
# Agent CLI Universal Installer
# Detects OS and runs appropriate installer
# Usage: curl -fsSL https://yourdomain.com/install.sh | bash

set -e

echo "🤖 Rust Agent CLI Installer"
echo "Detecting operating system..."

# Detect OS
OS="$(uname -s)"
case "$OS" in
  Linux*)
    echo "Detected: Linux"
    bash "$(dirname "$0")/install-linux.sh"
    ;;
  Darwin*)
    echo "Detected: macOS"
    bash "$(dirname "$0")/install-mac.sh"
    ;;
  MINGW*|MSYS*|CYGWIN*)
    echo "Detected: Windows"
    echo "Please run install-windows.ps1 with PowerShell"
    echo "powershell -ExecutionPolicy Bypass -File install-windows.ps1"
    exit 1
    ;;
  *)
    echo "❌ Unsupported operating system: $OS"
    exit 1
    ;;
esac
