# validate_jsonl.ps1
# Validates each line of a .jsonl file as JSON. Exits 1 if any line is invalid.
param(
    [Parameter(Mandatory=$true)][string]$Path
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $Path)) {
    Write-Error "File not found: $Path"
    exit 1
}

$lineNumber = 0
$invalidCount = 0
foreach ($line in [System.IO.File]::ReadLines($Path)) {
    $lineNumber++
    if ([string]::IsNullOrWhiteSpace($line)) { continue }
    try {
        $null = $line | ConvertFrom-Json -ErrorAction Stop
    } catch {
        Write-Host "Invalid JSON at line ${lineNumber}: $line"
        $invalidCount++
    }
}

if ($invalidCount -gt 0) {
    Write-Host "Validation failed: $invalidCount invalid line(s)."
    exit 1
}

Write-Host "All lines are valid JSON."
exit 0
