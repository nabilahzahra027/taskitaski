@echo off
title TaskiTaski - Server Sinkronisasi 2 Arah (HP & Laptop)
cd /d "%~dp0"
start "" "http://localhost:8080"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8080
pause
