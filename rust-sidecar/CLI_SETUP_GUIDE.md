# CLI Setup Guide - Complete Breakdown

## Overview

This guide provides a complete breakdown of how to make the Agent CLI functional in the terminal for Windows, Linux, and macOS.

## Prerequisites

### Common Requirements
- Rust toolchain (for building from source)
- Internet connection (for downloading binaries)
- Terminal access

### Windows Specific
- PowerShell 5.1 or higher
- Administrator access (for PATH modification)

### Linux Specific
- curl or wget
- bash or zsh
- sudo access (optional, for system-wide installation)

### macOS Specific
- curl or wget
- bash or zsh (default on macOS)

## Installation Methods

### Method 1: Automated Installation (Recommended)

#### Windows

```powershell
# Option 1: Direct download and execute
powershell -ExecutionPolicy Bypass -File install-windows.ps1

# Option 2: Download first, then execute
Invoke-WebRequest -Uri https://yourdomain.com/install-windows.ps1 -OutFile install-windows.ps1
powershell -ExecutionPolicy Bypass -File install-windows.ps1

# Option 3: From local file
cd rust-sidecar/scripts
powershell -ExecutionPolicy Bypass -File install-windows.ps1
```

**What happens:**
1. Creates directory: `%USERPROFILE%\.agent-cli`
2. Downloads binary: `agent-cli.exe`
3. Adds to PATH: User environment variable
4. Creates config: `%USERPROFILE%\.agent\config.json`
5. Requires terminal restart for PATH to take effect

#### Linux

```bash
# Option 1: One-line install
curl -fsSL https://yourdomain.com/install.sh | bash

# Option 2: Download and execute
wget https://yourdomain.com/install-linux.sh
bash install-linux.sh

# Option 3: From local file
cd rust-sidecar/scripts
bash install-linux.sh
```

**What happens:**
1. Creates directory: `~/.agent-cli`
2. Downloads binary: `agent-cli`
3. Makes binary executable: `chmod +x`
4. Adds to PATH: Updates shell config (~/.bashrc or ~/.zshrc)
5. Creates config: `~/.agent/config.json`
6. Requires source or terminal restart

#### macOS

```bash
# Option 1: One-line install
curl -fsSL https://yourdomain.com/install.sh | bash

# Option 2: Download and execute
curl -fsSL https://yourdomain.com/install-mac.sh -o install-mac.sh
bash install-mac.sh

# Option 3: From local file
cd rust-sidecar/scripts
bash install-mac.sh
```

**What happens:**
1. Creates directory: `~/.agent-cli`
2. Downloads binary: `agent-cli`
3. Makes binary executable: `chmod +x`
4. Adds to PATH: Updates shell config (~/.zshrc or ~/.bash_profile)
5. Creates config: `~/.agent/config.json`
6. Requires source or terminal restart

### Method 2: Build from Source

#### Step 1: Install Rust

```bash
# Windows
# Download and run: https://rustup.rs/

# Linux
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# macOS
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

#### Step 2: Clone Repository

```bash
git clone https://github.com/yourusername/rust-agent.git
cd rust-agent/rust-sidecar
```

#### Step 3: Build Binary

```bash
# Build for current platform
cargo build --release --bin agent-cli

# Build for all platforms
bash scripts/build.sh
```

#### Step 4: Install Binary

**Windows:**
```powershell
# Create directory
New-Item -ItemType Directory -Force -Path $env:USERPROFILE\.agent-cli

# Copy binary
Copy-Item target\release\agent-cli.exe $env:USERPROFILE\.agent-cli\

# Add to PATH (manual)
# System Properties > Environment Variables > Path > Add: %USERPROFILE%\.agent-cli
```

**Linux:**
```bash
# Create directory
mkdir -p ~/.agent-cli

# Copy binary
cp target/release/agent-cli ~/.agent-cli/

# Make executable
chmod +x ~/.agent-cli/agent-cli

# Add to PATH
echo 'export PATH="$PATH:$HOME/.agent-cli"' >> ~/.bashrc
source ~/.bashrc
```

**macOS:**
```bash
# Create directory
mkdir -p ~/.agent-cli

# Copy binary
cp target/release/agent-cli ~/.agent-cli/

# Make executable
chmod +x ~/.agent-cli/agent-cli

# Add to PATH
echo 'export PATH="$PATH:$HOME/.agent-cli"' >> ~/.zshrc
source ~/.zshrc
```

### Method 3: Manual Binary Installation

#### Step 1: Download Binary

Download the appropriate binary from the `downloads/` directory:

- Windows: `agent-cli-windows-x86_64.exe`
- Linux x86_64: `agent-cli-linux-x86_64`
- Linux ARM64: `agent-cli-linux-arm64`
- macOS Intel: `agent-cli-darwin-x86_64`
- macOS Apple Silicon: `agent-cli-darwin-arm64`

#### Step 2: Install Binary

**Windows:**
```powershell
# Create directory
New-Item -ItemType Directory -Force -Path $env:USERPROFILE\.agent-cli

# Move binary
Move-Item agent-cli-windows-x86_64.exe $env:USERPROFILE\.agent-cli\agent-cli.exe

# Add to PATH
# System Properties > Environment Variables > Path > Add: %USERPROFILE%\.agent-cli
```

**Linux:**
```bash
# Create directory
mkdir -p ~/.agent-cli

