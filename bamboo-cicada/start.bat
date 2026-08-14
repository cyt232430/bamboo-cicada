@echo off
chcp 65001 >nul
title Bamboo Cicada Launcher
cd /d "%~dp0"

echo ==============================================
echo   Bamboo Cicada (Zhu Zhi Liao) - Launcher
echo ==============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is NOT installed.
  echo.
  echo 1. Download Node.js from https://nodejs.org/
  echo 2. Install it - keep all default options.
  echo 3. Double-click this start.bat again.
  echo.
  pause
  exit /b 1
)

echo Starting local server... a browser tab will open.
echo Keep this window open while playing.
echo.
node server.js

echo.
echo [DONE] Server stopped. Press any key to close.
pause >nul
