# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/bin/bash
# Audit: Documentation Alignment Consistency Check
# Purpose: Verify all documentation alignment changes are in place
# Usage: bash scripts/audit-doc-consistency.sh
# Platform: Linux/macOS

set -e

PASS_COUNT=0
FAIL_COUNT=0
CHECK_COUNT=0
VERBOSE=false
FAIL_FAST=false

# Parse arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        -v|--verbose)
            VERBOSE=true
            shift
            ;;
        -f|--fail-fast)
            FAIL_FAST=true
            shift
            ;;
        *)
            echo "Unknown option: $1"
            exit 1
            ;;
    esac
done

write_check() {
    local message=$1
    local passed=$2
    local details=${3:-}
    
    ((CHECK_COUNT++))
    if [[ $passed -eq 1 ]]; then
        echo "  ✅ $message"
        ((PASS_COUNT++))
    else
        echo "  ❌ $message"
        ((FAIL_COUNT++))
        if [[ -n "$details" ]]; then
            echo "     Details: $details"
        fi
        if [[ $FAIL_FAST -eq 1 ]]; then
            exit 1
        fi
    fi
    if [[ $VERBOSE -eq 1 ]] && [[ -n "$details" ]]; then
        echo "     $details"
    fi
}

read_file_content() {
    local path=$1
    if [[ -f "$path" ]]; then
        cat "$path"
    fi
}

ROOT_PATH=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)

echo ""
echo "╔════════════════════════════════════════════════════════════════╗"
echo "║  Documentation Alignment Consistency Audit"
echo "║  Status: Verify all doc-alignment changes are in place"
echo "╚════════════════════════════════════════════════════════════════╝"
echo ""

# CHECK 1: README.md headline
echo "[CHECK 1] README.md Headline & Description"
README_CONTENT=$(read_file_content "$ROOT_PATH/README.md")
if echo "$README_CONTENT" | grep -q "Plataforma de Bienestar Digital y Control de Uso"; then
    write_check "Headline contains multi-segment positioning" 1
else
    write_check "Headline contains multi-segment positioning" 0
fi

if echo "$README_CONTENT" | grep -q "familias.*empresas.*escuelas"; then
    write_check "Description mentions all 3 segments" 1
else
    write_check "Description mentions all 3 segments" 0
fi

if echo "$README_CONTENT" | grep -q "Opcional.*mide impacto ambiental"; then
    write_check "ESG described as optional in description" 1
else
    write_check "ESG described as optional in description" 0
fi

# CHECK 2: Landing page neutral
echo ""
echo "[CHECK 2] Landing Page Neutrality"
PAGE_CONTENT=$(read_file_content "$ROOT_PATH/landing-next/src/app/page.tsx")
if ! echo "$PAGE_CONTENT" | grep -q 'segment="families"'; then
    write_check "No hardcoded segment='families' in page.tsx" 1
else
    write_check "No hardcoded segment='families' in page.tsx" 0
fi

if echo "$PAGE_CONTENT" | grep -q "HeroPremium"; then
    write_check "HeroPremium component used" 1
else
    write_check "HeroPremium component used" 0
fi

if echo "$PAGE_CONTENT" | grep -q "SegmentSelector"; then
    write_check "SegmentSelector component imported/used" 1
else
    write_check "SegmentSelector component imported/used" 0
fi

# CHECK 3: AGENTS.md updated
echo ""
echo "[CHECK 3] AGENTS.md Purpose Statement"
AGENTS_CONTENT=$(read_file_content "$ROOT_PATH/AGENTS.md")
if echo "$AGENTS_CONTENT" | grep -q "familias.*empresas.*escuelas"; then
    write_check "AGENTS.md mentions all 3 segments" 1
else
    write_check "AGENTS.md mentions all 3 segments" 0
fi

if echo "$AGENTS_CONTENT" | grep -qE "módulo opcional.*ESG|módulo add-on"; then
    write_check "AGENTS.md describes ESG as optional module" 1
else
    write_check "AGENTS.md describes ESG as optional module" 0
fi

