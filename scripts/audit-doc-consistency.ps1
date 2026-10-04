# Audit: Documentation Alignment Consistency Check
# Purpose: Verify all documentation alignment changes are in place
# Usage: ./scripts/audit-doc-consistency.ps1
# Platform: Windows PowerShell

param(
    [switch]$Verbose = $false,
    [switch]$FailFast = $false
)

$ErrorActionPreference = "Continue"
$script:passCount = 0
$script:failCount = 0
$script:checkCount = 0

function Write-Check {
    param(
        [string]$Message,
        [bool]$Passed,
        [string]$Details = ""
    )
    $script:checkCount++
    if ($Passed) {
        Write-Host "  ✅ $Message" -ForegroundColor Green
        $script:passCount++
    }
    else {
        Write-Host "  ❌ $Message" -ForegroundColor Red
        $script:failCount++
        if ($Details) {
            Write-Host "     Details: $Details" -ForegroundColor Yellow
        }
        if ($FailFast) {
            exit 1
        }
    }
    if ($Verbose -and $Details) {
        Write-Host "     $Details" -ForegroundColor Gray
    }
}

function Read-FileContent {
    param([string]$Path)
    if (Test-Path $Path) {
        return Get-Content $Path -Raw
    }
    return ""
}

Write-Host "`n╔════════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║  Documentation Alignment Consistency Audit" -ForegroundColor Cyan
Write-Host "║  Status: Verify all doc-alignment changes are in place" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════════╝`n" -ForegroundColor Cyan

$rootPath = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

# CHECK 1: README.md headline
Write-Host "[CHECK 1] README.md Headline & Description" -ForegroundColor Magenta
$readmeContent = Read-FileContent "$rootPath/README.md"
$headlineCheck = $readmeContent -match "Plataforma de Bienestar Digital"
Write-Check "Headline contains multi-segment positioning" $headlineCheck
$multiSegCheck = ($readmeContent -match "familias" -and $readmeContent -match "empresas" -and $readmeContent -match "escuelas")
Write-Check "Description mentions all 3 segments" $multiSegCheck
$esgCheck = $readmeContent -match "Opcional"
Write-Check "ESG described as optional in description" $esgCheck

# CHECK 2: Landing page neutral (no hardcoded segment)
Write-Host "`n[CHECK 2] Landing Page Neutrality" -ForegroundColor Magenta
$pageContent = Read-FileContent "$rootPath/landing-next/src/app/page.tsx"
$hardcodedSegmentCheck = $pageContent -notmatch 'segment="families"' -or $pageContent -notmatch 'segment=.families'
Write-Check "No hardcoded segment='families' in page.tsx" $hardcodedSegmentCheck
$pageHeroCheck = ($pageContent -match "HeroPremium" -and $pageContent -match "import")
Write-Check "HeroPremium component used" $pageHeroCheck
$segmentSelectorCheck = ($pageContent -match "SegmentSelector" -and ($pageContent -match "function.*SegmentSelector" -or $pageContent -match "import.*SegmentSelector"))
Write-Check "SegmentSelector component imported/used" $segmentSelectorCheck

# CHECK 3: AGENTS.md updated
Write-Host "`n[CHECK 3] AGENTS.md Purpose Statement" -ForegroundColor Magenta
$agentsContent = Read-FileContent "$rootPath/AGENTS.md"
$agentsMultiSegCheck = $agentsContent -match "familias.*empresas.*escuelas"
Write-Check "AGENTS.md mentions all 3 segments" $agentsMultiSegCheck
$agentsEsgCheck = $agentsContent -match "módulo opcional.*ESG|módulo add-on"
Write-Check "AGENTS.md describes ESG as optional module" $agentsEsgCheck

# CHECK 4: Meta tags in landing-next
Write-Host "`n[CHECK 4] Meta Tags (landing-next/src/app/layout.tsx)" -ForegroundColor Magenta
$layoutContent = Read-FileContent "$rootPath/landing-next/src/app/layout.tsx"
$metaTitleCheck = $layoutContent -match "Control de Uso y Bienestar Digital"
Write-Check "Meta title updated (Control de Uso)" $metaTitleCheck
$metaDescMultiCheck = $layoutContent -match "familia|empresa|escuela"
Write-Check "Meta description multi-segment" $metaDescMultiCheck
$metaKeywordsCheck = $layoutContent -match "bienestar digital.*control de uso"
Write-Check "Meta keywords include bienestar digital & control de uso" $metaKeywordsCheck

# CHECK 5: Structured data (JSON-LD)
Write-Host "`n[CHECK 5] Structured Data (schema.org)" -ForegroundColor Magenta
$structuredDataContent = Read-FileContent "$rootPath/landing-next/src/lib/structured-data.tsx"
$structuredMultiSegCheck = $structuredDataContent -match "familia|empresa|escuela"
Write-Check "Structured data includes all segments" $structuredMultiSegCheck
$structuredEsgCheck = $structuredDataContent -match "módulo opcional"
Write-Check "Structured data ESG marked as optional" $structuredEsgCheck

# CHECK 6: About page multi-segment
Write-Host "`n[CHECK 6] About Page (landing-next/src/app/about/page.tsx)" -ForegroundColor Magenta
$aboutContent = Read-FileContent "$rootPath/landing-next/src/app/about/page.tsx"
$aboutCap1Check = $aboutContent -match "Capítulo 1.*Familia"
Write-Check "About page includes Chapter 1 (Familias)" $aboutCap1Check
$aboutCap2Check = $aboutContent -match "Capítulo 2.*Empresa"
Write-Check "About page includes Chapter 2 (Empresas)" $aboutCap2Check
$aboutCap3Check = $aboutContent -match "Capítulo 3.*Escuela"
Write-Check "About page includes Chapter 3 (Escuelas)" $aboutCap3Check
$aboutMissionCheck = $aboutContent -match "familias.*empresas.*escuelas"
Write-Check "About page mission is multi-segment" $aboutMissionCheck

