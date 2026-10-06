#!/bin/bash

# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

# Script: verify-trade-secret-compliance.sh
# Purpose: Verify trade secret compliance across the repository
# Usage: ./scripts/verify-trade-secret-compliance.sh [--fix] [--verbose]
# Options:
#   --fix: Attempt to fix non-compliant files
#   --verbose: Show detailed output

set -e

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
FIX=false
VERBOSE=false
ERRORS=0
WARNINGS=0

# Copyright notice patterns
COPYRIGHT_PATTERN="# BYEBUT PROPRIETARY - TRADE SECRET"
JS_COPYRIGHT_PATTERN="// BYEBUT PROPRIETARY - TRADE SECRET"
HTML_COPYRIGHT_PATTERN="<!-- BYEBUT PROPRIETARY - TRADE SECRET"

# Sensitive patterns to detect
SENSITIVE_PATTERNS=(
    "password\s*=\s*['\"]"
    "api_key\s*=\s*['\"]"
    "secret\s*=\s*['\"]"
    "token\s*=\s*['\"]"
    "private_key"
    "aws_access_key"
    "aws_secret_key"
    "stripe_secret"
    "supabase_anon_key"
    "railway_token"
)

# Colors for output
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
    echo -e "${GREEN}[PASS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
    ((WARNINGS++))
}

log_error() {
    echo -e "${RED}[FAIL]${NC} $1"
    ((ERRORS++))
}

log_verbose() {
    if [ "$VERBOSE" = true ]; then
        echo -e "${BLUE}[VERBOSE]${NC} $1"
    fi
}

# Check if file should be excluded
should_exclude() {
    local file="$1"
    local patterns=(
        "node_modules"
        ".next"
        "dist"
        "build"
        "target"
        "__pycache__"
        ".git"
        "coverage"
        "*.min.js"
        "*.min.css"
        "generated"
        "vendor"
        ".env.example"
        "LICENSE"
        "README"
    )

    for pattern in "${patterns[@]}"; do
        if [[ "$file" == *"$pattern"* ]]; then
            return 0
        fi
    done
    return 1
}

# Check if file has copyright
has_copyright() {
    local file="$1"
    local first_line
    first_line=$(head -n 1 "$file" 2>/dev/null || echo "")

    # Check first line (no shebang)
    if [[ "$first_line" == *"BYEBUT PROPRIETARY"* ]] || [[ "$first_line" == *"BYEBUT TRADE SECRET"* ]]; then
        return 0
    fi

    # Check second line (after shebang)
    local second_line
    second_line=$(head -n 2 "$file" 2>/dev/null | tail -n 1 || echo "")
    if [[ "$second_line" == *"BYEBUT PROPRIETARY"* ]] || [[ "$second_line" == *"BYEBUT TRADE SECRET"* ]]; then
        return 0
    fi

    # Check third line (blank line after shebang)
    local third_line
    third_line=$(head -n 3 "$file" 2>/dev/null | tail -n 1 || echo "")
    if [[ "$third_line" == *"BYEBUT PROPRIETARY"* ]] || [[ "$third_line" == *"BYEBUT TRADE SECRET"* ]]; then
        return 0
    fi

    return 1
}

# Verify copyright notices
verify_copyright() {
    log_info "Verifying copyright notices..."

    local files_without_copyright=0
    local total_files=0

    find "$REPO_ROOT" -type f \( -name "*.rs" -o -name "*.ts" -o -name "*.tsx" -o -name "*.js" -o -name "*.jsx" -o -name "*.py" -o -name "*.sh" \) | while read -r file; do
        if should_exclude "$file"; then
            log_verbose "Excluded: $file"
            continue
        fi

        ((total_files++))

        if ! has_copyright "$file"; then
            log_error "Missing copyright: $file"
            ((files_without_copyright++))
        else
            log_verbose "Has copyright: $file"
        fi
    done

    if [ "$files_without_copyright" -eq 0 ]; then
        log_success "All source files have copyright notices"
    else
        log_error "$files_without_copyright files missing copyright notices"
    fi
}

# Check for sensitive patterns in source files
check_sensitive_patterns() {
    log_info "Checking for sensitive patterns in source files..."

    local sensitive_files=0

    for pattern in "${SENSITIVE_PATTERNS[@]}"; do
        log_verbose "Checking pattern: $pattern"

        while IFS= read -r -d '' file; do
            if should_exclude "$file"; then
                continue
            fi

            if grep -q -i "$pattern" "$file" 2>/dev/null; then
                # Check if it's in .env.example (allowed)
                if [[ "$file" == *".env.example"* ]]; then
                    log_verbose "Found in .env.example (allowed): $file"
                    continue
                fi

                log_warning "Potential sensitive pattern in $file: $pattern"
                ((sensitive_files++))
            fi
        done < <(find "$REPO_ROOT" -type f \( -name "*.rs" -o -name "*.ts" -o -name "*.tsx" -o -name "*.js" -o -name "*.jsx" -o -name "*.py" \) -print0 2>/dev/null || true)
    done

    if [ "$sensitive_files" -eq 0 ]; then
        log_success "No sensitive patterns found in source files"
    else
        log_warning "$sensitive_files files contain potential sensitive patterns"
    fi
}

