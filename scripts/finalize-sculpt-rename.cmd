@echo off
setlocal EnableDelayedExpansion
set "ROOT=C:\Users\byebu\Desktop\ByeBut Remix"
set "DONE=%ROOT%\scripts\rename-sculpt-done.txt"
set "TRIES=0"

:loop
if exist "%DONE%" exit /b 0
set /a TRIES+=1
if !TRIES! gtr 2880 exit /b 0

rem Solo actua si el dir viejo sigue existiendo
if not exist "%ROOT%\viczx-sculpt" (
  echo done> "%DONE%"
  exit /b 0
)

rem Quitar junction si existe y probar rename
if exist "%ROOT%\byebut-sculpt" rmdir "%ROOT%\byebut-sculpt" 2>nul
ren "%ROOT%\viczx-sculpt" byebut-sculpt 2>nul

if not exist "%ROOT%\viczx-sculpt" (
  echo done %DATE% %TIME%> "%DONE%"
  exit /b 0
)

rem Fallo: restaurar junction para que las rutas sigan resolviendo
if not exist "%ROOT%\byebut-sculpt" mklink /J "%ROOT%\byebut-sculpt" "%ROOT%\viczx-sculpt" >nul 2>&1
timeout /t 60 /nobreak >nul
goto loop