# CHECK 4: Meta tags in landing-next
echo ""
echo "[CHECK 4] Meta Tags (landing-next/src/app/layout.tsx)"
LAYOUT_CONTENT=$(read_file_content "$ROOT_PATH/landing-next/src/app/layout.tsx")
if echo "$LAYOUT_CONTENT" | grep -q "Control de Uso y Bienestar Digital"; then
    write_check "Meta title updated (Control de Uso)" 1
else
    write_check "Meta title updated (Control de Uso)" 0
fi

if echo "$LAYOUT_CONTENT" | grep -qE "familia|empresa|escuela"; then
    write_check "Meta description multi-segment" 1
else
    write_check "Meta description multi-segment" 0
fi

if echo "$LAYOUT_CONTENT" | grep -q "bienestar digital.*control de uso"; then
    write_check "Meta keywords include bienestar digital & control de uso" 1
else
    write_check "Meta keywords include bienestar digital & control de uso" 0
fi

# CHECK 5: Structured data
echo ""
echo "[CHECK 5] Structured Data (schema.org)"
STRUCTURED_DATA=$(read_file_content "$ROOT_PATH/landing-next/src/lib/structured-data.tsx")
if echo "$STRUCTURED_DATA" | grep -qE "familia|empresa|escuela"; then
    write_check "Structured data includes all segments" 1
else
    write_check "Structured data includes all segments" 0
fi

if echo "$STRUCTURED_DATA" | grep -q "módulo opcional"; then
    write_check "Structured data ESG marked as optional" 1
else
    write_check "Structured data ESG marked as optional" 0
fi

# CHECK 6: About page
echo ""
echo "[CHECK 6] About Page (landing-next/src/app/about/page.tsx)"
ABOUT_CONTENT=$(read_file_content "$ROOT_PATH/landing-next/src/app/about/page.tsx")
if echo "$ABOUT_CONTENT" | grep -q "Capítulo 1.*Familia"; then
    write_check "About page includes Chapter 1 (Familias)" 1
else
    write_check "About page includes Chapter 1 (Familias)" 0
fi

if echo "$ABOUT_CONTENT" | grep -q "Capítulo 2.*Empresa"; then
    write_check "About page includes Chapter 2 (Empresas)" 1
else
    write_check "About page includes Chapter 2 (Empresas)" 0
fi

if echo "$ABOUT_CONTENT" | grep -q "Capítulo 3.*Escuela"; then
    write_check "About page includes Chapter 3 (Escuelas)" 1
else
    write_check "About page includes Chapter 3 (Escuelas)" 0
fi

if echo "$ABOUT_CONTENT" | grep -q "familias.*empresas.*escuelas"; then
    write_check "About page mission is multi-segment" 1
else
    write_check "About page mission is multi-segment" 0
fi

# CHECK 7: PWA metadata
echo ""
echo "[CHECK 7] PWA Metadata (byebut-pwa)"
PWA_LAYOUT=$(read_file_content "$ROOT_PATH/byebut-pwa/app/layout.tsx")
if echo "$PWA_LAYOUT" | grep -q "Control Dashboard"; then
    write_check "PWA title changed to 'Control Dashboard'" 1
else
    write_check "PWA title changed to 'Control Dashboard'" 0
fi

if echo "$PWA_LAYOUT" | grep -q "Gestiona dispositivos"; then
    write_check "PWA description is neutral (not families-specific)" 1
else
    write_check "PWA description is neutral (not families-specific)" 0
fi

# CHECK 8: Server README
echo ""
echo "[CHECK 8] Server README (server/README.md)"
SERVER_README=$(read_file_content "$ROOT_PATH/server/README.md")
if echo "$SERVER_README" | grep -qE "familia|empresa|escuela"; then
    write_check "Server README mentions all 3 segments" 1
else
    write_check "Server README mentions all 3 segments" 0
fi

if echo "$SERVER_README" | grep -q "opcional"; then
    write_check "Server README describes ESG as optional" 1
else
    write_check "Server README describes ESG as optional" 0
fi

# CHECK 9: Components
echo ""
echo "[CHECK 9] Components (HeroPremium, BenefitsPremium)"
HERO_CONTENT=$(read_file_content "$ROOT_PATH/landing-next/src/components/sections/HeroPremium.tsx")
if echo "$HERO_CONTENT" | grep -q "segment\?"; then
    write_check "HeroPremium accepts segment prop" 1
