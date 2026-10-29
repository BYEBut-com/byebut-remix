# Fix Markdown Lint Issues - ByeBut Remix
# Created: 2026-10-28

$ErrorActionPreference = 'Stop'

Write-Host '=== Markdown Lint Fixer ===' -ForegroundColor Cyan
Write-Host 'Processing .devin/reports and docs directories...' -ForegroundColor Gray

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent $scriptDir

$directories = @(
    "$repoRoot\.devin\reports",
    "$repoRoot\docs",
    "$repoRoot\rust-prediction-sidecar\docs"
)

$totalFiles = 0
$totalFixes = 0

foreach ($dir in $directories) {
    if (-not (Test-Path $dir)) {
        Write-Host "Skipping missing directory: $dir" -ForegroundColor Yellow
        continue
    }
    
    Write-Host "`nDirectory: $dir" -ForegroundColor Green
    
    $mdFiles = Get-ChildItem -Path $dir -Filter "*.md" -File
    
    foreach ($file in $mdFiles) {
        $totalFiles++
        Write-Host "  $($file.Name)" -ForegroundColor Gray -NoNewline
        
        $content = Get-Content $file.FullName -Raw
        $originalContent = $content
        $fixes = 0
        
        # MD009: Remove trailing spaces
        if ($content -match '[ \t]+\r?\n') {
            $content = $content -replace '[ \t]+\r?\n', "`r`n"
            $fixes++
        }
        
        # MD022: Add blank line after heading (but not at file start)
        $lines = $content -split "`r`n"
        $newLines = @()
        for ($i = 0; $i -lt $lines.Count; $i++) {
            $line = $lines[$i]
            $newLines += $line
            
            if ($i -gt 0 -and $line -match '^#+\s') {
                if ($i -lt $lines.Count - 1 -and $lines[$i + 1] -ne '' -and $lines[$i + 1] -notmatch '^#+\s') {
                    $newLines += ''
                    $fixes++
                }
            }
        }
        $content = $newLines -join "`r`n"
        
        # MD032: Add blank line before list items
        $lines = $content -split "`r`n"
        $newLines = @()
        for ($i = 0; $i -lt $lines.Count; $i++) {
            $line = $lines[$i]
            
            if ($line -match '^\s*[-*+]\s+' -or $line -match '^\s*\d+\.\s+') {
                if ($i -gt 0 -and $lines[$i - 1] -ne '' -and $lines[$i - 1] -notmatch '^\s*[-*+]\s+' -and $lines[$i - 1] -notmatch '^\s*\d+\.\s+') {
                    $newLines += ''
                    $fixes++
                }
            }
            $newLines += $line
        }
        $content = $newLines -join "`r`n"
        
        # MD060: Add spaces around table pipes
        $content = $content -replace '\|([^ \|\n])', '| $1'
        $content = $content -replace '([^ \|\n])\|', '$1 |'
        
        # MD029: Fix ordered list numbering
        $lines = $content -split "`r`n"
        $newLines = @()
        $listCounters = @{}
        
        foreach ($line in $lines) {
            if ($line -match '^(\s*)(\d+)\.\s+(.+)') {
                $indent = $matches[1]
                $text = $matches[3]
                
                if (-not $listCounters.ContainsKey($indent)) {
                    $listCounters[$indent] = 1
                }
                
                $newNum = $listCounters[$indent]
                $line = "$indent$newNum. $text"
                $listCounters[$indent]++
            } else {
                $listCounters = @{}
            }
            $newLines += $line
        }
        $content = $newLines -join "`r`n"
        
        # MD036: Convert **text** to ### text
        $content = $content -replace '(?m)^\*\*\*([^*]+)\*\*\s*$', '### $1'
        
        # MD026: Remove trailing punctuation from headings
        $content = $content -replace '(?m)^(#+)\s+.*[:;]\s*$', '$1'
        
        # MD031: Add blank lines around fenced code blocks
        $content = $content -replace '(?m)([^\r\n])\r\n```', "$1`r`n`r`n```"
        $content = $content -replace '(?m)```\r\n([^\r\n])', "```$1"
        
        # MD040: Add language to code blocks
        $content = $content -replace '(?m)^```\s*$', '```text'
        
        # MD034: Format bare URLs
        $content = $content -replace '(?m)(?<!\[)(https?://[^\s\)]+)(?!\])', '[$1]($1)'
        
        # MD024: Remove duplicate headings
        $lines = $content -split "`r`n"
        $seenHeadings = @{}
        $newLines = @()
        
        foreach ($line in $lines) {
            if ($line -match '^(#+)\s+(.+)') {
                $headingLevel = $matches[1]
                $headingText = $matches[2]
                $key = "$headingLevel-$headingText"
                
                if ($seenHeadings.ContainsKey($key)) {
                    continue
                }
                $seenHeadings[$key] = $true
            }
            $newLines += $line
        }
        $content = $newLines -join "`r`n"
        
        if ($content -ne $originalContent) {
            $totalFixes++
            Set-Content $file.FullName -Value $content -NoNewline
            Write-Host ' [FIXED]' -ForegroundColor Yellow
        } else {
            Write-Host ' [OK]' -ForegroundColor Green
        }
    }
}

$msg = "Files processed: $totalFiles"
Write-Host "`n=== Summary ===" -ForegroundColor Cyan
Write-Host $msg -ForegroundColor Green
$msg2 = "Files with fixes: $totalFixes"
Write-Host $msg2 -ForegroundColor Green
Write-Host 'Done!' -ForegroundColor Green
