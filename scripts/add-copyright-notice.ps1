# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

# Script: add-copyright-notice.ps1
# Purpose: Add copyright notice to all source files in the repository
# Usage: .\scripts\add-copyright-notice.ps1 [-DryRun]
# Options:
#   -DryRun: Show changes without applying them

[CmdletBinding()]
param(
    [switch]$DryRun
)

# Configuration
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir

# Copyright notice for different file types
$CopyrightNotice = @"
# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.
"@

$JsCopyright = @"
// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.
"@

$HtmlCopyright = @"
<!-- BYEBUT PROPRIETARY - TRADE SECRET
Copyright (c) 2026 ByeBut. All rights reserved.
Unauthorized use, distribution, or modification is strictly prohibited. -->
"@

# File patterns to process
$IncludePatterns = @(
    "rust-sidecar\**\*.rs",
    "server\**\*.ts",
    "server\**\*.js",
    "landing-next\**\*.ts",
    "landing-next\**\*.tsx",
    "landing-next\**\*.js",
    "landing-next\**\*.jsx",
    "device-agent\**\*.py",
    "device-agent\**\*.sh",
    "scripts\**\*.sh",
    "scripts\**\*.py",
    "scripts\**\*.ts",
    "scripts\**\*.js"
)

# File patterns to exclude
$ExcludePatterns = @(
    "node_modules",
    ".next",
    "dist",
    "build",
    "target",
    "__pycache__",
    ".git",
    "coverage",
    "*.min.js",
    "*.min.css",
    "generated",
    "vendor"
)

# Logging functions
function Log-Info {
    param([string]$Message)
    Write-Host "[INFO] $Message" -ForegroundColor Cyan
}

function Log-Success {
    param([string]$Message)
    Write-Host "[SUCCESS] $Message" -ForegroundColor Green
}

function Log-Warning {
    param([string]$Message)
    Write-Host "[WARNING] $Message" -ForegroundColor Yellow
}

function Log-Error {
    param([string]$Message)
    Write-Host "[ERROR] $Message" -ForegroundColor Red
}

# Check if file should be excluded
function Should-Exclude {
    param([string]$File)

    foreach ($pattern in $ExcludePatterns) {
        if ($File -like "*$pattern*") {
            return $true
        }
    }
    return $false
}

# Check if file already has copyright
function Has-Copyright {
    param([string]$File)

    if (-not (Test-Path $File)) {
        return $false
    }

    try {
        $firstLine = Get-Content $File -First 1 -ErrorAction SilentlyContinue
        if ($firstLine -like "*BYEBUT PROPRIETARY*" -or $firstLine -like "*BYEBUT TRADE SECRET*") {
            return $true
        }
    } catch {
        return $false
    }

    return $false
}

# Get appropriate copyright notice for file type
function Get-Copyright {
    param([string]$File)

    $ext = [System.IO.Path]::GetExtension($File).Trim('.')

    switch ($ext) {
        "rs" { return $CopyrightNotice }
        "py" { return $CopyrightNotice }
        "sh" { return $CopyrightNotice }
        "ts" { return $JsCopyright }
        "tsx" { return $JsCopyright }
        "js" { return $JsCopyright }
        "jsx" { return $JsCopyright }
        "html" { return $HtmlCopyright }
        "htm" { return $HtmlCopyright }
        "vue" { return $HtmlCopyright }
        default { return $CopyrightNotice }
    }
}

# Add copyright to file
function Add-Copyright {
    param([string]$File)

    if (Should-Exclude $File) {
        Log-Warning "Excluded: $File"
        return
    }

    if (Has-Copyright $File) {
        Log-Info "Already has copyright: $File"
        return
    }

    $copyright = Get-Copyright $File

    if ($DryRun) {
        Log-Info "[DRY RUN] Would add copyright to: $File"
        Write-Host "  Would add:" -ForegroundColor Gray
        $copyrightLines = $copyright -split "`n"
        $copyrightLines | Select-Object -First 2 | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }
        return
    }

    try {
        # Read file content
        $content = Get-Content $File -Raw -Encoding UTF8

        # Create backup
        $backup = "$File.backup"
        Copy-Item $File $backup -Force

        # Check if file has a shebang (must be on first line)
        $firstLine = ($content -split "`n")[0]
        $hasShebang = $firstLine -match "^#!"

        if ($hasShebang) {
            # Add copyright after shebang
            $lines = $content -split "`n"
            $shebang = $lines[0]
            $restOfContent = $lines[1..($lines.Count - 1)] -join "`n"
            $newContent = "$shebang`r`n`r`n$copyright`r`n`r`n$restOfContent"
        } else {
            # Add copyright to beginning
            $newContent = "$copyright`r`n`r`n$content"
        }

        # Write new content
        Set-Content $File $newContent -Encoding UTF8 -NoNewline

        # Remove backup
        Remove-Item $backup -Force

        Log-Success "Added copyright to: $File"
    } catch {
        Log-Error "Failed to add copyright to ${File}: $_"
    }
}

# Process all files
function Process-Files {
    $count = 0
    $modified = 0

    Log-Info "Starting copyright notice addition..."
    Log-Info "Repository root: $RepoRoot"

    Push-Location $RepoRoot

    try {
        # Find files using Get-ChildItem
        foreach ($pattern in $IncludePatterns) {
            $files = Get-ChildItem -Path $pattern -File -Recurse -ErrorAction SilentlyContinue

            foreach ($file in $files) {
                $relativePath = $file.FullName.Substring($RepoRoot.Length + 1)
                $count++

                if (-not (Has-Copyright $file.FullName) -and -not (Should-Exclude $relativePath)) {
                    Add-Copyright $file.FullName
                    $modified++
                } elseif (Has-Copyright $file.FullName) {
                    Log-Info "Skipped (already has copyright): $relativePath"
                }
            }
        }

        Write-Host ""
        Log-Info "Summary:"
        Log-Info "  Total files scanned: $count"
        Log-Info "  Files modified: $modified"

        if ($DryRun) {
            Log-Warning "DRY RUN MODE - No files were actually modified"
        }
    } finally {
        Pop-Location
    }
}

# Main execution
function Main {
    # Check if we're in the right directory
    if (-not (Test-Path "$RepoRoot\AGENTS.md")) {
        Log-Error "AGENTS.md not found. Are you in the correct repository?"
        exit 1
    }

    Process-Files
}

# Run main function
Main
