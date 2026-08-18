# Script de Verificación de Puerto
# Uso: .\scripts\check-port.ps1 [puerto]

param(
    [int]$Port = 3000
)

Write-Host "🔍 Verificando puerto $Port..." -ForegroundColor Cyan

$processInfo = netstat -ano | findstr ":$Port"
if ($processInfo) {
    Write-Host "⚠️  Puerto $Port está en uso." -ForegroundColor Yellow
    
    # Extraer PID del proceso
    $processId = ($processInfo -split '\s+')[-1]
    Write-Host "📌 PID del proceso: $processId" -ForegroundColor Cyan
    
    # Intentar obtener información del proceso
    try {
        $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
        if ($process) {
            Write-Host "📦 Nombre del proceso: $($process.ProcessName)" -ForegroundColor Cyan
            Write-Host "💡 Para terminar el proceso: taskkill /F /PID $processId" -ForegroundColor Gray
        }
    } catch {
        Write-Host "⚠️  No se pudo obtener información del proceso." -ForegroundColor Yellow
    }
    
    # Preguntar si desea terminar el proceso
    $response = Read-Host "¿Deseas terminar el proceso? (Y/N)"
    if ($response -eq 'Y' -or $response -eq 'y') {
        try {
            taskkill /F /PID $processId
            Write-Host "✅ Proceso terminado exitosamente." -ForegroundColor Green
        } catch {
            Write-Host "❌ Error al terminar proceso: $_" -ForegroundColor Red
        }
    }
} else {
    Write-Host "✅ Puerto $Port disponible." -ForegroundColor Green
}
