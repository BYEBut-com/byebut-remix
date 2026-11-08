# merge_canonical_dataset.ps1
# Windows equivalent of scripts/build_training_dataset.sh
# Merges .agents/training/canonical/**/*.jsonl into ai_predictor/byebut_canonical_merged.jsonl
# Output is gitignored; UTF-8 without BOM; LF line endings.

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$srcDir = ".agents/training/canonical"
$outPath = "ai_predictor/byebut_canonical_merged.jsonl"

if (-not (Test-Path $srcDir)) {
    throw "Source directory not found: $srcDir"
}

$outDir = Split-Path $outPath -Parent
if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir | Out-Null
}

$files = Get-ChildItem -Path $srcDir -Recurse -Filter "*.jsonl" -File | Sort-Object FullName
if (-not $files) {
    throw "No .jsonl files found under $srcDir"
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$writer = [System.IO.StreamWriter]::new($outPath, $false, $utf8NoBom)
$writer.NewLine = "`n"
try {
    foreach ($file in $files) {
        foreach ($line in [System.IO.File]::ReadLines($file.FullName)) {
            $writer.WriteLine($line)
        }
    }
} finally {
    $writer.Dispose()
}

$recordCount = ([System.IO.File]::ReadLines($outPath) | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | Measure-Object).Count
Write-Host "Merged dataset written to $outPath ($recordCount records)"
