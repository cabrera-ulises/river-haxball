@echo off
chcp 65001 >nul
REM === Abre River Haxball sin instalarla (para probar cambios) ===
cd /d "%~dp0"
if not exist node_modules\electron call npm install --no-audit --no-fund
call npm start
