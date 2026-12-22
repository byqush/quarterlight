@echo off
rem Double-click me. Starts Quarterlight on this computer only and opens it in the browser.
title Quarterlight
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Quarterlight needs Node.js: install it from https://nodejs.org and double-click START.bat again.
  echo.
  pause
  exit /b 1
)
node --disable-warning=ExperimentalWarning tools\lib-start.mjs %*
if errorlevel 1 pause