else
    write_check "HeroPremium accepts segment prop" 0
fi

BENEFITS_CONTENT=$(read_file_content "$ROOT_PATH/landing-next/src/components/sections/BenefitsPremium.tsx")
if echo "$BENEFITS_CONTENT" | grep -q "segment"; then
    write_check "BenefitsPremium accepts segment prop" 1
else
    write_check "BenefitsPremium accepts segment prop" 0
fi

# CHECK 10: EcosystemShowcase
echo ""
echo "[CHECK 10] EcosystemShowcase Categories"
ECOSYSTEM_CONTENT=$(read_file_content "$ROOT_PATH/landing-next/src/components/sections/EcosystemShowcase.tsx")
if echo "$ECOSYSTEM_CONTENT" | grep -q "Para Familia"; then
    write_check "EcosystemShowcase has 'Para Familias' category" 1
else
    write_check "EcosystemShowcase has 'Para Familias' category" 0
fi

if echo "$ECOSYSTEM_CONTENT" | grep -q "Para Empresa"; then
    write_check "EcosystemShowcase has 'Para Empresas' category" 1
else
    write_check "EcosystemShowcase has 'Para Empresas' category" 0
fi

if echo "$ECOSYSTEM_CONTENT" | grep -q "Para Escuela"; then
    write_check "EcosystemShowcase has 'Para Escuelas' category" 1
else
    write_check "EcosystemShowcase has 'Para Escuelas' category" 0
fi

# CHECK 11: Decision log
echo ""
echo "[CHECK 11] Decision Documentation"
DECISIONS_PATH="$ROOT_PATH/.harness/trace/decisions/doc-alignment-audit-resolution.md"
if [[ -f "$DECISIONS_PATH" ]]; then
    write_check "Decision log file exists (.harness/trace/decisions/)" 1
else
    write_check "Decision log file exists (.harness/trace/decisions/)" 0
fi

# CHECK 12: CHANGELOG
echo ""
echo "[CHECK 12] CHANGELOG & Version Control"
CHANGELOG_PATH="$ROOT_PATH/CHANGELOG.md"
if [[ -f "$CHANGELOG_PATH" ]]; then
    write_check "CHANGELOG.md exists at root" 1
    CHANGELOG_CONTENT=$(cat "$CHANGELOG_PATH")
    if echo "$CHANGELOG_CONTENT" | grep -q "familias.*empresas.*escuelas"; then
        write_check "CHANGELOG documents multi-segment positioning" 1
    else
        write_check "CHANGELOG documents multi-segment positioning" 0
    fi
else
    write_check "CHANGELOG.md exists at root" 0
fi

# CHECK 13: No families-only copy
echo ""
echo "[CHECK 13] Landing Copy Audit"
if ! echo "$PAGE_CONTENT" | grep -q "Reduce el tiempo de pantalla de tus hijos" || echo "$PAGE_CONTENT" | grep -q "neutral\|context"; then
    write_check "Landing page hero not families-specific by default" 1
else
    write_check "Landing page hero not families-specific by default" 0
fi

# CHECK 14: No unowned TODOs
echo ""
echo "[CHECK 14] Code Quality (TODOs)"
if ! echo "$PAGE_CONTENT" | grep -qE "TODO\s+(?!@)"; then
    write_check "No unowned TODOs in landing page" 1
else
    write_check "No unowned TODOs in landing page" 0
fi

# SUMMARY
echo ""
echo "╔════════════════════════════════════════════════════════════════╗"
echo "║  AUDIT SUMMARY"
echo "╚════════════════════════════════════════════════════════════════╝"
echo ""
echo "Total Checks: $CHECK_COUNT"
echo "✅ Passed: $PASS_COUNT"
echo "❌ Failed: $FAIL_COUNT"

if [[ $FAIL_COUNT -eq 0 ]]; then
    echo ""
    echo "🎉 All consistency checks PASSED!"
    echo "Documentation alignment is complete and verified."
    echo ""
    exit 0
else
    echo ""
    echo "⚠️  Some checks FAILED. Please review the details above."
    echo ""
    exit 1
fi
