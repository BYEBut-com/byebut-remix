#!/bin/bash
# Package Code Clone Army for distribution

set -e

echo "📦 Packaging Code Clone Army CLI..."

# Create release directory
mkdir -p release

# Copy Windows binary
cp target/release/cca.exe release/cca-x86_64-pc-windows-msvc.exe

# Create README for release
cat > release/README.md << 'EOF'
# Code Clone Army CLI v1.0.0

## Installation

### Windows
1. Download `cca-x86_64-pc-windows-msvc.exe`
2. Rename to `cca.exe`
3. Add to PATH or place in desired directory

## Usage

```bash
# Purchase license (opens real Mercado Pago checkout)
cca.exe purchase --email you@example.com

# Activate license (validated online against ByeBut servers)
cca.exe license --key YOUR_LICENSE_KEY

# Generate code variations
cca.exe generate --input path/to/code.rs --count 10

# List variations
cca.exe list --output ./variations
```

## Pricing

- **Lifetime License**: $49 USD (one-time payment)
- Features:
  - Generate unlimited code variations
  - Support for Rust, TypeScript, Python
  - Multiple optimization levels
  - Desktop app for Windows/Mac/Linux

## Support

Email: support@byebut.com
Issues: https://github.com/byebut/code-clone-army/issues
EOF

echo "✅ Package created in release/"
echo "📁 Contents:"
ls -lh release/