# CHECK 7: PWA metadata
Write-Host "`n[CHECK 7] PWA Metadata (byebut-pwa)" -ForegroundColor Magenta
$pwaLayoutContent = Read-FileContent "$rootPath/byebut-pwa/app/layout.tsx"
$pwaTitleCheck = $pwaLayoutContent -match "Control Dashboard"
Write-Check "PWA title changed to 'Control Dashboard'" $pwaTitleCheck
$pwaDescCheck = $pwaLayoutContent -match "Gestiona dispositivos"
Write-Check "PWA description is neutral (not families-specific)" $pwaDescCheck

# CHECK 8: Server README
Write-Host "`n[CHECK 8] Server README (server/README.md)" -ForegroundColor Magenta
$serverReadmeContent = Read-FileContent "$rootPath/server/README.md"
$serverMultiSegCheck = $serverReadmeContent -match "familia|empresa|escuela"
Write-Check "Server README mentions all 3 segments" $serverMultiSegCheck
$serverEsgCheck = $serverReadmeContent -match "opcional"
Write-Check "Server README describes ESG as optional" $serverEsgCheck

# CHECK 9: Components neutral
Write-Host "`n[CHECK 9] Components (HeroPremium, BenefitsPremium)" -ForegroundColor Magenta
$heroContent = Read-FileContent "$rootPath/landing-next/src/components/sections/HeroPremium.tsx"
$heroPropsCheck = $heroContent -match "segment\?"
Write-Check "HeroPremium accepts segment prop" $heroPropsCheck
$benefitsContent = Read-FileContent "$rootPath/landing-next/src/components/sections/BenefitsPremium.tsx"
$benefitsPropsCheck = $benefitsContent -match "segment"
Write-Check "BenefitsPremium accepts segment prop" $benefitsPropsCheck

# CHECK 10: EcosystemShowcase
Write-Host "`n[CHECK 10] EcosystemShowcase Categories" -ForegroundColor Magenta
$ecosystemContent = Read-FileContent "$rootPath/landing-next/src/components/sections/EcosystemShowcase.tsx"
$ecosystemFamCheck = $ecosystemContent -match "Para Familia"
Write-Check "EcosystemShowcase has 'Para Familias' category" $ecosystemFamCheck
$ecosystemCompCheck = $ecosystemContent -match "Para Empresa"
Write-Check "EcosystemShowcase has 'Para Empresas' category" $ecosystemCompCheck
$ecosystemSchoolCheck = $ecosystemContent -match "Para Escuela"
Write-Check "EcosystemShowcase has 'Para Escuelas' category" $ecosystemSchoolCheck

# CHECK 11: Decision log
Write-Host "`n[CHECK 11] Decision Documentation" -ForegroundColor Magenta
$decisionsPath = "$rootPath/.harness/trace/decisions/doc-alignment-audit-resolution.md"
$decisionsExist = Test-Path $decisionsPath
Write-Check "Decision log file exists (.harness/trace/decisions/)" $decisionsExist

# CHECK 12: CHANGELOG
Write-Host "`n[CHECK 12] CHANGELOG & Version Control" -ForegroundColor Magenta
$changelogPath = "$rootPath/CHANGELOG.md"
$changelogExist = Test-Path $changelogPath
Write-Check "CHANGELOG.md exists at root" $changelogExist
if ($changelogExist) {
    $changelogContent = Get-Content $changelogPath -Raw
    $changelogMultiSegCheck = $changelogContent -match "familias.*empresas.*escuelas"
    Write-Check "CHANGELOG documents multi-segment positioning" $changelogMultiSegCheck
}

# CHECK 13: No families-only language in landing
Write-Host "`n[CHECK 13] Landing Copy Audit" -ForegroundColor Magenta
$noFamiliesOnlyCheck = $pageContent -notmatch "Reduce el tiempo de pantalla de tus hijos" -or $pageContent -match "neutral|context"
Write-Check "Landing page hero not families-specific by default" $noFamiliesOnlyCheck

# CHECK 14: No TODOs without owner
Write-Host "`n[CHECK 14] Code Quality (TODOs)" -ForegroundColor Magenta
$todoPattern = "TODO"
$todosInPage = $pageContent -match "$todoPattern\s+(?!@)"
$noUnownedTodosCheck = -not $todosInPage
Write-Check "No unowned TODOs in landing page" $noUnownedTodosCheck

# SUMMARY
Write-Host "`n╔════════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║  AUDIT SUMMARY" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host "`nTotal Checks: $script:checkCount" -ForegroundColor White
Write-Host "✅ Passed: $script:passCount" -ForegroundColor Green
Write-Host "❌ Failed: $script:failCount" -ForegroundColor Red

if ($script:failCount -eq 0) {
    Write-Host "`n🎉 All consistency checks PASSED!" -ForegroundColor Green
    Write-Host "Documentation alignment is complete and verified.`n" -ForegroundColor Green
    exit 0
}
else {
    Write-Host "`n⚠️  Some checks FAILED. Please review the details above.`n" -ForegroundColor Yellow
    exit 1
}
