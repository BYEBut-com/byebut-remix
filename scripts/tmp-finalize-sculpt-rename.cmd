@echo off
rem Finaliza el rename fisico viczx-sculpt -^> byebut-sculpt cuando el lock del IDE se libera.
rem La junction byebut-sculpt -^> viczx-sculpt ya hace que todas las rutas nuevas funcionen;
rem este script solo reemplaza el alias por el directorio real.
cd /d "C:\Users\byebu\Desktop\ByeBut Remix"
:loop
if exist "byebut-sculpt" rmdir "byebut-sculpt" >nul 2>&1
move "viczx-sculpt" "byebut-sculpt" >nul 2>&1
if not exist "viczx-sculpt" goto done
if not exist "byebut-sculpt" mklink /J byebut-sculpt viczx-sculpt >nul 2>&1
timeout /t 60 /nobreak >nul
goto loop
:done
echo %DATE% %TIME% rename completado > "%~dp0rename-sculpt-done.txt"
