#!/bin/bash

# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

# Script: add-copyright-notice.sh
# Purpose: Add copyright notice to all source files in the repository
# Usage: ./scripts/add-copyright-notice.sh [--dry-run]
# Options:
#   --dry-run: Show changes without applying them

set -e

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
DRY_RUN=false

# Copyright notice for different file types
COPYRIGHT_NOTICE="# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited."

JS_COPYRIGHT="// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited."

HTML_COPYRIGHT="<!-- BYEBUT PROPRIETARY - TRADE SECRET
Copyright (c) 2026 ByeBut. All rights reserved.
Unauthorized use, distribution, or modification is strictly prohibited. -->"

# File patterns to process
INCLUDE_PATTERNS=(
    "rust-sidecar/src/**/*.rs"
    "server/**/*.ts"
    "server/**/*.js"
    "landing-next/src/**/*.ts"
    "landing-next/src/**/*.tsx"
    "landing-next/src/**/*.js"
    "landing-next/src/**/*.jsx"
    "device-agent/**/*.py"
    "scripts/**/*.sh"
    "scripts/**/*.py"
)

# File patterns to exclude
EXCLUDE_PATTERNS=(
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
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if file should be excluded
should_exclude() {
    local file="$1"
    for pattern in "${EXCLUDE_PATTERNS[@]}"; do
        if [[ "$file" == *"$pattern"* ]]; then
            return 0
        fi
    done
    return 1
}

# Check if file already has copyright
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

# Get appropriate copyright notice for file type
get_copyright() {
    local file="$1"
    local ext="${file##*.}"

    case "$ext" in
        rs|py|sh)
            echo "$COPYRIGHT_NOTICE"
            ;;
        ts|tsx|js|jsx)
            echo "$JS_COPYRIGHT"
            ;;
        html|htm|vue)
            echo "$HTML_COPYRIGHT"
            ;;
        *)
            echo "$COPYRIGHT_NOTICE"
            ;;
    esac
}

# Add copyright to file
add_copyright() {
    local file="$1"
    local copyright
    copyright=$(get_copyright "$file")

    if should_exclude "$file"; then
        log_warning "Excluded: $file"
        return
    fi

    if has_copyright "$file"; then
        log_info "Already has copyright: $file"
        return
    fi

    if [ "$DRY_RUN" = true ]; then
        log_info "[DRY RUN] Would add copyright to: $file"
        echo "  Would add:"
        echo "$copyright" | head -n 2
        return
    fi

    # Create backup
    local backup="${file}.backup"
    cp "$file" "$backup"

    # Check if file has a shebang (must be on first line)
    local first_line
    first_line=$(head -n 1 "$file")
    local has_shebang=false
    [[ "$first_line" == "#!"* ]] && has_shebang=true

    if [ "$has_shebang" = true ]; then
        # Add copyright after shebang
        {
            head -n 1 "$file"
            echo ""
            echo "$copyright"
            echo ""
            tail -n +2 "$file"
        } > "${file}.tmp"
    else
        # Add copyright to beginning of file
        {
            echo "$copyright"
            echo ""
            cat "$file"
        } > "${file}.tmp"
    fi

    mv "${file}.tmp" "$file"
    rm "$backup"

    log_success "Added copyright to: $file"
}

# Process all files
process_files() {
    local count=0
    local modified=0

    log_info "Starting copyright notice addition..."
    log_info "Repository root: $REPO_ROOT"

    cd "$REPO_ROOT"

    # Find files using find command
    for pattern in "${INCLUDE_PATTERNS[@]}"; do
        while IFS= read -r -d '' file; do
            ((count++))
            if ! has_copyright "$file" && ! should_exclude "$file"; then
                add_copyright "$file"
                ((modified++))
            elif has_copyright "$file"; then
                log_info "Skipped (already has copyright): $file"
            fi
        done < <(find . -path "./$pattern" -type f -print0 2>/dev/null || true)
    done

    echo ""
    log_info "Summary:"
    log_info "  Total files scanned: $count"
    log_info "  Files modified: $modified"

    if [ "$DRY_RUN" = true ]; then
        log_warning "DRY RUN MODE - No files were actually modified"
    fi
}

# Main execution
main() {
    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --dry-run)
                DRY_RUN=true
                shift
                ;;
            --help|-h)
                echo "Usage: $0 [--dry-run]"
                echo "  --dry-run: Show changes without applying them"
                exit 0
                ;;
            *)
                log_error "Unknown option: $1"
                exit 1
                ;;
        esac
    done

    # Check if we're in the right directory
    if [ ! -f "$REPO_ROOT/AGENTS.md" ]; then
        log_error "AGENTS.md not found. Are you in the correct repository?"
        exit 1
    fi

    process_files
}

# Run main function
main "$@"
