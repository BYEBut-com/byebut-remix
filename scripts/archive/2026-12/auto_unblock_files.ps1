# Auto-File Unblocker - Script PowerShell para desbloquear archivos automaticamente
# Sistema de limpieza automatica sin intervencion humana

param(
    [string]$ProjectRoot = "C:\Users\byebu\Desktop\ByeBut Remix",
    [switch]$Force,
    [switch]$Verbose
)

Write-Host "Starting Auto-File Unblocker..." -ForegroundColor Green

$blockedDirectories = @(
    "node_modules",
    ".next",
    "target",
    ".cache",
    ".temp",
    "dist",
    "build"
)

$blockedFilePatterns = @(
    "*.log",
    "*.tmp",
    "*.cache",
    "sidecar.log",
    "server_output.log",
    "test_results_*.log"
)

$projectPath = Get-Location
if ($ProjectRoot -ne "") {
    $projectPath = $ProjectRoot
}

Write-Host "Project directory: $projectPath" -ForegroundColor Cyan

# Cambiar al directorio del proyecto
Set-Location $projectPath

# Directorios a limpiar
foreach ($dir in $blockedDirectories) {
    $dirPath = Join-Path $projectPath $dir
    if (Test-Path $dirPath) {
        Write-Host "Removing directory: $dir" -ForegroundColor Yellow
        try {
            Remove-Item -Path $dirPath -Recurse -Force -ErrorAction SilentlyContinue
            if ($Verbose) {
                Write-Host "   Directory removed: $dir" -ForegroundColor Green
            }
        } catch {
            Write-Host "   Error removing $dir : $_" -ForegroundColor Red
        }
    } else {
        if ($Verbose) {
            Write-Host "   Directory does not exist: $dir" -ForegroundColor Gray
        }
    }
}

# Archivos a limpiar
foreach ($pattern in $blockedFilePatterns) {
    $files = Get-ChildItem -Path $projectPath -Filter $pattern -Recurse -ErrorAction SilentlyContinue
    foreach ($file in $files) {
        Write-Host "Removing file: $($file.Name)" -ForegroundColor Yellow
        try {
            Remove-Item -Path $file.FullName -Force -ErrorAction SilentlyContinue
            if ($Verbose) {
                Write-Host "   File removed: $($file.Name)" -ForegroundColor Green
            }
        } catch {
            Write-Host "   Error removing $($file.Name) : $_" -ForegroundColor Red
        }
    }
}

# Limpiar archivos de bloqueo de IDE
$lockFiles = @(
    "*.lock",
    ".DS_Store",
    "Thumbs.db",
    "*.swp",
    "*.swo"
)

foreach ($pattern in $lockFiles) {
    $files = Get-ChildItem -Path $projectPath -Filter $pattern -Recurse -ErrorAction SilentlyContinue
    foreach ($file in $files) {
        Write-Host "Unlocking file: $($file.Name)" -ForegroundColor Yellow
        try {
            Remove-Item -Path $file.FullName -Force -ErrorAction SilentlyContinue
            if ($Verbose) {
                Write-Host "   File unlocked: $($file.Name)" -ForegroundColor Green
            }
        } catch {
            Write-Host "   Error unlocking $($file.Name) : $_" -ForegroundColor Red
        }
    }
}

# Limpie especifica de archivos mencionados por el usuario
$specificFiles = @(
    "server_output.log",
    "sidecar.log",
    "test_results_20260821_033151.log",
    "dashboard-audit-report.md",
    "GENERATOR_GUIDE.md",
    "GENERATOR_IMPLEMENTATION_STATUS.md",
    "ide_refactor_request.json",
    "skills-lock.json",
    "PGCRON_MIGRATION_INSTRUCTIONS.sql",
    "PROMPT_EJECUTABLE_TESTING.ps1",
    "PROMPT_EJECUTABLE_TESTING.sh"
)

foreach ($file in $specificFiles) {
    $filePath = Join-Path $projectPath $file
    if (Test-Path $filePath) {
        Write-Host "Cleaning specific file: $file" -ForegroundColor Yellow
        try {
            Remove-Item -Path $filePath -Force -ErrorAction SilentlyContinue
            if ($Verbose) {
                Write-Host "   File removed: $file" -ForegroundColor Green
            }
        } catch {
            Write-Host "   Error removing $file : $_" -ForegroundColor Red
        }
    } else {
        if ($Verbose) {
            Write-Host "   File does not exist: $file" -ForegroundColor Gray
        }
    }
}

# Informe final
Write-Host "" -ForegroundColor Cyan
Write-Host "Cleanup completed!" -ForegroundColor Green
Write-Host "Summary:" -ForegroundColor Cyan
Write-Host "   - Blocked directories removed" -ForegroundColor Gray
Write-Host "   - Temporary files removed" -ForegroundColor Gray
Write-Host "   - IDE lock files unlocked" -ForegroundColor Gray
Write-Host "   - Specific files cleaned" -ForegroundColor Gray
Write-Host "" -ForegroundColor Cyan
Write-Host "Suggestion: Configure your IDE to ignore node_modules, .next, target, and other cache directories" -ForegroundColor Yellow