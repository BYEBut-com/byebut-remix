@echo off
echo ===================================================
echo     Limpieza de caches de compilacion ByeBut
echo ===================================================
echo.
echo [1/2] Limpiando cache de Rust (rust-sidecar)...
if exist "rust-sidecar" (
    cd rust-sidecar
    cargo clean
    cd ..
    echo      -> Cache de Rust liberado correctamente.
)
echo.
echo [2/2] Limpiando cache de Next.js (landing-next\.next)...
if exist "landing-next\.next" (
    rmdir /s /q "landing-next\.next"
    echo      -> Cache de Next.js liberado correctamente.
)
echo.
echo ===================================================
echo     Limpieza finalizada con exito!
echo ===================================================
pause