# Check for committed secrets
check_committed_secrets() {
    log_info "Checking for committed secrets..."

    local secrets_found=0

    # Check for .env files in git
    if git -C "$REPO_ROOT" ls-files | grep -q "^\.env$"; then
        log_error ".env file is committed to git"
        ((secrets_found++))
    fi

    # Check for .env.local files
    if git -C "$REPO_ROOT" ls-files | grep -q "\.env\.local"; then
        log_error ".env.local file is committed to git"
        ((secrets_found++))
    fi

    # Check for .pem, .key, .p12 files
    for ext in pem key p12 pfx crt; do
        if git -C "$REPO_ROOT" ls-files | grep -q "\.$ext$"; then
            log_error "Certificate/key file (.$ext) is committed to git"
            ((secrets_found++))
        fi
    done

    if [ "$secrets_found" -eq 0 ]; then
        log_success "No secrets committed to git"
    else
        log_error "$secrets_found secrets found in git"
    fi
}

# Check .gitignore compliance
check_gitignore() {
    log_info "Checking .gitignore compliance..."

    local required_patterns=(
        ".env"
        ".env.local"
        "*.pem"
        "*.key"
        "*.p12"
        "secrets/"
        "credentials/"
    )

    local missing_patterns=0

    for pattern in "${required_patterns[@]}"; do
        if ! grep -q "^$pattern" "$REPO_ROOT/.gitignore"; then
            log_warning "Missing in .gitignore: $pattern"
            ((missing_patterns++))
        fi
    done

    if [ "$missing_patterns" -eq 0 ]; then
        log_success ".gitignore contains all required patterns"
    else
        log_warning "$missing_patterns required patterns missing from .gitignore"
    fi
}

# Check for backup files
check_backup_files() {
    log_info "Checking for backup files..."

    local backup_count=0

    backup_count=$(find "$REPO_ROOT" -name "*.backup" -o -name "*.bak" -o -name "*~" 2>/dev/null | wc -l)

    if [ "$backup_count" -eq 0 ]; then
        log_success "No backup files found"
    else
        log_warning "$backup_count backup files found in repository"
    fi
}

# Check file permissions
check_file_permissions() {
    log_info "Checking file permissions..."

    local insecure_files=0

    # Check for world-readable private files
    find "$REPO_ROOT" -type f \( -name "*.key" -o -name "*.pem" -o -name "*.p12" \) -perm -o=r 2>/dev/null | while read -r file; do
        log_warning "Insecure permissions (world-readable): $file"
        ((insecure_files++))
    done

    if [ "$insecure_files" -eq 0 ]; then
        log_success "No insecure file permissions found"
    else
        log_warning "$insecure_files files have insecure permissions"
    fi
}

# Fix non-compliant files
fix_issues() {
    log_info "Attempting to fix non-compliant files..."

    if [ "$FIX" = true ]; then
        # Run copyright script
        if [ -f "$SCRIPT_DIR/add-copyright-notice.sh" ]; then
            log_info "Running copyright script..."
            bash "$SCRIPT_DIR/add-copyright-notice.sh"
        else
            log_error "Copyright script not found"
        fi
    else
        log_info "Fix mode not enabled. Use --fix to attempt fixes."
    fi
}

# Generate report
generate_report() {
    echo ""
    echo "========================================"
    echo "Trade Secret Compliance Report"
    echo "========================================"
    echo "Date: $(date)"
    echo "Repository: $REPO_ROOT"
    echo ""
    echo "Errors: $ERRORS"
    echo "Warnings: $WARNINGS"
    echo ""

    if [ "$ERRORS" -eq 0 ] && [ "$WARNINGS" -eq 0 ]; then
        log_success "Trade secret compliance check PASSED"
        return 0
    elif [ "$ERRORS" -eq 0 ]; then
        log_warning "Trade secret compliance check PASSED with warnings"
        return 0
    else
        log_error "Trade secret compliance check FAILED"
        return 1
    fi
}

# Main execution
main() {
    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --fix)
                FIX=true
                shift
                ;;
            --verbose|-v)
                VERBOSE=true
                shift
                ;;
            --help|-h)
                echo "Usage: $0 [--fix] [--verbose]"
                echo "  --fix: Attempt to fix non-compliant files"
                echo "  --verbose: Show detailed output"
                exit 0
                ;;
            *)
                log_error "Unknown option: $1"
                exit 1
                ;;
        esac
    done

    # Check if we're in a git repository
    if ! git -C "$REPO_ROOT" rev-parse --git-dir > /dev/null 2>&1; then
        log_error "Not a git repository"
        exit 1
    fi

    echo "========================================"
    echo "Trade Secret Compliance Check"
    echo "========================================"
    echo ""

    # Run checks
    verify_copyright
    check_sensitive_patterns
    check_committed_secrets
    check_gitignore
    check_backup_files
    check_file_permissions

    # Fix issues if requested
    if [ "$FIX" = true ]; then
        fix_issues
    fi

    # Generate report
    generate_report
}

# Run main function
main "$@"