# Move binary
mv agent-cli-linux-x86_64 ~/.agent-cli/agent-cli

# Make executable
chmod +x ~/.agent-cli/agent-cli

# Add to PATH
echo 'export PATH="$PATH:$HOME/.agent-cli"' >> ~/.bashrc
source ~/.bashrc
```

**macOS:**
```bash
# Create directory
mkdir -p ~/.agent-cli

# Move binary
mv agent-cli-darwin-arm64 ~/.agent-cli/agent-cli

# Make executable
chmod +x ~/.agent-cli/agent-cli

# Add to PATH
echo 'export PATH="$PATH:$HOME/.agent-cli"' >> ~/.zshrc
source ~/.zshrc
```

## Verification

After installation, verify:

```bash
agent-cli --version
agent-cli help
agent-cli status
```

## Troubleshooting

### Windows

**Issue: Command not found**

```powershell
# Check if binary exists
Test-Path $env:USERPROFILE\.agent-cli\agent-cli.exe

# Check PATH
$env:PATH -split ';' | Select-String agent-cli

# Restart terminal or run:
$env:PATH = "$env:USERPROFILE\.agent-cli;$env:PATH"
```

**Issue: Execution Policy**

```powershell
# Check execution policy
Get-ExecutionPolicy

# Set to bypass (temporary)
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

# Set to bypass (current user)
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

### Linux

**Issue: Command not found**

```bash
# Check if binary exists
ls -la ~/.agent-cli/agent-cli

# Check PATH
echo $PATH | grep agent-cli

# Source shell config
source ~/.bashrc  # or ~/.zshrc

# Manual PATH addition
export PATH="$PATH:$HOME/.agent-cli"
```

**Issue: Permission denied**

```bash
# Make executable
chmod +x ~/.agent-cli/agent-cli

# Check permissions
ls -l ~/.agent-cli/agent-cli
```

### macOS

**Issue: Command not found**

```bash
# Check if binary exists
ls -la ~/.agent-cli/agent-cli

# Check PATH
echo $PATH | grep agent-cli

# Source shell config
source ~/.zshrc  # or ~/.bash_profile

# Manual PATH addition
export PATH="$PATH:$HOME/.agent-cli"
```

**Issue: Gatekeeper (unverified developer)**

```bash
# Remove quarantine attribute
xattr -d com.apple.quarantine ~/.agent-cli/agent-cli

# Or allow in System Preferences > Security & Privacy
```

## Directory Structure

After installation:

```
Windows:
%USERPROFILE%\.agent-cli\
  └── agent-cli.exe
%USERPROFILE%\.agent\
  └── config.json

Linux/Mac:
~/.agent-cli/
  └── agent-cli
~/.agent/
  └── config.json
```

## Configuration

Edit config file to customize:

**Windows:** `%USERPROFILE%\.agent\config.json`

**Linux/Mac:** `~/.agent/config.json`

```json
{
  "user_id": "your_user_id",
  "version": "1.0.0",
  "installed_at": "2024-01-15T10:30:00Z",
  "preferences": {
    "default_language": "rust",
    "auto_analyze": true,
    "confidence_threshold": 0.8
  }
}
```

## Uninstallation

### Windows

```powershell
# Remove from PATH
# System Properties > Environment Variables > Path > Remove: %USERPROFILE%\.agent-cli

# Delete directories
Remove-Item -Recurse -Force $env:USERPROFILE\.agent-cli
Remove-Item -Recurse -Force $env:USERPROFILE\.agent
```

### Linux

```bash
# Remove from shell config
# Edit ~/.bashrc or ~/.zshrc and remove the PATH line

# Delete directories
rm -rf ~/.agent-cli
rm -rf ~/.agent
```

### macOS

```bash
# Remove from shell config
# Edit ~/.zshrc or ~/.bash_profile and remove the PATH line

# Delete directories
rm -rf ~/.agent-cli
rm -rf ~/.agent
```

## Development Setup

For development:

```bash
# Clone repository
git clone https://github.com/yourusername/rust-agent.git
cd rust-agent/rust-sidecar

# Install dependencies
cargo install --path .

# Run directly
cargo run --bin agent-cli -- help

# Build and run
cargo build --bin agent-cli
./target/debug/agent-cli help
```

## CI/CD Integration

For automated builds:

```yaml
# .github/workflows/build.yml
name: Build CLI

on:
  push:
    tags:
      - 'v*'

jobs:
  build:
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]
        target: [x86_64, aarch64]
    
    runs-on: ${{ matrix.os }}
    
    steps:
      - uses: actions/checkout@v3
      
      - uses: actions-rs/toolchain@v1
        with:
          toolchain: stable
          target: ${{ matrix.target }}
      
      - name: Build
        run: cargo build --release --bin agent-cli --target ${{ matrix.target }}
      
      - name: Upload
        uses: actions/upload-artifact@v3
        with:
          name: agent-cli-${{ matrix.os }}-${{ matrix.target }}
          path: target/${{ matrix.target }}/release/agent-cli*
```

## Next Steps

After installation:

1. Run `agent-cli help` to see all commands
2. Run `agent-cli status` to verify installation
3. Try analyzing code: `agent-cli analyze src/main.rs`
4. Explore AI features: `agent-cli insights`

For more information, see CLI_README.md
