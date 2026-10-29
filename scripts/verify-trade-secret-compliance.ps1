# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

# Script: verify-trade-secret-compliance.ps1
# Purpose: Verify trade secret compliance across the repository
# Usage: .\scripts\verify-trade-secret-compliance.ps1 [-Fix] [-Detailed]
# Options:
#   -Fix: Attempt to fix non-compliant files
#   -Detailed: Show detailed output

[CmdletBinding()]
param(
    [switch]$Fix,
    [switch]$Detailed
)

# Configuration
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir
$ErrorCount = 0
$WarningCount = 0

# Copyright notice patterns
$CopyrightPattern = "# BYEBUT PROPRIETARY - TRADE SECRET"
$JsCopyrightPattern = "// BYEBUT PROPRIETARY - TRADE SECRET"
$HtmlCopyrightPattern = "<!-- BYEBUT PROPRIETARY - TRADE SECRET"

# Sensitive patterns to detect
$SensitivePatterns = @(
    "password\s*=\s*['""]",
    "api_key\s*=\s*['""]",
    "secret\s*=\s*['""]",
    "token\s*=\s*['""]",
    "private_key",
    "aws_access_key",
    "aws_secret_key",
    "stripe_secret",
    "supabase_anon_key",
    "railway_token"
)

# Logging functions
function Log-Info {
    param([string]$Message)
    Write-Host "[INFO] $Message" -ForegroundColor Cyan
}

function Log-Success {
    param([string]$Message)
    Write-Host "[PASS] $Message" -ForegroundColor Green
}

function Log-Warning {
    param([string]$Message)
    Write-Host "[WARNING] $Message" -ForegroundColor Yellow
    $script:WarningCount++
}

function Log-Error {
    param([string]$Message)
    Write-Host "[FAIL] $Message" -ForegroundColor Red
    $script:ErrorCount++
}

function Log-Verbose {
    param([string]$Message)
    if ($Detailed) {
        Write-Host "[VERBOSE] $Message" -ForegroundColor Cyan
    }
}

# Check if file should be excluded
function Should-Exclude {
    param([string]$File)

    $patterns = @(
        "node_modules",
        ".next",
        "dist",
        "build",
        "target",
        "__pycache__",
        ".git",
        "coverage",
        ".min.js",
        ".min.css",
        "generated",
        "vendor",
        ".env.example",
        "LICENSE",
        "README",
        ".venv",
        "venv",
        "site-packages"
    )

    foreach ($pattern in $patterns) {
        if ($File -like "*$pattern*") {
            return $true
        }
    }
    return $false
}

# Check if file has copyright
function Has-Copyright {
    param([string]$File)

    if (-not (Test-Path $File)) {
        return $false
    }

    try {
        $lines = Get-Content $File -First 10 -ErrorAction SilentlyContinue

        # Check first line (no shebang)
        if ($lines[0] -like "*BYEBUT PROPRIETARY*" -or $lines[0] -like "*BYEBUT TRADE SECRET*") {
            return $true
        }

        # Check second line (after shebang)
        if ($lines.Count -gt 1 -and ($lines[1] -like "*BYEBUT PROPRIETARY*" -or $lines[1] -like "*BYEBUT TRADE SECRET*")) {
            return $true
        }

        # Check third line (blank line after shebang)
        if ($lines.Count -gt 2 -and ($lines[2] -like "*BYEBUT PROPRIETARY*" -or $lines[2] -like "*BYEBUT TRADE SECRET*")) {
            return $true
        }
    } catch {
        return $false
    }

    return $false
}

