@echo off
chcp 65001 >nul
cd /d "%~dp0grafica-app\backend"
npx tsx scripts/konica-cli/index.ts %*
if errorlevel 1 pause
