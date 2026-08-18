# Script de Limpieza de Cache Next.js
# Uso: .\scripts\clean-cache.ps1

Write-Host "🧹 Limpiando cache de Next.js..." -ForegroundColor Cyan

$cachePath = ".next\dev\cache\turbopack"
if (Test-Path $cachePath) {
    try {
        Remove-Item -Recurse -Force $cachePath -ErrorAction Stop
        Write-Host "✅ Cache de Turbopack limpiado exitosamente." -ForegroundColor Green
    } catch {
        Write-Host "⚠️  Error al limpiar cache: $_" -ForegroundColor Yellow
        Write-Host "💡 Intenta cerrar el servidor de desarrollo primero." -ForegroundColor Cyan
    }
} else {
    Write-Host "ℹ️  Cache no existe, no es necesario limpiar." -ForegroundColor Gray
}

Write-Host "🎯 Proceso completado." -ForegroundColor Green