# Verify copyright notices
function Verify-Copyright {
    Log-Info "Verifying copyright notices..."

    $filesWithoutCopyright = 0
    $totalFiles = 0

    # Specific directories to check (exclude .venv and site-packages)
    $directories = @(
        "rust-sidecar\src",
        "server",
        "landing-next\src",
        "device-agent",
        "scripts"
    )

    foreach ($dir in $directories) {
        $dirPath = Join-Path $RepoRoot $dir
        if (-not (Test-Path $dirPath)) {
            continue
        }

        $extensions = @("*.rs", "*.ts", "*.tsx", "*.js", "*.jsx", "*.py", "*.sh")

        foreach ($ext in $extensions) {
            $files = Get-ChildItem -Path $dirPath -Filter $ext -Recurse -File -ErrorAction SilentlyContinue

            foreach ($file in $files) {
                if (Should-Exclude $file.FullName) {
                    Log-Verbose "Excluded: $($file.FullName)"
                    continue
                }

                # Skip Python virtual environment and site-packages
                if ($file.FullName -like "*\.venv*" -or $file.FullName -like "*site-packages*") {
                    Log-Verbose "Excluded (venv): $($file.FullName)"
                    continue
                }

                $totalFiles++

                if (-not (Has-Copyright $file.FullName)) {
                    Log-Error "Missing copyright: $($file.FullName)"
                    $filesWithoutCopyright++
                } else {
                    Log-Verbose "Has copyright: $($file.FullName)"
                }
            }
        }
    }

    if ($filesWithoutCopyright -eq 0) {
        Log-Success "All source files have copyright notices"
    } else {
        Log-Error "$filesWithoutCopyright files missing copyright notices"
    }
}

# Check for sensitive patterns in source files
function Check-SensitivePatterns {
    Log-Info "Checking for sensitive patterns in source files..."

    $sensitiveFiles = 0

    foreach ($pattern in $SensitivePatterns) {
        Log-Verbose "Checking pattern: $pattern"

        $extensions = @("*.rs", "*.ts", "*.tsx", "*.js", "*.jsx", "*.py")

        foreach ($ext in $extensions) {
            $files = Get-ChildItem -Path $RepoRoot -Filter $ext -Recurse -File -ErrorAction SilentlyContinue

            foreach ($file in $files) {
                if (Should-Exclude $file.FullName) {
                    continue
                }

                # Check if it's in .env.example (allowed)
                if ($file.FullName -like "*.env.example*") {
                    Log-Verbose "Found in .env.example (allowed): $($file.FullName)"
                    continue
                }

                $content = Get-Content $file.FullName -Raw -ErrorAction SilentlyContinue
                if ($content -match $pattern) {
                    Log-Warning "Potential sensitive pattern in $($file.FullName): $pattern"
                    $sensitiveFiles++
                }
            }
        }
    }

    if ($sensitiveFiles -eq 0) {
        Log-Success "No sensitive patterns found in source files"
    } else {
        Log-Warning "$sensitiveFiles files contain potential sensitive patterns"
    }
}

# Check for committed secrets
function Check-CommittedSecrets {
    Log-Info "Checking for committed secrets..."

    $secretsFound = 0

    Push-Location $RepoRoot

    try {
        # Check for .env files in git
        $envFiles = git ls-files | Where-Object { $_ -eq ".env" }
        if ($envFiles) {
            Log-Error ".env file is committed to git"
            $secretsFound++
        }

        # Check for .env.local files
        $envLocalFiles = git ls-files | Where-Object { $_ -like "*.env.local" }
        if ($envLocalFiles) {
            Log-Error ".env.local file is committed to git"
            $secretsFound++
        }

        # Check for .pem, .key, .p12 files
        $certExtensions = @("pem", "key", "p12", "pfx", "crt")
        foreach ($ext in $certExtensions) {
            $certFiles = git ls-files | Where-Object { $_ -like "*.$ext" }
            if ($certFiles) {
                Log-Error "Certificate/key file (.$ext) is committed to git"
                $secretsFound++
            }
        }
    } finally {
        Pop-Location
    }

    if ($secretsFound -eq 0) {
        Log-Success "No secrets committed to git"
    } else {
        Log-Error "$secretsFound secrets found in git"
    }
}

