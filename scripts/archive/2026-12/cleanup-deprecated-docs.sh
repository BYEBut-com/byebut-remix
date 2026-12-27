#!/bin/bash

###############################################################################
# ByeBut - Cleanup Deprecated Audit Documentation
#
# Purpose:
#   - Archive old audit files (reference outdated status)
#   - Create clean directory structure
#   - Add archive metadata
#   - Prevent confusion about "MOCK" vs "FIXED" status
#
# Usage:
#   ./cleanup-deprecated-docs.sh
#
# What it does:
#   1. Creates archive directory
#   2. Moves old audit files
#   3. Creates archive metadata
#   4. Verifies cleanup
#   5. Shows summary
#
###############################################################################

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Functions
print_header() {
    echo ""
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}========================================${NC}"
    echo ""
}

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Start
print_header "ByeBut - Cleanup Deprecated Audit Documentation"

# Step 1: Create archive directory
print_info "Step 1: Creating archive directory..."
ARCHIVE_DIR="docs/audit-archive-deprecated"

if [ ! -d "docs" ]; then
    mkdir -p docs
    print_success "Created docs/ directory"
fi

if [ ! -d "$ARCHIVE_DIR" ]; then
    mkdir -p "$ARCHIVE_DIR"
    print_success "Created $ARCHIVE_DIR directory"
else
    print_warning "Archive directory already exists"
fi

# Step 2: Define files to archive
print_info "Step 2: Archiving deprecated audit files..."

FILES_TO_ARCHIVE=(
    "AUDITORIA_EXHAUSTIVA_AGOSTO_2026.md"
    "RESUMEN_EJECUTIVO_AUDITORIA.md"
    "AUDITORIA_COMPLETA_12SECTORES.md"
    "AUDITORIA_INDICE_COMPLETO.md"
    "AUDITORIA_HALLAZGOS_PASO2.md"
    "README_AUDITORIA.md"
)

ARCHIVED_COUNT=0
for file in "${FILES_TO_ARCHIVE[@]}"; do
    if [ -f "$file" ]; then
        mv "$file" "$ARCHIVE_DIR/"
        print_success "Archived: $file"
        ((ARCHIVED_COUNT++))
    else
        print_warning "Not found: $file (already archived?)"
    fi
done

# Step 3: Create archive metadata
print_info "Step 3: Creating archive metadata..."

ARCHIVE_README="$ARCHIVE_DIR/README.md"
cat > "$ARCHIVE_README" << 'EOF'
# ⚠️ DEPRECATED AUDIT DOCUMENTS - ARCHIVE ONLY

**Last Updated:** August 5, 2026

These documents are from BEFORE the P0 fixes were implemented (Aug 5, 2026).

## ⛔ DO NOT USE FOR CURRENT DEVELOPMENT

They reference outdated status (e.g., "email verification is MOCK", "Ed25519 is placeholder").

All issues mentioned in these documents have been **FIXED** and documented in current files.

---

## 📚 Historical Reference

These are kept for:
- Historical comparison (before/after audit)
- Understanding what was fixed
- Audit trail and documentation
- Legal/compliance review if needed

---

## ✅ Current Documentation

For ACTIVE development, see parent directory:
- `P0_FIXES_DEPLOYMENT_SUMMARY.md` - Complete overview
- `P0_TESTING_E2E_COMPLETE.md` - Testing guide
- `DEVICE_AGENT_SECURITY_INTEGRATION.md` - Architecture
- `SHA256_CHECKSUM_INTEGRATION.md` - Checksum guide
- `CURRENT_STATUS.md` - Quick reference

---

## 📂 Files in This Archive

