# Script para organizar los 772 cambios en commits lógicos

Write-Host "=== ORGANIZACIÓN DE COMMITS PARA 772 CAMBIOS ===" -ForegroundColor Cyan
Write-Host ""

# Obtener todos los cambios
$changes = git status --porcelain

# Separar por categorías
$deletedFiles = @()
$modifiedFiles = @()
$newFiles = @()

foreach ($change in $changes) {
    $status = $change.Substring(0, 2).Trim()
    $file = $change.Substring(3)
    
    switch ($status) {
        'D' { $deletedFiles += $file }
        'M' { $modifiedFiles += $file }
        '??' { $newFiles += $file }
    }
}

Write-Host "ESTADÍSTICAS:" -ForegroundColor Yellow
Write-Host "Archivos eliminados: $($deletedFiles.Count)" -ForegroundColor Red
Write-Host "Archivos modificados: $($modifiedFiles.Count)" -ForegroundColor Yellow
Write-Host "Archivos nuevos: $($newFiles.Count)" -ForegroundColor Green
Write-Host ""

# Analizar patrones
Write-Host "ANÁLISIS POR PATRONES:" -ForegroundColor Yellow

# Archivos eliminados por patrón
$docsDeleted = $deletedFiles | Where-Object { $_ -like "docs/*" }
$agentsDeleted = $deletedFiles | Where-Object { $_ -like ".agents/*" }
$otherDeleted = $deletedFiles | Where-Object { $_ -notlike "docs/*" -and $_ -notlike ".agents/*" }

Write-Host "Docs eliminados: $($docsDeleted.Count)"
Write-Host "Agents eliminados: $($agentsDeleted.Count)"
Write-Host "Otros eliminados: $($otherDeleted.Count)"
Write-Host ""

# Archivos modificados por patrón
$docsModified = $modifiedFiles | Where-Object { $_ -like "docs/*" }
$agentsModified = $modifiedFiles | Where-Object { $_ -like ".agents/*" }
$harnessModified = $modifiedFiles | Where-Object { $_ -like ".harness/*" }
$configModified = $modifiedFiles | Where-Object { $_ -like "*.json" -or $_ -like "*.toml" -or $_ -like "*.lock" -or $_ -like "*.md" -or $_ -like "AGENTS.md" }

Write-Host "Docs modificados: $($docsModified.Count)"
Write-Host "Agents modificados: $($agentsModified.Count)"
Write-Host "Harness modificados: $($harnessModified.Count)"
Write-Host "Configs principales: $($configModified.Count)"
Write-Host ""

# PROPUESTA DE COMMITS
Write-Host "=== PROPUESTA DE COMMITS ===" -ForegroundColor Cyan
Write-Host ""

Write-Host "COMMIT 1: Limpieza de documentación" -ForegroundColor Green
Write-Host "  - Todos los archivos eliminados en docs/"
Write-Host "  - Archivos de análisis fechados"
Write-Host "  - Documentación obsoleta"
Write-Host "  Cantidad: ~$($docsDeleted.Count) archivos"
Write-Host ""

Write-Host "COMMIT 2: Actualización del sistema de agentes" -ForegroundColor Green
Write-Host "  - Archivos .agents/"
Write-Host "  - Archivos .harness/"
Write-Host "  - Training canonical"
Write-Host "  Cantidad: ~$(($agentsModified.Count + $harnessModified.Count)) archivos"
Write-Host ""

Write-Host "COMMIT 3: Configuraciones principales" -ForegroundColor Green
Write-Host "  - AGENTS.md"
Write-Host "  - Cargo.lock"
Write-Host "  - .env.example"
Write-Host "  - Otros archivos de configuración"
Write-Host "  Cantidad: ~$($configModified.Count) archivos"
Write-Host ""

Write-Host "COMMIT 4: Archivos nuevos del sistema" -ForegroundColor Green
Write-Host "  - Archivos generados"
Write-Host "  - Temporales importantes"
Write-Host "  - Nuevas configuraciones"
Write-Host "  Cantidad: $($newFiles.Count) archivos"
Write-Host ""

Write-Host "=== COMANDOS SUGERIDOS ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "# Para ver detalles antes de commitear:"
Write-Host "git diff --cached"
Write-Host ""
Write-Host "# Para commitear en grupos:"
Write-Host "# 1. Agregar archivos eliminados de docs"
Write-Host "git add docs/"
Write-Host "git commit -m 'chore: cleanup obsolete documentation ($($docsDeleted.Count) files)'"
Write-Host ""
Write-Host "# 2. Agregar modificaciones de agents"
Write-Host "git add .agents/ .harness/"
Write-Host "git commit -m 'feat: update agent system configuration'"
Write-Host ""
Write-Host "# 3. Configuraciones principales"
Write-Host "git add AGENTS.md Cargo.lock .env.example"
Write-Host "git commit -m 'chore: update core configuration files'"
Write-Host ""
Write-Host "# 4. Archivos nuevos"
Write-Host "git add ."
Write-Host "git commit -m 'feat: add new system files and configurations'"
Write-Host ""
Write-Host "# Para push:"
Write-Host "git push"