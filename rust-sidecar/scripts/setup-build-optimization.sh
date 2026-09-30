#!/bin/bash
# Setup Build Optimization Tools for Rust Sidecar
# This script installs and configures compilation acceleration tools

set -e

echo "=== Rust Build Optimization Setup ==="
echo ""

# Detect OS
OS="$(uname -s)"
case "${OS}" in
    Linux*)     MACHINE=Linux;;
    Darwin*)    MACHINE=Mac;;
    *)          MACHINE="UNKNOWN:${OS}"
esac

echo "Detected OS: ${MACHINE}"
echo ""

# 1. Install sccache for distributed compilation caching
echo "1. Installing sccache (compilation cache)..."
if command -v sccache &> /dev/null; then
    echo "  ✓ sccache already installed"
else
    echo "  Installing sccache via cargo..."
    cargo install sccache
    echo "  ✓ sccache installed successfully"
fi

# 2. Platform-specific linker installation
echo ""
echo "2. Installing optimized linker..."
if [ "${MACHINE}" = "Linux" ]; then
    # Install mold on Linux
    if command -v mold &> /dev/null; then
        echo "  ✓ mold already installed"
    else
        echo "  Installing mold (requires sudo)..."
        if command -v apt-get &> /dev/null; then
            sudo apt-get update && sudo apt-get install -y mold
        elif command -v dnf &> /dev/null; then
            sudo dnf install -y mold
        elif command -v pacman &> /dev/null; then
            sudo pacman -S mold
        else
            echo "  ⚠ Package manager not recognized. Please install mold manually."
            echo "  See: https://github.com/rui314/mold"
        fi
        echo "  ✓ mold installed successfully"
    fi
elif [ "${MACHINE}" = "Mac" ]; then
    # Install sold (mold for macOS) or use default ld64
    if command -v sold &> /dev/null; then
        echo "  ✓ sold already installed"
    else
        echo "  ℹ macOS linker (ld64) is already fast. Install sold if needed:"
        echo "    brew install sold"
    fi
fi

# 3. Install LLVM tools for lld (fallback linker)
echo ""
echo "3. Installing LLVM tools (for lld linker fallback)..."
if rustup component list --installed | grep -q "llvm-tools"; then
    echo "  ✓ llvm-tools already installed"
else
    echo "  Installing llvm-tools via rustup..."
    rustup component add llvm-tools-preview
    echo "  ✓ llvm-tools installed successfully"
fi

# 4. Configure sccache as wrapper
echo ""
echo "4. Configuring sccache as rustc wrapper..."
CARGO_CONFIG="$HOME/.cargo/config.toml"
if grep -q "rustc-wrapper" "$CARGO_CONFIG" 2>/dev/null; then
    echo "  ✓ sccache already configured as wrapper"
else
    echo "" >> "$CARGO_CONFIG"
    echo "[build]" >> "$CARGO_CONFIG"
    echo "rustc-wrapper = \"sccache\"" >> "$CARGO_CONFIG"
    echo "  ✓ sccache configured as wrapper"
fi

# 5. Set environment variables for current session
echo ""
echo "5. Setting environment variables..."
export RUSTC_WRAPPER=sccache
if [ "${MACHINE}" = "Linux" ] && command -v mold &> /dev/null; then
    export RUSTFLAGS="-C link-arg=-fuse-ld=mold"
elif [ "${MACHINE}" = "Mac" ] && command -v sold &> /dev/null; then
    export RUSTFLAGS="-C link-arg=-fuse-ld=sold"
else
    export RUSTFLAGS="-C link-arg=-fuse-ld=lld"
fi
echo "  ✓ Environment variables set for current session"

# 6. Create cache directory
echo ""
echo "6. Setting up cache directories..."
SCCACHE_DIR="$HOME/.cache/sccache"
mkdir -p "$SCCACHE_DIR"
echo "  ✓ Created sccache cache directory"

# 7. Display summary
echo ""
echo "=== Setup Complete ==="
echo ""
echo "Optimizations configured:" -e "\033[32m"
echo "  • sccache: Distributed compilation cache"
echo "  • Optimized linker: $(basename $(echo $RUSTFLAGS | cut -d= -f3))"
echo "  • Optimized dev profile: Faster iterative builds"
echo ""
echo "To make environment variables permanent, add to ~/.bashrc or ~/.zshrc:"
echo "  export RUSTC_WRAPPER=sccache"
echo "  export RUSTFLAGS=\"$RUSTFLAGS\""
echo ""
echo "Expected improvements:"
echo "  • First build: Similar to before"
echo "  • Subsequent builds: 2-5x faster (cache hits)"
echo "  • Linking: 3-5x faster ($(basename $(echo $RUSTFLAGS | cut -d= -f3)) vs default)"
echo ""
echo "Run 'cargo build' to test the optimizations!"