# Check .gitignore compliance
function Check-Gitignore {
    Log-Info "Checking .gitignore compliance..."

    $requiredPatterns = @(
        ".env",
        ".env.local",
        "*.pem",
        "*.key",
        "*.p12",
        "secrets/",
        "credentials/"
    )

    $missingPatterns = 0
    $gitignoreContent = Get-Content "$RepoRoot\.gitignore" -ErrorAction SilentlyContinue

    foreach ($pattern in $requiredPatterns) {
        $found = $false
        foreach ($line in $gitignoreContent) {
            if ($line -eq $pattern) {
                $found = $true
                break
            }
        }

        if (-not $found) {
            Log-Warning "Missing in .gitignore: $pattern"
            $missingPatterns++
        }
    }

    if ($missingPatterns -eq 0) {
        Log-Success ".gitignore contains all required patterns"
    } else {
        Log-Warning "$missingPatterns required patterns missing from .gitignore"
    }
}

# Check for backup files
function Check-BackupFiles {
    Log-Info "Checking for backup files..."

    $backupFiles = Get-ChildItem -Path $RepoRoot -Filter "*.backup" -Recurse -File -ErrorAction SilentlyContinue
    $backupFiles += Get-ChildItem -Path $RepoRoot -Filter "*.bak" -Recurse -File -ErrorAction SilentlyContinue
    $backupFiles += Get-ChildItem -Path $RepoRoot -Filter "*~" -Recurse -File -ErrorAction SilentlyContinue

    $backupCount = $backupFiles.Count

    if ($backupCount -eq 0) {
        Log-Success "No backup files found"
    } else {
        Log-Warning "$backupCount backup files found in repository"
    }
}

# Check file permissions
function Check-FilePermissions {
    Log-Info "Checking file permissions..."

    $insecureFiles = 0

    # Note: Windows doesn't have the same permission model as Unix
    # This is a placeholder for future cross-platform support
    Log-Info "File permission check skipped on Windows"
}

# Fix non-compliant files
function Fix-Issues {
    Log-Info "Attempting to fix non-compliant files..."

    if ($Fix) {
        # Run copyright script
        $copyrightScript = "$ScriptDir\add-copyright-notice.ps1"
        if (Test-Path $copyrightScript) {
            Log-Info "Running copyright script..."
            & powershell -ExecutionPolicy Bypass -File $copyrightScript
        } else {
            Log-Error "Copyright script not found"
        }
    } else {
        Log-Info "Fix mode not enabled. Use -Fix to attempt fixes."
    }
}

# Generate report
function Generate-Report {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "Trade Secret Compliance Report" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "Date: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor Cyan
    Write-Host "Repository: $RepoRoot" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Errors: $ErrorCount" -ForegroundColor $(if ($ErrorCount -eq 0) { "Green" } else { "Red" })
    Write-Host "Warnings: $WarningCount" -ForegroundColor $(if ($WarningCount -eq 0) { "Green" } else { "Yellow" })
    Write-Host ""

    if ($ErrorCount -eq 0 -and $WarningCount -eq 0) {
        Log-Success "Trade secret compliance check PASSED"
        return 0
    } elseif ($ErrorCount -eq 0) {
        Log-Warning "Trade secret compliance check PASSED with warnings"
        return 0
    } else {
        Log-Error "Trade secret compliance check FAILED"
        return 1
    }
}

# Main execution
function Main {
    # Check if we're in a git repository
    Push-Location $RepoRoot
    try {
        $gitDir = git rev-parse --git-dir 2>$null
        if (-not $gitDir) {
            Log-Error "Not a git repository"
            exit 1
        }
    } finally {
        Pop-Location
    }

    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "Trade Secret Compliance Check" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""

    # Run checks
    Verify-Copyright
    Check-SensitivePatterns
    Check-CommittedSecrets
    Check-Gitignore
    Check-BackupFiles
    Check-FilePermissions

    # Fix issues if requested
    if ($Fix) {
        Fix-Issues
    }

    # Generate report
    $exitCode = Generate-Report
    exit $exitCode
}

# Run main function
Main
