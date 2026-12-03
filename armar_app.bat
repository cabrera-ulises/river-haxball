@echo off
chcp 65001 >nul
REM === Arma el instalador de River Haxball ===
REM Se corre una vez (y cada vez que haya una version nueva de la app). Necesita Node.js.

cd /d "%~dp0"
echo.
echo  Armando River Haxball ... (la primera vez baja Electron, tarda unos minutos)
echo.

call npm install --no-audit --no-fund || goto :falla
call npm run armar || goto :falla

echo.
echo  ======================================================================
echo   LISTO. El instalador quedo en la carpeta dist:
echo     dist\River Haxball Setup 1.1.0.exe
echo   Instalalo con doble clic: te deja el acceso directo en el escritorio.
echo  ======================================================================
echo.
start "" "%~dp0dist"
pause
exit /b 0

:falla
echo.
echo  *** Algo fallo. Fijate el mensaje de arriba. ***
echo  (Casi siempre es que falta Node.js o no hay internet.)
echo.
pause
exit /b 1
