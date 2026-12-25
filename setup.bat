@echo off
rem Double-click to check this PC, install missing tools and build the app.
rem Options: -CheckOnly (only show the plan), -Installer (also make setup.exe), -Clean (remove build cache after).
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" %*
pause
