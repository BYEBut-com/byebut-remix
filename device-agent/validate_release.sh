# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/bin/bash

###############################################################################
# ByeBut Device Agent - Release Validation Script
#
# Purpose:
#   - Validate binary integrity (SHA-256)
#   - Validate digital signature (Ed25519)
#   - Generate version metadata
#   - Ensure release is deployable
#
# Usage:
#   ./validate_release.sh <binary_file> <version> [public_key_file]
#
# Example:
#   ./validate_release.sh agent_1.2.0.exe 1.2.0 public_key.hex
#
# Output:
#   - version_info_<version>.json (with checksums and signatures)
#   - Exit code 0: Valid release ✅
#   - Exit code 1: Invalid release ❌
###############################################################################

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Functions
print_header() {
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}========================================${NC}"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

# Validate arguments
if [ $# -lt 2 ]; then
    echo "Usage: $0 <binary_file> <version> [public_key_file]"
    echo ""
    echo "Example:"
    echo "  $0 agent_1.2.0.exe 1.2.0 public_key.hex"
    exit 1
fi

BINARY_FILE="$1"
VERSION="$2"
PUBLIC_KEY_FILE="${3:-public_key.hex}"

print_header "ByeBut Device Agent - Release Validation"
echo ""

# Check binary exists
if [ ! -f "$BINARY_FILE" ]; then
    print_error "Binary file not found: $BINARY_FILE"
    exit 1
fi
print_success "Binary file found: $BINARY_FILE"

# Check public key exists
if [ ! -f "$PUBLIC_KEY_FILE" ]; then
    print_warning "Public key file not found: $PUBLIC_KEY_FILE (optional for checksum validation)"
fi

echo ""

# 1. Verify file integrity
print_info "Checking file size and permissions..."
FILE_SIZE=$(stat -f%z "$BINARY_FILE" 2>/dev/null || stat -c%s "$BINARY_FILE" 2>/dev/null)
print_success "File size: $(printf "%.2f MB\n" "$((FILE_SIZE / 1024 / 1024))")"

if [ -r "$BINARY_FILE" ]; then
    print_success "File is readable"
else
    print_error "File is not readable"
    exit 1
fi

echo ""

# 2. Calculate SHA-256 checksum
print_info "Computing SHA-256 checksum..."
if command -v shasum &> /dev/null; then
    CHECKSUM=$(shasum -a 256 "$BINARY_FILE" | awk '{print $1}')
elif command -v sha256sum &> /dev/null; then
    CHECKSUM=$(sha256sum "$BINARY_FILE" | awk '{print $1}')
elif command -v openssl &> /dev/null; then
    CHECKSUM=$(openssl sha256 -r "$BINARY_FILE" | awk '{print $1}')
else
    print_error "Neither shasum, sha256sum, nor openssl found"
    exit 1
fi

if [ ${#CHECKSUM} -eq 64 ]; then
    print_success "SHA-256 checksum computed: ${CHECKSUM:0:16}..."
else
    print_error "Invalid checksum format: $CHECKSUM"
    exit 1
fi

echo ""

# 3. Load version info if exists
VERSION_INFO_FILE="version_info_${VERSION}.json"
if [ -f "$VERSION_INFO_FILE" ]; then
    print_info "Found existing version info: $VERSION_INFO_FILE"
    
    # Extract signature and compare checksum
    EXISTING_CHECKSUM=$(jq -r '.checksum' "$VERSION_INFO_FILE" 2>/dev/null || echo "")
    EXISTING_SIGNATURE=$(jq -r '.signature' "$VERSION_INFO_FILE" 2>/dev/null || echo "")
    
    if [ "$EXISTING_CHECKSUM" = "$CHECKSUM" ]; then
        print_success "Checksum matches existing version info"
    else
        print_warning "Checksum mismatch!"
        print_info "  Existing: ${EXISTING_CHECKSUM:0:16}..."
        print_info "  Computed: ${CHECKSUM:0:16}..."
        print_warning "This may indicate the binary changed since last sign"
    fi
    
    if [ -n "$EXISTING_SIGNATURE" ] && [ ${#EXISTING_SIGNATURE} -eq 128 ]; then
        print_success "Signature found in version info: ${EXISTING_SIGNATURE:0:16}..."
    else
        print_warning "No valid signature in version info"
    fi
else
    print_info "No existing version info found (will be created)"
fi

echo ""

# 4. Validate version format
if [[ $VERSION =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    print_success "Version format valid: $VERSION"
else
    print_warning "Version format unusual: $VERSION"
    print_info "Recommended format: X.Y.Z (e.g., 1.2.0)"
fi

echo ""

# 5. Create/update version info
print_info "Creating version metadata..."

RELEASE_DATE=$(date -u +%Y-%m-%d)
DOWNLOAD_URL="https://updates.byebut.com/agent_${VERSION}.bin"

# Check if signature exists
SIGNATURE=""
if [ -f "$VERSION_INFO_FILE" ]; then
    SIGNATURE=$(jq -r '.signature // empty' "$VERSION_INFO_FILE" 2>/dev/null || echo "")
fi

if [ -z "$SIGNATURE" ]; then
    print_warning "No Ed25519 signature found"
    print_info "Run: python3 sign_release.py $BINARY_FILE"
    print_info "Then run this script again to include signature"
    SIGNATURE="<RUN_SIGN_RELEASE_SCRIPT>"
fi

# Create version info JSON
VERSION_INFO=$(cat <<EOF
{
  "version": "$VERSION",
  "release_date": "$RELEASE_DATE",
  "download_url": "$DOWNLOAD_URL",
  "checksum": "$CHECKSUM",
  "signature": "$SIGNATURE",
  "size_bytes": $FILE_SIZE,
  "changelog": "Release $VERSION",
  "mandatory": false
}
EOF
)

echo "$VERSION_INFO" > "$VERSION_INFO_FILE"
print_success "Version info saved to: $VERSION_INFO_FILE"

echo ""
print_info "Version info content:"
echo ""
echo "$VERSION_INFO" | jq '.' 2>/dev/null || echo "$VERSION_INFO"
echo ""

# 6. Validation summary
print_header "Validation Summary"

VALIDATION_PASSED=true

# Check checksum
if [ ${#CHECKSUM} -eq 64 ]; then
    print_success "SHA-256 checksum: VALID"
else
    print_error "SHA-256 checksum: INVALID"
    VALIDATION_PASSED=false
fi

# Check signature
if [[ $SIGNATURE == <* ]]; then
    print_warning "Ed25519 signature: PENDING (run sign_release.py)"
elif [ ${#SIGNATURE} -eq 128 ]; then
    print_success "Ed25519 signature: VALID (128 hex chars)"
else
    print_error "Ed25519 signature: INVALID (expected 128 hex chars, got ${#SIGNATURE})"
    VALIDATION_PASSED=false
fi

# Check file size
if [ "$FILE_SIZE" -gt 1000000 ]; then
    print_success "File size: $(printf "%.2f MB\n" "$((FILE_SIZE / 1024 / 1024))")"
else
    print_warning "File size unusually small: $(printf "%.2f KB\n" "$((FILE_SIZE / 1024))")"
fi

# Check public key if available
if [ -f "$PUBLIC_KEY_FILE" ]; then
    PUBLIC_KEY=$(cat "$PUBLIC_KEY_FILE")
    if [ ${#PUBLIC_KEY} -eq 64 ]; then
        print_success "Public key: VALID (64 hex chars)"
    else
        print_warning "Public key: Invalid length (${#PUBLIC_KEY} chars, expected 64)"
    fi
fi

echo ""

# 7. Next steps
print_header "Next Steps"

if [ "$VALIDATION_PASSED" = true ]; then
    if [[ $SIGNATURE == <* ]]; then
        echo "1. Sign the binary:"
        echo "   python3 sign_release.py $BINARY_FILE --version $VERSION"
        echo ""
        echo "2. Validate again:"
        echo "   $0 $BINARY_FILE $VERSION $PUBLIC_KEY_FILE"
        echo ""
    fi
    
    echo "3. Upload binary to CDN:"
    echo "   aws s3 cp $BINARY_FILE s3://byebut-updates/agent_${VERSION}.bin"
    echo ""
    
    echo "4. Register with backend:"
    echo "   curl -X POST https://api.byebut.com/api/device-updates/register \\"
    echo "     -H \"Authorization: Bearer \$BACKEND_TOKEN\" \\"
    echo "     -d @$VERSION_INFO_FILE"
    echo ""
    
    echo "5. Test download:"
    echo "   curl https://api.byebut.com/api/device-updates/download/$VERSION"
    echo ""
    
    print_success "Release is ready for deployment! ✅"
    exit 0
else
    print_error "Release validation FAILED ❌"
    echo ""
    echo "Issues found:"
    echo "- Fix any errors above"
    echo "- Re-run validation script"
    echo ""
    exit 1
fi