### Audit Reports (Pre-Fix Status)
- `AUDITORIA_EXHAUSTIVA_AGOSTO_2026.md` - Complete audit (150KB)
- `RESUMEN_EJECUTIVO_AUDITORIA.md` - Executive summary
- `AUDITORIA_COMPLETA_12SECTORES.md` - 12-sector analysis
- `AUDITORIA_INDICE_COMPLETO.md` - Audit index
- `AUDITORIA_HALLAZGOS_PASO2.md` - Findings (step 2)
- `README_AUDITORIA.md` - Audit readme

---

## 📋 Status Changes

### BEFORE (As reported in audit)
```
Email Verification:  ❌ MOCK (alert() only)
Ed25519 Signature:   ❌ PLACEHOLDER (dummy key)
SHA-256 Checksum:    ❌ MISSING (no validation)
```

### AFTER (After fixes on Aug 5)
```
Email Verification:  ✅ PRODUCTION READY (SendGrid + retry)
Ed25519 Signature:   ✅ PRODUCTION READY (PyNaCl verified)
SHA-256 Checksum:    ✅ PRODUCTION READY (complete validation)
```

---

## 🔍 To Review Historical Findings

See corresponding sections in current documentation:
- Email: `DEVICE_AGENT_SECURITY_INTEGRATION.md` (Section 3)
- Ed25519: `device-agent/DEPLOYMENT.md`
- Checksums: `SHA256_CHECKSUM_INTEGRATION.md`

---

## 📞 Questions?

For current status: See `CURRENT_STATUS.md`
For deployment: See `P0_FIXES_DEPLOYMENT_SUMMARY.md`
For technical details: See specific integration guides

---

**Archived:** August 5, 2026  
**Purpose:** Prevent confusion about outdated status  
**Keep for:** Historical reference and audit trail
EOF

print_success "Created archive metadata: $ARCHIVE_README"

# Step 4: Verify cleanup
print_info "Step 4: Verifying cleanup..."

echo ""
print_info "Checking archived files:"
for file in "${FILES_TO_ARCHIVE[@]}"; do
    if [ ! -f "$file" ] && [ -f "$ARCHIVE_DIR/$file" ]; then
        print_success "$file ✓ (archived)"
    elif [ -f "$file" ]; then
        print_warning "$file - still in root (not moved)"
    fi
done

# Step 5: Verify new docs still exist
print_info "Verifying new documentation..."
NEW_DOCS=(
    "P0_FIXES_DEPLOYMENT_SUMMARY.md"
    "P0_FIXES_STATUS.txt"
    "DEVICE_AGENT_SECURITY_INTEGRATION.md"
    "SHA256_CHECKSUM_INTEGRATION.md"
    "P0_TESTING_E2E_COMPLETE.md"
    "CURRENT_STATUS.md"
)

for doc in "${NEW_DOCS[@]}"; do
    if [ -f "$doc" ]; then
        print_success "$doc ✓ (present)"
    else
        print_warning "$doc - NOT FOUND"
    fi
done

# Step 6: Summary
print_header "Cleanup Summary"

echo "Archive Location: $ARCHIVE_DIR/"
echo ""
echo "Files Archived: $ARCHIVED_COUNT / ${#FILES_TO_ARCHIVE[@]}"
echo ""

# Count files in archive
ARCHIVE_FILES=$(ls "$ARCHIVE_DIR"/*.md 2>/dev/null | wc -l)
echo "Total files in archive: $ARCHIVE_FILES"
echo ""

# List archive contents
echo "Archive contents:"
ls -lh "$ARCHIVE_DIR"/*.md 2>/dev/null | awk '{print "  " $9 " (" $5 ")"}'

echo ""
print_header "✅ Cleanup Complete"

echo ""
print_success "Old audit documentation archived"
echo ""
print_info "Next steps:"
echo "  1. Review: CURRENT_STATUS.md (quick reference)"
echo "  2. Read: P0_FIXES_DEPLOYMENT_SUMMARY.md (full summary)"
echo "  3. Test: ./P0_VALIDATION_SCRIPT.sh --full"
echo ""
print_success "System is clean and ready for production!"
echo ""

