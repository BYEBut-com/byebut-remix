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

# Repo namespacing (2026-11-19): el merge es POR REPO — se pipea por
# scripts/canonical_repo_filter.mjs (Node) que conserva solo records cuyo
# `repo` efectivo == BYEBUT_REPO (default "byebut-remix").
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { throw "node no está en PATH (requerido para canonical_repo_filter.mjs)" }

$filterPath = Join-Path $PSScriptRoot "canonical_repo_filter.mjs"
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $node.Source
$psi.Arguments = "`"$filterPath`""
$psi.RedirectStandardInput = $true
$psi.RedirectStandardOutput = $true
$psi.RedirectStandardError = $true
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true
$proc = [System.Diagnostics.Process]::Start($psi)
# Drenar stdout/stderr EN ASYNC antes de escribir stdin: si el dataset
# supera el buffer del pipe (~64KB en Windows), node se bloquea escribiendo
# stdout, deja de leer stdin y el script se deadlockea. ReadToEndAsync
# consume los pipes en threads del threadpool mientras escribimos.
$outTask = $proc.StandardOutput.ReadToEndAsync()
$errTask = $proc.StandardError.ReadToEndAsync()
$writer = $proc.StandardInput
$writer.NewLine = "`n"
try {
    foreach ($file in $files) {
        foreach ($line in [System.IO.File]::ReadLines($file.FullName)) {
            $writer.WriteLine($line)
        }
    }
} finally {
    $writer.Close()
}
$outText = $outTask.GetAwaiter().GetResult()
$proc.WaitForExit()
$errText = $errTask.GetAwaiter().GetResult()
if ($errText) { Write-Host $errText }
if ($proc.ExitCode -ne 0) { throw "canonical_repo_filter failed (exit $($proc.ExitCode))" }
[System.IO.File]::WriteAllText($outPath, $outText, $utf8NoBom)

$recordCount = ([System.IO.File]::ReadLines($outPath) | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | Measure-Object).Count
Write-Host "Merged dataset written to $outPath ($recordCount records)"
